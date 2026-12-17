# VghLantern Development Log
# =========================================================


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.31 - 17-Dec-2026
### FEATURE | Specification Profile End-Section Column & Upward-Angled 3D Mini-Isometric Cut Diagrams

Adam, 17-Dec-2026, adding an authored end-profile column to the Specification cutting diagram tables, upgrading the cut diagrams to upward-angled 3D mini-isometric member views, and simplifying single-length square-cut items to plain millimetre dimensions:

---

#### WHAT CHANGED

- **Authored 2D Profile Outlines in Specification Config (`Na__Specification__Config.json`):**
  - Added `ProfileCellWidthMm`, `ProfileCellHeightMm`, `IsoCellWidthMm`, `IsoCellHeightMm`, and synchronous `ProfileOutlines` extracted via `SectionLoopBuilder` (`0.15 mm` chord tolerance) from `06__Data__LanternProfileLibrary` (`Na__Asset__Plan2D__Top`) for all 18 timber and aluminium extrusion profiles (including outer CCW section loops and CW hollow cavities on `47_2001` ridge core and `48_2001` hip core).
- **New `Profile` Cross-Section Column & Botanical Timber Species End-Grain (`Na__Specification__Config.json`, `DiagramPrimitives__.js`, `FactorySheets__.js`, `Specification__Styles__Main__.css`):**
  - Added `BuildEndProfileDiagram` rendering each member's proportional 2D end cross-section (including pitch-stretched ridge/hip beam depths above the moulded bottom nose, hollow tube cavities, and turned octagonal block `A/F`) with subtle datum crosshairs, uniform `0.22 mm` perimeter ink, and `W x H` / `A/F` section dimensions.
  - Added config-driven `TimberSpeciesPalettes` (`Sapele` warm rosy mahogany, `Douglas Fir` golden honey-amber softwood, `Tulipwood` pale creamy olive-straw, `Accoya` pale blonde pine, `Oak` warm biscuit with bold rays, and cross-banded `Plywood` / `Marine Plywood`) and analytical 2D polygon-clipped light end-grain annual growth rings plus radial medullary rays across all timber `Profile` cross-sections (and matching species fills on 3D isometric timber bars and Saw Mill board graphics).
  - Placed the `Profile` column immediately to the left of `Cut & Mitre Diagram` in both `2. Aluminium Cut & Mitre Diagrams` (`Metal Shop -> Aluminium Metalwork`) and `2. Finished Timber Mitre & End-Cut Diagrams` (`Timber Shop -> Wood Machine Shop`).
- **Upward-Angled 3D Mini-Isometric Cut & Mitre Diagrams (`DiagramPrimitives__.js`):**
  - Upgraded `BuildCutBarDiagram` from flat 2D schematic strips to a right-handed 3D orthographic axonometric renderer (`yaw = -26 deg`, `elv = 24 deg`) angling every member upwards from bottom-left to top-right so its visible end face aligns directly beside the upright `Profile` cross-section.
  - Extrudes each member's real 2D section, slices both ends by their true 3D cut planes (`square`, `plumbOneEnd`, `plumbBothParallel`, `compoundHip`, `mitre45Ext`, `mitre45Int`, `vMitrePlanBoth`, plus standing 3D `octBlock`), splits bars `> 380 mm` across a 3D mid-span break gap, and enforces a strict two-tier architectural pen hierarchy (`0.22 mm` outer silhouette/cap contour vs `0.11 mm` muted interior moulding arrises filtered to `>= 0.65 mm` screen spacing so deep slotted beams never clump into heavy bold bands) in unified back-to-front Painter's depth order.
  - Renders broken parallel red dimension lines cleared beyond the projected 3D bar silhouette; mitred/plumb items with distinct edge lengths label `LONG` and `SHORT`, while square-cut / single-length items report just the plain `<length> mm` dimension with no words.
- **Live End-Profile Preview in Location-Map Bubble Popovers (`SectionManager__.js`, `FactorySheets__.js`, `GlazingScheduleRenderer__.js`, `Specification__Styles__Main__.css`):**
  - Clicking any annotation bubble across Wood Machine Shop, Aluminium Metalwork, Leadwork and Glass Shop now renders the member's crisp vector `Profile` cross-section (or flat lead/panel cut profile) directly inside the floating popover card alongside its profile reference, dimensions and `Locate in table` button, reading the cached per-lantern takeoff with zero extra rebuilds.
- **Compound Hip Jack Rafter & Double-Bevel Ridge V-Mitre Takeoff Rows (`ManufacturingTakeoff__.js`, `FactorySheets__.js`):**
  - Updated `45_2011` jack rafter cores (`UpperEndKind === 'hip'`) to compute `HipPlumbPlane` + `PlaneCutAxialExtentMm`, populating true `ShortEdgeMm`, `RightCutDeg`, `RightPlanMitreDeg`, and `CutKind: 'compoundHip'`.
  - Updated `47_2001` ridge core on hipped-ridge lanterns (`RidgeLengthMm > 45`) to `CutKind: 'vMitrePlanBoth'` (`45 deg` plan V-mitre both ends, `ShortEdgeMm = RidgeLengthMm - 40`).
- **Specification Mode Readability & Proportional Scale-Up (`Specification__Styles__Main__.css`, `DiagramPrimitives__.js`):**
  - Scoped `--Vale_UIScale: 1.02` with re-derived typography and spacing tokens onto `#VghLantern__Specification__Container` and `.VghLantern__Spec__BubblePopover` (leaving `Lantern Editor` sidebars and `Preview & Send` paper sheets untouched), lifting primary schedule copy from `10.8 px` to `13.5 px`, secondary cell metadata and pills from `9.9 px` to `12.0 px`, code badges to `50 x 26 px`, and workshop note inputs to `34 px` height.
  - Widened `#VghLantern__Specification__Container` from `1320 px` to `1520 px` (`0` horizontal overflow at `1440 px` and `1600 px`), expanded location maps to `1080 px`, widened `Profile` (`122 px`) and `Cut & Mitre Diagram` (`314 px`) cells, and stepped SVG diagram dimension/angle callouts up proportionally.
- **Redesigned Factory Specification Department Card SVGs (`01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/`):**
  - Updated `TimberShop` & `SawMill` (isometric stacked rough-sawn timber lengths), `WoodMachineShop` (joiner's hand saw over sawn plank), `MetalShop` (assembled Vale `45_2011` aluminium glaze bar core and `45_2021` Georgian decorative cap), `GlassShop` (upright glass sheet and glazier's cutter), `PreAssembly` (flush-hip Vale finial lantern with turned ball finials and circular corner cordless power drill badge facing left at a 12-deg tilt), and `Shipping` (isometric crate with framed Vale Garden Houses Pavilion Mark plaque and top tape seam); `PaintShop` kept unchanged.
- **Service worker:** version token `2026-12-17-5`.

#### CHECKED

- `node --check` clean on `ManufacturingTakeoff__.js`, `DiagramPrimitives__.js` and `FactorySheets__.js`; JSON parse clean on `Na__Specification__Config.json` and `VghLantern__AppConfig__Main__.json`; zero raw hex literals in `VghLantern__Specification__Styles__Main__.css`.
- `VghLantern__DevCheck__ManufacturingSpecs__.cjs` extended to assert `Profile` column headers, 1:1 `.VghLantern__Spec__ProfileSvg` row counts, `compoundHip` jack rafter cores, `vMitrePlanBoth` ridge cores, and finite in-viewBox primitive coordinates across all 6 architectural test lanterns; `SpecPdfTables`, `GlazingSchedule` and `VentTakeoff` checks all green.
- Visual browser inspection on isolated test server port `8039` across all 15 `Aluminium Cut & Mitre Diagrams` rows and all 17 `Finished Timber Mitre & End-Cut Diagrams` rows (server stopped cleanly). Committed to main and pushed live to Vale Server.

#### FILES

- `01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/Icon__SpecDept__GlassShop__.svg`
- `01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/Icon__SpecDept__MetalShop__.svg`
- `01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/Icon__SpecDept__PreAssembly__.svg`
- `01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/Icon__SpecDept__SawMill__.svg`
- `01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/Icon__SpecDept__Shipping__.svg`
- `01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/Icon__SpecDept__TimberShop__.svg`
- `01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/Icon__SpecDept__WoodMachineShop__.svg`
- `VghLantern__Pwa__ServiceWorker__.js`
- `02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json`
- `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__ManufacturingTakeoff__.js`
- `02__Src__AppModules/35__System__SpecificationMode/Na__Specification__Config.json`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__DiagramPrimitives__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__FactorySheets__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__GlazingScheduleRenderer__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__SectionManager__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__Styles__Main__.css`
- `60__Dev__WebBuildUtils/VghLantern__DevCheck__ManufacturingSpecs__.cjs`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.30 - 16-Dec-2026
### FEATURE | Every-Member Factory Location Plans with TrueVision Spline Leaders & Clean Splash Footers

Adam, 16-Dec-2026, removing trailing footer arrows on the Specification splash cards and rebuilding the Wood Machine Shop, Aluminium Metalwork and Leadwork top-down location plans so every single member instance carries its own code bubble with TrueVision-style dashed cubic S-curve spline leaders:

---

#### WHAT CHANGED

- **Specification Splash Card Footers (`SectionManager__.js`):**
  - Removed the trailing right-arrow character (`\u2192`) from the Glass Shop, Paint Shop and Pre-Assembly splash card footers (`Open Glass Cutting Sheets`, `Open Paint Schedule`, `Open Pre-Assembly Kit`).
- **TrueVision-Style Spline Leader Location Plan Engine (`DiagramPrimitives__.js`, `Na__Specification__Config.json`, `FactorySheets__.js`, `Specification__Styles__Main__.css`):**
  - Added cubic Bezier `Path` primitive serialisation to `DiagramPrimitives.ToSvg` and implemented a TrueVision-aligned spline leader and outer-row distributor (`BuildSplineD`, monotonic PAVA `Spread1D`, `PickClearBay`, strict paint-order layering: geometry -> dashed S-curve leaders -> white-centred open ring tips -> opaque code bubbles + bold text).
  - Replaced single-representative-per-type callouts with **1:1 every-member coding** (`PlacedCodes[code] === row.Qty` for every single Timber, Sheet Material, Aluminium and Lead schedule row across every lantern form, including vented, transom, pyramid and 8.9 m orangery lanterns).
  - Separated co-located stacked layers into dedicated full-width plan pairs (`max-width: 920px`) with member-count headers so zero bubbles collide inside the lantern footprint:
    - **Wood Machine Shop:** Plan A (`Structural Timber, Packers & Sheet Material: ST, PT, SM` — all 4 head beams, all 4 ply cornice packers, all 4 hip beams, all 4 hip blocking fillets, all 4 hip end cap boards, and ridge beam/blocking/capping block) and Plan B (`Decorative Visible Interior Joinery & Glaze Bar Trims: DT` — all 4 cornices, all 4 eaves trims, all turned octagonal ridge blocks, and every individual glaze bar trim and transom).
    - **Aluminium Metalwork:** Plan A (`Structural Welded Mill Aluminium Framework` — all 4 eaves extrusions, ridge core spine, all 4 hip core spines, and every individual glaze bar core and transom core) and Plan B (`Powder-Coated Exterior Capping` — ridge capping and every individual exterior glaze bar cap and transom cap).
    - **Leadwork:** Single plan (`LD`) coding all 4 base cover flashings, all 4 hip flashings, ridge flashing, and every hip apex lead cowl.
- **Interactive Annotation Bubbles & Schedule Row Jump (`DiagramPrimitives__.js`, `FactorySheets__.js`, `GlazingScheduleRenderer__.js`, `SectionManager__.js`, `Specification__Styles__Main__.css`):**
  - Grouped every code bubble Circle + Text pair across Wood Machine Shop, Aluminium Metalwork, Leadwork and Glass Shop into interactive `<g class="VghLantern__Spec__MapBubble">` targets carrying component name and key dimension metadata (leaving Preview & Send's static PDF/SVG path unchanged).
  - Single-clicking any annotation bubble opens a clamped floating component-name popover and highlights every matching instance of that code on the plan; double-clicking any bubble (or pressing Enter / clicking Locate in table) closes the popover, smoothly scrolls to the matching schedule row (`data-vghlantern-spec-row-code`), and highlights it with a Vale blue accent bar.
- **Calm IdeaSpace Mid-Grey Schedule Code Badges (`Specification__Styles__Main__.css`):**
  - Restyled `.VghLantern__Spec__CodeBadge` across all cutting schedules to rest in calm IdeaSpace mid-grey (`var(--Vale_TextSecondary)`, `#656565`) and smoothly transition to Vale brand blue (`var(--Vale_PrimaryBrand)`, `#172b3a`) on badge/row hover and double-click row highlight.
- **Service worker:** version token `2026-12-16-4`.

#### CHECKED

- `node --check` clean on all modified JS files; JSON parse clean; zero raw hex literals in `VghLantern__Specification__Styles__Main__.css`.
- `VghLantern__DevCheck__ManufacturingSpecs__.cjs` expanded to assert zero splash footer arrows, 1:1 schedule-Qty bubble parity across all 6 test lanterns (up to 102 aluminium extrusions on the 8.9 m orangery), TrueVision cubic splines present, zero overlapping bubbles (`ovl=0`), and zero out-of-bounds bubbles (`oob=0`).
- Full Lantern Designer dev check suite passing (`ManufacturingSpecs`, `SpecPdfTables`, `GlazingSchedule`, `GlazingPanels`, `VentTakeoff`, `RoofVentPlacement`, `RidgeEndCapAndFinial`, `AssetRegistryAndBarEndCap`).
- Headless Edge visual inspection on port `8039` across splash page, vented 5000 x 2500 Aluminium A/B, Timber A/B, Leadwork, 8916 mm Large Orangery (55+47 members), and 2200 x 2200 Square Pyramid, plus interactive bubble click popover, double-click row jump and IdeaSpace mid-grey to Vale blue hover badge tests (0 page errors, server stopped cleanly).
- **Live (Adam: "Yes push all"), 16-Dec-2026 17:21 UTC:** pushed `lanterndesigner` (+0 ~8 -0, stamp `20261216-172110`; `commonassets` already unchanged); verified live HTTPS through Cloudflare (`/lantern-designer/` 200, `/api/health` 200, `/api/projects` 401 signed out, `AppVersion: "0.10.30"`, `/ValeApps__DeployStamp__.json` `20261216-172110`, private reference folder 404). Uncommitted in git.

#### FILES

- `VghLantern__Pwa__ServiceWorker__.js`
- `02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json`
- `02__Src__AppModules/35__System__SpecificationMode/Na__Specification__Config.json`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__DiagramPrimitives__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__FactorySheets__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__GlazingScheduleRenderer__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__SectionManager__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__Styles__Main__.css`
- `60__Dev__WebBuildUtils/VghLantern__DevCheck__ManufacturingSpecs__.cjs`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.29 - 16-Dec-2026
### FEATURE | Shared Vale Live Update Modal (All Vale Apps), Safe Pre-Reload Save Flush, and Confirmed Vale Timber Shop Stock Sizes

Adam, 16-Dec-2026, upgrading the shared live server update experience across all Vale web apps and replacing provisional Saw Mill stock caps with Vale Timber Shop's confirmed yard stock list (16-Dec-2026):

---

#### WHAT CHANGED

- **Shared Vale Live Update Modal (`AppAssets__CommonApplicationAssets/Shared__AppUpdate/ValeShared__AppUpdate__.js`, v1.1.0 -> v2.0.0):**
  - Replaces the small dark bottom strip with a Vale-styled Live Update modal for all Vale web apps (Lantern Designer, ValeVision 3D, ValeVision Gallery, Detail Library, AuraRender, Theia, Help, and DistoImageMapper).
  - Polls `/ValeApps__DeployStamp__.json` every 30 seconds while visible (down from 10 minutes), plus immediately on tab return / window focus (10-second minimum gap), online return, and manual Check for Updates.
  - Displays push time and relative age, who pushed (or server rollback), version jump badge (when `data-app-version-url` and `data-app-version-path` are configured), changed file count, and an expandable list of updated files.
  - Clicking **Later** collapses the modal to a subtle bottom-right reminder pill (`Update ready · Details · Reload`) so the prompt is never lost; any newer push arriving while open merges into the pending list and re-opens the modal.
  - Supports an optional async `window.ValeAppUpdate__BeforeReload()` hook (with 6-second timeout and inline error recovery) so open edits flush cleanly before reloading.
- **Lantern Designer Live Update Integration (`index.html`, `AppCore__Init__.js`, `ProjectFileManager__.js`, `UserLogin__AccountMenu__.js`, `Na__UserLogin__Config.json`):**
  - Never reloads automatically while open (`window.ValeAppUpdate__CanReload` returns `false`); clicking **Reload Now** flushes pending row descriptions, job notes, debounced autosaves, and in-flight server save chains (`VghLantern__ProjectFileManager__FlushPendingSaves`) before reloading.
  - Passes `data-app-version-url` and `data-app-version-path` so the modal displays the exact version transition (`v0.10.28 -> v0.10.29`).
  - Added **Check for Updates** to the account menu, opening the modal if an update is pending or showing a confirmation toast with the running version and latest push timestamp.
- **Specification Splash Header & Chronological 3x2 Factory Grid (`DocumentModel__.js`, `Na__Specification__Config.json`, `SectionManager__.js`, `Specification__Styles__Main__.css`):**
  - Docked the **Project Overview** card neatly into the top-right of the `Roof Lantern Specification` header card (`Placement: "header"`), leaving an even, symmetric **3 x 2 chronological production grid** across the six factory departments (`01 Timber Shop`, `02 Metal Shop`, `03 Glass Shop`, `04 Paint Shop`, `05 Pre-Assembly`, `06 Shipping`) with step numbers, stage labels, and aligned footer action trays.
  - Fixed the project metadata strip (`Project`, `Code`, `Client`, `Site`, `Revision`, `Lanterns`) onto a single horizontal row on desktop so `Lanterns` never wraps onto an orphan line.
  - Added ValeSpec-style colour-coded **Job Status** (`Draft` red, `For Approval` amber, `Issued` green) with status-accented card top border and inline status selector (saving straight to `VghLantern__ProjectFile__Metadata__DocumentStatus`) while keeping Preview & Send's `ScheduleRenderer.BuildHeader` untouched.
- **Confirmed Vale Timber Shop Current Yard Stock (`Na__Specification__Config.json`, `ManufacturingTakeoff__.js`, `FactorySheets__.js`, `Specification__Styles__Main__.css`):**
  - Replaced the provisional `4,600 mm` split cap with Vale Timber Shop's confirmed yard stock lengths dated `16-Dec-2026` (`CurrentTimberStock`):
    - **Sapele:** 1" (`25 mm`) 5.1 m, 1 1/2" (`38 mm`) 4.8 m, 2" (`50 mm`) 4.8 m, 2 1/2" (`63 mm`) 5.7 m, 3" (`75 mm`) 5.1 m, 4" (`100 mm`) 4.8 m.
    - **Douglas Fir (`D/F`):** 1" (`25 mm`) 3.6 m, 1 1/2" (`38 mm`) 3.0 m, 2" (`50 mm`) 5.1 m, 2 1/2" (`63 mm`) 6.0 m, 3" (`75 mm`) 6.6 m, 4" (`100 mm`) 7.2 m.
    - **Tulipwood (`Tulip`):** 1" (`25 mm`) 4.9 m, 2" (`50 mm`) 4.8 m, 2 1/2" (`63 mm`) 3.6 m.
    - **Accoya:** 2" (`50 mm`) 4.8 m (other thicknesses bought in per job).
  - Rough-sawn split lengths now match each part's exact species and board thickness so `RawLengthMm <= StockMaxLengthMm` always holds (e.g. a 5.4 m 63 mm Sapele ridge beam now stays in one 5.7 m board instead of splitting at 4.6 m).
  - Replaced the Saw Mill provisional warning banner with a collapsible **YARD STOCK (16-Dec-2026)** reference strip and per-row yard-stock / buy-in status notes under the Species & Stock column.
- **Service worker:** version token `2026-12-16-3`.

#### CHECKED

- `node --check` clean on `ValeShared__AppUpdate__.js` and all modified Lantern Designer JS files; JSON parse clean on all modified configs; zero raw hex literals in `VghLantern__Specification__Styles__Main__.css`.
- Headless Node verification of `ValeShared__AppUpdate__.js` v2.0.0: push detection, cache purge, live version badge (`v0.10.28 -> v0.10.29`), modal/pill dismiss-reopen, multi-push merge, `BeforeReload` save flush, failed-save inline error recovery, and localhost 404 silence all pass.
- `VghLantern__DevCheck__ManufacturingSpecs__.cjs` and full Lantern Designer check suite passing with zero regressions.
- Headless Edge visual check on isolated sandbox port `8039`: all 6 header metadata fields aligned on one baseline, 3x2 chronological factory cards aligned evenly, live Draft -> Issued status switch and docked Project Overview click verified, and Live Update modal preview rendered with 0 page errors (stopped afterwards).
- **Live (Adam: "Push all live"), 16-Dec-2026 16:28 UTC:** pushed `commonassets` (+0 ~1 -0: `Shared__AppUpdate/ValeShared__AppUpdate__.js` v2.0.0) and `lanterndesigner` (+0 ~13 -0, stamp `20261216-162830`); verified live HTTPS through Cloudflare (`/lantern-designer/` 200, `/api/health` 200, `/api/projects` 401 signed out, `AppVersion: "0.10.29"`, `ValeShared__AppUpdate__.js` v2.0.0, `/ValeApps__DeployStamp__.json` `20261216-162830`, private ref folder 404). Uncommitted in git.

#### FILES

- `../AppAssets__CommonApplicationAssets/Shared__AppUpdate/ValeShared__AppUpdate__.js`
- `index.html`
- `VghLantern__Pwa__ServiceWorker__.js`
- `02__Src__AppModules/01__AppCore/VghLantern__AppCore__Init__.js`
- `02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json`
- `02__Src__AppModules/02__AppData/VghLantern__AppData__ProjectFileManager__.js`
- `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__ManufacturingTakeoff__.js`
- `02__Src__AppModules/08__System__UserLogin/Na__UserLogin__Config.json`
- `02__Src__AppModules/08__System__UserLogin/VghLantern__UserLogin__AccountMenu__.js`
- `02__Src__AppModules/35__System__SpecificationMode/Na__Specification__Config.json`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__FactorySheets__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__Styles__Main__.css`
- `60__Dev__WebBuildUtils/VghLantern__DevCheck__ManufacturingSpecs__.cjs`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.28 - 16-Dec-2026
### FEATURE | Factory Department Specification Tab Overhaul, Five New Diagrammatic Cutting Sheets, Bespoke Department SVG Icons, and Editable Row Descriptions

Adam, 16-Dec-2026, aligning the Specification tab with Vale Garden Houses' six real factory sub-departments and modernising the legacy workshop cutting lists (Stage 1: interactive Specification tab first, leaving Preview & Send PDF formatting untouched for Stage 2):

---

#### WHAT CHANGED

- **Factory Department Specification Landing Page & Navigation (`35__System__SpecificationMode`):**
  - `VghLantern__Specification__SectionManager__.js` now opens on a modernised Factory Department landing page with bespoke light-lineweight iconographic SVG buttons for **Project Overview** plus the six Vale factory departments: **Timber Shop** (with direct one-click **Saw Mill** and **Machine Shop** jump buttons right on the landing card), **Glass Shop**, **Metal Shop** (with direct one-click **Aluminium** and **Leadwork** jump buttons right on the landing card), **Paint Shop**, **Pre-Assembly**, and **Shipping** (future expansion).
  - The workspace department navigation bar carries eight ultra-minimal simplified SVG icons (`08__UiIcons__SpecDepartments/Nav/`, automatically inverted to white on active Vale Navy pills) alongside a clean multi-lantern switcher; leaving `Project Overview` parks `#VghLantern__Specification__JobNotesContainer` safely so its DOM and event handlers stay intact.
  - `VghLantern__Specification__SectionManager__DescribeDocument()` retains its exact existing contract so Preview & Send and PDF export remain completely unchanged.
  - Nineteen bespoke Vale SVG icons added under `01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/` (11 light-lineweight department & sub-department card icons + 8 ultra-minimal navigation bar icons in `Nav/`).
- **Single-Brain Manufacturing Takeoff Engine (`VghLantern__Geometry__ManufacturingTakeoff__.js`):**
  - Pure millimetre calculation module deriving every factory department dataset from the solved lantern geometry (`SkeletonSolver`, `GlazeBarLayout`, `BaseFrameAssembly`, `GlazeBarAssembly` including v0.10.27 ridge plumb cuts, `RidgeAssembly`, `HipAssembly` including v0.10.27 hip core convergence plumb cuts, `HipApexCowl`, `QuantityTakeoff`, and `GlazingPanelLayout`).
  - Assigns Vale Garden Houses' approved material-class part codes: `ST` (Structural Timber), `DT` (Decorative Timber), `PT` (Packer Timber - Not Seen), `SM` (Sheet Material), `AL` (Aluminium Fabrication), `LD` (Leadwork Manufacture), `HW` (Hardware & Pre-Assembly), alongside existing `RU` (Roof Glazing Panel Units).
  - Implements Vale's Saw Mill rough-sawn timber board ladder (`25, 38, 50, 63, 75, 100` mm, provisional pending factory confirmation; `RawHeight >= FinalHeight + 5 mm`, `RawWidth = FinalWidth + 10 mm`, `RawLength = BlankLength + 10 mm`, splitting runs over `4,600 mm` as `IN 2`, sorted `RawThickness DESC -> RawWidth DESC -> RawLength DESC`).
  - Implements **Seen vs NOT SEEN** timber grading (concealed head beam, ridge/hip blocking, capping block and ply packers marked `NOT SEEN`), **0.5 mm drum sanding per marked face** (`PreSandThicknessMm`), honest **Long Edge and Short Edge** cut dimensions with mitre/plumb angles, **Paint Shop** visible joinery area (`#.## m2`) and provisional paint tins grouped by finish colour (with outsourced powder-coated aluminium separated into a reference list), **Pre-Assembly** hardware/turnings/fixings kit, and **Shipping** indicative weight and panel breakdown preview.
- **Flat Unpunched Hip Apex Lead Cowl Blank (`VghLantern__Geometry__HipApexCowl__.js`):**
  - Added read-only `VghLantern__HipApexCowl__FlatBlankOutline(isApex, stepCount)` exposing the exact 2D flat unpunched blank contour (horseshoe on hipped ridge ends, 360-degree circle on pyramid apexes) without altering any 3D mesh geometry.
- **Five New Condensed Table + Graphic Diagram Table Cutting Sheets (`VghLantern__Specification__DiagramPrimitives__.js`, `VghLantern__Specification__FactorySheets__.js`):**
  - Paper-millimetre vector primitive renderer producing clean architectural SVG diagrams for **Rough-Sawn Timber**, **Finished Timber** (mitres/plumb cuts with long-edge & short-edge dimensions and 4-face drum-sanding indicator icon), **Timber Sheet Material**, **Aluminium Fabrication Sheet** (mitres/plumb cuts with long-edge & short-edge dimensions), and **Lead Manufacture Sheet** (flat unpunched sheet strips with dashed fold lines & leg widths, plus the exact Hip Apex Cowl flat blank).
  - Top-down **Factory Location Plan Diagrams** (`BuildTimberLocationPlan`, `BuildAluminiumLocationPlan`, `BuildLeadLocationPlan`) mounted at the top of Wood Machine Shop, Aluminium Metalwork, and Leadwork, mapping every `ST`, `DT`, `PT`, `SM`, `AL`, and `LD` schedule code onto its real position on the lantern with collision-free bubbles and colour-coded legends.
  - Lazily built on demand only when a department opens (never at boot or during slider drags) and cached per lantern geometry fingerprint.
- **Interactive Glass Shop, Roof Vent Sash Glazing & Per-Row Editable `Description` Comments (`GlazingSchedule__.js`, `GlazingScheduleRenderer__.js`, `ProjectSchemaValidator__.js`, `Na__Specification__Config.json`):**
  - `GlazingSchedule` adds `BuildVentGlazing` and `DepartmentPlan` using Detail Library `44_3001` / `44_1001` stepped 20.4 mm roof vent sash DGU rules (`OuterBarOffsetMm: 70.5`, `MullionHalfGapMm: 3.5`, `HeadDsMm: 69.0`, `InnerStepDsMm: 582.0`, `OuterCillOversailMm: 92.301`), deriving both different glass pane lengths per vent bay unit (outer 4 mm toughened pane `605 mm` oversailing the bottom cill by `92 mm` past the inner 6.4 mm laminated pane `513 mm`), grouping distinct bay widths (such as 3-bay wider centre vs outer bays), and drawing each stepped vent pane and `RU` code bubble directly inside the roof vent frames on the Glass Shop plan while leaving Preview & Send's `Plan` / `Rows` contract untouched.
  - `GlazingScheduleRenderer__BuildDepartmentHtml` displays explicit 2-pane-per-unit (3-pane for triple glazed) individual glass panel counts for both fixed roof units and opening roof vent sash units (`44_1001`), showing both outer and inner pane dimensions in Table 1, stepped vent cut drawings in Table 2, and an editable `Description` box on every row.
  - Every cutting-sheet row across all departments includes a user-typable `Description` input persisted under `Lantern__Notes__Config__SpecRowDescriptions` (normalised in `ProjectSchemaValidator`, capped at 300 characters, empty entries pruned, ignored by geometry/projection/factory cache keys so typing notes never triggers geometry rebuilds).
  - All department definitions, provisional timber/paint/lead/fixing/shipping tunables, and diagram parameters live in `Na__Specification__Config.json` under `VghLantern__Specification__Config__FactoryDepartments`.
- **Private Factory Reference Protection:**
  - Excluded `98__TEMP__ValeDocumentsReference/` in both `.gitignore` files and `VirtualServerManager__SyncMap__.json` so private factory reference packs never enter git or sync to the live web server.
- **Service worker:** version token `2026-12-16-2` only.

#### CHECKED

- `node --check` clean on all 7 modified/new JS files; JSON parse clean on all 3 modified JSON configs; zero raw hex literals in `VghLantern__Specification__Styles__Main__.css`.
- New headless regression check `60__Dev__WebBuildUtils/VghLantern__DevCheck__ManufacturingSpecs__.cjs` (72 assertions across Standard Hipped Ridge, 8916 mm Large Orangery with `IN 2` splits, Square Pyramid, Leaded Only + No Cornice, 2-Bay Vented + Cresting, and 3-Bay Vented lanterns, proving 18/18 Timber/Aluminium/Lead location plans map every code with zero overlapping bubbles and both 2-bay and 3-bay stepped roof vent glazing schedules list 605 mm outer vs 513 mm inner panes accurately): all 72 passed.
- Existing dev checks (`SpecPdfTables`, `GlazingSchedule`, `GlazingPanels`, `VentTakeoff`, `RoofVentPlacement`, `RidgeEndCapAndFinial`, `AssetRegistryAndBarEndCap`, `VentDocuments__Matrix --no-pdf`): all passed with zero regressions.
- Isolated testing server smoke check (`vgh_lantern_test_smoke` on port 8039): 648 requests, 0 failures, `NotDeployed: []`, `Missing: []`, `ServerErrors: []`, 14/14 new assets (3 JS modules + 11 SVGs) served HTTP 200.
- Not checked: live interactive browser click-through (ready for testing on local port 8031).

#### FILES

- `01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/Icon__SpecDept__*__.svg` & `Nav/Icon__SpecNav__*__.svg` (19 new SVG icons)
- `02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json`
- `02__Src__AppModules/03__AppUtils/VghLantern__AppUtils__ProjectSchemaValidator__.js`
- `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__HipApexCowl__.js`
- `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__ManufacturingTakeoff__.js` (new)
- `02__Src__AppModules/35__System__SpecificationMode/Na__Specification__Config.json`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__DiagramPrimitives__.js` (new)
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__FactorySheets__.js` (new)
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__GlazingSchedule__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__GlazingScheduleRenderer__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__SectionManager__.js`
- `02__Src__AppModules/35__System__SpecificationMode/VghLantern__Specification__Styles__Main__.css`
- `60__Dev__WebBuildUtils/VghLantern__DevCheck__ManufacturingSpecs__.cjs` (new)
- `index.html`
- `VghLantern__Pwa__ServiceWorker__.js`
- `VghLantern__DEVLOG__.md`
- `.gitignore` (app root and repo root) & `Vale__VirtualServerManager/01__AppData/VirtualServerManager__SyncMap__.json`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.27 - 16-Dec-2026
### FEATURE | Rafter-to-ridge plumb cut, roof vent sash excluded from Aluminium Structure, and extended mill-aluminium vent cill bar

Adam, 16-Dec-2026, preparing for realistic aluminium cut sheets:
1. "the rafter to ridge needs a plumb cut as next we will be working on improving cut sheets so this needs to be more realistic"
2. "this should not be showing in the 3d view aluminium only framework view" (the opening roof vent sash frame)
3. "this section needs the correct aluminium material applying and its ends extending to the rafters" (the roof vent kerb cill weather bar `44_2006`)

---

#### WHAT CHANGED

- **Rafter-to-ridge plumb cut (`45_2011` core only):**
  - `VghLantern__Geometry__GlazeBarLayout__.js` stamps `UpperEnd` (`'start' | 'end' | null`) and `UpperEndKind` (`'ridgeSide' | 'ridgeEnd' | 'hip' | 'apex' | 'ventKerb' | null`) on every bar, including bars moved or added at roof vent edges. Bars stopped at a vent kerb stay `'ventKerb'` (square cut).
  - `VghLantern__Geometry__GlazeBarAssembly__.js` adds `RidgeCoreWebHalfWidthMm()` (reads `WebHalfWidthAtGlassMm` = 6.0 mm from the ridge system index), `CoreSectionMaxYMm()` (reads `SectionMaxYMm` = 53.0 mm from the glaze bar system index), `RidgePlumbPlane(partKey, bar)`, `RidgePlumbLengthDeltaMm(partKey, bar)` (`(topY * sin p - inset) / cos p`), and `EndTreatments(partKey, bar)` combining the eaves and ridge end rules in one place.
  - Long-slope common rafters (`ridgeSide`) plumb-cut flush against the vertical side face of the `47_2001` ridge core web (6.0 mm off the ridge centreline); Mode 01 hip-end centre bars (`ridgeEnd`) plumb-cut flush against the vertical end face of the ridge core (0 mm inset). Caps (`45_2021`) and timber trims (`45_2031..2033`) stay unchanged at the ridge.
  - Both `VghLantern__Env3d__MeshBuilder__GlazeBarComposite__.mjs` and `VghLantern__SketchUpExport__Encoders__GlazeBars__.js` read `EndTreatments`, and `VghLantern__Geometry__QuantityTakeoff__.js` (plus `VghLantern__DevCheck__VentDocuments__Matrix__.cjs`) adds `RidgePlumbLengthDeltaMm` so core cutting lengths match the plumb-cut long point.
  - `VghLantern__ProjectedEdges__LineworkStore__.mjs` bumps `MODEL_BUILD_TOKEN` to `2026-12-16-hip-ridge-core-plumb-mitre-v14`.
- **Hip and ridge core convergence plumb mitre (`48_2001` / `47_2001`):**
  - `VghLantern__Geometry__HipAssembly__.js` adds `ConvergencePlanesForMember`, `BuildHollowVMitredSolid` (splits both outer and inner hollow rings at `x = 0` into two zero-hole C-cap halves per end so hollow aluminium cores build as closed watertight manifolds), `BuildCoreSolid`, and `CoreHeadPlumbLengthDeltaMm` (`SectionMaxYMm * dz / horizRun`, i.e. `61.0 * tan H`).
  - `VghLantern__Geometry__RidgeAssembly__.js` adds `BuildCoreSolid`, cutting both ridge core ends onto the vertical bisector planes meeting the two converging hip cores at each ridge end centreline (`±22.5°` bevels meeting at the centreline long point, keeping the ordered ridge core length unchanged).
  - On a Hipped Ridge, both hip cores meet each other face-to-face on the vertical ridge centreline plane and meet the ridge core face-to-face on the 67.5° bisector plane; on a Square or Rectangular Pyramid, all four hip cores meet face-to-face on the angular bisector planes at the apex centreline.
  - `VghLantern__Env3d__MeshBuilder__SectionSolid__.mjs` shares `BuildPolyhedronSetMesh` across `MeshBuilder__HipAssembly__.mjs` and `MeshBuilder__RidgeAssembly__.mjs`; `VghLantern__SketchUpExport__Encoders__RidgeAndHips__.js` exports the closed manifold cores with chirality-aware `DefinitionTag`s (LH/RH hip pair on a hipped ridge, one shared definition on a square pyramid); `VghLantern__Geometry__QuantityTakeoff__.js` adds `CoreHeadPlumbLengthDeltaMm` per hip to `hip__core`.
- **Roof vent sash hidden in `Structure Only` and `Aluminium Structure` 3D views:**
  - `Na__Env3d__RoofVents__Config.json` changes `SlotMap.External.ElementType` from `"Structural"` to `"Trim"` and adds `NonFrameworkGroupUids: ["GRP-03-VENTSASHLEAF"]` (`NonFrameworkElementType: "Trim"`).
  - `VghLantern__Env3d__RoofVents__HostAdapter__.mjs` demotes any `Structural`-stamped mesh inside `GRP-03-VENTSASHLEAF` (covering the mill-aluminium sash actuator brackets `44_1002` / `44_1003`) to `"Trim"`, keeping sash glass as `"Glazing"` and the stationary kerb cill weather bar (`44_2006`) as `"Structural"` / mill aluminium.
- **Roof vent kerb cill weather bar (`44_2006`) material and notched end extensions (shared Detail Library SSOT):**
  - `44_2006__RoofVentProfile__Kerb__CillWeatherBar25x63Ali__ProfileData__.json` changes material from Anthracite Grey / `ExternalCapFinish` to `MAT622__Metal__Extrusion__MillAluminium` (`Region__SlotTag: null`).
  - `Na__DetailLibrary__RoofVentBuilder__.js` removes `44_2006` from `EXTERNAL_CAP_IDS` and emits left and right notched end extensions (`SWP-KERB-CILL-WBAR-END-L`, `SWP-KERB-CILL-WBAR-END-R`, derived profile `44_2006__CFG_ENDNOTCH` clipped below `v = 33.5 mm`) extending from `+/-(halfW - 41.55)` out to `+/-(halfW - 2.75)` to meet the flanking `45_2011` glaze bar core webs clear of `44_2008` lead flashing, `44_2010` sash extrusion and `45_2021` glaze bar cap, while respecting `SetOut__OutermostPartInsetMm` (2.7 mm).
- **Service worker:** version token `2026-12-16-1` only.

#### CHECKED

- `node --check` clean on all 9 changed JS/MJS/CJS files; JSON parse clean on all 3 changed JSON files.
- Lantern Designer dev checks: `AssetRegistryAndBarEndCap`, `GlazingPanels`, `RoofVentPlacement`, `VentTakeoff`, `SketchUpExport__EavesExtension`, `SketchUpExport__RidgeAndHips`, `SketchUpExport__RoofVents`, and `VentDocuments__Matrix --no-pdf` all passed.
- Direct numeric verification across 10, 22.5, 25 and 45 deg Hipped Ridge (Mode01/Mode02, both orientations, with ETR vents) and Square/Rectangular Pyramid lanterns: ridge plumb plane error `0.000000 mm`, hip/ridge core convergence outer-flange XY seam error `0.000000 mm` with closed manifold 3D and SketchUp solids, takeoff long-point deltas exact, `Aluminium Structure` shows only the 3 `44_2006` mill-aluminium kerb cill meshes (zero sash parts), and combined cill bar span matches `+/-(halfW - 2.75)`.
- Detail Library unit tests (`SsotRuntime`, `RoofVentRules`, `RoofVentInset`, `RoofVentRound2`, `RoofVentPitch`): all passing.
- Not checked: live browser visual render or SketchUp desktop import.

#### FILES

- `02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json`
- `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazeBarLayout__.js`
- `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazeBarAssembly__.js`
- `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__HipAssembly__.js`
- `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__RidgeAssembly__.js`
- `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__QuantityTakeoff__.js`
- `02__Src__AppModules/06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__SectionSolid__.mjs`
- `02__Src__AppModules/06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__GlazeBarComposite__.mjs`
- `02__Src__AppModules/06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__HipAssembly__.mjs`
- `02__Src__AppModules/06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__RidgeAssembly__.mjs`
- `02__Src__AppModules/06__Env3d__ThreeRenderPipeline/Na__Env3d__RoofVents__Config.json`
- `02__Src__AppModules/06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__RoofVents__HostAdapter__.mjs`
- `02__Src__AppModules/27__System__ProjectedEdges2d/VghLantern__ProjectedEdges__LineworkStore__.mjs`
- `02__Src__AppModules/80__System__SketchUpExport/VghLantern__SketchUpExport__Encoders__GlazeBars__.js`
- `02__Src__AppModules/80__System__SketchUpExport/VghLantern__SketchUpExport__Encoders__RidgeAndHips__.js`
- `60__Dev__WebBuildUtils/VghLantern__DevCheck__SketchUpExport__RidgeAndHips__.cjs`
- `60__Dev__WebBuildUtils/VghLantern__DevCheck__VentDocuments__Matrix__.cjs`
- `VghLantern__Pwa__ServiceWorker__.js`, `VghLantern__DEVLOG__.md`
- Shared Detail Library (`Vale__ValeVision__DetailLibrary`): `44_2006__RoofVentProfile__Kerb__CillWeatherBar25x63Ali__ProfileData__.json`, `Na__DetailLibrary__RoofVentBuilder__.js`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.26 - 11-Dec-2026
### FIX | ValeVision covers the whole site again, so Install App says so instead of sending people to ValeVision

Adam, 11-Dec-2026, on ValeVision 3D opened from the ValeVision app, now under the browser's grey address bar: "i want
this bar gone", "undo specifically whatever the hell you did to valeVision3D". ValeVision Gallery 1.7.6 puts the
ValeVision app's scope back to the whole site (1.7.4 had narrowed it to `/project-gallery/` for this app's sake).

---

#### WHAT CHANGED

- **The cost, said plainly:** on a computer with ValeVision installed, Chrome and Edge again offer "Open ValeVision
  app" here and will not install Lantern Designer as an app of its own (Chromium's install check: no install while
  the start page is in scope of an installed app). Both cannot hold while every Vale app shares one address.
- **`VghLantern__AppCore__InstalledApp__.js` 0.0.3, Install App:** while ValeVision is listed as covering this page,
  it first reads ValeVision's live manifest (no cache). When its scope covers this page, opening ValeVision would
  change nothing, so one info toast says the browser will not install Lantern Designer as a separate app and that it
  works as normal in the browser; a new result, `covered`, and the menu adds no toast. When the manifest cannot be
  read, the same is said. The v0.10.25 errand (open ValeVision, watch, reload) is kept for an installed copy whose
  scope is wider than the live one.
- **Config** `VghLantern__InstalledApp__Config`: `CoveringAppManifestUrl`, `CoveredMessage`, `CoveredToastMs` (12000).
- **Service worker:** version token `2026-12-11-3` only.

#### CHECKED

- `node --check` on the module; config JSON parses (24 keys in the block, AppVersion 0.10.26); style scan clean; line
  endings unchanged in every file.
- Stand-in browser bench (the real module and the real account menu): **57 of 57**, the 44 of v0.10.25 plus 13 new:
  whole-site ValeVision gives `covered` with one 12 s info toast and no dialog, tab, card or watch; the manifest is
  read from ValeVision's address with `cache: 'no-store'`; a live scope of this app's own folder also covers it;
  offline, an HTTP error or no fetch give `covered`; a manifest without a scope covers only its start folder; a live
  scope narrower than the installed copy still gives the update errand; Lantern Designer installed beside a
  whole-site ValeVision gives `installed` without reading the manifest; nothing covering gives the card; the menu
  adds no toast to `covered`.
- Not checked: a real installed ValeVision (Chrome and Edge cannot install an app under automation).

#### FILES

- `02__Src__AppModules/01__AppCore/VghLantern__AppCore__InstalledApp__.js`
- `02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json`
- `VghLantern__Pwa__ServiceWorker__.js`
- `VghLantern__README__.md`, `VghLantern__DEVLOG__.md`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.25 - 11-Dec-2026
### FEATURE | Install App spots an out-of-date ValeVision, opens it to bring it up to date, then offers a reload

Adam, 11-Dec-2026, on Edge's "Open ValeVision app" flyout over the live v0.10.24 page: "Your updates did not work".
The server was right: his computer's installed ValeVision still held its old scope, the whole site, and keeps it until
one of ValeVision's own pages loads there and stays a few seconds. Asked whether Install App should spot this for
staff and open ValeVision to bring it up to date: "Yes, build it".

---

#### WHAT CHANGED

- **Manifest:** `related_applications` names ValeVision as well, with its id `https://app.valegardenhouses.com/`.
  Chrome and Edge list an installed app on a page only while that app's installed scope covers the page (Chromium's
  `QueryInstalledWebAppsByManifestId`: installed, then `IsUrlInAppScope` against the stored scope). So an out-of-date
  ValeVision is listed here, and stops being listed once the browser has brought it up to date.
- **`VghLantern__AppCore__InstalledApp__.js` 0.0.2, Install App:**
  - while an out-of-date ValeVision covers the page, "Update ValeVision First" asks to open ValeVision in a new tab
    (Open ValeVision, or Not Now). An info toast then says to leave it open for ten seconds, and the page checks
    every 2 s;
  - once ValeVision is no longer listed, "ValeVision Is Up to Date" offers Reload Now or Later. The browser decides
    at load whether a page can be installed, so only a reload lets it offer Lantern Designer's own install. If
    another dialog is open at that moment, a 12 s toast says it instead, never replacing that question;
  - still listed after 3 minutes: a warning toast to open ValeVision again;
  - ValeVision brought up to date after this page loaded (listed at load, not now): the reload question at once;
  - ValeVision is matched by its manifest id, never its url, which is the manifest an older copy was installed from;
  - two new results, `update-first` and `reload-first`: the dialog speaks, so the menu (unchanged) shows no toast.
- **Words and timings** in `VghLantern__InstalledApp__Config`: 16 new keys (ValeVision's id and page, the two
  questions, four toasts, check every 2000 ms, give up after 180000 ms, the toast 12000 ms). The timings are first
  settings, to adjust once staff have used it.
- **`VghLantern__AppCore__ConfirmModal__.js`:** `IsOpen()`, whether the shared dialog is on screen, whoever opened it.
- **Shared install card 1.4.2 (`AppAssets__CommonApplicationAssets`, every app):** a new opt-in setting,
  `data-app-manifest`, set on this app's script tag. Without it, ValeVision's new entry would have made the card offer
  "Open in the ValeVision app" on this page (handing the page to ValeVision's window) and count Lantern Designer as
  installed. With it, only this app's own entry counts as installed, no card comes while another app covers the page,
  and the page offers to open itself only in its own app. Every app without the setting is unchanged.
- **Service worker `2026-12-11-2`:** version token only.

---

#### CHECKED

- Every changed script passes `node --check`; every changed JSON file and manifest parses; no arrow functions,
  template literals, dashes or non-ASCII in the changed Lantern files.
- The test bench (the real module and menu in a stand-in browser): 44 of 44 pass. New: the question and its words;
  nothing opens before Open ValeVision; ValeVision's page in a new tab; the 2 s watch; the warning after 3 minutes;
  the reload question once up to date; Reload Now reloads; another open dialog kept, a toast instead; asking twice
  keeps one watch; up to date since load asks to reload at once; no dialog module falls back to the card; the menu
  shows no toast for either; no config words missing.
- A new bench runs the real shared install card in a stand-in Edge on Windows: 9 of 9 pass, ValeVision 3D's three
  cases unchanged. Against the committed card 1.4.1 it fails exactly the two Lantern cases: the bug the setting
  prevents.
- My own testing server on port 8039: smoke CLEAN (634 requests, 0 failures, all 4 account levels 200, nothing
  missing from the deploy map).
- The real page, once, in headless Edge 158: version 0.10.25, worker cache `vghlantern-shell-2026-12-11-2`, the new
  results and `IsOpen()` present, the card's `data-app-manifest` set, the manifest parsed with both related ids and
  no manifest or installability errors. Console: only the signed-out 401 and the testing server's missing deploy
  stamp.
- **Not checked:** the flow with a real installed, out-of-date ValeVision. Chrome and Edge 158 still have no DevTools
  install command (tried again on the page and the browser session), so it rests on Chromium's source, and on a
  test on a computer whose installed ValeVision has not been opened since 11-Dec-2026.

---

#### FILES

- `VghLantern__Pwa__Manifest__.webmanifest`, `VghLantern__Pwa__ServiceWorker__.js`, `index.html` (the card's
  `data-app-manifest`), `VghLantern__README__.md`
- `02__Src__AppModules\01__AppCore\` : `VghLantern__AppCore__InstalledApp__.js` (0.0.2),
  `VghLantern__AppCore__ConfirmModal__.js` (`IsOpen`)
- `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (AppVersion 0.10.25, 16 keys)
- Outside this app: `AppAssets__CommonApplicationAssets\Shared__AppInstall\ValeShared__AppInstall__.js` (1.4.2)


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.24 - 11-Dec-2026
### FEATURE | Its own installed app: no more "Open in ValeVision", Install App in the menu, launches into the open window

Adam, 11-Dec-2026: "Make the lantern designer install as its own proper PWA App, it keeps trying to open the main vale
app which is incorrect. Its its own seperate app from ValeVision 3D etc so needs to be instalable as its own PWA appm
and have full Pwa app suport." He then chose to shrink ValeVision's app to its own pages, and to keep the V icon for
now. Numbered after the v0.10.23 entry below, written the same day in another session.

---

#### WHAT CHANGED

- **Root cause (outside this app):** the installed ValeVision app (ValeVision Gallery's manifest) had `scope` `/`, the
  whole site, with `handle_links` `preferred`. Chrome and Edge never offer to install an app whose start page lies
  inside an installed app's scope (Chromium's `CheckNewWebAppConflictsWithExistingInstallation`, then the banner's
  "already installed"), on computers and on Android alike, and offer "Open in ValeVision" instead. Anyone with
  ValeVision installed could never install Lantern Designer. Lantern Designer's own manifest was already an app of its
  own (`id` `/lantern-designer/`).
- **The fix, Adam's decision:** ValeVision's `scope` is now `/project-gallery/` (ValeVision Gallery 1.7.4). Lantern
  Designer, and every other Vale app under its own route, can now be installed as an app of its own.
- **Manifest (`VghLantern__Pwa__Manifest__.webmanifest`):**
  - `start_url` and `scope` written in full as `/lantern-designer/` (they were `./`, the same place);
  - `related_applications` names this manifest with its `id`: Chrome and Edge on a computer answer
    `getInstalledRelatedApps` only for entries that carry the id, so the install card and Install App can now tell
    that the app is already installed;
  - `launch_handler` `focus-existing` (was `navigate-existing`, which reloaded the open window on every launch);
  - `display_override` removed: its first choice, `window-controls-overlay`, had no title bar support in the header.
- **New module `01__AppCore/VghLantern__AppCore__InstalledApp__.js` 0.0.1:**
  - launches: a plain launch only focuses the open window; a launch that carries a link (a query or a hash, such as a
    terms QR link) is followed, and while a design is open it asks first ("Open the Link?", words in
    `VghLantern__InstalledApp__Config` in the main config);
  - `IsAppWindow()` and `OfferInstall()` for the menu.
- **Install App in the avatar menu** (after Home Screen, in a browser tab only): the shared install card for this
  browser, the illustrated guide in a new tab where the browser cannot install apps (Firefox on a PC), or a toast when
  the app is already installed. `VghLantern__UserLogin__AccountMenu__.js` 2.0.1, words in `Na__UserLogin__Config.json`.
- **Service worker (`2026-12-11-1`):** reads only its own cache when offline (it read every Vale app's caches through
  `caches.match`), keeps the app page, the manifest and both icons from install, and opens the kept app page for an
  offline launch or a link with a query.
- The shared `Shared__AppInstall` script 1.4.1: notes only, no change in behaviour.

---

#### CHECKED

- Every changed script passes `node --check`; every changed JSON file and manifest parses.
- A test bench running the real module and menu in a stand-in browser: 24 of 24 pass (a plain launch only focuses; the
  launch that opened the window is ignored, even after the address is rewritten; a link with no design open is
  followed; with a design open it asks first; other sites are ignored; every Install App path; the menu in a tab and in
  the app window; both toasts; no config words missing).
- My own testing server on port 8039: smoke CLEAN (634 requests, 0 failures, all 4 account levels 200, nothing missing
  from the deploy map).
- The real page, once, in headless Edge 158: the module and `launchQueue` present, Install App after Home Screen, the
  worker scoped to `/lantern-designer/` with only `vghlantern-shell-2026-12-11-1`. Edge parses the manifest (id, start
  and scope `/lantern-designer/`) with no manifest or installability errors, and ValeVision's with scope
  `/project-gallery/`. Console: only the signed-out 401 and the testing server's missing deploy stamp.
- **Not checked:** the before and after with ValeVision installed. Chrome and Edge 158 do not expose their test
  install command (the DevTools PWA domain) in these builds, so an installed ValeVision could not be set up headless.
  The refusal is proven from Chromium's source; to be confirmed on the live site after the push.

---

#### FILES

- `VghLantern__Pwa__Manifest__.webmanifest`, `VghLantern__Pwa__ServiceWorker__.js`, `index.html` (the new module's tag),
  `VghLantern__README__.md`
- `02__Src__AppModules\01__AppCore\VghLantern__AppCore__InstalledApp__.js` (new)
- `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (AppVersion 0.10.24,
  `VghLantern__InstalledApp__Config`)
- `02__Src__AppModules\08__System__UserLogin\` : `VghLantern__UserLogin__AccountMenu__.js`, `Na__UserLogin__Config.json`
- Outside this app: `Vale__ValeVisionGallery\ValeVisionGallery__Pwa__Manifest__.webmanifest` (scope, Gallery 1.7.4)
  and `AppAssets__CommonApplicationAssets\Shared__AppInstall\ValeShared__AppInstall__.js` (notes, 1.4.1)


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.23 - 11-Dec-2026
### FIX | Roof vent bay arrangement and glaze bar set-out sync; spire finial ridge seating

Adam, 11-Dec-2026: "when in that sitation prefer 2 bays width but allow for cycle so user can pick which arrangement
but auto try and add the best type for the glazebar spacing to avoid these awkward small triples, triples should always
aim to not create dis-spaced glazebars (out of sync) but iof required can be overidden asnd toggled on" and "The spire
finial does not sit on the ridge cap,m so move it up to suit."

---

#### WHAT CHANGED

- **Root cause of the out-of-sync bars and non-responsive bay pills:** `Mode01` (Bar Central) and `Mode02` (Panel
  Central) have opposite ridge-centre parity. On any odd ridge pane count (`P = 3`, such as 4300 x 3070 at 410 mm,
  4210 x 3070 at 380 mm, or the 3000 x 2000 seed), `Mode01` cannot centre 2 bays, so it forced a 3-bay vent touching
  both ridge end blocks and pulled both outer glaze bars inward by 64.8 mm; pressing between 2 Bays and 3 Bays stayed
  in `Mode01` and forced 3 Bays every time. In `Mode02` on the exact same pitch, a 2-bay vent centres cleanly strictly
  inside the ridge blocks with zero bars moved.
- **Pure arrangement planner (`VghLantern__RoofVentPlacement__ChooseArrangement`):** added to
  `VghLantern__Geometry__RoofVentPlacement__.js`, alongside `DisSpacedBars` and `EdgeBarShiftCount` on the `Solve`
  result. When falling back on a fixed set-out mode, `ChooseSingle` and `ChooseTwo` now prefer in-sync windows over
  dis-spaced ones while always honouring an explicit requested bay count. Across both set-out modes, `ChooseArrangement`
  prefers even-spaced 2 Bays when adding a vent, switches `SetOutMode` when cycling 1, 2 or 3 Bays or changing Vents Per
  Side so every valid bay count works, and keeps active vents aligned during size or target spacing edits without
  overriding explicit manual `Bar Set Out` clicks in Glaze Bars.
- **Ventilation controls and hints:** `ventBays` now shows the effective bay count (`DisplayValue`), greys out only bay
  counts impossible in both modes (`DisabledValuesWhen`), accepts re-clicks on an already stored value
  (`AllowSameValueWrite`) so older saved `Mode01` designs with forced bays snap cleanly to `Mode02` when 2 Bays is
  pressed, and shows a config-driven note (`DisSpacedWithCleanAltTemplate` / `DisSpacedOnlyTemplate` in
  `Na__LanternEditor__Config.json`) whenever an active vent adjusts outer glaze bars at the ridge blocks.
  `VghLantern__Env2d__DimensionEditor__.js` and `ControlPanel__RefreshValuesInPlace` stay in sync with resize updates.
- **Spire finial (`50_2001__Finial__Spire__.json`):** removed the obsolete -30 mm to +30 mm cylindrical mounting spigot
  (25 faces in 3D, 3 lines in each 2D elevation), closed the base disc (`F1753`) into a watertight manifold solid, and
  raised the 3D mesh and Front/Right 2D elevations by 70 mm so the base seats flat at local Z 100 mm on top of the ridge
  end caps (`47_1011` and `47_1012`), matching the ball finial (`50_1001`). Regenerated
  `VghLantern__ComponentDataIndex__.json` and bumped `MODEL_BUILD_TOKEN` in `VghLantern__ProjectedEdges__LineworkStore__.mjs`
  to `2026-12-11-spire-finial-seating-v12`.

---

#### CHECKED

- All 14 `VghLantern__DevCheck__*.cjs` scripts pass (0 failures), including new `ChooseArrangement`, bay cycling,
  override hint, resize sync and legacy-save checks in `VghLantern__DevCheck__RoofVentPlacement__.cjs` and 3D + 2D
  seating assertions for `50_2001` in `VghLantern__DevCheck__RidgeEndCapAndFinial__.cjs`.
- Local testing server smoke crawl on port 8039: CLEAN (633 requests, 0 load failures, all 4 account levels 200).
- Live headless browser verification on 4300 x 3070 at 410 mm: adding Manual Winder lands on `Mode02` + 2 Bays with
  uniform 410 mm glaze bars; clicking 3 Bays toggles `Mode01` + 3 Bays with the 2 Bays even-spacing note; clicking 2 Bays
  and 1 Bay cycles cleanly; switching to ETR promotes to `Mode02` + 2 Bays and disables 1 Bay; close-up 3D and 2D
  confirm the spire finial base sits flush on the ridge end cap at Z 100 mm.

---

#### FILES

- `02__Src__AppModules\04__MathUtils__LanternGeometry\VghLantern__Geometry__RoofVentPlacement__.js`
- `02__Src__AppModules\05__Env2d__SvgRenderPipeline\VghLantern__Env2d__DimensionEditor__.js`
- `02__Src__AppModules\20__System__LanternAssembly__EditorMode\` : `Na__LanternEditor__Config.json`,
  `VghLantern__LanternEditor__ControlDescriptors__.js`, `VghLantern__LanternEditor__ControlPanel__.js`,
  `VghLantern__LanternEditor__Section__Ventilation__.js`
- `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__LineworkStore__.mjs`
- `05__Data__LanternComponentLibrary\` : `50_1000__Roof__Finials\50_2001__Finial__Spire__.json`,
  `VghLantern__ComponentDataIndex__.json` (regenerated)
- `60__Dev__WebBuildUtils\` : `VghLantern__DevCheck__RoofVentPlacement__.cjs`,
  `VghLantern__DevCheck__RidgeEndCapAndFinial__.cjs`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.20 - 08-Dec-2026
### FEATURE | SketchUp export: roof vents from the Detail Library, one group per vent, and the Importer 1.7.1

Adam, 08-Dec-2026: "we need to implement it into the roof lantern configurator ... When switched on by default 2x
ETR Vents should be loaded (this is the Vale Standard) ... There should also be a option last in the section to have
vents just one side of the lantern ... ensure ytou pull from the SSOT and do not duplicate code".

---

#### WHAT CHANGED

- **Roof vents come over at export time, nothing copied:** new
  `80__System__SketchUpExport\VghLantern__SketchUpExport__Encoders__RoofVents__.js` fetches each vent from the Detail
  Library (`44_3001`, every part inline, the chosen opener's parts without the left-out ones, built at the lantern's
  own pitch) through the shared runtime's own Loader and Resolve modules, imported by the names in the export's own
  config (`LoaderModuleFile`, `ResolveModuleFile`), and writes a new `08__RoofVents` assembly: one flat group per
  vent (`RoofVent__Front__1`, `RoofVent__Back__1`), every part placed exactly by the placement's matrix, seals
  included, with the vent's settings on the group (`GroupAttributes`).
- **Only the vent's own parts:** the three exclusion lists come from the 3D config (`ExcludeRefPrefixes`,
  `ExcludeValeIds`, `ExcludeNodeUids`), so the Detail Library's copy of the lantern around the vent, its pitch copies
  included, never reaches SketchUp; the assembly records what was left out (`ExcludedRefPrefixes`, `ExcludedValeIds`,
  `ExcludedNodeUids`).
- **Paint and tags:** real faces painted in the lantern's own frame and joinery finishes (the same SketchUp material
  names as the bars beside them); glass, lead and mill aluminium on the lantern's own rows; hardware keeps its DataLib
  material. The Detail Library's glass, metals and seals sit on the faces too (`MaterialKey`), so the GLB Builder
  carries them. Six new tags, `VGH__27__RoofVent__Kerb` to `VGH__32__RoofVent__Ironmongery`, picked from the Detail
  Library's own data, never a list of codes; they live in the export config and the importer's own config only.
- **Per-bar trims:** a bar a vent stops carries its trim part from `ResolveTrimPartForAsset`, with `VentId` and
  `TrimProfileId` attributes; every other bar as before.
- **Notices, never a failed export:** no rules, a blocked solve, the Detail Library out of reach, a pyramid, or a
  lantern with no room for a vent each leave the assembly empty and say why in the export's warnings.
- **Payload schema 1.3.1,** additions only (`GroupKey`, `GroupName`, `GroupAttributes` on instances, `MaterialKey` on
  faces). A lantern without a vent exports exactly as before.
- **The Vale Lantern Importer 1.7.1** (Plugins): faces turned to the payload's winding, per-face materials painted on
  both sides, SSOT materials found by SketchUpName too, unknown edge colours looked up in the DataLib edge palette,
  `GroupAttributes` stamped on each group. Its own DEVLOG has the entry.
- **The PC-only Lantern Designer MCP** exports roof vents too: the runner loads the vent scripts in page order, reads
  the rules and the geometry from the Detail Library on disk (`UseRecord`, the Detail Library's own on-disk bundle
  reader, nothing copied); the payload wording moves to v1.3.1.

---

#### CHECKED

- Re-run by the MANAGER: `VghLantern__DevCheck__SketchUpExport__RoofVents__.cjs` 70 of 70 at 20:14, every check
  on the bundle the API serves and on the app's own import path with no host put in; the EavesExtension,
  MaterialSsot, RidgeAndHips, SettingOut and Winding export checks pass; `node --check` and `py_compile` clean.
- In the app itself, the VALIDATOR's first signed-in run exported no vents while every check passed: the checks and
  the MCP runner put in their own Detail Library host, so none ran the app's own import, which asked for a module
  name the 3D config does not hold. Fixed, the names now in the export's own config and read through
  `RequireString`: the app exports 163 parts for ETR and 126 for Manual at 12, 22.5 and 40 degrees, and asks for
  nothing named undefined. The VALIDATOR's own run of the app's export, with no host, gave the same at 20:12 (a
  pyramid: no vent parts and its notice).
- At 12, 22.5 and 40 degrees: the payload carries the pitch, every part is its pitched leaf set by its vent's matrix
  (worst origin 0.0005 mm), the kerb keeps its height over the bars under it to 0.0009 mm, and 51 left-out nodes,
  0 exported, at each pitch (unexcluded, the record holds 26 left-out pitch copies at 12 and at 40). From 22.5 to 30
  degrees 67 parts turn exactly 7.5 degrees about the ridge line: the pitch is applied once. The export on the bundle
  the API serves equals the export on the full bundle, both openers, at the three pitches.
- No vent, no change: five lanterns without a vent export the same payload as HEAD apart from `Meta`.
- The importer: 16 of 16 Ruby files compile, `su_lint` 0 errors and 0 warnings; not yet run inside SketchUp itself.
  The MCP runner gives the app's own vents for the same lantern: 163 parts for ETR and 126 for Manual on 4000 x 2500
  (two bays), 191 and 154 on 3000 x 2000, where placement centres a three-bay vent (its reason "Centring"); a
  warning on a pyramid, and a no-vent payload identical to HEAD's.

---

#### FILES

- `02__Src__AppModules\80__System__SketchUpExport\` : `VghLantern__SketchUpExport__Encoders__RoofVents__.js` (new),
  `VghLantern__SketchUpExport__PayloadBuilder__.js`, `VghLantern__SketchUpExport__PartFactory__.js`,
  `VghLantern__SketchUpExport__Encoders__GlazeBars__.js`, `Na__SketchUpExport__Config.json`
- `96__Dev__McpServer__Python\` : `Na__LanternDesignerMcp__NodeRunner__Engine__.cjs`, `Na__LanternDesignerMcp__Server__Main__.py`,
  `Na__LanternDesignerMcp__Tools__GeometryAndExport__.py`, `README__LanternDesignerMcp__.md`
- `60__Dev__WebBuildUtils\VghLantern__DevCheck__SketchUpExport__RoofVents__.cjs` (new)
- `index.html` (one script tag)
- Plugins: `Na__ValeTools__LanternImporter__Modules__` (Config, DataLibBridge, MeshBuilder, ModelComposer, DEVLOG)


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.19 - 08-Dec-2026
### FEATURE | The drawings show the roof vents, shut and simplified, from the Detail Library build

Adam, 08-Dec-2026: "we need to implement it into the roof lantern configurator ... When switched on by default 2x
ETR Vents should be loaded (this is the Vale Standard) ... There should also be a option last in the section to have
vents just one side of the lantern ... ensure ytou pull from the SSOT and do not duplicate code".

---

#### WHAT CHANGED

- **The drawings are the 3D model projected, so a lantern with an ETR Vent or a Manual Winder now draws its vents:**
  the kerb, the sash and the opener, shut, from the same Detail Library build the 3D View shows. They are staged last,
  after the GLB components, through the 3D View's own builder as a Drawing build (`Purpose : 'Drawing'`): fresh, shut,
  never rigged, never pickable.
- **Simplified:** the seals and foam strips are left out (`DrawingExcludeValeIds` in the 3D config), with everything
  the 3D View leaves out of every build (the Detail Library's host lead and its copy of the lantern), so the Lantern's
  own ridge and hip lead stand. The drawings keep no second list.
- **The vent glass hides nothing,** as the Lantern's own glass does, so the lines behind it still draw.
- **The vents' own edges:** every vent mesh keeps the Detail Library's authored SketchUp edges (soft, smooth, hidden,
  displayed), drawn by the same rule as the Lantern's own components: hidden never, soft or not displayed only as a
  silhouette, the rest always. A mesh without them falls back to the 50 degree angle rule. The Detail Library's fat
  edge lines never reach the projector.
- **No drawing without its vents:** a vent the design asks for that cannot be built (the rules, the runtime or the
  bundle not reached, no access, a failed build) fails the render with the reason. Nothing is drawn, cached or stored
  for the lantern without them, and an explicit render reports the failure.
- **Every stored drawing renders again once:** `MODEL_BUILD_TOKEN` is `2026-12-08-roof-vents-v9`, because a lantern
  saved since v0.10.14 with an opener chosen keeps its stage key but now gains vents.
- **Config:** `Model.IncludeRoofVents` (true) in `Na__ProjectedEdges__Config.json`; false stages no vents, while the
  shortened panes and stopped bars still draw.

---

#### CHECKED

- Re-run by the MANAGER: `node --check` on the three changed modules, the config parses, the token and the switch as
  above; the WORKER's headless Edge proof read through (90 of 90, no console errors).
- Headless Edge on the WORKER's own testing server, the sandbox Kitchen (6000 x 3000), saves refused: no vent, a
  pyramid and an opener of none draw exactly as before (the segment digests the same). ETR both sides 2 bays, Manual
  Front only at 40 degrees, 2 per side, Left and Right, 3 bays with stopped bars, into the eaves and the per-bar trims
  each draw, with new or lost segments only at the vents. No seal or foam on the stage; the sash shut, mesh for mesh
  the 3D View's; 32,056 authored edges on the 2 bay Kitchen; the stored block round-trips bit for bit; a Detail
  Library out of reach gives no drawing, nothing cached or stored, and the reason.
- Pitches 12 (ETR and Manual), 22.5 and 40, on the Detail Library builder of 19:23:52 (the hinge-bay lead on the
  bundle the Lantern asks for): every vent built and drawn, shut and simplified, and no ink added or lost away from the
  vents (both drawings rasterised at 0.5 mm, every view). Away from the vents only line splits and coincident copies
  differ, where a vent shortens the panes beside it.
- Timing, an explicit render of the Kitchen, the median of three, against the same lantern without its vents: plus
  15.3 percent at 22.5 degrees (3,955 to 4,559 ms) and plus 33.5 percent at 40 (3,871 to 5,166 ms), where the vents add
  14 to 36 percent more segments.

---

#### FILES

- `02__Src__AppModules\27__System__ProjectedEdges2d\` : `VghLantern__ProjectedEdges__ModelStage__.mjs`,
  `VghLantern__ProjectedEdges__Pipeline__.mjs`, `VghLantern__ProjectedEdges__LineworkStore__.mjs`,
  `Na__ProjectedEdges__Config.json`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.18 - 08-Dec-2026
### FEATURE | Takeoff and schedules: each roof vent on its own line, the sensors from the Detail Library, and PDF tables that wrap

Adam, 08-Dec-2026: "we need to implement it into the roof lantern configurator ... When switched on by default 2x
ETR Vents should be loaded (this is the Vale Standard) ... There should also be a option last in the section to have
vents just one side of the lantern ... ensure ytou pull from the SSOT and do not duplicate code".

---

#### WHAT CHANGED

- **Each roof vent on its own line,** named by its opener, bays and width ("ETR Vent, 2 Bays, 900 mm, with Sash
  Glazing"; ", Into Eaves" where it runs into the eaves), with the Detail Library code (`44_3001`) in the code column
  and the version stamp kept with the line (`DetailLibraryValeId`, `DetailLibraryStatus`,
  `DetailLibraryContentSha256`). A vent on a detail not yet Approved says so (", Detail Library Under Review"); two
  versions never merge in the project roll-up. The vent's own sash glass is listed with the vent, not as a roof glazing
  unit.
- **The sensors:** an ETR lantern lists one rain sensor (`30_2002`) and one thermostat (`30_2003`), however many vents,
  with codes and names read from the Detail Library record (`Rules.SensorAndControl`); none on a Manual lantern.
- **Bars and trims:** bars stopped by a vent are cut to their new lengths; bars a vent gives its own trim are listed
  under that trim (`glazeBar__trim__45_2032`), read from the loaded index's trim options so every build lists them the
  same way.
- **Glazing schedule:** the panes a vent shortens are shown; the Lantern Schedule gains a Roof Vents column.
- **Specification PDF tables wrap:** long values now wrap inside their cells instead of running into the next column,
  and a row that no longer fits moves whole to the next page (`VghLantern__SpecPainter__WriteTable`). This also wraps
  18 existing values on every hipped lantern that used to run past their cells: the VALIDATOR's FAIL on that, which
  only Adam can waive, is with Adam.

---

#### CHECKED

- Re-run by the MANAGER: `VghLantern__DevCheck__VentTakeoff__.cjs` ALL CHECKS PASSED, no PENDING;
  `VghLantern__DevCheck__SpecPdfTables__.cjs` ALL CHECKS PASSED (the longest printed name, 90 characters, takes 4 lines
  inside its cell; pages from 90 to 297 mm, no wrapped row split, every cell inside its column);
  `DevCheck__GlazingSchedule` All passed; `node --check` clean. Smoke CLEAN.

---

#### FILES

- `02__Src__AppModules\04__MathUtils__LanternGeometry\VghLantern__Geometry__QuantityTakeoff__.js`
- `02__Src__AppModules\40__System__DocumentPreviewMode\VghLantern__DocPreview__SpecificationPdfPainter__.js`
  (`WriteTable` only)
- `02__Src__AppModules\35__System__SpecificationMode\` : `VghLantern__Specification__GlazingSchedule__.js`,
  `VghLantern__Specification__DocumentModel__.js`, `Na__Specification__Config.json`
- `60__Dev__WebBuildUtils\` : `VghLantern__DevCheck__VentTakeoff__.cjs`, `VghLantern__DevCheck__SpecPdfTables__.cjs` (new)


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.17 - 08-Dec-2026
### FEATURE | Roof vents in the 3D View: built from the Detail Library, click to open, Open All Vents

Adam, 08-Dec-2026: "Add the same interactrion system used so it can be clicked to open and you see the animations
of the different mechanisms, but ensure ytou pull from the SSOT and do not duplicate code".

---

#### WHAT CHANGED

- **Each vent is built from the Detail Library through its shared runtime,** loaded from `/detail-library/` with
  nothing copied: one build per vent, set on its slope from the bar set's own placement (the solve the bars were cut
  for, never a second solve), proved on the Front and Back slopes at 12, 22.5 and 40 degrees. A Back vent is turned,
  never mirrored (the ETR trunnions are not symmetric).
- **Click a vent to open or shut it,** with the Detail Library's own hover prompt and mechanism (ETR chain actuator or
  Manual brass screwjack, 0 to 17.5 degrees); **Open All Vents** in the 3D View Tools opens and shuts them all. The view
  animates only while a vent moves, with one frame pending at most.
- **Captures always show the vents shut;** vents appear in the cross section and follow Full Lantern, No Glazing,
  Structure Only and Aluminium Structure. A vent's glazed unit (glass and gasket in one mesh) reads as Glazing.
- **Coloured by finish slot:** the frame in the cap finish, the internal trims in the joinery paint, glass and lead as
  the Lantern's own.
- **Only the vent's own parts come across:** the Detail Library vent carries a copy of the lantern around it so it reads
  on its own there; the Lantern keeps its own ridge, glaze bars, glazing and ridge and hip lead, so that whole copy is
  left out: every `45_` and `47_` node, the ids that live only in the copy (`44_1004`, the host ridge lead `44_2021`,
  `44_2022` and `44_2023`, the bar tenons `44_2024`, the glass seals `44_2017`, the lead `44_1006`), and the copy's
  own group by its node uid (`GRP-01-HOSTLANTERNCONTEXT`, which takes the host foams too). They sat on, or cut up to
  33 mm into, the Lantern's own lead, bars and glass. The wall thermostat `30_2003` is a takeoff item only. One home,
  the runtime exclusions in `Na__Env3d__RoofVents__Config.json`, serves the 3D View, the drawings and the SketchUp
  export; a renamed group shows in the build summary's errors rather than coming back.
- **Glaze bars stopped by a vent carry their own trim profile** (per-bar trims in the glaze bar composite).
- **A Drawing build** (shut, not pickable, seals and foam strips left out) feeds the 2D drawings, and keeps each vent
  part's own SketchUp edges for the linework.

---

#### CHECKED

- Re-run by the MANAGER: the three Node proofs (per-bar trims 16 of 16; placement on the real solve 85 of 85, ETR and
  Manual at 12, 22.5 and 40 degrees, Front and Back, determinant +1, the glaze bar index loaded first as the app
  loads it; the ticker 5 of 5, one pending frame where the first build reached 131072 ticks in frame 18 and crashed
  the page); `node --check` on every changed file; line endings as git holds them.
- Headless Edge on the WORKER's own testing server, at 12, 22.5 and 40 degrees: hover prompt, real clicks open and shut
  one vent, Open All and Shut All, captures shut, the Lateral and Longitudinal Sections, every view mode, the Drawing
  build (117 meshes, all with their SketchUp edges, the seal and foam ids dropped, none pickable, the same placement
  as the 3D View), no page errors. Counts by group: no host mesh; the kerb 43 and the sash 39 and 38 meshes kept,
  Front and Back. The kerb sits on the Lantern's bars as on the detail's own host bars, to 0.02 mm, at every pitch.
- Every vent part against every Lantern part, shut and all open, Front and Back, at the three pitches (the clash gate,
  DATUM D27): the host copy's clashes are gone. Open for Adam: where a vent runs from ridge end to ridge end its frame
  sits inside the octagonal ridge blocks and its upstands pass through the apex lead (the stop at the block's face is
  built, behind `Placement__RidgeEndStopsAtRidgeBlock`, off); the vent's hinges pass right through the Lantern's ridge
  lead, which has no hinge bays; the shut sash sits 0.71 mm into the Lantern's glass (0.50 of it the two apps' glass
  build-ups); and away from 22.5 degrees the vent's head meets the Lantern's own ridge along its whole length (at
  12 the head ply and upstands pass right through the 2 mm ridge lead; at 40 the head ply and head apron sit about
  2 mm into the ridge blocking). The cause is the Lantern's ridge, which keeps its seat and lead over the glass only
  at 22.5: with no vent, at 12 its lead lies inside the glass and at 40 its blocking sits 3.37 mm into the glass. A
  slide cannot cure it; the ridge fix is a task of its own.
- The VALIDATOR, by real clicks in headless Edge on its own testing server, on every 3D release: ETR Front and
  Back at 12, 22.5 and 40 degrees and Manual Left and Right at 35; the hover chip, click to open and shut, Open All and
  Shut All, captures shut, the cross section, the Drawing build with no left-out id, and no page errors. Once the vents
  settle the page asks for no more frames than a lantern without vents. Its collision FAIL on the clashes above is
  with Adam.

---

#### FILES

- `02__Src__AppModules\06__Env3d__ThreeRenderPipeline\` : `VghLantern__Env3d__MeshBuilder__RoofVents__.mjs`,
  `VghLantern__Env3d__RoofVents__HostAdapter__.mjs` and `Na__Env3d__RoofVents__Config.json` (new);
  `VghLantern__Env3d__MeshBuilder__GlazeBarComposite__.mjs` (per-bar trims), `VghLantern__Env3d__SceneManager__.mjs`,
  `VghLantern__Env3d__RenderPipeline__.mjs`, `VghLantern__Env3d__PickIndex__.mjs`,
  `VghLantern__Env3d__ElementFilter__.mjs`, `VghLantern__Env3d__HoverInspector__.mjs`
- `02__Src__AppModules\25__System__Viewport3dMode\` : `VghLantern__Viewport3d__Controls__.js`,
  `VghLantern__Viewport3d__Layout__.js`, `VghLantern__Viewport3d__Styles__Main__.css`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.16 - 08-Dec-2026
### FEATURE | Ventilation: Vents Per Side and Vent Sides, the standard set, a blocking notice, forced bays and the pyramid

Adam, 08-Dec-2026: "we need to implement it into the roof lantern configurator ... When switched on by default 2x
ETR Vents should be loaded (this is the Vale Standard) ... There should also be a option last in the section to have
vents just one side of the lantern ... ensure ytou pull from the SSOT and do not duplicate code". On a change the vent
cannot take: "Yes Block and show a clear modal."

---

#### WHAT CHANGED

- **Two new pills, Vent Sides last:** **Vents Per Side** (1 Per Side | 2 Per Side,
  `Lantern__Ventilation__Config__VentsPerSide`, 1 by default) and **Vent Sides** (Both Sides, or the two long slopes the
  lantern has: Front Only and Back Only, or Left Only and Right Only on a deep lantern;
  `Lantern__Ventilation__Config__VentSides`: both, front, back, left or right). A side the shape no longer has shows, and
  is stored at the next Ventilation change, as its partner, the same remap the placement solve makes.
- **The Vale standard set:** picking ETR Vent or Manual Winder from No Vent gives 2 bays, 1 per side, Both Sides (two
  ETR vents), read from the config's `StandardSet`. Moving between the two vents keeps what was chosen; going back to No
  Vent drops the Detail Library version record.
- **A change the vent cannot take is never stored:** every Ventilation control solves the vent on a copy of the lantern
  first. Any solve error brings up a one-button notice, "Roof Vent Will Not Fit", listing the solve's messages, and the
  lantern is left as it was.
  - New: `VghLantern__ConfirmModal__Alert`, a one-button notice.
  - New descriptor fields: `CommitCheck` (run by `ControlDescriptors__CheckCommit` before `WriteValue`),
    `DisabledWhen`, `DisabledValuesWhen`, `StatusWhen`, `AfterWrite` and `DisplayValue`.
- **The warnings follow the solve:** the warning system lists the solve's errors (blocking) and warnings,
  `VentPitchBelow15` (never a block) and `VentRulesUnavailable` among them. The old `ventBaysExceedRidgePanes` rule and
  its metric are gone.
- **Forced bays shown:** when the ridge forces a different bay count, a line under Vent Bays says so ("Using 1 Bay: one
  glazed pane between the hips."). The words are in config.
- **A pyramid:** one note under the cards ("A pyramid has no ridge, so it cannot take a roof vent."), and only ETR Vent
  and Manual Winder are greyed, so No Vent can still clear a vent stored before the lantern became a pyramid. Pills and
  cards have a disabled state, and `WriteValue` refuses a greyed control by any route.
- **The opener cards come from one record state:** the ETR Vent and Manual Winder cards are re-baked from the current
  `44_3001` record, the Manual Winder opening to 17.5 degrees like the ETR (Adam's live review, Rev 04 Item 1). The
  card generator reads both angles and the sash hinge from the record, so a card can no longer drift from it. No Vent
  is unchanged.
- **(i) tips:** Vent Bays, Vents Per Side and Vent Sides. No Detail Library numbers in words: the limits live in
  `44_3001`.
- **Design file:** the validator gives old designs VentsPerSide 1 and VentSides both, and a second pass changes nothing.
  `Lantern__Ventilation__Config__DetailLibraryVersion` { ValeId, ContentSha256, ApprovedOn, Status, FetchedOn } is the
  app's to write (`Section__Ventilation__RecordDetailLibraryVersion`, rewritten only when the hash changes); a malformed
  one is dropped.

---

#### CHECKED

- Node proofs through the real modules, re-run by the MANAGER: 43 of 43 with a mocked solve, and 19 of 19 on the real
  placement solve with the `44_3001` rules from disk.
- The VALIDATOR's real presses in headless Edge: a pyramid with a stored ETR shows the note once; ETR and Manual
  greyed, a forced press changes nothing; No Vent changes only the opener; no console errors. Smoke CLEAN.

---

#### FILES

- `02__Src__AppModules\20__System__LanternAssembly__EditorMode\` : `VghLantern__LanternEditor__Section__Ventilation__.js`,
  `VghLantern__LanternEditor__ControlDescriptors__.js`, `VghLantern__LanternEditor__ControlPanel__.js`,
  `VghLantern__LanternEditor__WarningSystem__.js`, `Na__LanternEditor__Config.json`, `Na__LanternEditor__Warnings__.json`,
  `VghLantern__LanternEditor__Styles__Main__.css`
- `02__Src__AppModules\01__AppCore\` : `VghLantern__AppCore__ConfirmModal__.js`, `Na__InfoTooltip__Config.json`
- `02__Src__AppModules\02__AppData\VghLantern__AppData__RoofVentOpenerDiagrams__.js` (regenerated)
- `02__Src__AppModules\03__AppUtils\VghLantern__AppUtils__ProjectSchemaValidator__.js`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.15 - 08-Dec-2026
### FEATURE | Roof vent placement: one solve decides where every vent sits, from the Detail Library's own rules

Adam, 08-Dec-2026: "we need to implement it into the roof lantern configurator ... When switched on by default 2x
ETR Vents should be loaded (this is the Vale Standard) ... There should also be a option last in the section to have
vents just one side of the lantern ... ensure ytou pull from the SSOT and do not duplicate code". And on small and
large lanterns: "if the lantern becomes too small (only a central glaze bar) force to two bays, then if only one glaze d
pane between hips force to the single bay ... on very large lanterns we can have multiple vents so each side of the roof
may have 2x 2bays sometimes"; on pitch: "any pitch, warning below 15 degres".

---

#### WHAT CHANGED

- **One place decides where a vent sits:** new `04__MathUtils__LanternGeometry\VghLantern__Geometry__RoofVentPlacement__.js`
  (`VghLantern__RoofVentPlacement__Solve(lantern, skeleton?, barSet?, rules?)`). Every other part of the app (the bars,
  the glass, the controls, the warnings, 3D, the drawings, the takeoff and the SketchUp export) reads its answer.
  - Vents hang from the ridge, centred on it, their edges on glaze bars (the ridge stations: the commons strictly
    inside the ridge ends, plus the ridge ends). When two bays cannot centre, the nearest count that does; a tie
    between 1 and 3 takes 3.
  - Forced bays: no common inside the ridge gives 1 bay; one pane between the hips gives 1 bay; a lantern too small for
    the bays asked is forced down to what fits, and says so.
  - **Vents Per Side**, 1 or 2 (1 by default): a pair sits symmetric about the ridge centre and never shares a bar.
  - Sides follow the long slopes: Front and Back when the ridge runs Left to Right, Left and Right when a lantern deeper
    than wide turns the ridge Front to Back. A stored side the shape lacks is remapped (Front to Left, Back to Right),
    with a notice. The Back vent is the Front vent turned half a turn about the vertical, never mirrored.
  - Each vent is placed by one matrix from the Detail Library vent frame onto the lantern's own roof plane at its
    pitch (Front -Y, Back +Y, Left -X, Right +X; det +1; proved to 1e-13 mm).
  - Blocking errors (the change is refused): a width outside the Detail Library's limits, a slope too short for the
    vent (`VentSlopeTooShort`), a transom through the vent (`VentOverTransom`); a pyramid has no ridge and takes no
    vent. A warning, never a block, below 15 degrees (`VentPitchBelow15`).
  - A vent that runs into the eaves is the Detail Library builder's own switch (`IntoEaves`), never a longer vent.
  - **The ridge ends are a switch, off until Adam rules (D26):** `Placement__RidgeEndStopsAtRidgeBlock` in the rules
    config. Off, a vent runs ridge end to ridge end as before, and its kerb runs into the octagonal ridge blocks and
    the apex cowls. On, a ridge end is a station only at the ridge block's face, where the vent's outermost own part
    stops (the inset is the `44_3001` record's `SetOut__OutermostPartInsetMm`, then required), and the default new
    design (3000 x 2000, 390 spacing) gets no vent (`VentWidthBelowMin`).
- **The rules come from the Detail Library, never typed here:** new
  `02__AppData\VghLantern__AppData__RoofVentRulesLoader__.js` reads `Configurator__SetOutRules` from the `44_3001`
  record through the Detail Library API (`?parts=record`, with its `versionStamp`). Without the rules there is no vent,
  and the notice (`VentRulesUnavailable`) says why. No vent number, code or threshold is typed in the Lantern.
  - The rules load after sign-in (the boot awaits them before the first render), load again when someone signs in while
    they are missing, never stick on a failure, and once in hand are never fetched again or wiped.
  - The rain sensor and thermostat codes and names come from the record's `SetOut__SensorAndControl`.
- **The bars and glass follow the vents** (the earlier team's blueprint): the bars under a vent stop at its kerb with a
  square cut (or go, where it runs into the eaves); the bars beside and under it take the deeper vent trim (`45_2032`;
  a lantern on the 90 mm trim keeps it); the panes under it stop at the vent's lower pane head. Every other bar and pane
  is exactly as before: 1,344 lanterns with no vent built bit for bit as before the change.
  - `GlazeBarLayout` gains `LayoutBase` (the bars before any vent) and applies the solve's `BarChanges`;
    `GlazingPanelLayout` cuts the panes from the same placement, so glass and bars always agree.
  - A vent edge with no bar under it (a ridge end in Mode02) cuts the panes like any other vent edge: the pane under
    the vent stops at its lower pane head, and the panes beside it run full height (`BesideVentId`). Before, the glass
    ran on whole under the vent, up to 849,500 sq mm of pane inside the kerb, on 2 of 2,486 lanterns swept.
  - The glaze bar system loader resolves one bar's own trim (`ResolveTrimPartForAsset`, `GetTrimPartForAssetSync`), so
    3D, the cutting list and the SketchUp export all use one loader for the vent trim.
- **Config:** the placement's own words and keys in the Lantern config, `Placement__` keys required, never defaulted.

---

#### CHECKED

- `60__Dev__WebBuildUtils\VghLantern__DevCheck__RoofVentPlacement__.cjs`: 224 of 224, re-run by the MANAGER at 19:20 on
  the `44_3001` 0.0.10 record (the rules from the record on disk, through the real skeleton solver and glaze bar
  layout, Front and Back, pitches 12 to 40, pyramids, transoms, the sign-in cases, a loader fed with `UseRecord` never
  fetching, and the ridge block switch both ways, failing closed with the key named).
- The ridge block switch off is today's placement: the placement, bars and glass equal the module before the switch in
  2,486 lanterns (1800 to 6400 by 1500 to 3000, both modes, 390 and 450, transom off and on, one and two per side), but
  for the glass fix above. On, 219 of 219 on an in-memory record copy carrying the measured 2.7 mm: no vent part enters
  a ridge block in 45 cases at 12, 22.5 and 40 degrees.
- HEAD equivalence on 1,344 lanterns (no vent, no module, blocked or pyramid: the same as before).
- The Node harness gained the two vent scripts: 35 of 35 lanterns, 105 of 105 views the same bits.
- Headless Edge on an agent testing server: signed in through the card, the rules loaded once (200, no 401), two ETR
  vents placed on a real design. The VALIDATOR's gates passed (V1 on both of its first faults, then RELEASE 3).

---

#### FILES

- `02__Src__AppModules\04__MathUtils__LanternGeometry\` : `VghLantern__Geometry__RoofVentPlacement__.js` (new),
  `VghLantern__Geometry__GlazeBarLayout__.js`, `VghLantern__Geometry__GlazingPanelLayout__.js`
- `02__Src__AppModules\02__AppData\` : `VghLantern__AppData__RoofVentRulesLoader__.js` (new),
  `VghLantern__AppData__RoofVentRules__Config__.json` (new), `VghLantern__AppData__GlazeBarSystemLoader__.js`
- `02__Src__AppModules\01__AppCore\VghLantern__AppCore__Init__.js` (the rules load after sign-in)
- `60__Dev__WebBuildUtils\` : `VghLantern__DevCheck__RoofVentPlacement__.cjs` (new), `VghLantern__DevCheck__NodeHarness__.mjs`
- `index.html` (two script tags)


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.14 - 08-Dec-2026
### FEATURE | Ventilation as three cards, No Vent, ETR Vent and Manual Winder, with Vent Bays

Adam, 08-Dec-2026, on v0.10.13's tick box and its None card: "I hate this, we can deal with this a much better way /
3 cards (Name like this too) / No Vent | ETR Vent | Manual Winder / This removes the need for thge opening vents toggle
which looks super week / remove the "Vent Type" Dropdown too and trace the code and clean up reduandant code / Under
the 3 selectors then have a selector (2 by default) but / Vent Bays / 1 Bay | 2 Bays | 3 Bays / Check the latest
detail library app this will give you insights into the vents construction etc".

---

#### WHAT CHANGED

- **One question, three cards:** the Opening Vents tick box, the Vent Type dropdown and the Number of Vents slider are
  gone. The Ventilation section opens on three diagram cards, **No Vent**, **ETR Vent** and **Manual Winder**, each
  with a tick and an (i) tip, stored as one field, `Lantern__Ventilation__Config__OpenerType` (`none`, or the Detail
  Library's own `etr` and `manual`).
  - The No Vent card is drawn like the other two, from the same baked Detail Library section: the fixed roof unit
    (`44_1004`, 22.5 degrees, 28.4 mm) with no vent in it. The generator now writes all three cards.
- **Vent Bays:** under ETR Vent or Manual Winder, a **1 Bay | 2 Bays | 3 Bays** pill, 2 by default
  (`Lantern__Ventilation__Config__VentBays`, the Detail Library's `VentBays`; its double vent is the standard). Its (i)
  holds the Detail Library's facts: 900 mm across two 450 mm bar centres, the triple's two mullions, the 475 mm single
  ETR minimum and the 1700 mm maximum.
  - A control's label can now carry the Vale (i): new descriptor field `InfoTip`, drawn by `BuildControl` (class
    `VghLantern__ControlPanel__ControlLabel--tip`).
  - A segmented pill now stores its option's own typed value: Vent Bays keeps the number 2, not the text "2".
- **Rain Sensor & Thermostat:** unchanged, under ETR Vent only.
- **A new lantern starts on No Vent**, with 2 bays and the sensor fitted ready for when a vent is picked.
- **Takeoff:** one **Roof Vent** row for a lantern with a vent, the Detail Library's `44_3001`, named for the choice
  ("ETR Vent, 2 Bays, Rain Sensor & Thermostat", "Manual Winder, 3 Bays"); a project's different vents keep their own
  rows. It replaces the Ventilator row, which read a component id nothing ever filled. `PushComponent` takes an
  optional name for a part that is not in the component index.
- **Warning:** the vent hangs from the ridge, so it can span only the panes along the ridge. The rule
  `ventBaysExceedRidgePanes` (error) compares Vent Bays with `GlazeBarLayout`'s `RidgePaneCount`. A pyramid has no
  ridge (0) and raises nothing: whether a pyramid takes a vent is open.

---

#### OLD DESIGNS, CARRIED ACROSS

The validator never defaults what a design said:
- vents switched off become **No Vent**;
- switched on, the opener word decides: Manual Winder or `manual` becomes Manual Winder; Electric Actuator becomes ETR
  with the sensor off; Thermostatic Actuator ETR with it on; a v0.10.13 `etr` keeps its stored sensor;
- switched on with no opener ever chosen stays unchosen (`''`): no card is ticked and the takeoff counts none.
- Then `Enabled`, `VentComponentId`, `VentCount` and `OperationType` are stripped. Vent Bays out of range clamps to 1
  to 3; an opener this version does not know is kept as stored, with a console warning.

---

#### REMOVED, REDUNDANT ONCE THE CARDS CAME

- The `ventilationEnabled` expandable, the `ventComponentId` select and the `ventCount` slider.
- The `VentCount` slider bounds in `Na__LanternEditor__Config.json`.
- The `ventsExceedPanes` rule, its `ventCountOverPaneCount` metric, the unused `paneCount` metric and the `PaneCount`
  helper. A slope always solves to at least three panes across, so a count across a slope could never catch a vent.
- The component library's `60__Roof__Ventilation` category and `vent` role, which no asset ever used (the build util,
  the index loader's comment and the library README's role table, with a retirement note).

---

#### CHECKED

- `node --check` on every changed script; every changed JSON parses; the build util compiles.
- A Node run of the real modules, 45 checks: the three cards in Adam's names with matching tips; the seed; 16 old and
  new designs through the validator, stable on a second pass; which control shows under which card; real
  `WriteValue` commits storing typed values; the takeoff row for each choice and the project merge; the warning on a
  1000 x 800 lantern (1 pane along the ridge, 2 bays), and none on a 4000 x 2500 (4 panes, 3 bays) or a pyramid.
- One headless real-click run on the agent testing server: No Vent (nothing under it), ETR Vent (2 Bays and Fitted
  on), Manual Winder then 3 Bays (no sensor pill). No console errors from the app.
- The generator's ETR and Manual drawings and the Detail Library module rebuild byte-identical.

---

#### FILES

- `02__Src__AppModules/02__AppData/VghLantern__AppData__RoofVentOpenerDiagrams__.js` (regenerated, three cards)
- `20__System__LanternAssembly__EditorMode/VghLantern__LanternEditor__Section__Ventilation__.js` (rewritten),
  `VghLantern__LanternEditor__ControlDescriptors__.js`, `VghLantern__LanternEditor__ControlPanel__.js`,
  `VghLantern__LanternEditor__WarningSystem__.js`, `VghLantern__LanternEditor__Styles__Main__.css`,
  `Na__LanternEditor__Config.json`, `Na__LanternEditor__Warnings__.json`
- `03__AppUtils/VghLantern__AppUtils__ProjectSchemaValidator__.js`
- `04__MathUtils__LanternGeometry/VghLantern__Geometry__QuantityTakeoff__.js`
- `02__AppData/VghLantern__AppConfig__Main__.json` (seed, AppVersion 0.10.14), `02__AppData/VghLantern__AppData__ComponentIndexLoader__.js`,
  `01__AppCore/Na__InfoTooltip__Config.json`
- `05__Data__LanternComponentLibrary/VghLantern__ComponentLibrary__README__.md`,
  `60__Dev__WebBuildUtils/VghLantern__BuildUtil__ComponentDataIndex__.py`
- `VghLantern__Pwa__ServiceWorker__.js` (2026-12-08-3), `VghLantern__README__.md`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.13 - 08-Dec-2026
### FEATURE | Roof vent opener as two section cards, and a Fitted / Actuator Only pill

Adam, 08-Dec-2026: "Update the lantern designer to have the same UI ready for the buildout". The roof vents are
coming over from the Detail Library, so the Ventilation section now asks its question the way the Detail Library does.

---

#### WHAT CHANGED

- **Opener cards:** the Operation dropdown (Manual Winder, Electric Actuator, Thermostatic Actuator) is now two diagram
  cards, **ETR Chain Actuator** and **Manual Brass Winder**, with a tick and an (i) tip each. The pictures are
  simplified 2D sections baked from the Detail Library's own 3D roof vent (44_3001), the same drawings as its cards:
  the ridge on the left, the vent open, the shut sash a dashed ghost, the opener the only Vale blue.
  - New `02__AppData/VghLantern__AppData__RoofVentOpenerDiagrams__.js` (generated, classic script, loaded after the
    size basis diagrams in `index.html`); its markup carries class names only, styled in the editor CSS.
  - New option source `'roofVentOpeners'` in the control descriptors. The stored keys are the Detail Library's own
    `OpenerType` values, `etr` and `manual`, ready for the build-in.
- **Rain Sensor & Thermostat pill:** under ETR only, a two-way **Fitted / Actuator Only** choice, stored as
  `Lantern__Ventilation__Config__RainSensorAndThermostat` (`on` / `off`, default `on`), the Detail Library's
  `ShowSensorsAndControl`.
  - New control type `segmented` (`TypeSegmented`): the options side by side as one pill. Its buttons carry the card
    role, so the existing delegated card click commits them and redraws the panel.
- **Old designs remapped, never defaulted** (schema validator): Manual Winder becomes `manual`; Electric Actuator
  becomes `etr` with the sensor `off`; Thermostatic Actuator becomes `etr` with it `on`. A missing or unknown sensor
  value becomes `on`.
- **Two cards only, no None card** (`AllowEmpty: false`), as in the Detail Library; a new project's lantern starts on
  ETR, the Detail Library's default (`SeedLantern` OperationType `etr`). The section sits 14 px down in its card, clear
  of the (i) and the tick. The cards show once Opening Vents is ticked, like the rest of the section.
- **Retired:** `VghLantern__LanternEditor__Config__VentOperationTypes` and the `'ventOperationTypes'` source.
- Two new tips, `roofVentOpener.etr` and `roofVentOpener.manual`, in the Detail Library's own words.

---

#### CHECKED

- `node --check` on every changed script; every changed JSON parses.
- A Node run of the real modules: both options carry their section and a tip whose title matches; the validator
  remaps all three old words and the empty and unknown cases as above.
- Dev checks 11 of 14 pass; the three others are unrelated (two need a record or compare folder, the intersect kernel
  timed out at 120 s). The headless smoke passes: 622 requests, no failures, all four sign-in levels.
- After Adam could not see the cards (they sit under the Opening Vents tick box), one headless real-click run on the
  agent testing server: tick, ETR card (the pill appears), Manual card (the pill goes).

---

#### FILES

- `02__Src__AppModules/02__AppData/VghLantern__AppData__RoofVentOpenerDiagrams__.js` (new, generated)
- `20__System__LanternAssembly__EditorMode/VghLantern__LanternEditor__ControlDescriptors__.js`,
  `VghLantern__LanternEditor__ControlPanel__.js`, `VghLantern__LanternEditor__Section__Ventilation__.js`,
  `VghLantern__LanternEditor__Styles__Main__.css`, `Na__LanternEditor__Config.json`
- `03__AppUtils/VghLantern__AppUtils__ProjectSchemaValidator__.js`
- `02__AppData/VghLantern__AppConfig__Main__.json` (seed, AppVersion 0.10.13), `01__AppCore/Na__InfoTooltip__Config.json`
- `index.html`, `VghLantern__Pwa__ServiceWorker__.js` (2026-12-08-2), `VghLantern__README__.md`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.12 - 08-Dec-2026
### FEATURE | The 3D View's clean cut face, and a Cut Position slider that moves the cut live

Adam, 08-Dec-2026, once the Detail Library's cut fill went live: "upgrade lantern designer to have the same high
quality realtime section fill we just implementd on the details library".

---

#### WHAT WAS WRONG

- **Glaze bars and touching members lost their fill.** Every cut segment of the whole lantern went into one union, so
  members that touch merged into one shape and one member's hollow could cancel the fill of the member beside it.
- **Hairline cracks and dashed outlines.** The fill sat 1.2 mm and the line 0.4 mm behind the cut, so the inside of a
  member showed through as a red or orange hairline at every join, and the outline broke into dashes where it fought
  the model's own faces.
- **Coarse tolerances for a detail:** a 0.25 mm weld and a 20 mm2 smallest loop dropped thin lips and small hollows.
- **The cut could not move:** it always sat 100 mm off the centre.

---

#### WHAT CHANGED

- **Each part is cut on its own** (`VghLantern__CrossSection__CapGeometry__.mjs` v1.1.1): one mesh is welded, chained,
  unioned and triangulated by itself, then the parts are joined into one fill and one outline. Touching members keep
  the line between them, and a hollow cancels only its own member. One segment ceiling is shared by all the parts.
- **Detail tolerances** (`Na__CrossSection__Config.json` 0.1.1): weld 0.05 mm, smallest loop 0.05 mm2.
- **The fill sits 0.02 mm and the line 0.01 mm behind the cut**, and the line is drawn nearer the camera
  (`LineDepthBiasUnits` -4, a polygon offset in `VghLantern__CrossSection__CapFactory__.mjs`), so it is never broken.
- **Cut Position:** in the Cross Section section, a slider and a typed box (mm from the lantern's centre, positive
  deeper into the kept half), shown only while there is a cut, with an (i) tip. Dragging moves the cut live through a
  FrameCoalescer: one cut a frame, however fast the hand. Each cut keeps its own position when you switch between
  them, and the slider's ends are 5 mm inside the lantern's plan size (`Position.EndClearanceMm`).
  - `PlaneSolver.Range` gives the limits; `Solve` takes the position.
  - `SystemLogic.SetPosition`, `GetPosition`, `Stats`; the pipeline publishes them as
    `RenderPipeline__SetSectionPosition`, `__GetSectionPosition`, `__GetSectionStats`.
  - `Viewport3d__Controls` builds the group and `Viewport3d__Layout` runs the live cut.
- The release lines: AppVersion 0.10.12, service worker '2026-12-08-1'.

---

#### TESTED ON THE PC

- `node --check` on every changed script; both JSON files parse.
- Headless Edge on an agent testing server (port 8049, sandbox data, Walkers Palace):
  - before and after photographs of both cuts: the hairline cracks and dashed outlines are gone, each member keeps its
    own outline and fill;
  - a cut takes 14 to 39 ms (lateral, 16 parts, 57 loops) and 4 to 15 ms (longitudinal, 14 parts, 23 loops);
  - the slider dragged end to end, one step a frame and five steps a frame: one cut a frame, every cut at the slider's
    value; the typed box and slider stay in step; an empty box returns the cut to 100 mm; each cut keeps its own
    position; the group hides with No Cut;
  - `lantern_test_server.py smoke`: CLEAN. The only console errors are the testing server's known ones (deploy stamp
    404, `accounts/me` 401 before sign-in, `user-menu-config/me` 404).
- **Found, not fixed (the assets, not the cut):** the ridge end cap (47_1011) and the octagonal ridge block are open
  shells, not closed solids. A cut running along them (lateral within about 90 mm of the centre, longitudinal at their
  ends) cannot fill them: you see into the shell. The default 100 mm cut misses them.
- Not run: the test suites, the dev checks (no geometry changed), a hand test in a real browser, Adam's own machine.

---

#### FILES

- `02__Src__AppModules\26__System__CrossSectionView\` : `Na__CrossSection__Config.json`,
  `VghLantern__CrossSection__ConfigAccess__.mjs`, `VghLantern__CrossSection__PlaneSolver__.mjs`,
  `VghLantern__CrossSection__CapGeometry__.mjs`, `VghLantern__CrossSection__CapFactory__.mjs`,
  `VghLantern__CrossSection__SystemLogic__.mjs`
- `02__Src__AppModules\06__Env3d__ThreeRenderPipeline\VghLantern__Env3d__RenderPipeline__.mjs`
- `02__Src__AppModules\25__System__Viewport3dMode\` : `VghLantern__Viewport3d__Controls__.js`,
  `VghLantern__Viewport3d__Layout__.js`, `VghLantern__Viewport3d__Styles__Main__.css`
- `02__Src__AppModules\01__AppCore\Na__InfoTooltip__Config.json`
- `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json`
- `VghLantern__Pwa__ServiceWorker__.js`
- `VghLantern__DEVLOG__.md`, `VghLantern__README__.md`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.11 - 04-Dec-2026
### FIX | The Drawing Editor no longer waits for the mouse to rest before its cut lines

Adam, 04-Dec-2026: "The drawing editor now hangs for ages when switching tabs, the live drawing system is really
smooth though. If the drawing isnt ready when you click the tab isnt there meant to be a loading screen? is everything
wired up as its meant to be?" Then: "the hang is from the main configurator (where it has the menu with the configs,
3d preview and 2x 2d drawings), i then try to click the actual Vale Drawing page tab and it hangs for ages and feels
like its stuck". His order on the fix: "Apply the fix", and "Don't worry about any more testing."

---

#### WHAT WAS WRONG

- Stage 3 (the cut lines) waits for a quiet second, and `IdleWatch` counted every `pointermove` as input. A mouse
  resting on or crossing the sheet, someone reading the drawing, held the cut lines back for as long as it moved.
- Opening the Drawing Editor was never a request: the sheet's drawings reached the renderer only as automatic
  redraws, so they got idle slices and the quiet wait, not the full pace of a render someone asked for.
- The page itself was not stuck: the panel paints in about 0.3 to 0.4 s; the strip showed "Lines drawn, cut lines to
  follow" until the mouse stopped.

---

#### WHAT CHANGED

- **`VghLantern__ProjectedEdges__IdleWatch__.mjs`:** a pointer move counts only with a button held (a drag, an orbit,
  a pan, a slider). Keys, the wheel and `pointerdown` still count.
- **`VghLantern__DrawingEditor__SheetManager__.js`:** when the Drawing Editor is on screen, a built sheet asks for its
  linework at once with `ForceRender('Sheet')`, not awaited, so the sheet appears as before and the lines follow at
  full pace. The headless Preview compose keeps its own request ('Preview').
- **`Na__ProjectedEdges__Config.json`:** `Config__Progress.ExplicitLead.Sheet` "For the sheet", so the strip leads with
  it; the description names the new Reason.
- The release lines: AppVersion 0.10.11, service worker '2026-12-04-6'.

---

#### TESTED ON THE PC

- `node --check` on the two changed scripts; the JSON parses; ASCII only, no control bytes.
- One timed run each way of Adam's case, nothing more (his order): `time_drawing_editor.py`, headless Edge on an
  agent testing server (port 8045, sandbox data), the Kitchen Lantern, an edit, then a click on DRAWING EDITOR with
  the mouse moving over the page for 8 s. Cut lines complete after the click: **12.3 s with v0.10.10, 3.25 s with
  v0.10.11**, the mouse still moving. The strip showed it as a requested render (the split bar) and ended "ready".
- Not run: the test suites, the dev checks, a hand test in a real browser, Adam's own machine or data.

---

#### FILES

- `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__IdleWatch__.mjs`
- `02__Src__AppModules\30__System__DrawingEditorMode\VghLantern__DrawingEditor__SheetManager__.js`
- `02__Src__AppModules\27__System__ProjectedEdges2d\Na__ProjectedEdges__Config.json`
- `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json`
- `VghLantern__Pwa__ServiceWorker__.js`
- `VghLantern__DEVLOG__.md`, `VghLantern__README__.md`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.10 - 04-Dec-2026
### PERFORMANCE | Progressive renderer Build 5: when drawings are saved, and the start time

Adam, 26-Nov-2026, asking for the progressive renderer: "rendering the critical items first, then 2 gives more
resources back and 3 finishes none critical items almost passibely". On 04-Dec-2026 he approved the plan ("Approve as
written"), which agreed that linework is stored only on leaving the Lantern Editor, saving or exporting, and that stage
2 starts 250 ms after the last edit. This is Build 5 of five, the last: section 4.5 of
`VghLantern__PLAN__ProgressiveRenderer__.md`.

---

#### WHAT PEOPLE WILL NOTICE

- **The 2D drawings are saved with the project when you leave the Lantern Editor, press Ctrl+S, or ask for a render**
  (Render Lines, Alt+Shift+R, Download PDF, Preview and Send), no longer after every automatic redraw.
- **Autosaves while you drag a slider are much smaller:** on the Kitchen Lantern about 20 KB a slider step, where
  they were about 176 KB, because a drawing made for the shape before the edit is no longer sent with them.
- **Dragging a slider is smoother:** the drawings start 250 ms after the last change (was 160), so a drag starts one
  render, not three that are thrown away.
- **Closing the tab in the middle of editing saves no drawing:** the drawing renders once, a few seconds, when the
  project is next opened. Leave the Lantern Editor or press Ctrl+S first to keep it.
- Leaving the Lantern Editor costs about 3 ms for the save; the Drawing Editor's own opening after an edit (about
  0.3 s) is unchanged.

---

#### WHAT WAS WRONG

- Every complete automatic render stored its drawing on the lantern (up to 900 KB) and marked the project dirty, so
  every slider run ended in an extra autosave carrying it.
- An edit changes the lantern in place, so the stored drawing of the shape before rode along in every slider
  autosave, although nothing could use it (it is ignored on load once the shape has changed).
- At a 160 ms start time a slider step held the main thread for longer than the wait, so a render started between the
  steps of one drag and the next step cancelled it (Build 3 measured 3.3 renders a drag).

---

#### WHAT CHANGED

- **`VghLantern__ProjectedEdges__Pipeline__.mjs`:**
  - an automatic render only fills the cache; a render someone asked for, or one a request promoted, stores at its
    end, and so does an explicit request that finds the drawing already complete;
  - `FlushStore(reason, options)`, new: for each lantern of the open project whose drawing is complete in the cache
    under its live shape and whose stored block is missing or made for another shape, store it. It works from the
    cache, so a shape reached again by editing back is stored too. It never renders or waits, stores nothing while
    the drawing is paused, and `{ MarkDirty : false }` stops it queueing a second save when the caller saves at once;
  - `StripStaleBlock(lantern)`, new: after an edit, deletes the stored-block property from the open project's current
    lantern when it was made for another shape. The block object itself is never changed (a paused snapshot may hold
    it); other lanterns are not touched;
  - `StoreOnLantern` takes `markDirty`.
- **`VghLantern__ProjectedEdges__Bootstrap__.mjs`:** publishes `FlushStore` on `window.VghLantern__ProjectedEdges`,
  and calls `StripStaleBlock` on every `lanternUpdated` (in the same task as the edit, so before the 1.2 s autosave).
- **`VghLantern__AppCore__Init__.js`:** `FlushProjectedLinework` on leaving the Lantern Editor (one autosave carries
  the drawings) and before the Ctrl+S save (no second autosave).
- **`Na__ProjectedEdges__Config.json`:** `Render.RealtimeDebounceMs` 160 to 250; `Persistence.StripStaleOnEdit`
  true, new; the Persistence description rewritten: it said autosave went through localStorage, retired with local
  designs; projects are saved whole to the Master Library through the design API.
- **Not changed, against the plan's list:** the metadata save in `ProjectActions`. It saves a copy fetched afresh from
  the server, not the open project, so a store there would change nothing it sends; leaving the editor to reach that
  screen has already stored the drawings.
- The release lines: AppVersion 0.10.10, service worker '2026-12-04-5'.

---

#### THE TIMING

`lantern_render_timing.py`, headless Edge on an agent testing server (port 8047, a fresh sandbox), the Kitchen
Lantern, ten Width steps of 10 mm 60 ms apart, three runs. The control is an explicit render of the same shape after a
cache clear.

| Measure | v0.10.8 | v0.10.10 |
|---|---|---|
| Main thread per slider step | 229 ms | 155 ms (147, 160, 157) |
| Renders started per drag | 3.3, 2 or 3 of them cancelled | 1.0, none cancelled |
| Stage 2 up to date, after the last edit | 1251 ms | 1336 ms |
| Drawing up to date, after the last edit | 4485 ms | 4396 ms |
| Largest long task after the edits (worst run) | 296 ms | 326 ms |
| Control (its cut-line search) | 3261 ms (1805 ms) | 3468 ms (1845 ms) |
| Free commit memory before each run | about 48 of 109 GB | about 48 of 109 GB |
| Final drawing the clean 6400 | 3 of 3 | 3 of 3, and the control 3 of 3 |

The control's search is within 2 percent, so the PC carried the same load. The drag is now 155 ms a step, against
v0.10.6's 105 ms before the progressive renderer. A slower hand, steps more than 250 ms apart, can still start a
render between steps; the next edit cancels it.

**Leaving the Lantern Editor for the Drawing Editor,** measured after Adam reported a hang there: `FlushStore` takes
2.6 to 3.2 ms when it stores (the block's own serialise included) and 0.2 ms or less otherwise. The Drawing Editor's
own entry after an edit holds the main thread 298 to 341 ms with the store or without it. The autosave it schedules
serialises 1.2 s later, 2.9 ms for 860,000 characters (3010) and 4.6 ms for 1.2 million (3256). **Adam's reported
Drawing Editor hang on tab switches is under separate diagnosis and is not caused by this build's store.**

---

#### CHECKED (TESTED ON THE PC)

- `node --check` on the three changed scripts; the JSON files parse; ASCII only, no control bytes; each file keeps its
  own line endings.
- **The store tests** (headless Edge, port 8047, sandbox data): 11 of 11.
  - A ten-step slider run: 1,762,949 bytes in 2 saves with v0.10.9's behaviour reproduced in the page, 201,205 bytes
    in 1 save with v0.10.10, and no drawing on the edited lantern in it.
  - Leaving the Lantern Editor stores once, for the live shape. Reopening the project then shows every view with no
    render, the same segments and lengths.
  - Edit away and back to the stored shape: the block is stripped and the old block object is unchanged; leaving
    stores it again, and a reopen renders nothing.
  - Ctrl+S mid-edit saves the drawing in its own save, with no second autosave.
  - Paused: nothing stored, by the flush, a Hotkey render of the paused snapshot or Ctrl+S; after play, leaving stores.
  - `ForceRender('Pdf')` stores at once.
  - In 3256__MordorOrangery (three lanterns), an edit to one lantern leaves the others' stored drawings untouched.
- **The timing** above, and the leave-editor measurements.
- **The testing server's smoke** on port 8047: clean. That is 621 requests, no load failures, every sign-in level and
  the design API.
- Found, not changed: 3256__MordorOrangery's lanterns 1 and 2 carry drawings made for other shapes in the sandbox
  data; they stay until those lanterns are drawn and stored. `widthMm` is disabled on its lantern 0 (the eaves datum
  drives the width).
- Not checked: a real mouse, other PCs, and closing the tab mid-edit by hand.

Tested on the PC: the 11 of 11 store tests, the timing run (three runs and the control) and the leave-editor
measurements in headless Edge on an agent testing server (port 8047, sandbox data), and the smoke, clean. Not yet
tried by hand in the app: please try it on the testing server, 8031.

---

#### FILES

- Changed, in `02__Src__AppModules\`:
  - `27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__Pipeline__.mjs` (when linework is stored, `FlushStore`,
    `StripStaleBlock`);
  - `27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__Bootstrap__.mjs` (the handle and the edit listener);
  - `27__System__ProjectedEdges2d\Na__ProjectedEdges__Config.json` (`RealtimeDebounceMs`, `StripStaleOnEdit`, the
    Persistence description);
  - `01__AppCore\VghLantern__AppCore__Init__.js` (leaving the editor and Ctrl+S).
- The release:
  - `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (v0.10.10);
  - `VghLantern__Pwa__ServiceWorker__.js` (`2026-12-04-5`);
  - `VghLantern__README__.md`.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.9 - 04-Dec-2026
### FEATURE | Progressive renderer Build 4: the Drawing strip

Adam, 26-Nov-2026, asking for the progressive renderer: "a clear "Drawing" and loading bar overlay over them or
something". On 04-Dec-2026 he approved the plan ("Approve as written") and then Look A of the strip mock-up ("Approve
as recommended"). This is Build 4 of five: section 4.4 of `VghLantern__PLAN__ProgressiveRenderer__.md`.

---

#### WHAT PEOPLE WILL NOTICE

- **A thin bar along the top of every 2D drawing says what the drawings are doing,** with its words in a small white
  pill under its left end: both Lantern Editor panes and each of the Drawing Editor's three orthographic frames.
- While the lines are drawn: "Drawing front elevation, 1 of 3" in Vale navy. While the cut lines wait for a quiet
  second: "Lines drawn, cut lines to follow" in grey. While they are added: "Adding cut lines, 120 of 243" in blue.
  When it is done: "Drawings up to date" in green for 0.9 s, then it fades away.
- A render someone asks for splits the bar in two and leads with who asked: "Full render" (the Render Lines button
  and Alt+Shift+R), "For Preview" or "For the PDF", ending "Full render ready".
- Paused, the bar and pill turn muted red, "Drawings paused", and add "changes will draw when you press play" once an
  edit waits behind the pause.
- A render cut short by an edit hides at once: no green, no flash.
- The strip never takes a click (the drawing under it gets it) and never reaches a PDF, Preview and Send or any
  document.

---

#### WHAT CHANGED

- **`VghLantern__ProjectedEdges__ProgressStrip__.mjs`, new** in `27__System__ProjectedEdges2d`. One window listener
  on the working event serves every strip; each frame applies the latest state to every strip and writes only what
  changed. Hidden hosts skip their writes and catch up when shown (one ResizeObserver). A registry sweep drops strips
  whose host has gone, because the editor and the sheet rebuild their panes and frames by innerHTML; the listener,
  observer, timers and frame are all let go when the last strip goes. A strip mounted mid-render reads
  `WorkingDetail()` and shows where the render has got to.
- **Fitted to the working event as Build 3 shipped it:**
  1. each render's fills only move forward (the last search event and the first clip event can describe a lower
     place);
  2. the cut-line search fills the first `Stage3SearchShare` (0.85) of the bar by pairs and the three clips the rest:
     on the Kitchen Lantern the search took about 2.6 s and the clips about 0.3 s;
  3. a wait between stage-3 views keeps the stage-3 look; "Lines drawn, cut lines to follow" shows only before any
     stage-3 work;
  4. the hold and fade timers forget themselves when they fire.
- **The three mounts:**
  1. `VghLantern__ProjectedEdges__Bootstrap__.mjs`: one side-effect import of the strip;
  2. `VghLantern__LanternEditor__ViewportHost__2d__.js`: a strip on both panes in Mount (the hidden lower pane
     included), both unmounted in Dispose, and a refresh when the pause starts or ends and when the first edit waits
     behind it. The pause is read from the host, never the Pipeline. The pause square's chip listener is untouched;
  3. `VghLantern__DrawingEditor__ViewPlacement__.js`: a strip on each orthographic frame body when its surface
     mounts, unmounted in DisposeAll, and never on the PDF bake stage (`#VghLantern__DrawingEditor__BakeStage`,
     spelled there and kept in step with SheetBaker's `HOST_ELEMENT_ID`).
- **Never in a document:** the strip is a sibling of the Env2d root, never inside it, so `ToSvgMarkup` and every
  export see only the drawing; the bake stage gets none.
- **Styles:** a "Drawing Strip" region in `VghLantern__ProjectedEdges__Styles__Main__.css`, and the tokens
  `--VghLantern_DrawingStrip_Track`, `_Stage2`, `_Stage3`, `_Waiting`, `_ZIndex` (30: under the dimension input and
  the floating toolbar) and `--VghLantern_DrawingPausedRed` in `VghLantern__CoreUi__Styles__Variables__.css`.
- **Config:** the strip's keys in `Config__Progress` of `Na__ProjectedEdges__Config.json`, every one read with
  `Require*`: `ShowStrip`, the words, `Stage3SearchShare`, `UpToDateHoldMs` 900, `FadeMs` 500 and `ExplicitLead` by
  Reason. There is no "For Send": no Send path asks for a render of its own.
  The dormant overlay's keys are unchanged.
- The release lines: AppVersion 0.10.9, service worker '2026-12-04-4'.

---

#### CHECKED (TESTED ON THE PC)

- `node --check` on the four changed scripts; the two JSON files parse; no control bytes and nothing over 127 in any
  file this build touched.
- **The strip test page** (headless Edge, the strip on its own with a stand-in event source, fed the working events
  recorded from the real app): 54 of 54 checks, the states, words, colours, the split bar, the pause, the fade, the
  write budget (at most 4 writes per strip per frame), hidden panes, the sweep after 20 rebuilds, the click-through
  and a contact sheet against the approved Look A.
- **In the app** (headless Edge on an agent testing server, port 8045, sandbox data, 3010__WalkersPalace's Kitchen
  Lantern): 21 of 21 checks. A realtime render, a Render Lines press, a pause with an edit waiting and play, a click
  on each pill reaching the drawing, the Drawing Editor's three frames, 20 sheet rebuilds leaving only the live
  strips, and no strip in the sheet PDF's sheet, in `CollectSvgMarkup`, in the baked sheets of the Preview and Send
  pack or on the bake stage at any moment. The pack's own write was refused on the sandbox job by its issue check
  ("Resolve the errors listed above before exporting"), the job's data and not the strip, so the pack file itself
  was not written.
- **The testing server's smoke** on port 8045: clean. That is 621 requests, no load failures, and every sign-in level
  and the design API answering.
- Not checked: a real mouse and a touch screen (the checks press through the page's own events), and other PCs.

Tested on the PC: 54 of 54 checks on the strip test page with the recorded events, 21 of 21 in the app on an agent
testing server (port 8045, sandbox data) in headless Edge, and the smoke, clean. Not yet tried by hand in the app:
please try it on the testing server, 8031.

---

#### FILES

- New: `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__ProgressStrip__.mjs`.
- Changed, in `02__Src__AppModules\`:
  - `27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__Bootstrap__.mjs` (the import);
  - `27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__Styles__Main__.css` (the Drawing Strip region);
  - `27__System__ProjectedEdges2d\Na__ProjectedEdges__Config.json` (`Config__Progress`: the strip's keys);
  - `20__System__LanternAssembly__EditorMode\VghLantern__LanternEditor__ViewportHost__2d__.js` (the editor mount);
  - `30__System__DrawingEditorMode\VghLantern__DrawingEditor__ViewPlacement__.js` (the sheet mount).
- Changed in `03__Style__AppStylesheets\VghLantern__CoreUi__Styles__Variables__.css` (the strip's tokens).
- The release:
  - `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (v0.10.9);
  - `VghLantern__Pwa__ServiceWorker__.js` (`2026-12-04-4`);
  - `VghLantern__README__.md`.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.8 - 04-Dec-2026
### PERFORMANCE | Progressive renderer Build 3: the drawings in three stages

Adam, 26-Nov-2026, on the render scheduling report: "a 2 or even 3 stage prohgressivce renderer might be preferable
and a clear "Drawing" and loading bar overlay over them or something and capping max resrouce allocation per stage
rendering the critical items first, then 2 gives more resources back and 3 finishes none critical items almost
passibely". Then "Plan option C", and on 04-Dec-2026 "Approve as written". This is Build 3 of five: section 4.3 of
`VghLantern__PLAN__ProgressiveRenderer__.md`. The drawing strip (the "Drawing" bar) is Build 4, still to come.

---

#### WHAT PEOPLE WILL NOTICE

- **Download PDF now includes the projected linework even after Hide Lines, as Preview and Send already did.**
- After an edit, the 2D drawings fill in twice: every line but the cut lines first, then the cut lines. On the
  Kitchen Lantern the first lands about 1.25 s after the last edit, the whole drawing about 4.5 s after it.
- The cut lines are found only while the mouse, keys and wheel have been still for a second. Orbiting, panning or
  hovering holds them back without cancelling them; only an edit cancels them.
- The Render Lines button stays pressable while the drawings update by themselves, and a press finishes the drawing
  at full speed. Download PDF, Preview and Send and Alt+Shift+R do the same: none of them waits for the mouse to rest.

---

#### WHAT WAS WRONG

- Each drawing was one pass: the raster preview, then the cut lines between solids (most of a drawing's time), then
  each view clipped with its cut lines. No exact line showed until the whole drawing was done.
- An automatic render, started by the realtime loop, took the same workers and the same budget as a person's request.
- `RestoreStored` opened a project's stored block again for every new shape, which logged "belongs to an earlier
  shape" on every slider step.

---

#### WHAT CHANGED

- **The three stages** (`Pipeline__RenderAll` drives them, for the cpu backend):
  1. Stage 1, the editor's own redraw (the 3D and the Env2d drawing), is untouched and never held.
  2. Stage 2: the raster preview, then every view without its cut lines, the view on screen first, in 10 ms slices
     with up to 8 clip workers. Its lines are painted on screen at once.
  3. Stage 3: once stage 2 has finished and input has been quiet for 1 s, the cut lines (once per lantern, through
     Build 2's worker search, now capped at 4 workers), then each view's cut lines clipped against the occluders stage
     2 kept (`CpuBackend__ProjectCutLines`, new). Its main-thread steps run in 4 ms idle slices
     (`requestIdleCallback`, or a frame where it is missing). Each complete view is stage 2's segments followed by
     stage 3's.

  The legacy and WebGPU backends keep the single pass. `Realtime` false and the dormant full-screen overlay keep
  their paths. The prime stays before the sample, exactly where it was, so the drawings stay the same bits.
- **Explicit renders** (the Render Lines button, Alt+Shift+R, opening Preview and Send, both PDFs) run stages 2 and 3
  back to back: no wait, 64 ms slices, 8 workers.
- **Promote on join:** a request that finds an automatic render of the same shape under way promotes it. The waits
  end, the slices and the clip pool lift to the explicit ones, a cut line search in flight grows to 8 workers
  (`WorkerPool__GrowIntersect`), and the pause no longer cancels it. The request then waits for that render. A
  request for another shape cancels the automatic render at its next slice, as an edit would.
- **The Render Lines button** is disabled only while an explicit render runs. A press during an automatic render
  promotes it ('Button').
- **`EnsureRendered` never returns half a drawing.** It repeats until every wanted view is complete. After an edit's
  cancel it renders again, for the new shape; a person's Cancel passes on as an AbortError. `Rendered` counts the
  views its renders completed and the views missing at the call that are in hand at the end.
- **Cancellation keeps the v0.10.2 rules, stage by stage:** an edit cancels an automatic render of an older shape at
  its next slice, a request for the same shape joins it, and a person's request queues behind an explicit render. The
  abort is checked at every slice, in every wait and idle callback, and between worker results.
- **The pause (v0.10.4)** holds stages 2 and 3. Stage 1 stays live, and the paused panes keep their snapshot.
- **Two caches.** The result cache holds complete linework only, and it is all that the status, the toolbar, the
  exports, storage and restore read. A new partial cache holds stage 2's linework, painted on screen only, in its own
  SVG group. Each view's occluders are kept from stage 2 until that view is complete; at most 38.2 MB for one
  lantern's three views among the 35 test lanterns, 32.9 MB on the Kitchen Lantern. A cancel drops what it leaves.
- **Partial linework never reaches a document.** Bootstrap wraps Env2d `ToSvgMarkup`: it lifts the partial group and
  the raster preview out of every serialise and puts them back. The raster preview could reach a document before.
- **The Drawing Editor's Download PDF** waits for complete linework (`ForceRender('Pdf')`) before it describes the
  sheet, as Preview and Send already did. Like them, it shows a hidden projection layer again first.
- **`VghLantern__ProjectedEdges__IdleWatch__.mjs`, new:** passive pointer, key and wheel listeners note the last
  input; stage 3 waits for quiet before each view, after the search and before each paint.
- **The working event** (`vghlantern-projectededges-working`) gains `Stage`, `Index`, `Total`, `ViewKey`,
  `ViewLabel`, `Phase`, `PairsDone`, `PairsTotal`, `IsWaiting`, `Reason` ('Button', 'Hotkey', 'Preview' or 'Pdf'),
  `IsHeld` and `Outcome` ('Complete', 'Cancelled' or 'Failed'), for Build 4's strip. The start and the end go out at
  once, progress at most once a frame. Bootstrap publishes `WorkingDetail()` for a strip mounted mid-render.
  `IsWorking` stays true through stage 3's wait, so the pause square's chip behaves as before.
- **The cache key once per edit.** The StateManager's lantern revision goes up in `UpdateCurrentLantern`,
  `SetCurrentLanternIndex` (the Creation Wizard writes lantern 0 in place and only reselects it) and
  `SetCurrentProject`. `Sync` reuses one capture while the revision, the lantern, the skeleton and the bar set are
  the ones it was taken with. The Debug `KeyCheck(true)` compares every reused key with a fresh one.
- **`RestoreStored`** compares a stored block's fingerprint with the shape's before opening it, which ends the console
  line on every slider step.
- **`VghLantern__ProjectedEdges__Config__Stages`, new** in `Na__ProjectedEdges__Config.json`, each key with a Note
  and read with `Require*`: `Stage2.SliceMs` 10, `Stage2.MaxWorkers` 8, `Stage3.IdleAfterMs` 1000,
  `Stage3.IdleSliceMs` 4, `Stage3.MaxWorkers` 4, `Explicit.SliceMs` 64, `Explicit.MaxWorkers` 8. A missing or wrong
  value stops the render with its key named. `RealtimeDebounceMs` keeps 160 and is now stage 2's start time.
- **Debug:** `Digest()` gives each view's segment count, its length to nine figures and an FNV hash of its bits in
  any order, the Node gate's comparison in the browser; `Stats` gives the partial cache and the kept occluders lines
  of their own.

---

#### ONE KNOWN CHANGE: THE PREVIEW SWITCHED OFF

- With `Preview.Enabled` false, which is not the shipping setting, stage 2 analyses each view's edges before the cut
  line pass reorders the index (`BuildLeftBehindTrees`); v0.10.7 analysed after it.
- On the 35 test lanterns: no difference at 0.001 mm on 105 of 105 views, and the same total length to nine figures.
  The bits differ on 70 of 105: every front elevation by 1 segment each way, every side elevation by 3. Every plan is
  the same.
- With the preview on, as shipped, nothing changes.

---

#### CHECKED

- `node --check` on all 16 changed scripts, and the config parses. No control bytes, and nothing over 127 but the em
  dash already at StateManager line 15.
- **The Node gate** (`60__Dev__WebBuildUtils\VghLantern__DevCheck__StagedPipeline__.mjs`). The single pass, in
  v0.10.7's order, is recorded in one process; stage 2 plus stage 3 are drawn in another and held to it, all three
  views. The 35 are the sandbox's 32 saved lanterns, across 21 jobs, and 3 variants of the 3010 Kitchen Lantern
  (pyramid, heavy and alternate); 3256__MordorOrangery's three and 3611__McDuck are among them.

  | Run | Lanterns, views | Result |
  |---|---|---|
  | Automatic pace, workers | 35, 105 | No difference at 0.001 mm, the same bits in any order, the same total length to nine figures; every set of cut lines bit for bit |
  | Promoted part way through the search | 35, 105 | The same; all 35 searches grew past stage 3's 4 workers |
  | Explicit pace | 35, 105 | The same |
  | No workers, every clip inline | 32, 96 | Byte for byte, in the same order |
  | Preview off | 35, 105 | The known change above |
- **In the app** (headless Edge on an agent testing server, port 8043, sandbox data, 3010__WalkersPalace's Kitchen
  Lantern). Every drawing was held to the clean 6400 one by its digest: 147,384 cut lines, 6973 / 8088 / 6514
  segments. 11 tests, 116 checks, all passed:
  - the button pressed during stage 3's wait promoted the render 0.5 ms later, and the search ran in 8 workers;
  - `EnsureRendered` called mid-stage-2, mid-search and mid-clip promoted the render and returned complete linework,
    bit for bit;
  - a request made while a superseded render wound down drew the new shape; opening the Drawing Editor mid-render did
    not cancel it; a person's Cancel ended a render in 1.0 ms, an edit mid-search in 128 ms;
  - the pause ended a render in 1.6 ms; while paused, stage 1 stayed live and the panes kept their snapshot, and a
    render asked for drew the snapshot and stored nothing; play rendered the new shape and stored it;
  - 7 serialise passes during stage 2 and stage 3's wait carried neither stage 2's lines nor the raster preview, and
    the screen kept both. Preview and Send entered mid-wait promoted the render, and its pages carry the projected
    linework;
  - the revision check: no mismatch through an edit run, two project switches, three lantern tab switches and the
    Creation Wizard's first-lantern flow (49 keys checked).
- **The testing server's smoke** on port 8043: clean. That is 619 requests, no load failures, nothing named in the
  code that would not work on the server, and every sign-in level and the design API answering.
- **Timing** (headless Edge, the Kitchen Lantern, Width 6300 plus ten 10 mm steps, three runs, the skill's script).
  The PC had just been restarted: 48 of 109 GB of commit memory free, against 7.8 of 145 GB when v0.10.7 was timed.
  The control, an explicit render of the same shape after a cache clear, searched in 1.8 s with v0.10.7's code and 8
  workers, against v0.10.7's 2.2 s. So the PC ran about 19 percent faster, and v0.10.7's figures are scaled by that
  below.
  - Every line but the cut lines was on screen 1.25 s after the last edit.
  - The finished drawing was up 4.5 s after the last edit, against v0.10.7's 4.1 s, about 3.3 s at today's load. That
    is the price of the idle pace: stage 3 searched in 4 workers in idle slices, 2.9 s against the control's 1.8 s,
    so the page answers input meanwhile.
  - The largest long task after the edits was 296 ms in the worst run, against 436 to 540 ms, about 350 to 435 at
    today's load.
  - An explicit render of an uncached 6400 drawing (the control, Alt+Shift+R's pace and the button's) took 3.3 s.
  - Every final drawing, and every control, was the clean 6400 one.

---

#### STILL OPEN

- **The drag is not cured.** The main thread per slider step was 229 ms, against v0.10.7's 303 ms, about 245 at
  today's load: the two are level, and both are about twice v0.10.6's 105 ms.
  - A step holds the main thread for longer than the 160 ms debounce, so a render still starts between steps: 2 or
    3 per drag, each cancelled 0.5 to 0.8 s into stage 2.
  - Stage 2 opens with blocks that are not sliced: staging the model, the sample and the raster preview.
  - What did improve: no cut line search ran during a drag.
  - Build 5 raises the debounce to 250 ms, and no more. Anything further is a follow-up for Adam: start stage 2 only
    after quiet input too, or slice those blocks, or move them off the main thread.
- **Stage 3's wait in a real drag:** the timing's steps are `input` events, which IdleWatch does not count, so in the
  timing stage 3 never waited. With a real mouse it waits for as long as the mouse keeps moving.
- **Older than this build, found while building:**
  - Debug `Diff` passes no `wantIntersections`;
  - `RenderAll` sets `IsShown` true when there is nothing to render, even for an automatic render;
  - the boot line "Nothing is projected until the Drawing Editor render button is pressed" is out of date;
  - `RestoreStored` falls back to a JS default when `Performance.MaxRestoredLanternKeys` is missing;
  - StateManager line 15 carries an em dash.
- **On the testing server:** `/lantern-designer/api/user-menu-config/me` answers 404 when the account menu asks for
  it, and `/ValeApps__DeployStamp__.json` is 404, so the deploy check has nothing to read there.

Tested on the PC: the Node gates above (35 lanterns three ways, 32 with no workers and 35 with the preview off, each
route in its own process), and, on an agent testing server (port 8043, sandbox data), 11 browser tests in headless
Edge, the timing and the smoke. Not yet tried by hand in the app: please try it on the testing server, 8031.

---

#### FILES

- New:
  - `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__IdleWatch__.mjs`;
  - `60__Dev__WebBuildUtils\VghLantern__DevCheck__StagedPipeline__.mjs`.
- Changed, in `02__Src__AppModules\27__System__ProjectedEdges2d\`:
  - `VghLantern__ProjectedEdges__Pipeline__.mjs` (the stage driver, the caches, promote on join, `Digest`);
  - `VghLantern__ProjectedEdges__Projector__.mjs`;
  - `VghLantern__ProjectedEdges__CpuBackend__.mjs` (`ProjectCutLines`);
  - `VghLantern__ProjectedEdges__Bootstrap__.mjs` (the `ToSvgMarkup` wrap, `WorkingDetail`, `ForceRender(reason)`);
  - `VghLantern__ProjectedEdges__WorkerPool__.mjs` (the caps per stage, the per-shard callback, `GrowIntersect`);
  - `VghLantern__ProjectedEdges__EdgeExtractor__.mjs`;
  - `VghLantern__ProjectedEdges__ConfigAccess__.mjs` (`RequireNumber`, `RequireWholeNumber`);
  - `VghLantern__ProjectedEdges__SvgLayer__.mjs` (the partial group);
  - `VghLantern__ProjectedEdges__ToolbarButton__.mjs` (the promote);
  - `Na__ProjectedEdges__Config.json` (`Config__Stages`, the Render Description).
- Changed elsewhere, in `02__Src__AppModules\`:
  - `01__AppCore\VghLantern__AppCore__StateManager__.js` (the lantern revision);
  - `01__AppCore\VghLantern__AppCore__Init__.js` (the reasons 'Hotkey' and 'Preview');
  - `20__System__LanternAssembly__EditorMode\VghLantern__LanternEditor__ViewportHost__2d__.js` (the chip listener);
  - `30__System__DrawingEditorMode\VghLantern__DrawingEditor__SheetPdfExporter__.js` (the `ForceRender('Pdf')` gate);
  - `40__System__DocumentPreviewMode\VghLantern__DocPreview__PdfExporter__.js` (the reason 'Pdf').
- The release:
  - `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (v0.10.8);
  - `VghLantern__Pwa__ServiceWorker__.js` (`2026-12-04-3`);
  - `VghLantern__README__.md`.
- PC-only, in the skill: `scripts\lantern_render_timing.py` (renders counted by `IsWorking` turning true, the stage
  times, the control, the free commit memory, `--expect`).


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.7 - 04-Dec-2026
### FIX | A drawing of the previous shape no longer stored under the new shape's key

Found while timing Build 2 of the progressive renderer plan (the next section), and fixed in the same release, before
Build 2's switch goes on: no release may carry a fault that writes a wrong drawing into a design.

---

#### WHAT WAS WRONG

- v0.10.6 opened the window. Its frame coalescer makes the 2D redraw, and with it `Pipeline__Sync`, wait for the next
  frame after an edit, while the edit changes the live lantern at once.
- `Pipeline__CollectJobs` keyed each job from the live lantern, but took the skeleton and bar set from the last
  `Sync`. A render that collected its jobs inside that window drew the previous shape and cached it under the new
  shape's key. Such a render starts when a queued render follows the one finishing, or when the 160 ms debounce fires
  during a slow drag step on a busy PC.
- `StoreOnLantern` then stored that drawing on the lantern with the new shape's fingerprint. The autosave (1.2 s)
  wrote it into the project file, and opening the project again restored it without rendering. Nothing rendered it
  again: its key counted as in hand.
- The probes (sandbox 3010__WalkersPalace, the Kitchen Lantern; front / plan / side segments):
  - with the cut lines on the main thread, the v0.10.6 path: Width 6300 and a clean render (146,549 cut lines;
    7089 / 8277 / 6493). Then, in one task, Width 6400 and a render. The render gave the 6300 drawing, and
    `ForceRender()` afterwards rendered nothing. A clean render at 6400 gives 147,384 and 6973 / 8088 / 6514;
  - with the cut lines in the workers: the same, and the console said "Stored with the project: 3 view(s), 21859
    segments" with the lantern at Width 6400;
  - saved and opened again in a fresh browser: Width 6400, the 6300 drawing restored, and no render;
  - drags: timing runs whose drags rendered during the steps ended on the drawing of the step before the last (6390:
    147,434 and 6993 / 7955 / 6559), one run in three with the switch on and all three with it off, on a busier PC.
- v0.10.5, the version on the live server, has no practical window. Its 2D host redraws straight from the solve, and
  `Sync` runs after the render, whose only wait (the profile outlines) is cached after the first load.
- v0.10.6 had not reached the live server (04-Dec-2026), so **only projects edited on a PC running v0.10.6 can hold a
  wrong block**, and v0.10.7 renders every stored drawing once more (below).

---

#### WHAT CHANGED

- **`VghLantern__ProjectedEdges__Pipeline__.mjs`:**
  - `Pipeline__Sync` captures the lantern at the moment it is called, beside the skeleton and bar set it belongs to:
    one `JSON.stringify` (`Pipeline__CaptureText`, new; the stored linework block left out, as the paused panes'
    snapshot leaves it out), a snapshot parsed from that text, and the stage key worked out from the snapshot.
  - `KeyFor`, `CollectJobs`, the wanted key, the in-flight check and the last surface seen use only those captured
    values, and `ModelStage__Build` stages the snapshot.
  - `StoreOnLantern` stores onto the live project lantern only when that lantern's key, worked out at store time,
    still equals the job's key. Otherwise the drawing stays in the cache, not stored; with `LogTimings` on, the
    console says so. The `IsProjectLantern` guard stays.
  - Unchanged: a request queues behind the render in progress; a render is cancelled only when nothing wants it (now
    by the captured keys); the abort reaches the cut lines; `ForceRender` joins the render in progress; the paused
    panes' snapshot path.
- **`VghLantern__ProjectedEdges__LineworkStore__.mjs`:** `MODEL_BUILD_TOKEN` is now `2026-12-04-stage-key-at-sync-v8`,
  with the staged geometry unchanged. `LineworkStore` refuses a stored block carrying another token, so every stored
  drawing renders once more and any drawing v0.10.6 stored under the wrong key is replaced. **The one-time cost: one
  render per stored lantern, the first time each project is opened on v0.10.7.**

---

#### CHECKED

- `node --check` on both files, and a byte check: LF, ASCII, and no tabs, arrow functions, template literals or
  classes.
- **The probes** (an agent testing server, the sandbox's 3010__WalkersPalace, the Kitchen Lantern):
  - Width 6400 and a render in the same task now gives the clean 6400 drawing (147,384 cut lines; 6973 / 8088 /
    6514), stored as such, with the cut lines on the main thread and in the workers;
  - saved and opened again: the file held Width 6400 with the 6400 drawing in every run, and a fresh reopen restored
    it in 5 page loads of 6. In the sixth the browser never requested the projected-edges config, which Bootstrap
    asks for before any render (the testing server's log), so the overlay never started; the PC was near its memory
    limit at the time.
- **Drags:** six timing runs after the fix, three each way, all ended on the clean 6400 drawing.
- The Node dev checks in the next section stage each lantern straight through `ModelStage__Build`, without `Sync` or
  the cache, so the fix cannot change them; they pass on this tree.

---

#### STILL OPEN

- **`ConfigAccess__Ready()` has no timeout.** It waits on the one request for `Na__ProjectedEdges__Config.json`,
  which Bootstrap makes when it loads. In one page load of six in the saved-and-reopen probe, on a PC near its memory
  limit, the browser never sent that request and the projected-edge overlay never started: nothing was restored,
  rendered or stored. The next page load was normal. A separate decision.
- If a 2D render ever waits (the first load of the profile outlines) and an edit lands during the wait, that render's
  capture is newer than its skeleton for one frame. The next frame's redraw syncs again, well inside the 160 ms
  debounce, so only a render started within that frame could take it. Not seen in testing.
- **The push order.** v0.10.5 and v0.10.6 carry the same `MODEL_BUILD_TOKEN`, so v0.10.5 would accept a wrong block in
  a project edited on a PC running v0.10.6 against the real mirror (the 8030 dev server, or 8031 on real data), if
  that project reached the live server before v0.10.7 did. With v0.10.7 live first, or pushed with it, such a block
  renders again the first time the project opens.

---

### PERFORMANCE | Progressive renderer Build 2: the cut lines in the workers

Adam, 04-Dec-2026, on the progressive renderer plan (`VghLantern__PLAN__ProgressiveRenderer__.md`): "Approve as
written". This is Build 2 of five: Stage 2 of the plan (section 4.2, option B).

---

#### WHAT WAS WRONG

- The cut lines between solids (a glaze bar cap meeting a hip, the hip flashing meeting the apex cowl) were found on
  the main thread. The pass took each pair in turn through three-edge-projection's `generateIntersectionEdges`,
  over three-mesh-bvh trees. On the Kitchen Lantern at the end of the timing drag (Width 6400: 147,384 cut lines from
  241 pairs) it took 8.4 to 9.1 s of a 9.5 to 10.4 s drawing. It yielded between pairs, but single pairs held the
  page for up to 1.2 to 1.3 s.

---

#### WHAT CHANGED

- **The kernel (`VghLantern__ProjectedEdges__IntersectKernel__.mjs`, new, no imports):** a line-for-line port of
  what the vendored pass runs, in the same arithmetic order. It ports:
  - three-mesh-bvh 0.9.9's `bvhcast` dual descent;
  - `ExtendedTriangle.intersectsTriangle`;
  - three-edge-projection 0.0.10's edge filters.

  Its tree is three-mesh-bvh's CENTER-split tree, built by `FlatBvh__BuildCentreSplit`, new in
  `VghLantern__ProjectedEdges__FlatBvh__.mjs`. The kernel gives the vendored pass's cut lines bit for bit, in the
  same order. Its header names the versions it ports and says why.
- **The intersect workers (`VghLantern__ProjectedEdges__IntersectWorker__.mjs`, new):** they import only the kernel
  and `FlatBvh`, and build their own trees.
- **The pool (`VghLantern__ProjectedEdges__WorkerPool__.mjs`):** a second job type on workers of its own, so a failure
  in either pool never switches the other off.
  - The pairs are cut into contiguous shards of roughly equal estimated cost, `Performance.IntersectShardsPerWorker`
    of them per worker (32), and dealt to whichever worker falls idle, heaviest first. The results are stitched back
    in pair order.
  - Each geometry crosses to a worker at most once per drawing. The copying is measured.
  - The shards are cut fine because a pair's cost cannot be read from its triangles. On the Kitchen Lantern the eaves
    against the glaze bar caps took 953 ms and found nothing. The caps against the apex cowl, at three times the
    triangles, took 95 ms. At 4 shards a worker the longest shard took 1,586 ms; at 32 it took 1,121 ms.
  - The clip job is unchanged.
- **`EdgeExtractor__ExtractIntersectionEdges` keeps its job and its signature.**
  - The main thread still plans exactly as the vendored pass walked: the box test, and the self lines reused once per
    geometry. The triangle work goes to the workers, and the main thread places the lines with the mesh transforms in
    the vendored order.
  - After the workers finish, `EdgeExtractor__BuildLeftBehindTrees` (new) builds the few trees the vendored pass
    would have built for itself: in practice the odd multi material part, which the prime leaves alone. Building a
    tree reorders that part's index, and the drawing reads the index afterwards, so this keeps the drawings the same
    to the bit. On 1235__OakVilla it is one tree, in under a millisecond.
  - A cancelled render is noticed between frames; a cancel is never a fallback.
- **The fallback rules:**
  - any failure in the workers other than a cancel sends that drawing's cut lines back to the vendored pass on the
    main thread, exactly as before; the console warns, and `IntersectionFallback` in the render's report says why;
  - a worker that will not load, or dies, is the environment: the intersect pool is switched off for the session,
    as the clip pool is. A shard the kernel refuses is the data: that lantern falls back, and the next tries the
    workers;
  - a failure in either pool never switches the other off;
  - the switch and the shard setting are read as required, outside the fallback, so a bad value stops the render
    with a message naming the setting instead of quietly sending every lantern to the main thread.
- **`ModelStage__PrimeBoundsTrees` still runs,** for the reason under TRIED AND REMOVED. A note at the function says
  why.
- **The switch:** `Performance.IntersectionsInWorkers` in `Na__ProjectedEdges__Config.json`, now `true`. Setting it
  to `false` (or `VghLantern__ProjectedEdges__Debug.Set('Performance', 'IntersectionsInWorkers', false)` in the
  console, live) puts the cut lines back on the main thread.
- **Debug:** `VghLantern__ProjectedEdges__Debug.CutLines()` finds the last drawn lantern's cut lines both ways and
  compares them (`DiffHarness__CompareLines`, new).
- **Logging:** with `LogTimings` on, the worker path adds a line of its own: "cut lines in 8 workers | N items in N
  shards | ...". The Pipeline's lines keep their wording.
- **Not changed by this build:**
  - the drawings (proved below);
  - the clip;
  - the Pipeline, beyond the fix in the section above;
  - the 3D.

  `MODEL_BUILD_TOKEN` moved for the fix above, not for this build: the cut lines in the workers change no staged
  geometry.

---

#### TRIED AND REMOVED

- **Skipping `ModelStage__PrimeBoundsTrees` while the cut lines run in the workers,** as the plan's section 4.2 had it
  (about 0.1 s a lantern, sliced a tree at a time).
  - The cut lines stayed bit for bit, but every test lantern's drawings gained or lost a few segments: 83 of the 105
    views differed. Whole lines flipped: both ridge edges in one plan (2 x 2.86 m), and a 2.06 m line down the roof
    slope in one side elevation; on 1235__OakVilla's side elevation a 1.7 m slope line appeared.
  - Building the trees reorders each geometry's index in place before the drawing is sampled, and the clip's hidden
    line ties fall by the order it meets the triangles. One lantern, compared four ways, showed it:
    - switch off against its own record: exact;
    - switch on with no Worker (the prime runs): exact;
    - switch on with the workers and the prime skipped: 4 segments gained.
  - The prime stays. The kernel's bounding box helper, made for the skip, went with it.

---

#### CHECKED

- `node --check` on every changed script, and the config parses. A byte check finds no control bytes, nothing over
  127, and no tabs, arrow functions, template literals or classes.
- **The kernel against the vendored routine** (`VghLantern__DevCheck__IntersectKernel__.mjs`, single thread): bit for
  bit, in the same order, on every test lantern.
- **The worker path against the main thread pass, in one process** (`VghLantern__DevCheck__CutLinesInWorkers__.mjs
  --cutlines --switch on`): all 35 test lanterns bit for bit, in the same order, with the same pairs. The 35 are the
  sandbox's 32 saved lanterns, across 21 jobs, and 3 variants of the 3010 Kitchen Lantern (pyramid, heavy and
  alternate). A cancel asked at 25 ms stopped the workers at 30 ms (51 ms on the final run, with five other checks
  sharing the PC). It wrote nothing to the self cache and left the pool on, and the next run was bit for bit.
- **The drawings.** Every test lantern was drawn the way the app draws it (stage, prime, sample, cut lines, three
  views) with the switch off: the v0.10.6 path, recorded. Each case below was then drawn in a fresh process, on the
  final code, and held to that record:
  - the cut lines bit for bit, in the same order, with the same pairs;
  - each view with no difference at 0.001 mm (`DiffHarness`), and exactly the same bits.

  | Case | Path taken | Lanterns | Views the same |
  |---|---|---|---|
  | Switch on, workers | workers, no fallback | 35 of 35 | 105 of 105 |
  | Switch on, no Worker | main thread, not tried | 35 of 35 | 105 of 105 |
  | Switch on, Worker refused | one fallback, then main thread | 35 of 35 | 105 of 105 |
  | Switch on, workers dying on their second message | one fallback, then main thread | 35 of 35 | 105 of 105 |
  | Switch off again | main thread | 35 of 35 | 105 of 105 |

  These checks stage each lantern straight through `ModelStage__Build`, without the Pipeline's `Sync` and its cache,
  so the fix in the section above cannot change them. On the release tree, with the fix in, the switch-on
  compare with the workers and the in-process check with the staged cancel (stopped at 30 ms) passed again.
- **The shard setting:** with the switch on, a value that is not a whole number of 1 or more (0, -4, 1.5, "32",
  null, missing) stops the render with a message naming the setting, rather than quietly sending every lantern to
  the main thread. With the switch off it is not read.
- **The demonstration job, 3256__MordorOrangery:** its three lanterns are among the 35, and each drew the same bits
  in all three views in every case above. In Node (`M3_2b`, against the record), their cut lines took:

  | Lantern | Cut lines | Main thread | Workers |
  |---|---|---|---|
  | Main Lantern | 109,027 | 7.7 s | 1.8 s |
  | Small Lantern | 60,791 | 4.7 s | 1.4 s |
  | Existing Lantern | 125,906 | 8.2 s | 1.6 s |
- **The testing server's smoke** on port 8043, on the release tree: clean. That is 617 requests, no load failures,
  nothing named in the code that would not work on the server, and every sign-in level and the design API answering.
- **Timing** (headless Edge, 3010__WalkersPalace's Kitchen Lantern, Width 6300 plus ten 10 mm steps; six single runs
  interleaved, switch off and on, so each pair saw the same load on a PC other sessions kept busy). Build 2's
  comparison, taken before the fix above:
  - the drawing was up to date 3.5 to 4.3 s after the last edit with the switch on, against 13.3 to 15.1 s with it
    off: 3.5 to 3.8 times sooner, pair by pair. v0.10.6, on a quieter PC, took 9.4 to 9.9 s;
  - the largest long task after the edits was 394 to 525 ms, against 1.5 to 1.8 s;
  - the cut lines took 1.9 to 2.3 s, against 11.5 to 13.1 s;
  - the prime still costs about 95 ms a lantern on the main thread, now the largest main-thread piece of the cut-line
    stage;
  - these runs' final drawings were taken before the fix, so they do not prove it; every one happened to end on the
    right drawing. They opened on a stored drawing rather than a render, so 4 self passes were not reused: 245 pairs
    against v0.10.6's 241.

  After the fix (the skill's script, six more runs interleaved the same way):
  - with the switch on, the drawing was up to date 3.7 to 4.6 s after the last edit, and the largest long task after
    the edits was 436 to 540 ms: the fix costs the shipped path nothing measurable;
  - with it off, 12.3 and 13.0 s, and once 27.1 s, when one task held the page for 12.9 s on a PC near its memory
    limit;
  - every run, both ways, ended on the clean 6400 drawing (147,384 cut lines; 6973 / 8088 / 6514).
  - The first version of the shared timing script stopped at the first idle moment, which now falls between a
    cancelled render and the final one. The corrected script, in the skill, timed this build.

---

#### STILL OPEN

- **The drag under load:** on a busy PC the drag's steps run 190 to 447 ms on either path, against about 114 ms on
  v0.10.6 on a quieter one, because renders now start between steps. That is the Pipeline's debounce, not this
  build.
- **The longest single pair sets the floor:** about 1.0 to 1.1 s in one worker on the Kitchen Lantern, even at 32
  shards a worker. Going lower means splitting one pair's descent across workers.
- **The prime still builds three-mesh-bvh trees on the main thread** (about 95 ms a lantern) for the index order the
  drawing depends on. Sorting the index the same way without the trees would need the drawings proved unchanged.
- **The hidden-line ties follow triangle order.** Where the hidden-line test ties, the clip decides by the order it
  meets the triangles, so anything that reorders a geometry's triangles (building a tree, a new builder, another
  staging order) can flip whole lines, as skipping the prime did. Making the ties independent of the order would
  change today's drawings: a separate decision.
- **The 4 self passes behind 245 pairs against 241** are not traced to their geometries.
- **The Lantern Designer MCP's NodeRunner** may lack `clipper2-js` in its import map, the gap this build's Node
  harness hit. That is for its owner.

Tested on the PC: the Node dev checks above (the kernel; the worker path against the main thread in one
process; the drawings of all 35 test lanterns in fresh processes, in all five cases, and again on the release tree),
and, on an agent testing server (port 8043, sandbox data), the stale-drawing and saved-and-reopen probes, the smoke
and headless Edge timing before and after the fix. Not yet tried by hand in the app: please try it on the testing
server, 8031.

---

#### FILES

- The fix, in `02__Src__AppModules\27__System__ProjectedEdges2d\`:
  - `VghLantern__ProjectedEdges__Pipeline__.mjs`;
  - `VghLantern__ProjectedEdges__LineworkStore__.mjs` (`MODEL_BUILD_TOKEN`).
- Build 2, new:
  - `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__IntersectKernel__.mjs`;
  - `...\VghLantern__ProjectedEdges__IntersectWorker__.mjs`;
  - `60__Dev__WebBuildUtils\VghLantern__DevCheck__NodeHarness__.mjs`;
  - `60__Dev__WebBuildUtils\VghLantern__DevCheck__IntersectKernel__.mjs`;
  - `60__Dev__WebBuildUtils\VghLantern__DevCheck__CutLinesInWorkers__.mjs`.
- Build 2, changed, in `02__Src__AppModules\27__System__ProjectedEdges2d\`:
  - `VghLantern__ProjectedEdges__EdgeExtractor__.mjs`;
  - `VghLantern__ProjectedEdges__WorkerPool__.mjs`;
  - `VghLantern__ProjectedEdges__FlatBvh__.mjs` (`BuildCentreSplit`);
  - `VghLantern__ProjectedEdges__ModelStage__.mjs` (a note at `PrimeBoundsTrees`, no code change);
  - `VghLantern__ProjectedEdges__DiffHarness__.mjs`;
  - `VghLantern__ProjectedEdges__Bootstrap__.mjs`;
  - `Na__ProjectedEdges__Config.json` (`IntersectionsInWorkers`, `IntersectShardsPerWorker`).
- The release:
  - `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (v0.10.7);
  - `VghLantern__Pwa__ServiceWorker__.js` (`2026-12-04-2`);
  - `VghLantern__README__.md`.
- PC-only, in the skill: `scripts\lantern_render_timing.py` (`--switch on|off`, and the wait for the last edit's
  render).


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.6 - 04-Dec-2026
### PERFORMANCE | Progressive renderer Build 1: one redraw per frame, only where it shows

Adam, 04-Dec-2026, on the progressive renderer plan (`VghLantern__PLAN__ProgressiveRenderer__.md`): "Approve as
written". This is Build 1 of five: Stage 1 of the plan (section 4.1).

---

#### WHAT WAS WRONG

- On every solve, and a slider drag makes one per input event, three hosts redrew with no frame coalescing, no
  visibility check and no guard against overlapping async renders:
  - the Lantern Editor's 2D panes;
  - its 3D panel;
  - the full-screen 3D View.
- The 3D View kept its surface alive between visits and rebuilt the whole model on every edit made in another mode.
- After every 2D render, the projection toolbar button worked out `Pipeline__Status()` twice per button, and each call
  serialises the lantern and measures every live surface.

---

#### WHAT CHANGED

- **Frame coalescer (`03__AppUtils\VghLantern__AppUtils__FrameCoalescer__.js`, new; one script tag in `index.html`):**
  - However many times a surface asks within a frame, it redraws once, on the next animation frame, with the latest
    shape.
  - A request made during an async redraw earns one more redraw when that one finishes, so a surface never has two
    redraws in flight.
  - A surface that is not on screen is marked dirty instead of redrawn, and catches up once when shown.
- **The 2D panes (`VghLantern__LanternEditor__ViewportHost__2d__.js`):** solves redraw through the coalescer, and only
  while the Lantern Editor is current. The coalesced redraw is still `Redraw()`, so the v0.10.4 pause still draws its
  snapshot. Mount redraws on every entry to the editor, so a skipped redraw needs no catch-up.
- **The 3D panel (`VghLantern__LanternEditor__ViewportHost__3d__.js`):** solves rebuild through the coalescer, and only
  while the panel is shown in the Lantern Editor. Showing the panel again (`Resize`) or a change of mode catches up
  once.
- **The 3D View (`VghLantern__Viewport3d__Layout__.js`):** solves rebuild through the coalescer, and not at all while
  another mode is current. Init already redraws the kept surface on every entry, so nothing is lost.
- **The projection toolbar button (`VghLantern__ProjectedEdges__ToolbarButton__.mjs`):** `Sync()` works out
  `Pipeline__Status()` once per update and shares it with every button, and does nothing when no button is on screen.
- **Not changed:** the drawings and the 3D output (the same redraws happen, only fewer of them), the projection,
  `MODEL_BUILD_TOKEN` and the Pipeline.

---

#### CHECKED

- `node --check` on every changed script. The testing server smoke on port 8041 was CLEAN: 611 requests, 0 load
  failures, 0 files that would not work on the server, and all four sandbox sign-ins 200.
- In headless Edge on 8041 (`3010__WalkersPalace`, Kitchen Lantern):
  - **Burst:** five Width edits inside one task gave 5 solves and 2 Env2d redraws (one per pane). Before this change
    that was 10 redraws and 5 full 3D rebuilds.
  - **The v0.10.4 pause, re-run:**
    - paused, ten steps gave 0 Env2d redraws and 0 projection events, the hold was on, and the 3D panel was current;
    - a view tab while paused drew the snapshot in both panes;
    - a dimension click while paused showed the toast;
    - Play gave one live redraw per pane and exactly one projection.
  - **Hidden 3D View:** three edits in the editor after a visit left the kept 3D View surface unbuilt, and it was
    current again on entry.
  - **3D panel switched off:** an edit left it unbuilt, and switching it back on caught it up.
  - No page errors.
- **Timing** (`lantern_render_timing.py`, three runs each, both on the same shape: Width 6300, 147,384 cut lines from
  241 pairs):

  | Measure | v0.10.5 | v0.10.6 |
  |---|---|---|
  | Main thread per slider step | 104 ms | 105 ms |
  | Env2d redraws per step | 2.0 | 2.0 |
  | Projection after the run | 10,448 ms | 9,530 ms |
  | Largest long task | 1,337 ms | 1,201 ms |

  The standard run steps every 60 ms, slower than a frame, so it has nothing to coalesce: per-step cost is unchanged,
  as expected. The projection is not touched by this build. Its 9 % drop came with an equal drop in the intersection
  pass, which this build cannot reach, so it is machine state between the two sessions and not a gain claimed here.
  The gains are in bursts and hidden surfaces (above).

---

#### STILL OPEN

- Two header comments are stale and left alone for a separate decision: `Viewport3d__Layout__GetSurface` ("The drawing
  editor prefers this surface for the sheet's 3D view") and `ViewportHost3d__GetSurface` ("The drawing editor captures
  a snapshot from this surface"). Nothing in the Drawing Editor calls either: the sheet renders its own snapshot
  surface, so skipping hidden rebuilds cannot stale a sheet.

Tested on the PC: the 8041 agent testing server only (sandbox data), in headless Edge; not yet on Adam's 8031.

---

#### FILES

- New: `02__Src__AppModules\03__AppUtils\VghLantern__AppUtils__FrameCoalescer__.js`.
- Changed:
  - `index.html` (one script tag);
  - `02__Src__AppModules\20__System__LanternAssembly__EditorMode\VghLantern__LanternEditor__ViewportHost__2d__.js`;
  - `...\VghLantern__LanternEditor__ViewportHost__3d__.js`;
  - `02__Src__AppModules\25__System__Viewport3dMode\VghLantern__Viewport3d__Layout__.js`;
  - `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__ToolbarButton__.mjs`;
  - `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (v0.10.6);
  - `VghLantern__Pwa__ServiceWorker__.js` (`2026-12-04-1`).
- PC-only, in the skill: `scripts\lantern_render_timing.py`, the timing harness every build of this plan uses.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.5 - 01-Dec-2026
### FIX | Upgrade 3D cross section cap fill and profile pipeline to Clipper2 2D boolean union

Adam, 01-Dec-2026: "We recently made a vast improvement to the cross section rendering on ValeVision 3D and TrueVision 3D.
I want to implement this new improved section cut and fill system to Vale Lantern Designer. Carefully 1. figure out the
difference 2. Upgrade the lantern designer code to match."

---

#### WHAT WAS WRONG

- `02__Src__AppModules\26__System__CrossSectionView\VghLantern__CrossSection__CapGeometry__.mjs` (ported from
  ValeVision3D v1.0.0 on 05-Aug-2026) carried the older cap triangulation pipeline that ValeVision3D v2.99.17 and
  TrueVision3D v2.190.3 replaced on 30-Nov-2026:
  1. `TriangulateLoops` tested loop nesting depth on a single corner vertex (`Points[0]`) with a naive ray-casting
     `PointInLoop` check that had no boundary tolerance. Flush or overlapping lantern solids (glaze bar caps on cores,
     trims on beams, butt-jointed hip/ridge junctions, finials on ridge blocks) could be misclassified as interior holes,
     producing phantom bridge triangles across empty space or dropped fills.
  2. `ChainLoops` iterated `segmentCounts.keys()` once per unique key, dropping forward edge multiplicity, did not prune
     dead-end open fins before walking, and popped arbitrary outgoing edges at branch vertices instead of splitting simple
     cycles cleanly.
  3. `WeldAndCancel` only cancelled exact endpoint-to-endpoint opposing pairs, leaving T-junctions split with internal
     seam lines and overlapping cut polygons instead of clean boolean unions.
  4. `ExtractMeshSegments` did not guard singular (`det === 0`) transforms or flip world-space triangle normals for
     mirrored (`det < 0`) component instances, and earcut output had no degenerate-triangle or centroid-inside guard.

---

#### WHAT CHANGED

- **New pure 2D cap polygon module (`VghLantern__CrossSection__CapPolygonOps__.mjs`):** ported from ValeVision3D v2.99.17
  (`Na__CrossSectionView__CapPolygonOps__.js` / TrueVision3D v2.190.3) in VghLantern house style, importing the
  existing vendored `04__Src__Dependencies__VersionLocked\03__Vendor__Clipper2Js__v0.9.0\fesm2020\clipper2-js.mjs` by
  direct relative path for browser and Node parity:
  1. `WeldAndCancel` preserves forward edge multiplicity so shared boundary vertices keep balanced in/out degree.
  2. `ChainSimpleLoops` iteratively prunes dead-end open chains, picks the sharpest-right turn at branch junctions
     (keeping solid material on the right), and splits revisited stack vertices immediately into strictly simple loops.
  3. `ClassifyAndUnionLoops` distinguishes solid contours from true interior voids using a strict horizontal scanline
     interior point (`StrictInteriorPoint`), three-state boundary-aware inclusion (`PointInLoopWhere`), full-vertex
     enclosure check (`AllVerticesInsideOrOn`) and winding-sign parity; then unions all solids and voids via Clipper2
     `Clipper64` (`ClipType.Union`, `FillRule.Positive`) on centred safe integers, tidies output rings in exact integer
     maths (`CleanIntegerRing`), filters sub-10-micron numerical hairlines while preserving thin glass and aluminium
     profiles at the configured 20 mm2 minimum loop area, and pairs genuine holes with their smallest enclosing outer ring.
- **Upgraded cap geometry engine (`VghLantern__CrossSection__CapGeometry__.mjs`, v1.0.0 -> v1.1.0):**
  1. Guards singular transforms (`Math.abs(det) < 1e-12`) and flips `SCRATCH_NORMAL` for mirrored (`det < 0`) instances
     in `ExtractMeshSegments`.
  2. Delegates 2D welding, simple-loop chaining, Clipper2 union and hole assignment to
     `VghLantern__CrossSection__CapPolygonOps__.mjs`.
  3. Replaces `TriangulateLoops` with `TriangulatePolygons` (skipping degenerate triangles `< 1e-10` and checking every
     triangle centroid against its outer contour and holes), and emits profile outlines from all unioned outer and hole
     rings. Public API (`Compute`, `PlaneBasis`) and `Na__CrossSection__Config.json` remain unchanged.

---

#### CHECKED

- `node --check` on `VghLantern__CrossSection__CapPolygonOps__.mjs`, `VghLantern__CrossSection__CapGeometry__.mjs` and
  `VghLantern__Pwa__ServiceWorker__.js`; `VghLantern__AppConfig__Main__.json` parses cleanly; ASCII-only and house-style
  audit (no arrow functions, template literals, classes or em dashes).
- Headless Node geometry suite (14 of 14 passed) against the exact shipped modules and vendored Three.js r184 +
  Clipper2 v0.9.0: flush glaze bar cap on core, T-junction beam/stem merge, overlapping butt-jointed solids,
  corner-touching bowtie, hollow extrusion with interior core, solid buried inside solid, mirrored (`det < 0`) instance,
  singular (`det === 0`) transform, dangling single-sided open fin, thin 4 mm glass and 2 x 15 mm aluminium drip,
  concave U-channel, longitudinal cut with helper subtree exclusion, partially overlapping reversed-normal solid, and
  500 km world offset.
- Testing server smoke check on port 8041: CLEAN (610 requests, 0 load failures, 0 named-in-code files that would not
  work on the server, health 200, all four sandbox sign-ins 200).
- Not checked in a live browser (handed over for Adam to inspect in the 3D View).

---

#### FILES

- App: `02__Src__AppModules\26__System__CrossSectionView\VghLantern__CrossSection__CapPolygonOps__.mjs` (new),
  `02__Src__AppModules\26__System__CrossSectionView\VghLantern__CrossSection__CapGeometry__.mjs`,
  `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (v0.10.5),
  `VghLantern__Pwa__ServiceWorker__.js` (`2026-12-01-1`).


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.4 - 26-Nov-2026
### FEATURE | Pause and play toggle for drawing regeneration in the Lantern Editor

Adam, 26-Nov-2026: "Redrawing can be painfull when using the configurator so add a toggle to pause the drawings
regernation so when someone is using it they can hit pause to make the configurator feel less sticky as even with the
debounce the drawings are slow to process and hold up the viewing and inspecting and additional parameter tweaks
uncessarily ... when in the pause state give it a muted red background so its obvious drawings rendering is paused."

---

#### WHAT WAS WRONG

- Every edit (every slider input while dragging) redraws both 2D panes through Env2d, and 160 ms after the last edit
  the ProjectedEdges realtime loop runs a full projection of three views. On the 8041 sandbox (`3010__WalkersPalace`,
  built-in browser pane) one projection took about 10.7 s, in main-thread pieces up to 1.2 to 1.4 s, which is what
  held up 3D orbiting and the next tweak.

---

#### WHAT CHANGED

- **The toggle (`VghLantern__LanternEditor__ViewportHost__2d__.js`, `VghLantern__LanternEditor__Styles__Main__.css`):**
  a chrome-less 22 px button at the right-hand end of the UPPER view-tab strip, with the state-driven SVG
  `01__AppAssets__VghLantern\07__UiIcons__ViewportControls\Icon__DrawingRegen__PausePlay__.svg` inlined (fetched once,
  DOMParser and importNode, a text label if the fetch fails). The host sets only `data-vgh-drawing-state` on its root:
  `live` (pause bars), `busy` (pause bars plus a sweep while a projection runs) and `paused` (play triangle on muted
  red `#ad5a5a`).
- **Pause:** both panes draw one SNAPSHOT (the solved skeleton and bar set, and a deep clone of the lantern; the stored
  linework block is carried by reference), and the projection's automatic renders are held. Edits mutate the live
  lantern in place, so a clone is what keeps the frozen panes and their linework consistent. View tabs, Split 2D, a
  remount and a finial that finishes loading still draw, from the snapshot. The 3D panel and the controls carry on.
- **What is never paused:** another lantern (tab, Duplicate, another project) is drawn once and the pause carries on;
  entering any mode outside `KeepPausedInModes` (Lantern Editor, 3D View) resumes first, so a paused drawing never
  reaches the Drawing Editor, Specification, Client Doc or Preview and Send. A click on an editable dimension of a
  paused pane is stopped and a toast says why. The pause lives in memory only: every page load starts live.
- **Play:** releases the hold and redraws both panes from the live lantern, which schedules exactly one projection.
- **ProjectedEdges (`VghLantern__ProjectedEdges__Pipeline__.mjs`, `...Bootstrap__.mjs`):** a per-reason hold on
  AUTOMATIC renders (`SetAutoRenderHeld(reasonKey, isHeld)`, `IsAutoRenderHeld()` on `window.VghLantern__ProjectedEdges`).
  The first hold cancels only a render ScheduleAuto started; an automatic render waiting in the queue re-checks it
  when it wakes; releasing the last hold renders what the surfaces are owed. Renders a person asks for (Render Lines,
  the Drawing Editor button, Alt+Shift+R, the Preview and Send gate) are never held. A new window event
  `vghlantern-projectededges-working` (`detail.IsWorking`) fires at each render's start and end, for the busy sweep;
  the CHANGED event and the toolbar button are unchanged. `StoreOnLantern` now writes only into a lantern object the
  open project holds, so a render of a frozen clone never marks the project dirty. The four v0.10.2 queue guarantees
  are kept.
- **Config (`Na__LanternEditor__Config.json`):** `VghLantern__LanternEditor__Config__DrawingPause` (Enabled, IconPath,
  labels, titles, fallback text, the toast, KeepPausedInModes, with Notes). Enabled false leaves the 2D exactly as it
  was.

---

#### CHECKED

- `node --check` on the host, Pipeline, Bootstrap and service worker; both JSON files parse, ASCII only.
- Testing server smoke on port 8041: CLEAN (608 requests, 0 load failures, 0 files that would not work on the server,
  all four sandbox sign-ins 200).
- One scripted pass in the built-in browser pane on 8041 (`3010__WalkersPalace`, AppAdmin), with instrumented Env2d
  renders, the working event and long tasks:
  - live, ten width steps 60 ms apart: 20 Env2d renders, one projection of 10.65 s, 10.5 s of long tasks in total
    (largest 1.2 s); 1.46 s of long tasks inside the 1.3 s of edits themselves.
  - paused, the same ten steps: 0 Env2d renders, 0 projection events, the hold on, the 3D panel current with the last
    solve; 0.91 s of long tasks inside the edits and none afterwards. The editor's 3D rebuild alone measured 103 to
    179 ms a step.
  - paused, a view tab and Split 2D: 4 redraws, all from the snapshot, 0 projections; the frozen front elevation read
    6100 while the live lantern was 6200.
  - paused, a real click on the depth dimension: no input opened, the toast shown.
  - Play: 2 redraws (one per pane, both live), exactly one automatic projection (10.8 s), states live, busy, live;
    the front elevation then read 6200.
  - paused then Drawing Editor: resumed and released at once; paused then 3D View: still paused and held; back in the
    editor the strip was rebuilt with the SVG in its paused state. Paused lantern-tab switch: redrawn once for the new
    lantern, still paused.
- Not checked: the fetch-failure text fallback; Firefox or Safari (the SVG's `@supports` swap covers CSS `d`).

Tested on the PC: the 8041 agent testing server only (sandbox data); not yet on Adam's 8031.

---

#### FILES

- App: `02__Src__AppModules\20__System__LanternAssembly__EditorMode\VghLantern__LanternEditor__ViewportHost__2d__.js`,
  `...\VghLantern__LanternEditor__Styles__Main__.css`, `...\Na__LanternEditor__Config.json`,
  `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__Pipeline__.mjs`,
  `...\VghLantern__ProjectedEdges__Bootstrap__.mjs`,
  `01__AppAssets__VghLantern\07__UiIcons__ViewportControls\Icon__DrawingRegen__PausePlay__.svg` (new),
  `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (v0.10.4),
  `VghLantern__Pwa__ServiceWorker__.js` (`2026-11-26-9`).


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.3 - 26-Nov-2026
### FEATURE | Hip eaves corner closure (`48_2111`) and dressed hip apex lead cowl (`48_2131`)

Adam, 26-Nov-2026: "Next we need to build out the hip like shown on the plan view image img 01 and img 02, we need to
close off the end of it too. 1. Study other Max model lanterns as you need to extend/trim those elements in the lantern
editor to build out the end, but then insert a 12mm plywood board cut to the contours of the hip assembly profile.
2. Img 03 shows the messy open end. 3. Then finish the lead over it to create a sealed lead envelope covering the piece."

---

#### WHAT WAS WRONG

- Both `HipBlocking` (`48_2101`) and `HipFlashing` (`48_2121`) stopped on a single square cut at the hip foot line,
  leaving a triangular notch short of the 90 degree outer glazing eaves corner in Plan (`img 01`) and an indented eaves
  line in elevation and 3D (`img 02`).
- The open square end exposed the hollow T-channel inside `HipBlocking` and the open 2 mm U-shell of `HipFlashing`
  (`img 03`), which previously had to be manually extended, mitred, capped, and closed in SketchUp Max Models
  (confirmed in `57079__Mordaunt`).

---

#### WHAT CHANGED

- **Single source of truth (`VghLantern__HipSystem__Index__.json` + `VghLantern__AppData__HipSystemLoader__.js`):**
  Added `VghLantern__HipSystem__EndTreatments.EavesCornerClosure` holding `Enabled`, `CapBoardThicknessMm` (`12.0`),
  `LeadEnvelopeThicknessMm` (`2.0`), `FallbackGlazingOuterFaceOffsetMm` (`36.0`), `BlockingNoseSectionXMm` (`24.886`),
  `FlashingWingRootSectionXMm` (`29.736`), `SoftEdgeMaxAngleDegrees` (`20.0`), and `EndCapBoardSpec`
  (`ProductCode: "48_2111"`, `"Hip End Cap Board (12mm Plywood)"`, `"12mm Marine Plywood"`).
- **One geometry brain (`VghLantern__Geometry__HipAssembly__.js`):**
  Added `CornerClosureConfig`, `MemberBasis`, `EavesCornerPlanes`, `BuildCornerClosureSolids`, and
  `TransformSolidToModel`. For every hip, all three eaves parts are computed once as closed manifold n-gon polyhedra
  in right-handed hip-local coordinates (`Origin = hip.Start`, `X = Across`, `Y = Up`, `Z = Along`) against the two
  vertical plumb planes at the outer glazing eaves lines (`outboardMm = CapExtensionAlongPitchMm * cos(p) +
  GlazingOuterFaceOffsetMm * sin(p)`):
  - `blocking` (`48_2101`): extended and V-mitred 14 mm inboard (2 mm lead + 12 mm plywood) of both outer eaves planes.
  - `endCapBoard` (`48_2111`): 12 mm marine plywood cap board cut to the pitch-adapted hip contour from 2 mm to 14 mm
    inboard, clamped cleanly above the wing underside across 10 to 45 degree pitches.
  - `flashing` (`48_2121`): unified watertight 2 mm sealed lead envelope running straight down the hip to the 90 degree
    outer eaves corner with zero exterior seam line, closed 2 mm vertical front cheeks, inner wall stopping flush on the
    plywood board at 2 mm inboard, and a 2 mm underside sole wrapping cleanly beneath the plywood to 14 mm inboard.
- **3D render pipeline (`VghLantern__Env3d__MeshBuilder__HipAssembly__.mjs`):**
  Added `BuildPolyhedronSetMesh` (welded BufferGeometry triangulating concave n-gons in each face's 2D plane via
  `THREE.ShapeUtils.triangulateShape` with outward winding verification and PickIndex registration), rendering
  `blocking`, `endCapBoard` (plywood material), and `flashing` for both the 3D viewport and 2D ProjectedEdges.
- **SketchUp export (`Na__SketchUpExport__Config.json`, `VghLantern__SketchUpExport__Encoders__RidgeAndHips__.js`):**
  Bumped payload `SchemaVersion` from `1.2.0` to `1.3.0` (accepted by `Na__ValeLantern` major version `1`), added tag
  `VGH__15b__Hip__EndCapBoard` and naming `HipEndCapBoard__{Index}`, and emitted `blocking`, `endCapBoard`, and
  `flashing` as shared closed-manifold component definitions (`Kind: 'instance'`) across symmetric hips with dihedral
  soft/smooth edge hints.
- **Takeoff and caches (`VghLantern__Geometry__QuantityTakeoff__.js`, `VghLantern__ProjectedEdges__LineworkStore__.mjs`):**
  Added counted component rows `hipEndCapBoard` (`48_2111`, count = hip count) and `hipApexCowl` (`48_2131`, count = 2 on
  hipped ridge lanterns, 1 on pyramids) and bumped `MODEL_BUILD_TOKEN` to `2026-11-26-hip-apex-cowl-v7`.
- **Hip apex lead cowl (`VghLantern__Geometry__HipApexCowl__.js`, `VghLantern__Env3d__MeshBuilder__HipApexCowl__.mjs`):**
  Added `VghLantern__HipSystem__EndTreatments.ApexCowl` (`ProductCode: "48_2131"`, `"Hip Apex Lead Cowl"`). Solves each
  hip apex weathering piece as a 360 degree closed manifold 2 mm beaten-lead shell from a 2D plan blank (`OuterRadiusMm:
  198.0`, `SideRadiusMm: 175.0`, vertical ridge-lead cut at `u = -70.0 mm` stepping `8.0 mm` inward at the ridge flashing
  apron edge `|v| = 91.0 mm` into a `42.0 mm` filleted return tongue on the glass bay, physical rib foreshortening arching
  upward over every glaze bar cap and hip roll, 0.25 mm 1D cubic-B-spline pre-filleted section envelopes with tight
  `2.75`-tan beaten cheek slopes, and sub-triangle chord clearance verification). Consumed identically by Env3d (smooth
  top-sheet normals, crisp 2 mm hem), ProjectedEdges (`ModelStage`), QuantityTakeoff, and SketchUpExport (`VGH__16b__Hip__ApexCowl`).
- **PC-only testing and MCP tooling (`VghLantern__TestServer__Overlay__.js`, `96__Dev__McpServer__Python/`):**
  Added sandbox-only one-shot URL automation (`testserver_autosignin`, `testserver_open_project`, `testserver_show_3d`)
  to the testing server overlay (never active in `--real` mode, stripped from the URL on load) and added MCP tools
  `vgh_lantern_test_smoke` and `vgh_lantern_test_open_admin` (MCP v1.2.0, 16 tools).

---

#### CHECKED

- `node --check` passed on all modified `.js` and `.mjs` files; all modified JSON files parse with pure ASCII.
- Node manifold and flushness check across 5 configurations (`6000x2500` at 10, 22.5, 29.5 deg; `2500x6000` at 22.5 deg;
  `3000x3000` Pyramid at 45 deg): all 60 solids passed `V-E+F=2`, 0 open edges, 0 duplicate edges, max face non-planarity
  `< 0.01 mm`, positive volume, `0.000 mm` flushness against the outer glazing eaves planes, and shared 4-hip definitions.
- All 7 DevChecks (`RidgeAndHips` extended with manifold + shared-definition checks, `EavesExtension`, `MaterialSsot`,
  `SettingOut`, `GlazingPanels`, `RidgeEndCapAndFinial`, `AssetRegistryAndBarEndCap`) and `lantern_geometry_probe.cjs`
  (16/16 setting-out checks): all PASSED.
- MCP `--check` (v1.2.0, 16 tools, app v0.10.3, SketchUp schema v1.3.0) and `vgh_lantern_export_sketchup` on sandbox
  `3010__WalkersPalace`: PASSED (`HipBlocking__L2026_P225`, `HipFlashing__L2026_P225`, `HipEndCapBoard__P225_T12`).
- Isolated testing server smoke check on port 8039 (`vgh_lantern_test_smoke`): CLEAN, 604 crawled requests, 0 deploy-check
  404s, 0 missing files, 0 API errors, all 4 sandbox permission levels pass.
- Headless Edge verification on port 8039 (`3010__WalkersPalace`): auto-login as `AppAdmin`, auto-open project, and 3D
  toggle worked cleanly; measured live WebGL bounding boxes (`Glazing` max = `HipFlashing` max to `0.000 mm`,
  `HipEndCapBoard` inset `2.000 mm`, `HipBlocking` inset `14.000 mm`); inspected 3D sealed close-up, cutaway close-up
  showing the 12 mm plywood board, and 2D Plan/Elevation; visited `3D View`, `Drawing Editor`, and `Specification`
  (`Hip End Cap Board` / `48_2111` shown): 0 page errors, 0 overlay problems.

---

#### FILES

- App: `index.html`,
  `06__Data__LanternProfileLibrary\48_2000__HipElements__Profiles\VghLantern__HipSystem__Index__.json`,
  `02__Src__AppModules\02__AppData\VghLantern__AppData__HipSystemLoader__.js`,
  `02__Src__AppModules\04__MathUtils__LanternGeometry\VghLantern__Geometry__HipAssembly__.js`,
  `02__Src__AppModules\04__MathUtils__LanternGeometry\VghLantern__Geometry__HipApexCowl__.js`,
  `02__Src__AppModules\04__MathUtils__LanternGeometry\VghLantern__Geometry__QuantityTakeoff__.js`,
  `02__Src__AppModules\06__Env3d__ThreeRenderPipeline\VghLantern__Env3d__MeshBuilder__HipAssembly__.mjs`,
  `02__Src__AppModules\06__Env3d__ThreeRenderPipeline\VghLantern__Env3d__MeshBuilder__HipApexCowl__.mjs`,
  `02__Src__AppModules\06__Env3d__ThreeRenderPipeline\VghLantern__Env3d__RenderPipeline__.mjs`,
  `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__ModelStage__.mjs`,
  `02__Src__AppModules\27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__LineworkStore__.mjs`,
  `02__Src__AppModules\80__System__SketchUpExport\Na__SketchUpExport__Config.json`,
  `02__Src__AppModules\80__System__SketchUpExport\VghLantern__SketchUpExport__PayloadBuilder__.js`,
  `02__Src__AppModules\80__System__SketchUpExport\VghLantern__SketchUpExport__Encoders__RidgeAndHips__.js`,
  `02__Src__AppModules\02__AppData\VghLantern__AppConfig__Main__.json` (v0.10.3),
  `VghLantern__Pwa__ServiceWorker__.js` (`2026-11-26-8`).
- PC-only dev/testing: `60__Dev__WebBuildUtils\VghLantern__DevCheck__SketchUpExport__RidgeAndHips__.cjs`,
  `80__Testing__LocalTestServer\VghLantern__TestServer__Overlay__.js`,
  `96__Dev__McpServer__Python\Na__LanternDesignerMcp__Tools__Testing__.py`,
  `96__Dev__McpServer__Python\Na__LanternDesignerMcp__Server__Main__.py`,
  `96__Dev__McpServer__Python\README__LanternDesignerMcp__.md`.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.2 - 28-Oct-2026
### BUGFIX | The Drawing tab "hang": projected linework lost when a render was interrupted

Adam: "I want you to test why there seems to be a significant hang when pressing on the drawing tab. It seems to get
stuck for sometimes 5 to 10 minutes, even though the individual drawings can clearly be seen regenerated in the actual
configurator tab. When you go to the actual layout drawing tab, it will just hang for absolutely ages." Asked for tests,
and for memory, callbacks and promises to be checked.

---

#### WHAT WAS WRONG

Nothing in the Drawing Editor itself: on a settled lantern the sheet composes in 0.3 s (1.1 s at four times slower
CPU), and twenty visits leaked no WebGL context and no heap. The hang was the projected linework never arriving,
because the realtime projection (`27__System__ProjectedEdges2d`) lost renders. Three faults together:

- **A render asked for while another ran was refused, and nothing asked again.** `RenderAll` returned "busy" at once.
  Opening the Drawing tab mounts three new frames; each asked for linework not yet in hand, which cancelled the render
  in progress and asked for a new one 160 ms later, while the cancelled one was still winding down. Refused. The
  sheet then showed no linework, and the status read 0 of 3, for as long as anyone waited (40 s and 90 s watched).
  The same happened in the Lantern Editor whenever a second edit landed mid render.
- **A cancel did not stop the expensive part.** The intersection pass (the cut lines between solids, two thirds of a
  render) took no abort signal, so a cancelled render ran it to the end with the interface held in long tasks: 3.2 s
  at full speed after a second edit, about 28 s at four times slower CPU, where a click on the Drawing tab was handled
  5.8 s late.
- **Opening the Drawing tab cancelled the very render it needed.** The realtime loop assumed whatever was in flight was
  for a stale shape, but the new frames wanted the same lantern and views.

Also found:
- `ForceRender`, the gate in front of Preview and Send and Alt+Shift+R, said a render in progress was "joined" but
  returned at once (0 ms, 0 of 3 views): Preview and Send could compose its pack before the linework existed.
- The set of lantern shapes already offered their stored linework kept every shape edited, each a 2 to 3 kB key, for
  as long as the page stayed open: a slow leak.
- A clip worker that failed to load never answered and its promise never settled, which would have held the
  projection "in progress" for the rest of the session (found reading the code; not seen on the PC or the live site,
  where the worker files are served as JavaScript).

---

#### WHAT CHANGED

- `RenderAll` queues behind a render in progress and then collects its jobs afresh: nothing left to do means it
  returns at once, a cancelled render's newer shape is drawn by it. Never refused.
- The realtime loop cancels a render in progress only when it is not already producing what every live surface wants
  (the keys in flight are recorded when a render starts).
- The time slicer takes the abort signal and every tick is a cancellation point, so the intersection pass stops
  between two pairs of meshes.
- `ForceRender` joins: it resolves once the linework exists.
- The restored lantern keys are bounded like the caches: `Performance.MaxRestoredLanternKeys` 32.
- The pooled clip run rejects when a worker errors, and the view is retried on the main thread.

---

#### CHECKED

- `node --check` on the four changed modules and the service worker; both changed JSON files parse; ASCII only.
- A Playwright harness on my own testing server (port 8039, sandbox data, headless Edge): the 3 lantern demo job,
  editor settled, then the Drawing tab; the same with an edit just before the click; a second edit mid render;
  `ForceRender` mid render; five Drawing and Editor round trips; stepping through the lanterns on the sheet. Before
  and after, the before served from git HEAD to the browser only (the files the live site runs), at full speed and
  with the CPU slowed four times:

| Case | Before | After |
|---|---|---|
| Edit, Drawing tab 0.6 s later | no linework, 0 of 3 after 40 s | 3 of 3, 6.9 s after the click |
| Same, CPU four times slower | no linework after 90 s; thread held 28 s | 3 of 3, 31 s after the click (one render) |
| Second edit mid render | thread held 3,219 ms; no linework after 60 s | released in 85 ms; new shape drawn in 6.3 s |
| `ForceRender` mid render | returned in 0 ms with 0 of 3 | returned in 6.4 s with 3 of 3 |
| Settled lantern, Drawing tab | 0.3 s | 0.3 s |

- The testing server's smoke on my copy: CLEAN, 604 requests, no load failures, sign-in at all four levels.
- Not tried by hand in a visible browser: Adam to try it on his 8031.

---

#### STILL OPEN

- The intersection pass itself is the remaining wait: 4.9 s for the first lantern of the 3 lantern demo job on the
  office PC, about 30 s at four times slower CPU, in uninterruptible pieces of up to 0.8 s (up to 5 s slower). Most of
  it is the 22,848 triangle trim mesh against the structural members and the lead (one pair alone 0.8 s, finding no
  cut line). Making it cheaper, or moving it off the main thread, is a separate decision.
- The demo designs' stored linework predates `2026-10-20-glazing-panels`, so each is re-rendered once on opening, as
  intended after a token bump.

---

#### FILES

- Changed: `27__System__ProjectedEdges2d\VghLantern__ProjectedEdges__Pipeline__.mjs` (the queue, the keys in flight,
  the cancel test, the bounded restored keys), `__Scheduler__.mjs` (the abort-aware slicer), `__ToolbarButton__.mjs`
  (`ForceRender` joins), `__WorkerPool__.mjs` (a worker error settles the pooled run), `Na__ProjectedEdges__Config.json`
  (`MaxRestoredLanternKeys`); AppVersion 0.10.2; service worker `2026-10-28-1`.
- Unchanged: the geometry, `MODEL_BUILD_TOKEN`, the drawings' linework, the Drawing Editor, the PDF and the SketchUp
  payload.

---


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.1 - 21-Oct-2026
### FEATURE | 3D View Measure Tool: Vertex to Vertex and Face to Face, with Polycam's axis snapping

Adam: "Add a dimension tool section to the 3D Tab menu - Vertex to vertex measurement tool - Face to face measurement
tool - Measure in 1mm but have the ability to also change to 0.00mm default is whole mm, the smaller is for more
foresnic work - I need this to aduit the test models to ensure dimensions are correct." Polycam's dimension tool is
the model for the interaction ("it clearly shows you with that purple ray how far off you are, but if you select close
enough to the planar parrall point it givs you a perfect straight dimension (Key for us with accuracy)"), SketchUp's
colours for the axes ("in 3js Axis X = Red , Z = Green , Y = Blue (Up)"), "a Box around the target vertex like
autocad style", and TrueVision's measure tool for the graphics ("copy all of the measurement tool graphics accross
(SVG) To this project").

Planned first (`VghLantern__PLAN__MeasureTool3d__.md`), then four questions, each answered with the recommendation:
Face to Face also snaps square to the first face; a finished dimension takes the TrueVision look; the cut faces of a
cross section measure too; every visit opens at whole millimetres.

---

#### WHAT IT IS

- A **Measure** section in the 3D View Tools menu (TrueVision's tape measure, above Lantern): **Vertex to Vertex** and
  **Face to Face** with TrueVision's icons (a second press switches a tool off), **Precision** 1 mm | 0.01 mm, and the
  **Dimensions** taken. Each row: its number, value and axis chip (Red X, Green Y, Blue Z, Square, Free), the parts it
  runs between (the hover inspector's own names), and for a free one its X Y Z parts. A row selects its dimension on
  the model; its cross removes it; **Clear All** asks twice. How it snaps sits behind the Vale "i".
- A bar along the foot of the view while a tool is on (TrueVision's bar, Polycam's readout): the tool, what to do next,
  the live length and how it stands ("On Red Axis (X)", "Square to Face", "Free, 3.4° off Green (Y)"), Undo and Done.

---

#### FACE TO FACE

- Polycam's reticle: a ring lying in the face under the cursor (an ellipse in perspective, which is what says which
  face), the three axes crossing at its centre, the part named beside it.
- From the first point red, green and blue run dashed across the view (and square to the first face in magenta when
  that face is not level or plumb); the free line is purple. Within 6 degrees of one it snaps, solid, and the end is
  where that axis through the first point meets the plane of the face under the cursor: between two parallel faces it
  is the exact gap wherever on the second face you click. A sloped bar, a hip or the glass measures dead straight
  square to its face.

---

#### VERTEX TO VERTEX

- The corner nearest the cursor within 14 px, boxed with AutoCAD's endpoint square in TrueVision's snap purple and
  named; only one the eye can see (a ray from the eye must meet nothing first; glass never hides a corner, as in the
  drawings). Just off a corner, over the backdrop, a ring of rays round the cursor still finds it. The first corner
  keeps its box while the second is found.
- Snapped, the dimension is the axis part of corner to corner (AutoCAD's linear dimension), with a faint dashed witness
  to the second corner; free, the true 3D distance.

---

#### KEYS

- SketchUp's arrows lock while a point is being placed: Right red, Left green, Up blue, Down square to the face;
  again to release. TrueVision's Shift holds the nearest axis whatever the angle, Alt measures free.
- Escape drops the point in progress, then deselects, then switches the tool off. Delete (or Backspace) removes the
  selected dimension. Clicking a dimension's value selects it, with grips and a red delete chip. Keys typed into a
  field, and keys while another tab is on screen, are left alone; Alt and Ctrl combinations stay the app's hotkeys.

---

#### WHERE IT LIVES, AND WHY IT CANNOT REACH A DRAWING

- `28__System__MeasureTool3d` (Area `Measure3d`), built like the cross section: its own folder and JSON
  (`Na__Measure3d__Config.json`: the snap angle, aperture, precision, overlay sizes and every word it shows), reached
  by the app only through the render pipeline (`RenderPipeline__AttachMeasure` and friends). The menu section and the
  bar are the 3D View's (`Viewport3d__Controls`, `__Layout`, the new `__MeasureBar`).
- Drawn as one SVG over the canvas, never into the three.js scene: the Drawing Editor photographs this very surface for
  its sheet 3D views. Never saved, printed or exported. `SceneManager` gained an `OnAfterDraw` hook so the overlay
  follows every frame of an orbit.
- Picking runs on three-mesh-bvh (already vendored for the projected drawings), built `indirect: true` so it never
  reorders a geometry's index: every pick table's triangle spans, and the GLB geometry the projection stage shares,
  are untouched. The trees sit in a WeakMap keyed by geometry, never on it, so no other raycast changes behaviour.
- The hover inspector is suspended while a tool is on (`HoverInspector__SetSuspended`): one click, one meaning.
- Dimensions are kept through orbits, presets, element views, display modes, cuts and leaving the tab; they go when the
  lantern changes (an edit, or another lantern selected), so one never describes a model no longer on screen.
- Distances come off the built mesh in world metres, through `UnitConverter__WorldToMm`; the mesh holds float32,
  good to about 0.001 mm at lantern sizes, so 0.01 mm is honest. Red, green and blue are derived from
  `ConfigAccess__PointToWorld`, not written out a second time.

---

#### TRUEVISION'S GRAPHICS

- Its five measure icons copied unchanged to `01__AppAssets__VghLantern\06__UiIcons__MenuIcons__MeasureTools`, plus
  `Icon__MeasureTools__VertexToVertex__.svg` drawn in the same style (two endpoint boxes joined), because none of the
  five shows two vertices; Face to Face wears Linear (two faces seen edge on, the arrows between them). Rectangular and
  Area wait with the set for an area tool. The section icon is the tape measure's own path data, inline.
- Its AutoCAD snap glyphs ported (`VghLantern__Measure3d__Glyphs__.mjs`, the casing and ink, the tint inside a closed
  glyph only); its measure overlay's line, label with a white edge, grips, delete chip and name tag; its red and green
  kept for SketchUp's red and green, a blue of the same weight added.
- A finished dimension ends as Vale's size diagrams do: a face with the 45 degree tick, a vertex with a solid dot.

---

#### CHECKED

- `node --check` on every changed script; every changed JSON parses; the new modules are ASCII.
- The real modules in Node (the whole `RenderPipeline` import graph, the vendored three and three-mesh-bvh, the real
  `UnitConverter` and configs), 84 checks: the axes from the one swap; whole and 0.01 mm formatting, never a minus
  zero; face to face across two parallel faces exactly 400 mm whatever the offset on the second face; glass on a 25
  degree slope exactly 28 mm square to its face; a level face's square aliased to blue; vertex axis parts, the green
  lock, Shift and Alt; a box inside a moved, turned, nested group under a 0.001 scale (a GLB component) hit in world
  space, normal facing the eye, 400 mm face to face to 0.001 mm, 11.4 degrees off staying free at the true diagonal;
  the near corner visible and the far one hidden; the ring of rays off the silhouette; the overlay's markup (the
  label, chip and guides, no NaN, a dimension behind the eye left off).
- The interaction through a fake canvas and window, 25 checks: hover, click, click, an orbit drag that places nothing,
  the list's rows and revision, 0.01 mm reprinting, select and Delete, the arrow lock, Escape's three steps, keys in a
  field left alone, a second click on the first corner refused with a notice, Undo, a rebuild of the same lantern
  keeping the dimensions (stored linework ignored) and of an edited one clearing them, detach releasing every listener.
- The testing server's smoke on my own copy (port 8039): CLEAN, 604 requests, no load failures, nothing named in code
  that a push would not send, sign-in at all four levels.
- Not run in a browser (no WebGL headless): Adam to try it on his 8031.

---

#### STILL OPEN

- The 6 degree snap angle and the 14 px aperture are provisional (`Na__Measure3d__Config.json`, Snap).
- Not in this build: edge midpoints, setting-out linework, area, angle and running totals, measuring in the editor's
  3D panel or on sheets, saving or exporting measurements, Polycam's Rescale.
- Polycam's own documentation was not read (the research was stopped at Adam's word): the interaction follows his six
  screenshots.

---

#### FILES

- New: `28__System__MeasureTool3d\` (`Na__Measure3d__Config.json`, `VghLantern__Measure3d__ConfigAccess__.mjs`,
  `__SystemLogic__.mjs`, `__SnapSolver__.mjs`, `__Overlay__.mjs`, `__Glyphs__.mjs`, `__Styles__Main__.css`),
  `25__System__Viewport3dMode\VghLantern__Viewport3d__MeasureBar__.js`, the six icons, `VghLantern__PLAN__MeasureTool3d__.md`.
- Changed: `Viewport3d__Controls` (the section), `__Layout` (callbacks, attach, mode exit), `__MenuDataHandler`
  (`MenuSectionMeasureOpen`), `__Styles__Main` (the section and the bar); `Env3d__RenderPipeline` (the measure API,
  rebuild, view and dispose hooks), `__HoverInspector` (`SetSuspended`), `__SceneManager` (`OnAfterDraw`),
  `Na__Env3d__Config.json` (`ShowMeasureTools`); `AppCore__ConfigLoader` (the overlay); `Na__InfoTooltip__Config.json`
  (`measure3d.snapping`); `UserMenuConfig__Defaults`; the CSS hub and Variables (seven `--VghLantern_Measure*` tokens);
  `index.html` (one script tag); AppVersion 0.10.1; service worker `2026-10-21-1`; the README.
- Unchanged: the geometry, `MODEL_BUILD_TOKEN`, the drawings, the takeoff, the PDF and the SketchUp payload.

---


# ---------------------------------------------------------
## Vale__LanternDesigner v0.10.0 - 20-Oct-2026
### FEATURE | Roof Glazing Panel Units: the coded plan and a cut drawing per unit type, on the tab and in the pack

Adam: "Next build the new system for creating diagrams for each in the specification section. Ensure these arent
generated until that tab is entered though as to not waste compute so only compute the glass panel drawings diagram and
table when the specf section opens and as a failsafe when the end pack is compiled / for the diagram show a 2d top
down".

Asked first, and answered: PROVISIONAL TYPICAL BUILD-UPS fill the thickness and cavity columns, marked as provisional
(rather than TBC); the pack gives each lantern its OWN Glazing Schedule page, after its cutting list, with its own
switch; cut sizes round DOWN to the whole millimetre, angles to 0.1 degree.

Then, from his first look on the testing server, with a marked-up plan: "Set all bubbles in consistent lines like shown
in my markup", and "put Code Qty Length mm Width mm Glass Type Glass Thickness Cavity Spec at the top of each feintly
and then centre the main text and make it a little larger, take advantage better of the space availible". Both are in.

Then, on the Glazing Areas section: "remove this and istead have a square m2 0.00m2 column for each and have a total
glass 0.00m2 value at the end, per side is irrelevant its the total of all of the panels call the section "Roof
Glazing Panel Units" instead of Glazing Panels, change the codes from gz as the standard to RU "Roof Glazing Unit" be
sure to save a skill that lists standard codes as we will be making more long term". All in; the standard codes are
kept in a skill of their own.

---

#### WHAT IT IS

- Per lantern: a top-down plan of the glass (each panel's top pane inside the upstand outline, FRONT at the bottom)
  with a circular GZ bubble on every panel, then a table with one row per panel type: its straight-on cut drawing,
  code, quantity, length, width, glass type (spec and tint, the panes beneath), glass thickness and cavity.
- The Specification tab's new **Roof Glazing Panel Units** section shows every lantern's. Preview and Send has a page
  of the same name per lantern, closing its set after the cutting list, with its own toolbar switch (on by default,
  kept per user like the others). Internally it is still the glazing schedule (`glazingPanels`,
  `lanternGlazingSchedule`, `ShowGlazingSchedule`), so no saved preference changes meaning.
- **Codes are RU** (Roof glazing Unit: RU01 the largest), the standard Adam set, in place of the GZ codes v0.9.0 gave
  them: on the plan, in the table, in the 3D View inspector ("Roof Glazing Unit RU03") and in the SketchUp export
  names (`GlazingUnit__RU03__Front__07`). One constant in `Geometry__GlazingPanelLayout` assigns it.
- **Glazing Areas is gone:** the gross per-slope section is switched off, and Preview and Send's specification page drops
  its area table on the same switch, so turning the section back on restores both.

---

#### BUILT ONLY WHEN DRAWN

- Nothing builds a schedule at boot, on an edit or inside the shared specification model (Preview and Send rebuilds
  that once per page). The tab builds them when its Glazing Panels section is on screen; a collapsed section is left
  empty and filled the moment it is opened. The pack builds them as its Glazing Schedule pages are drawn (the preview,
  its issue check, the export), and not at all with the switch off. The static describe the issue check reads never
  builds them.
- Each schedule is cached against the six lantern blocks it depends on, so an unchanged lantern is never cut or drawn
  twice and the pack reuses what the tab built. Renaming a lantern or editing a note rebuilds nothing.

---

#### THE PLAN

- Fitted to a 180 x 105 mm box rather than drawn to a scale: the table sizes the panels, the plan identifies them.
- Each slope's bubbles sit on one line parallel to its eaves, 1.6 bubble radii in from the eaves edge, each centred
  along the line in its own panel, so round the plan they read as one ring just inside the eaves (a row above a transom
  lines up above the transom). Every bubble is one size: the tighter of the smallest panel's inscribed circle and what
  the corner triangles hold on their line, with clearance. At the 1.9 mm minimum a bubble may cross its panel's edge a
  little rather than step off its row.

---

#### THE CUT DRAWINGS

- The panel flat, eaves at the bottom, seen from outside: the top pane as the outline, a dashed line where the sealed
  unit stops short (the stepped eaves), the overall width below, the top pane's length up one side and the oversail up
  the other, every other cut edge labelled on the edge and every corner that is not square marked with its angle.
  Fitted to a 62 x 44 mm cell.
- Placement found by looking at rendered pages: on a mirrored hip panel a part-length edge's label printed across the
  length dimension, so the length moves to the other side; a sharp corner's angle printed on the outline, so it sits as
  far into the corner as clears both edges, or just outside a corner too tight for it.
- A long narrow pane fitted whole came out 3 mm wide (12000 x 6000 at 300 spacing). One that would be drawn narrower
  than 6 mm is drawn 6 mm wide with its plain middle broken out, the way a long member is drawn: the cut ends keep their
  true shapes and angles, and every size printed is the full one. None of the local designs' everyday lanterns break.

---

#### THE TABLE

- Sizes round DOWN to the whole millimetre, so a pane is never listed bigger than designed; the sealed unit's size sits
  beneath the top pane's where it differs.
- **Area m2:** each unit's top pane to 0.01 m2 (the sealed unit's beneath where it differs), and a **Total glass, all N
  units** row closing the table: every unit on the lantern, summed from the exact areas, kept with the last rows on
  the pack page. The Kitchen test lantern (6000 x 2500 at 25 degrees): 42 units, 16.48 m2.
- Every text cell carries its column's name faintly at its top and its value, larger, centred in the row's height. The
  dark header row stays above them. With the area column the A4 table is nine columns, so the values are 3.1mm and the
  drawing column 56mm, which keeps codes, sizes, areas and the thickness on one line.
- Thickness and cavity come from the new `VghLantern__Glazing__Options__Config__BuildUps` in the main config, typical
  sealed units per glazing spec (double 6 / 16 argon / 6; laminate over 6 / 16 argon / 6.4; triple 4 / 8 / 4 / 8 / 4
  argon; self cleaning 6 / 16 / 6), **all marked Provisional**: printed with * and a note on the page, and named in a
  warning on the Preview and Send banner. A spec with no build-up prints TBC and warns. The 3D unit is unchanged (28mm).

---

#### ONE LAYOUT, TWO RENDERERS

- The plan and every cut drawing are described once, as paper millimetre primitives, and drawn as SVG on screen and as
  native jsPDF vectors in the file.
- The pack page is laid out once, in millimetres: the masthead, the provisional note and the plan open the first page;
  the table follows the plan and runs on a whole row at a time, its header repeated on every page. The preview draws
  that layout rather than paginating it, because the FlowPaginator sizes the first piece of a split table to a whole
  page and would have started the table a page later than the PDF, numbering the pages differently.

---

#### STILL OPEN

- The build-ups, and the 6mm top pane, are provisional until Vale's glazing panel design gives the real ones.
- The dark header row may be redundant now each cell names its column: Adam's call.
- A 12m lantern's plan holds its bubbles at the 1.9mm minimum: dense, but readable.

---

#### FILES

- New: `35__System__SpecificationMode\VghLantern__Specification__GlazingSchedule__.js` (on demand, cached; the plan and
  the cut drawings as primitives; the areas and the total; the build-ups), `...GlazingScheduleRenderer__.js` (SVG,
  jsPDF, the tab markup, the pack page layout), `60__Dev__WebBuildUtils\VghLantern__DevCheck__GlazingSchedule__.cjs`.
- RU codes: `04__...\Geometry__GlazingPanelLayout` (the prefix), `06__...\Env3d__InspectStats` (the label),
  `80__...\Na__SketchUpExport__Config.json` (a note), `60__...\DevCheck__GlazingPanels` (the expected codes).
- `35__System__SpecificationMode`: `SectionManager` (the section, built only while open), `Na__Specification__Config.json`
  (the section and the GlazingSchedule block), the stylesheet.
- `40__System__DocumentPreviewMode`: `DocumentState` (the switch, the page kind), `MenuDataHandler`, `PageRenderer`,
  `PrintDocumentRenderer` (the preview pages), `SpecificationPdfPainter` (the frame, the PDF pages), `PdfExporter`,
  `DocIssueHandler` (the provisional build-up warning, the panel cut's warnings), `Na__DocPreview__Config.json`, the
  stylesheet.
- `02__AppData`: the main config (`BuildUps`, app version), the user menu defaults (the switch).
- `index.html` (the two modules), app version 0.10.0, service worker `2026-10-20-5`, README.
- Tested on the PC, headless: the new dev check, 101 PASS (nothing builds at load, in the document model, in the issue
  check's describe or with the switch off; the tab builds one per lantern and reuses them; a pitch change rebuilds only
  that lantern; rows, codes and quantities match the layout; sizes floored; one bubble per panel inside it and every
  slope's bubbles on one line; drawings inside their cells, labels clear of the outline and the dimension lines, every
  corner that is not square marked, broken drawings at least 6mm wide; clean SVG; the PDF drawing primitive for
  primitive; the build-ups; each unit's area and the total glass, once per lantern on its last page, the same in the
  preview and the PDF; Glazing Areas off and the section renamed; the page plan order; the banner warning; preview and
  PDF the same pages with the same rows,
  the header on every page and nothing below the footer reserve, on A4 and A3; every cell labelled; no config key
  missing); all 33 lanterns in the 21 local designs (208 panel types, 72 A4 pages, 6 broken drawings) pass the same
  checks; the other dev checks pass (Winding still fails on its old pointer to the retired folder; MeshTriangulation
  needs the `three` package installed, neither touched); the pages rendered once in headless Edge to look at them;
  `node --check` and JSON parse on every changed file; the testing server smoke CLEAN (588 requests, every file would
  deploy, sign-in at every level). Adam's first look was the build before the bubble lines and the cell labels.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.9.0 - 20-Oct-2026
### FEATURE | Glazing panels: the glass cut between the bars and hips, 3mm off each web, with GZ codes

Adam: "Currently the glass is created as a harmogenised single plane that intersects all of the elements. Instead we
need to make sure each pane is panelised to sit between the glaze bars and hips ... the reason we need to do this is
so so in the specificatrion section ... we can hjave a plan diagram with code ... GZ01 , GZ02 etc in curcular bubbles
per pane ... for now we will morth with single masses like now just divided to properly span between glaze bars, once
this is imnplemented you will get me to test, then once succesful we will implement the more advanced glazing
department spec sheets ... Tollerance, for now use a 3mm each side tolerance se you have | Rafter | 3mm | Glazing |
3mm | Rafter | 3mm | Glazing | 3mm | Rafter | etc as needed". With a section sketch of the eaves marking the glass
under the oversailing top pane "Remove".

Asked first, and answered: the eaves edge is STEPPED now, with a provisional 6mm top pane; the 3mm is measured from
the UPRIGHT WEB of the bar (the glass runs under the cap); ONE CODE PER PANEL TYPE, largest first; a pane and its
mirror image are TWO codes (handed).

This is stage one. The specification's glazing plan with code bubbles and the panel schedule with flattened drawings,
sizes and cut angles follow once Adam has tested it.

---

#### THE GLASS IS NOW PANELS

- Each slope is cut in its own flat frame (the glass plane, the glaze bar datum): between neighbouring bars, or a bar
  and a hip for the triangular end piece, each cut a half plane, so every panel is a convex polygon however the bars
  fall. No special case for a pyramid, a Mode02 pane straddling the end block (five sided), a hip end centre pane or a
  pane a transom cuts in two.
- One new geometry module does it, `VghLantern__Geometry__GlazingPanelLayout`, and only it: the 3D glazing builder,
  the projected drawings (through the staged 3D model) and the SketchUp export all build from its answer.
- 6000 x 2500 at 25 degrees, Mode01, 390 target: 42 panels in 7 types. The bay pane is 377.89 wide (the 388.889 pitch
  less 2 x 5.5) by 1405.41 (top pane) / 1275.29 (unit) long; the long slope trapezoids and end triangles come out
  identical to the hip end ones, so they share codes.

---

#### WHERE EACH EDGE SITS - 3MM OFF THE WEB

Measured from the core assets with the app's own SectionLoopBuilder. The glass band is 8 to 36mm above the datum.

| Member | Web at the glass | Panel edge off the member's line |
|---|---|---|
| Glaze bar core 45_2011 | 5mm (x +-2.5), section square to the glass | 5.5mm at every pitch: the pane beds 14mm onto the 39mm wing, under the cap |
| Ridge core 47_2001 | 12mm (x +-6), section upright, glass on the skew | 7.68 at 10 deg, 6.18 at 22.5, 3.49 at 45 |
| Hip core 48_2001 | 12mm (x +-6), section normal to the hip, glass at the backing angle | 6.98 at 22.5 deg |
| Eaves extrusion 46_1002 upstand | face 42.875mm down the pitch from the eaves datum | the unit stops 39.875 past the datum |

A hip or ridge web runs through the glass band on the skew, so the corner of the glass nearest it is a corner of the
band: `reach = (W - beta s) / c` with c and s taken from the member's own section axis (GlazeBarAssembly Basis, the frame
both sweeps use), so the glass clears each member exactly as it is modelled. For a glaze bar this is the web half width.

---

#### THE EAVES - A STEPPED EDGE

- The unit at full thickness (28mm) stops 3mm short of the eaves extrusion upstand: the part of the old slab Adam
  marked "Remove" (it ran straight through the upstand) is gone.
- The top pane runs on over the upstand fins (they rise to 25.365, the pane sits 30 to 36 above the datum) to the glaze
  bar cap ends, 170mm past the datum, so the hip lead still lands on glass. **The 6mm is provisional** until Adam's
  panel design diagram; it is one number in the glaze bar index.
- In 3D and in SketchUp each panel is its unit slab plus a thinner lip slab under the same code.

---

#### PANEL TYPES AND GZ CODES

- Two panels are one type when both outlines (the top pane and the unit) match corner for corner within 0.5mm, eaves at
  the bottom. Mirror images are NOT matched: a sealed unit with a stepped edge or a coated face cannot be turned over.
- Codes run GZ01 down by top pane area (a near tie goes to the wider panel), like the T codes. Per lantern.
- Each panel carries its code, the number of identical panels, its side of the roof (Front, Right, Back, Left from its
  own normal), both sizes (the bounding rectangle in the glass plane: across, then up the slope), its corner angles and
  which member each edge meets (bar, transom, hip, ridge, eaves), ready for the schedule.
- Hover a pane in the 3D View: the inspector names it ("Glazing Panel GZ03"), the identical count, both sizes, the
  top pane area, the corner angles and the build-up.

---

#### WHERE THE NUMBERS LIVE

- Glaze bar index, new `VghLantern__GlazeBarSystem__GlazingInterface`: `BeddingOffsetMm` 8, `UnitThicknessMm` 28,
  `EdgeClearanceMm` 3, `OuterPaneOversails` true, `OuterPaneThicknessMm` 6 (provisional). The 8 and 28 lived only in a
  JS fallback table in Env3d ConfigAccess and in the SketchUp export config; both copies are now read only when the
  layout module is missing.
- `WebHalfWidthAtGlassMm` on each core's part entry (glaze bar 2.5, ridge 6, hip 6), and `GlassStopAlongPitchMm`
  42.875 in the base frame `EavesInterface`, each with a note saying how it was measured.
- The ridge and hip indexes now load at boot with the other system indexes, because the panel cut reads them
  synchronously and the drawings, export and specification can need it before any 3D view has loaded them. (Side
  effect: the takeoff's ridge and hip rows no longer wait for a 3D view to have been opened.)

---

#### WHAT ELSE CHANGED

- `MODEL_BUILD_TOKEN` bumped to `2026-10-20-glazing-panels`, so stored drawings re-project with the panels.
- The glazing builder is async (it awaits the four indexes; both callers await it in their own build order) and keeps
  the old one-slab-per-slope build as the fallback for a lantern with no bar set.
- SketchUp payload 1.2.0 (minor): one `GlazingUnit__GZ03__Front__07` prism per panel and one `GlazingTopPane__...`
  lip per oversail, each carrying the panel id, code, sizes and build-up. Still prisms: the importer needs no change.

---

#### UNCHANGED, ON PURPOSE

- The takeoff and the specification's Glazing Areas stay GROSS by slope (the stable figure, and what the gross
  rows say); the 2.6 m2 pane warning measures as before; the 2D views' translucent wash is still one per slope (the
  panel gaps sit under the bar caps, where a drawing would hide them anyway). All three are stage two decisions.

---

#### STILL OPEN

- **Transoms are swept upright** (the sweep's world up rule for a level member), not square to the roof like a bar.
  The glass follows the model, so it clears a transom by 2.39mm below and 20.62mm above at 22.5 degrees (4.13 / 11.89
  at 10, -1.46 / 42.54 at 45: at 45 degrees the glass below runs 1.5mm past the transom line). If a transom should sit
  square to the roof, that is a fix to its sweep basis; the glass then follows at 5.5mm each side with no change here.
- The top pane thickness and the whole unit build-up wait on Adam's panel design diagram.
- Stage two: the specification glazing plan with GZ bubbles, and the panel table (flattened 2D panel, code, quantity,
  length, width, glass type, thickness, cavity) with dimensioned cut drawings and angles.

---

#### FILES

- New: `04__MathUtils__LanternGeometry\VghLantern__Geometry__GlazingPanelLayout__.js`,
  `60__Dev__WebBuildUtils\VghLantern__DevCheck__GlazingPanels__.cjs`.
- `06__Env3d__ThreeRenderPipeline`: `MeshBuilder__Glazing` (panels, lip, async, fallback), `RenderPipeline` and
  `27__...\ProjectedEdges__ModelStage` (await, bar set), `InspectStats` (the panel facts), `ConfigAccess` (a note);
  `27__...\ProjectedEdges__LineworkStore` (token).
- `80__System__SketchUpExport`: `Encoders__BaseAndRoof` (panel prisms), `PayloadBuilder`, `Na__SketchUpExport__Config.json`
  (1.2.0, two name templates, a note).
- `02__AppData`: `GlazeBarSystemLoader` (`GlazingInterface`), `BaseFrameSystemLoader` (fallback); `04__...`
  `BaseFrameAssembly` (fallback); `01__AppCore\Init` (ridge and hip at boot); `index.html` (the module).
- `06__Data__LanternProfileLibrary`: the glaze bar, base frame, ridge and hip system indexes.
- `60__Dev__WebBuildUtils\...EavesExtension__.cjs` (a note: it now exercises the fallback).
- App version 0.9.0, service worker `2026-10-20-4`, README.
- Tested on the PC, headless: the new dev check, 30 PASS (the webs and the glass stop re-measured from the assets and
  matching their index entries at 10, 22.5 and 45 degrees; the layout's fallbacks mirroring the indexes; 11 shapes -
  both ways round, square, pyramids, Mode02, a transom, 10 and 45 degrees, 12000 x 6000 and 900 x 700 - every panel
  convex, every edge named, no corner within 5.5mm of a bar, every hip and ridge edge exactly where the closed form
  backing angle puts it, codes in order, every type paired with its mirror; the export's units and lips lifted to 8-36
  and 30-36 and the top pane at the cap end level; the fallback); the real Env3d glazing builder run under Node with the
  vendored three r184 (42 pick spans tiling 976 triangles, the slab 8.000 to 36.000mm off the datum, outward winding,
  the fallback); all 33 lanterns in the 21 local designs cut clean (1012 panels, no warnings, no edge under 5mm); the
  existing dev checks pass (Winding still fails on its old pointer to the retired folder, as before); `node --check` on
  every changed script, every changed JSON parsed; the testing server smoke CLEAN (586 requests, every file would
  deploy, sign-in at every level). Not yet run in the browser.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.8.1 - 20-Oct-2026
### FEATURE | Duplicate Lantern replaces Quantity; Roof Form tucked into a closed group

Adam: "Put roof form in a nested colllapsed by default section. Remove "Determines which structural members the solver
generates." ... remove quantity, instead you must need to duplicate a lantern (add a right click duplication option to
the top) because each lantern then later down the line can be named and numbered for downstream cut sheets etc rather
than timesing by x as it will help trracking parts later", then "Add a duplicate button here to as well as the right
click on on tabs" (beside + Lantern).

---

#### DUPLICATE LANTERN

- **Duplicate** in the editor bar, left of + Lantern, copies the lantern being edited. **Duplicate Lantern** in a tab's
  right click menu (between Rename and Delete) copies the tab right clicked, which need not be the one open.
- The copy is a lantern in its own right, added at the END of the project and selected, so no other lantern's place,
  "Lantern N" label or drawing number moves. Everything about it is copied (size, set out, pitch, bars, finials,
  finishes...), then it is given its own identity:
  - a new id, by the validator's rule (`VghLantern__SchemaValidator__NewLanternId`, now public and the one place an id
    is made), unique in the project;
  - the next drawing number: SortOrder one past the highest in the project, so the copy's drawing is the next
    `<code>-RLnn` and never one another lantern carries;
  - its name numbered on: "Kitchen" to "Kitchen (2)", then "Kitchen (3)", skipping numbers used; an unnamed lantern
    stays unnamed and reads "Lantern N" by its place;
  - no Reference (so two lanterns never print the same one) and a Quantity of 1.

---

#### QUANTITY RETIRED

- The Quantity slider (and its "multiplies the specification takeoff" hint) is gone from Form and Size. A further
  identical lantern is a Duplicate, so each one has its own name, number and drawing, and its parts can be tracked.
- No saved number moves. The field stays in the schema and the takeoff, the specification heading ("(x3)") and the
  SketchUp payload still read it; at 1 it changes nothing. A lantern saved with a Quantity above 1 (none on this PC: 0
  of 20 designs in the Master Library mirror and 0 of 24 in the testing sandbox; the live server's library was not
  checked) still shows the slider, marked retired, so it can be set back to 1 once its copies are made. Then it goes.

---

#### ROOF FORM

- Roof Form now sits in a group of its own at the top of Form and Size that starts closed. Closed it is one quiet row:
  "Roof Form", the chosen form muted on the right ("Hipped Ridge"), a chevron. A click opens it to the select, indented
  under a rule; the select's own label is dropped there, as the header already says it. The hint went.
- New control type for it, `collapsible` (`ControlDescriptors`, `ControlPanel`): a nested group that opens and closes in
  the panel only and stores nothing in the design, unlike `expandable`, whose toggle is a stored setting. Its open state
  lasts the session, like the sections'. `SummaryFrom` names the child whose value shows on the closed header. A
  `RevealControl` aimed at a control inside one opens it.
- Roof Pitch's hint ("Slope angle from horizontal; sets the height of the roof.") removed too (Adam: "its not
  helpful"). Form and Size now carries no hint text at all.
- The first Set Out To card (and its tip's title) is now "Exterior Upstand", to balance "Internal Upstand" on the
  other side (Adam). Its tip still says it is the finished exterior of the builders upstand, covering included.

---

#### THE TERMS LIBRARY MOVED

- Adam: "Move The Terms And Conditions Folder With The Md Files up to the main root in a proper numbered series, remove
  the Na Prefix and relink throughout the lantern designer codebase."
- `02__Src__AppModules\38__System__TermsAndConditions\Na__Terms__Library\Na__Terms__NN__*.md` is now
  `07__Data__TermsAndConditionsLibrary\VghLantern__Terms__NN__*.md` (moved with `git mv`, history kept), beside the
  other data libraries (05 components, 06 profiles). Relinked: `LibraryBasePath` and every `SourceFile` in
  `Na__Terms__Config.json` (all five resolve), the PLAN, the README, the comment in `/t/index.html`. The Terms module
  and its config stay in `38__`. Older DEVLOG entries keep the old names as history.
- **Then renamed `.md` to `.txt`, which fixes the terms on the server.** The testing server listed all five as "would not
  work on the server": the Server Manager's sync excludes `*.md` from every web app and nginx denies `.md`, so the
  terms loaded on the PC and 404'd live. The loader reads each file as plain text, so only the extension changed (git
  mv; `SourceFile`s, the PLAN and `/t/index.html` relinked). Judged against nginx's deny patterns and the sync map's web
  excludes, the new paths pass both. No server rule changed.

---

#### STILL OPEN

- + Lantern gives a new lantern SortOrder = its place, so after a delete it can take a drawing number another lantern
  already has (a project of RL01 and RL03 adds a second RL03). Duplicate does not; + Lantern was left alone here.
- The Lantern Info section's Delete Lantern button has no Duplicate beside it.

---

#### FILES

- `VghLantern__LanternEditor__Layout__.js` (Duplicate: the bar button, the tab menu item, `DuplicateLantern`, its naming
  rule; on the module API); `VghLantern__AppUtils__ProjectSchemaValidator__.js` (`NewLanternId`);
  `VghLantern__LanternEditor__Section__FormAndSize__.js` (the Roof Form group, the hint and Quantity retired);
  `VghLantern__LanternEditor__ControlDescriptors__.js` (the `collapsible` type, `SummaryFrom`);
  `VghLantern__LanternEditor__ControlPanel__.js` (the group: header, summary, body, session state, reveal);
  `VghLantern__LanternEditor__Styles__Main__.css` (the group; disabled bar buttons).
- App version 0.8.1, service worker `2026-10-20-3`, README.
- Tested on the PC, headless: 146 checks against the shipped modules (19 new: the group and its child, no hint,
  Quantity hidden at 1 and shown at 3, the validator keeping a 3, `NewLanternId`, and Duplicate through the real Layout
  module: a deep copy at the end, selected, a new id, "Kitchen (2)" then "(3)", the next drawing number past a gap,
  no reference, quantity 1, an unnamed copy unnamed, every id and drawing number unique, the validator leaving the
  copies as they are, a bad index adding nothing); 12 checks of the real control panel in Edge (the group closed with
  "Hipped Ridge" on it, above Set Out To, no hint, no Quantity; a click opens it, the select still writes, it stays open
  through a rebuild, closes showing the new form; a saved quantity of 3 shows the slider; a reveal opens the group);
  8 checks of the real editor layout in Edge (the three bar buttons, the bar Duplicate, the tab menu's three items, its
  Duplicate copying the tab right clicked, the menu closing, drawing numbers 0 to 3); renders of the bar with the menu
  open and of the group closed and open; `node --check` on every changed script. Not yet run in the full app.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.8.0 - 20-Oct-2026
### FEATURE | Set Out To: size a lantern to the finished exterior, the eaves datum or the internal upstand

Adam: "Update the lantern designer to include 3 ways to constrain the size ... Eaves Datum Dimensions ... Internal
Builders upstand sizes ... add a graphbic to to standard width settings to illustrate the exterior setting out dimension
is to FINISHED EXTERIOR OF THE BUILDERS UPSTAND ... If advanced dimensions are used if the user tried to edit the dynamic
dimensions on the drawings it should show a modal explaining this is not possible ... and have a button to open the
section in the main configuration tab and it should take the user there and highlight the section with a animation".

Then, having seen the first build: "I don't like the nesting, and I dont like all the text. Instead add a green checkmark
in a bubble to the top right of the selected and all 3 diagrams inline" (then, with a mockup: "make a svg for a Vale Blue
Tick for the cricle icon / fade the options not selected"); and of the diagrams, "the key shape must better match the
actual product as the head beam is not rectangular and its impossible to understand that pitch line ... show a silhuette
thickness and the eaves lines as a desturated red dash dotr line with a lighter linewieght", and "Dont make the upstand
blue".

Then: "change the text for the builders upstand to "Exterior Builders Upstand" the title sticks out too much vs the other
two ... Create a Vale Styled Tooltip menu which is shown when hover over. then create a small info i bubble svg we can
use throughout ... AIM: Reduce as much complex and distracting text and complexity from the menu as possible but have all
the info in quickly accessible places for inexperienced users or employees learning the system ... Have the I symbol in it
too to clearly deliniate and make it clear its ifor for the user."

---

#### THE THREE PLACES A SIZE CAN BE MEASURED TO

| Card | What it is | Exterior worked out as |
|---|---|---|
| Exterior Builders Upstand (the standard) | The finished outside of the builders upstand, including the roof covering the builder dresses over it (GRP, EPDM, felt). The size the lantern is ordered as | as typed |
| Eaves Datum | Vale's common reference point, where the glaze bar datum meets the eaves plate: the head beam inner face, 100mm above its underside. The factory's measure | + 2 x 125, the head beam width, from the base frame system index |
| Internal Upstand | The finished interior of the builders upstand: the solid kerb as built, no plasterboard | + 2 x the upstand thickness |

- The exterior (`WidthMm` / `DepthMm`) stays the ONE number every output reads: the solver, the drawings, the takeoff,
  the specification, the warnings and the SketchUp payload. Not one of them changed.
- The eaves datum typed here IS the ring the roof springs from: the solver insets the same 125 from the same index.
  When the planned eaves detail configurator moves the datum, `VghLantern__PlanSizeBasis__InsetMm` is the one place it
  has to be read.

---

#### HOW IT HOLDS

- `04__MathUtils__LanternGeometry\VghLantern__Geometry__PlanSizeBasis__.js` (new) owns the rule: the governing pair sets
  the exterior, and the exterior sets the other pairs, so all three on the file always describe one lantern.
- **Switching never moves the lantern.** A switch first refreshes every pair from the basis that governed before it.
- **The upstand thickness.** Set out to the internal upstand, the opening is held and a thicker upstand grows the
  exterior (110 to 150 is 80mm longer and wider). Set out to the eaves datum, the head beam's outer face stays flush
  with the finished exterior, so the exterior is held and only the opening changes. The thickness hint says which.
- New fields on `Lantern__Dimensions__Config`: `SizeBasis` (`externalUpstand` / `eavesDatum` / `internalUpstand`; a design
  saved before it reads as the exterior), `EavesDatumWidthMm` / `EavesDatumDepthMm` and `InternalUpstandWidthMm` /
  `InternalUpstandDepthMm`, keyed on the schema's axes (Width = the long axis, as `WidthMm` always was). The validator adds
  them to an old design worked out from its exterior, so it loads exactly the size it was; a file whose numbers disagree
  is settled by the basis that governs.
- The governing sliders run over the exterior's own bounds less two insets (eaves datum 350-11750 by 350-5750), so config
  keeps one set of limits and a governing size can never propose an exterior the editor would refuse.

---

#### THE PANEL (FORM AND SIZE)

- **Set Out To:** three section diagram cards in one row, straight after Roof Form. The chosen card carries a Vale blue
  tick in a circle (an inline svg, coloured from the stylesheet) and the other two fade back; they come most of the way
  back under the pointer. Card names follow Adam's mockup, the first shortened to "Exterior Builders Upstand" so the
  three sit level. Each card's "i" opens what it measures, face by face (below); the card itself carries no other text.
- **Length** (the long axis) and **Width** (the short axis), as the wizard always asked; the editor said Width and Depth
  before. Keys unchanged. With the eaves datum or internal upstand chosen they grey out, still showing the exterior the
  lantern is ordered as, and that basis's own Length and Width follow straight under them. No hints on any of them, no
  nesting. The four size warnings now say "Exterior length" and "Exterior width".
- **The diagrams** (`02__AppData\VghLantern__AppData__PlanSizeBasisDiagrams__.js`, new): one cross section excerpt drawn
  three times, built from the product's own section numbers with only the span compressed: the upstand, the head beam
  weathered to the pitch under the bar with its outer chamfer, the glaze bar seen side on (trim, core, glass and cap,
  the cap running 170 past the datum to the drip, the trim's plumb cut 18 inboard), a cornice, the ridge beam with its
  moulded nose and the capping. The product is a white filled light grey silhouette; the glaze bar datum a lighter
  desaturated red dash-dot; only the dimension, its witness lines and the eaves datum points are Vale blue. A face takes
  the Vale 45 degree tick; the eaves datum, a point, takes solid dots. Strokes are non-scaling, so the weights hold at
  every panel width.
- **Values now update under the panel.** A slider drag never rebuilds the panel, so the worked-out exterior, or a width
  typed on the drawing, sat stale on its slider until the next rebuild. Every lantern update now writes the stored
  values back into the sliders in place, never into the one under the user's hand.
- **Tried and removed the same day:** a figure with a caption above Length and Width, and an Advanced Lantern Sizes
  switch nesting two cards and their sliders, with a hint under every slider. Adam disliked the nesting and the text.
  The validator folds the switch's two draft fields (`AdvancedSizesEnabled`, `AdvancedSizesBasis`) into `SizeBasis`, so
  a design saved while testing keeps its choice. The cards' browser title tooltips went too, replaced by the Vale tip.

---

#### THE VALE INFO TOOLTIP AND THE "i"

- One reusable help mark for the whole app: a small outlined Vale blue "i" in a circle (an inline svg on the same circle
  as the card tick, so the marks read as one family). It rests small (15px) and faint (40%) so it never competes with
  the control; under the pointer, on keyboard focus and while its tip is open it grows to 20px from its own centre, comes
  up to full strength and fills Vale blue (Adam: "Make the I more subtle ... a little smaller but expands when hovered
  over or click"). It grows by transform, so nothing around it moves.
- Its tip is one white panel with a Vale blue rule along the top, a pointer to the "i", the "i" again (filled) beside a
  Vale blue title, then one short paragraph per point in a column held to 300px, so it reads as short lines rather than
  the browser's one long grey line.
- Hover opens it after 120ms (a pointer passing over on its way elsewhere does not flash it) and leaving closes it after
  90ms. A click or tap pins it open, which is how a tablet reads it; a second click, a click elsewhere, Escape, a scroll or
  a window resize closes it. The "i" is a `role="button"` span with `tabindex="0"`: focus shows it, Enter and Space pin it.
  The panel ignores the pointer, so it never sits between the pointer and the control under it.
- **Using it anywhere:** any element with `data-vgh-tip="<key>"` opens the tip of that key (delegated listeners on the
  document, bound once at boot, so a panel rebuilt from scratch needs nothing). `VghLantern__InfoTooltip__IconMarkup(key,
  label, extraClass)` writes the "i". The words live in `01__AppCore\Na__InfoTooltip__Config.json` as `{ Title,
  Paragraphs }` per key, with the timings and the column width; a key with no entry shows nothing and warns once.
- **The three Set Out To tips**, keys `planSizeBasis.*`, written from Adam's first brief: the exterior is outside face to
  outside face of the builders upstand, finished, including the roof covering (GRP, EPDM, felt), the order size; the eaves
  datum is between the datum points, the inner face of the head beam 100mm above its underside, 125mm in from the finished
  exterior, generally a little inside the internal upstand but not always, the measure the factory, the metal shop and
  the joinery shop work to; the internal upstand is the finished inside faces of the solid kerb the builder builds, not
  plasterboard. Each says how the exterior is worked out from it.
- On a card the "i" sits in the top left corner, beside the card button inside a wrapper, never inside it: a tap on it
  reads the tip and leaves the choice alone. Its centre sits 17px in from the top left, mirroring the tick's 17px in from
  the top right, so the two pair across the card. It rests the same on every card and is not faded with an unchosen one:
  the help is for the cards not chosen as much as the one that is.

---

#### THE DRAWING LOCK

- With the eaves datum or internal upstand chosen, a click on the overall length or width, or the ridge length (it writes
  the width), on the editor's 2D panes or the Drawing Editor's sheet, opens no input. A notice says "This lantern is set
  out to **the eaves datum**, so its length and width are set in Form and Size, not on the drawing. Change them there and
  the drawing will follow." with Close and **Open Form and Size** (copy in `Na__LanternEditor__Config.json`,
  `...__SizeBasisNotice`).
- The button switches to the Lantern Editor from any mode, opens Form and Size, scrolls the Set Out To cards into view and
  pulses them three times: a ring that spreads and fades over a brief tint (`RevealPulseMs`, `RevealPulseCount`). The
  reveal is held until the panel is next drawn on screen, so asking before the mode switch is safe. No reduced motion
  branch, by rule.
- Pitch, overall height, upstand height and thickness and the pane width stay typeable: they do not fight the basis.
- The ConstraintResolver refuses the same three keys too, for any caller that comes round the editor.

---

#### STILL OPEN

- The drawings dimension the exterior (first rank) and the internal upstand (second); a lantern set out to the eaves
  datum shows no eaves datum dimension. Worth a decision: the factory may want it on the sheet.
- The Creation Wizard asks for the exterior only, and its hints say "the outside face of the builders upstand" rather
  than "the finished exterior, including the roof covering".
- The specification and the SketchUp payload do not record which basis a lantern was set out to.
- Only the three Set Out To cards carry an "i" so far. The grey hint lines under other controls (and the wizard's) are
  the obvious candidates to move into tips, a section at a time, when Adam says which.

---

#### FILES

- New: `VghLantern__Geometry__PlanSizeBasis__.js`, `VghLantern__AppData__PlanSizeBasisDiagrams__.js`,
  `VghLantern__LanternEditor__SizeBasisNotice__.js`, with their script tags in `index.html`.
- New, the info tooltip: `01__AppCore\VghLantern__AppCore__InfoTooltip__.js` (script tag after the ConfirmModal),
  `01__AppCore\Na__InfoTooltip__Config.json` (a system overlay in `VghLantern__AppCore__ConfigLoader__.js`, read as
  `VghLantern__InfoTooltip__Config`), `03__Style__AppStylesheets\VghLantern__UiFeature__Styles__InfoTooltip__.css`
  (imported by the hub after ModalsAndToasts); bound in `VghLantern__AppCore__Init__.js` with the other system modules.
- Editor: `VghLantern__LanternEditor__Section__FormAndSize__.js` (the cards, Length and Width, the governing pairs);
  `VghLantern__LanternEditor__ControlDescriptors__.js` (`SelectedTick`, `ReadOnlyWhen`, `BoundsOffsetMm`, the
  `planSizeBases` source, the plan size sync on every write); `VghLantern__LanternEditor__ControlPanel__.js` (the tick,
  the "i" on a card whose option names an `InfoTip`, read only sliders, the in-place value refresh, `RevealControl` and
  the pulse);
  `VghLantern__LanternEditor__Section__BuildersUpstandAndBase__.js` (the thickness hint);
  `VghLantern__LanternEditor__Styles__Main__.css` (diagram strips in one row, the ticked and faded cards, the diagram line
  hierarchy, the pulse); `Na__LanternEditor__Config.json` (`SizeBasisNotice`, `RevealPulseMs`, `RevealPulseCount`);
  `Na__LanternEditor__Warnings__.json` (wording).
- `VghLantern__Env2d__DimensionEditor__.js` (the lock); `VghLantern__Geometry__ConstraintResolver__.js` (the lock, the
  sync, labels Overall Length and Overall Width); `VghLantern__Geometry__SkeletonSolver__.js` (one warning's wording);
  `VghLantern__AppUtils__ProjectSchemaValidator__.js` (the new fields, the draft fields folded in).
- App version 0.8.0, service worker `2026-10-20-2`, README.
- Tested on the PC, headless: 127 checks against the shipped modules, with the real base frame index read through the
  real loader (6000 x 2500, 2500 x 6000 and 3000 x 3000: old designs, all three cards, the thickness both ways, the
  drawing lock, an inconsistent file, a clamp, the slider bounds, the draft fields; the solver's eaves datum ring equals
  the typed eaves datum and its reveal the typed internal upstand; every card draws the datum line and none paints the
  upstand); 25 checks of the real control panel in headless Edge, in one run (three cards on one row, the tick on the
  chosen card only, the fade, the in-place refresh, a read only slider refusing a forced input, a reveal held while
  hidden and taken on the next render, the pulse surviving a rebuild, a typed drawing width); 16 checks of the tooltip
  on the real panel (an "i" per card and outside its button, no title tooltip, a click opens and pins without choosing
  the card, title and four paragraphs from config, the filled "i" in its header, held to 300px and inside the window,
  Escape and a second click close it, it reopens after a rebuild); renders of the panel at 470 and 900px, of a diagram at
  1400px and of the open tooltip over the cards; `node --check` on every script; the probe unchanged at 6000 x 2500 x 25; six
  dev checks pass (Winding still points at the retired folder). Not yet run in the full app.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.7.0 - 20-Oct-2026
### TOOLING | A testing server: check a change on this PC before it ships

Adam: "Build a development flask server in app lantern app root / create a .bat for launching it / should open in my
defaulkt browser and have a "Testing Server" overlay / I basici cally need a test enviroment before i push code the the
main server to check for bugs etc ahead of building and shipping". Asked whether it should run on real or test data, he
chose "Sandbox, real on a switch".

No app file changed: the version stays 0.7.0 and the service worker `2026-10-15-2`. Nothing below syncs to the server
(`*.py`, `*.bat` and `8?__Testing*/` are in the sync map's KindExcludes, and nginx never serves `.py` or `.bat`).

---

#### HOW TO USE IT

- Double-click `Start__VghLantern__TestServer__8031__.bat`. It opens <http://localhost:8031/lantern-designer/> in the
  default browser. Already running: it only opens the browser again. Stop: Ctrl+C, or close its window.
- **On sandbox data only the four test accounts exist.** Adam's first run: his real password, correct, refused seven
  times ("I just validated and its 100% the correct password"), because his account is not in the sandbox and nothing
  at the card said so. Testing server 1.0.1: while the sign-in card shows, a box beside the badge says so and signs in
  as AppAdmin, Management, Employee or Affiliate in one click (it fills the card and presses its own Sign In); the
  window's banner says it too. Eight refused sign-ins in ten minutes earn a ten-minute wait; restarting the server
  clears it.
- `--real` runs on the real mirror instead (your own account, the real designs: a save or New design changes the PC
  mirror, as on 8030). `--reset-sandbox` rebuilds the sandbox. `--help` lists the rest.
- Saving a `.py` file it runs (the Lantern API, `Api__Shared`, the shared dev server, the testing server) restarts it by
  itself. A file that fails to load shows its traceback in the browser until the fix is saved. Static files were always
  read fresh: reload the page.

---

#### WHAT IT IS

- **The 8030 dev server, wrapped, not copied.** `VghLantern__TestServer__LocalServer__.py` loads
  `Server__DeveloperTools\ValeDev__LocalServer__.py` and wraps it, so nginx's rules, the URL routes and the mounted API
  are the ones 8030 uses. It adds four things:
- **The overlay.** Injected into the page as it is served (never written into `index.html`): an amber frame round the
  window on sandbox data, red on real data, a "TESTING SERVER | SANDBOX DATA" tab in the empty centre of the header, and
  a badge (bottom left; it can move right) counting problems. The badge opens a panel: the data folder, app and service
  worker versions, git branch and uncommitted files, the test accounts with Copy buttons, and the problem lists. Hidden
  in print. Files in `80__Testing__LocalTestServer\`.
- **The deploy check.** A file the Server Manager would not push answers 404, as it would on the server, judged by the
  engine's own `Na__Walk__Classify` on the live sync map. A `.md`, `.py`, `Server__` or user-data path that nginx would
  refuse is listed the same way. First catch: the Terms clause library (`Na__Terms__Library\*.md`) is flagged
  "sync rule *.md": the known open item, now visible while testing.
- **Problem lists.** The server lists missing static files and API answers of 500 and over (the traceback prints in
  its window). The overlay adds what the browser saw from the first line of the app: script errors, failed loads,
  rejected promises, `console.error`.
- **The sandbox (default).** `%LOCALAPPDATA%\VghLantern__TestServer\Sandbox`, outside the repo and every served folder:
  a generated register with one account per level (`appadmin@`, `manager@`, `employee@`, `affiliate@sandbox.test`,
  codes `USR9000000x`, one generated password shown in the console and the panel), and copies of the 20 demo jobs
  (ProjectData + design only; images and models still come from the mirror). Reused between runs, so test edits stay
  until `--reset-sandbox`. The API's `NA__LANTERN__APP_DIR` is pointed back at the working copy in the sandbox, so the
  component and profile indexes and the asset registry are always the files that would ship.
- **localhost, not 127.0.0.1:** cookies ignore the port, so a test sign-in on 127.0.0.1 would replace the 8030
  server's `vale_session` cookie. localhost keeps its own sign-in, service worker and storage.

---

#### NOT DONE / OPEN

- The overlay does not try to find layout or geometry bugs: it lists errors. Everything else is still Adam's eye.
- The Claude desktop app's built-in browser pane cannot register service workers (it never requests the script); Edge
  does. Not a server fault.

---

#### FILES

- `VghLantern__TestServer__LocalServer__.py` 1.0.2 and `Start__VghLantern__TestServer__8031__.bat` (app root, PC only).
  1.0.1: the sandbox sign-in box and banner. 1.0.2: `--sandbox-root`, so agents run their own copy on their own port
  and sandbox (Adam: "update the skill if needed to note the local test server so other agents can use it too for
  testing and future MCP"). The agents' driver and the contract a future MCP wraps live in the
  `vgh-lantern-designer-development-expert` skill (`scripts/lantern_test_server.py`, note 19); its `smoke` crawled 582
  files with no load failure on v0.8.0 and named only the five Terms `.md` files.
- `80__Testing__LocalTestServer\`: `Na__TestServer__Config.json` (port, hosts, sandbox, demo jobs, accounts, checks),
  `VghLantern__TestServer__Overlay__.js`, `VghLantern__TestServer__Styles__Overlay__.css`.
- `VghLantern__README__.md` (Run It on This PC).
- Tested on the PC (port 8039, a scratch sandbox, no browser opened): `py_compile`, `node --check`, JSON parse; the
  page carries the injected tags (before the app's first script) and `index.html` on disk is unchanged; all four test
  accounts sign in and a wrong password is refused (401); the sandbox lists the 20 demo designs; an Affiliate save is
  refused (403); an Employee save changes the sandbox copy and leaves the mirror's design and the real register
  untouched; the activity ledger goes to the sandbox; the deploy check 404s the `.py`, the `80__Testing__` config, the
  README and a Terms `.md` with the rule that excludes each; a missing file is listed; a second launch only reopens the
  browser, a launch asking for the other mode says so (exit 2), a port held by another program is reported; the
  reloader restarts the server on Windows when a watched file changes; `--real` serves the mirror with no sandbox. One
  look in the built-in browser: the frame, header tab, badge and panel draw over the sign-in card. Not yet run from the
  .bat by Adam.

---

# ---------------------------------------------------------
## Vale__LanternDesigner v0.7.0 - 15-Oct-2026
### FEATURE | Ownership and edits per project: Created By, Last Modified By, and History

Adam, looking at the live project list: "Add a created by and last modified by and track users so people can see
ownership and edits per project." The API (`Server__Api/Api__LanternDesigner/wsgi.py` 1.1.0) already wrote who made a
design and who saved it last into the design's server stamp; the list now shows both, and the API keeps the rest.

---

#### THE PROJECT LIST

- **Created By** (the owner: they, and Management, may delete the design) and **Last Modified By** columns, beside Date
  Created and Last Modified. Both sort and are searched; the full time is the tooltip ("Saved 15 Oct 2026, 15:32").
- **Date Created and Last Modified now come from the API's own times** when it has them, so a date and its name always
  describe the same save. A prototype design not saved since the move keeps its metadata dates.
- The 20 prototype designs have no creator (they predate sign-in): Created By says *Prototype*, in muted italics.
  Last Modified By fills in with the first save on the server.
- A save marks the signed-in person as the last modifier at once; other people's saves show the next time the Projects
  tab opens (it re-reads the list every time).
- **Narrower screens:** ten columns need about 1,330px. Below 1,440px the two By columns fold into a muted name under
  each date, so the buttons stay on screen; below 1,200px the table scrolls sideways instead of clipping (the eight-column
  table already clipped Actions in a narrow window).

---

#### HISTORY

A **History** button on every row, for everyone signed in (Affiliates too: it is read-only). It shows:

- Created by, last modified by (with times) and everyone who has worked on the design (with their session counts);
- one timeline, newest first: each person's editing sessions ("edited the design, 14:02 - 14:35, 37 saves"), every change
  of status, project name, document name or client name ("changed the status from Draft to For Approval"), the start of
  the design, and for a prototype design its move into the Master Library.

How the API records it (all of it in `VghLantern__ProjectFile__ServerStamp`, written by the API inside the design's
lock, from the file on disk: the app's copy of the stamp is never trusted, so nobody can write their own history):

- `EditSessions`: saves by one person less than 30 minutes apart are one session (from, to, saves); the last 500 are kept.
  Autosaves every few seconds would otherwise be thousands of entries.
- `Events`: one person's changes to one field within a session fold into one entry, so a name typed letter by letter is
  one change from the old name to the new one, and a change undone within the session disappears. The last 300 are kept.
- A design saved before 1.1.0 begins its sessions from its CreatedBy / SavedBy fields.
- `GET api/projects/<id>/history` (Affiliate up) serves it; `GET api/projects` adds `modifiedByCode`, `modifiedByName`,
  `modifiedUtc`, `createdUtc` and `migrated` to each row.

---

#### FILES

- `wsgi.py` 1.1.0 (API); `VghLantern__AppData__ProjectFileManager__.js` 2.1.0 (`FetchHistory`, the new list fields);
  `VghLantern__DocManagement__ProjectList__.js` (columns, the fold, the API's dates); `VghLantern__DocManagement__ProjectActions__.js`
  2.1.0 (History); `VghLantern__DocManagement__Styles__Main__.css`; `Na__DocManagement__Config.json` (search fields);
  `VghLantern__AppUtils__DateFormatter__.js` (reads the API's UTC times; `FormatShortTime`, `FormatTime`); the app
  version 0.7.0 and the service worker `2026-10-15-2`.
- Tested on the PC: 30 new API checks (sessions, the 30-minute gap, folding, an undone change, a forged stamp ignored,
  new and pre-1.1.0 designs, the caps) and the 55 from the move, against a sandbox `VALE_ROOT` with generated accounts;
  then the app on the dev server (port 8033) with a seeded sandbox: the columns at 1,680px and 985px, History for a
  prototype design and a new one, and a status change by the signed-in person showing in the list and in History.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.6.1 - 15-Oct-2026
### UI | The header and the tab bar at phone width

The install guide's iPhone and Android pictures showed the problem: at 390px the Vale logo and the "Lantern Designer"
title ran into each other, and the right-hand tabs ran off the screen. The 42px logo is 189px wide and the 21.6px title
about 175px, and the bar had only 347px between its paddings. Neither stylesheet had a phone rule.

---

#### THE HEADER (≤480px)

The logo keeps its width and the title gives way, as in ValeVision 3D's phone header: the logo at 80% (33.6px), the
title at sub-heading size (16.2px), the bar's side padding 12px with a fixed 12px gap between the two sides, and the
avatar closer to the title. Below about 375px, or beside the avatar on a narrow phone, the title wraps onto two lines
("Lantern" over "Designer") instead of reaching the logo. The bar keeps its 54px, so the tab bar and the mode panels
below it do not move.

| Width | Signed out | Signed in (avatar) |
|---|---|---|
| 390px | one line, 72px clear of the logo | one line, 37px clear |
| 360px, 320px | one line | two lines, 12px clear |
| 481px (desktop rules) | one line | one line, 11px clear |

---

#### THE TAB BAR (≤480px)

The eight tabs need about 910px. The bar now scrolls sideways under a finger, with tighter tabs, and draws no
scrollbar: the tab cut off at the right edge shows there is more. The page itself never scrolls sideways.

Desktop is unchanged: both rules sit in `@media (max-width: 480px)` regions at the end of
`VghLantern__UiFeature__Styles__AppHeader__.css` and `VghLantern__UiFeature__Styles__NavigationBar__.css`. The guide's
Windows pictures, remade after the change, are pixel-identical to the ones before it. CSS only; pushed on its own, so the
app version in the config is left to the work after it.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.6.0 - 15-Oct-2026
### SERVER | Onto app.valegardenhouses.com, with the Master Library as the only home of a design

Lantern Designer left the localhost server on port 8006 and the GitHub Pages demo, and now runs on the Vale app server
at `https://app.valegardenhouses.com/lantern-designer/`, beside ValeVision, ValeVision 3D and Theia. The prototype
folder `WebApps/Vale__LanternDesigner` was archived (verified zip, retirement notice) the same day.

---

#### WHERE A DESIGN LIVES NOW

Adam's rule: the Vale Projects Master Library is the single source of truth, and the app reads its data from there.
A project may have a ValeVision model and no lanterns, lanterns and no model, or both. So a design is no longer a file
in this app's folder; it is the `LanternDesigner` part of a library project:

```
Vale__Projects__MasterLibrary/ValeProjects__2026/57079__Mordaunt/
    ProjectData__57079__Mordaunt__.json                                   the project record (every app)
    ValeVision3D/  ValeVisionGallery/  ValeVision__TheiaVideo/
    LanternDesigner/UserData__LanternDesign/VghLantern__ProjectFile__57079__Mordaunt__.json
```

**The key is the library folder, not the job number.** `Metadata__ProjectCode` stays the job number, because it is what
the titleblock, the letter and the specification print; but schemes of one job share it (`55164__Quinn` and
`55164__Quinn__Scheme-02`), so it cannot address a file. The new `Metadata__LibraryId` does, and the server sets it
from the folder on every read and save, so a design cannot be moved by editing a field.

**A design names the client and their address**, so it sits in a `UserData__` bucket. nginx never serves those
folders; only the API does, to signed-in people. The first live check found the files served directly from
`LanternDesigner/` (only the demo jobs were there), and they were moved into the bucket six minutes later (API 1.0.1).
The same rule keeps designs out of git: this repository is public.

The 20 designs from `07__LocalProjectData` (all demo jobs) each became their own lantern-only library project,
`ProjectType: "LanternDesign"`, with every folder of the schema project, named as the API names a new job:
`1236__TheBrusselsHouse`, `3256__MordorOrangery` and so on. Their content is unchanged apart from the key and a stamp
saying where each came from.

---

#### ONE ACCOUNT FOR EVERY VALE APP

The prototype gate (test accounts in a JSON file, plain-text passwords, a 30-day cookie) is gone. Lantern Designer
signs in with the shared Vale sign-in, the same card, account and session as ValeVision and ValeVision 3D, so a person
signed in to the Gallery is already signed in here. The landing greeting, the letter sign-off, the SketchUp export and
the linework stamp still read `{ UserId, UserName, Role }`; the adapter fills it from the shared user.

| | Can |
|---|---|
| Employee and up | create designs, edit, save |
| The person who started a design, and Management and up | delete it (the design only; the library project and its other work stay) |
| Affiliate | open and look; nothing is saved, with one notice saying so |
| AppAdmin | Developer Tools (SketchUp and CAD export) in the avatar menu, which were the Developer role's |

The API checks every one of these; the buttons only follow it.

---

#### NEW DESIGN STARTS FROM THE JOB NUMBER, AS BEFORE

The job-number-first modal stayed, and its lookup now goes to the library as well as to the Vale database placeholder.
The job's library projects are listed with what they already hold (a 3D model, gallery images, a design); one without a
design is picked, or the job is added to the library as a new project, its folder previewed as it is typed. The manual
form behind "Not in the Database? Click Here" adds the job too, or uses the library folder of that name if it exists.

---

#### SAVES THAT CANNOT OVERWRITE EACH OTHER

On localhost one person edited at a time; on the server several can. Every save now carries the version it was loaded
at, and the API refuses one made from an older version (409). The app then asks: load their version, or keep mine.
Saves of one design run one at a time, and autosaves that arrive while one is in flight collapse into the newest, so
a quick run of slider edits is one write, never a conflict with itself. Revision copies go into the project's
`ProjectData__Revisions`, at most one per 10 minutes of editing (a design is megabytes, and autosave runs every
1.2 seconds), the last 20.

---

#### NOTHING IN LOCALSTORAGE

The project list used to fetch every design at boot and mirror it into localStorage, so `LoadProject` could answer
synchronously. The 20 demo designs alone are 5.1 million characters, which is Chrome's whole quota and over Safari's,
and on the server the origin is shared with every Vale app. The list is now light (one record per design), a design is
fetched when it is opened and kept for the session until the list says someone else saved it, and nothing is written
to localStorage. `LoadProject` answers from what the session has fetched; `FetchProject` goes to the server.

---

#### RETIRED

| Retired | Why | Instead |
|---|---|---|
| `VghLantern__FlaskServer__Localhost__.py` and its launchers | localhost only, no sign-in, wrote one user's menu into the app's own config | `Server__Api/Api__LanternDesigner` |
| `62__Feature__AppInstallability` (12 files) | its cache purge cleared every Cache Storage bucket and all localStorage of the origin: on a shared origin, every other app's too | the shared install card, `VghLantern__Pwa__Manifest__.webmanifest`, `VghLantern__Pwa__ServiceWorker__.js` (own caches only) |
| `63__Feature__WebDemoMode` | there is no server-less build | none needed |
| the per-user menu slug from config (`AdamW` for everyone) | everyone shared one file | `api/user-menu-config/me`, one file per USR code |
| `VghLantern__App__.html` | the route serves `index.html` | `index.html` |

The connection monitor asks `api/health` on every host instead of only on localhost, and the shared logo comes from
`/AppAssets__CommonApplicationAssets/`. The app version is 0.6.0 in the config (it read 0.5.2 against this log's 0.4.3).


# ---------------------------------------------------------
## Vale__LanternDesigner v0.4.3 - 21-Aug-2026
### ASSETS | One registry, and the two end caps that needed it

Three decorative parts went in: the cast caps that close the ends of the ridge
capping, the ball finial that stands on them, and the small cap that closes the cut
end of every glaze bar at the eaves. Getting the third one in took a rename, a
renumber, a registry, and a rendering fault that had been quietly filling in hollow
components since the mesh loader was written.

---

#### THE RIDGE END, FINISHED

`47_1011` sits on each ridge end point - the same junction the octagonal block hangs
from, seen from above the roof rather than below it - and closes the aluminium ridge
capping. `47_1012` is the pyramid variant: four hips converge on one point with no
ridge and no capping, so a socket would open onto nothing and that one closes as a
full octagon instead. A square lantern reaches the apex case without anybody choosing
Pyramid, because the ridge collapses to a point on its own, so the variant is chosen
from the placement's anchor role rather than from the roof form the user picked.

**The 180 degrees between the two caps IS the mirror.** The asset is symmetric across
its local X, so turning it end for end produces the reflected instance the workshop
drawing shows without any reflected geometry: both ends share one buffer, in the
viewport, the drawings and the SketchUp file alike.

`47_2201` is now **cut back 95mm at each end** to make room. That is not a number
invented in code: the cap carries a flat socket face at local +Y 95 whose section is
the capping's own outline, so the two meet with no fitting. The cut runs through the
same `EndPlanesForPart` mechanism the ridge beam's plumb cut already used - the beam
dies into the block below it, the capping dies into the cap in front of it, and the
spine and the concealed layers still run the full datum length.

The ball finial `50_1001` was replaced under the same asset id, so every saved project
picked it up with no edit. The old one spanned Z -30 to 265 and sat visibly low; the
new one runs 100 to 335, which is exactly the cap's top face, so it seats with no
offset. Finials and cresting now follow the **ridge capping finish** rather than the
exterior finish: both are welded to the capping, and a lantern that diverged its
capping to White or Lead used to leave the finial the one part still in the old
colour.

---

#### THE GLAZE BAR END, AND THE RENUMBER THAT CAME WITH IT

`45_1001` closes the cut end of the glaze bar cap at the eaves - the bare extrusion
section otherwise left on show at the foot of every bar. One per bar that HAS an
eaves end; a bar running ridge to hip has none and takes none, which the layout
already answered by publishing `EavesEnd` as null.

The glaze bar profiles moved from `45_1000__GlazeBars` to
`45_2000__GlazeBars__Profiles` and were renumbered `45_10xx` to `45_20xx`, settling a
convention that now holds across the library: **the `x_1xxx` block is the component
library and the `x_2xxx` block is the profile library**, so a product code says which
of the two holds it.

`TrimOptionId` is a product code and moved with them. Twenty four saved lanterns held
the old value, and they are **remapped rather than defaulted** - defaulting would have
quietly put every 70mm and 90mm trim in the estate back to 45mm, and nobody would have
seen it until a cutting list came out wrong.

---

#### NOTHING WRITES DOWN A PATH ANY MORE

The rename broke the glaze bar loader at a `LIBRARY_ROOT_PATH` constant nothing
pointed at it from, and left five urls in a system index aimed at deleted files. The
application carried on and simply drew no bars. Nothing reported it, because nothing
knew the two were meant to agree.

A product code was being written down in up to **eleven** places - the file name, four
fields inside the file, the system index's `AssetId` AND its `JsonUrl`, the app config
default, a validator constant, and every saved project - and a folder path in **seven**
more, once in each loader.

`VghLantern__AssetRegistry__.json` is now the one place either is written down. It is
generated by a build utility that walks both libraries, and it carries every asset and
every system index keyed by product code. **A system index names an `AssetId` and
nothing else; the registry says where it lives.** Move a file, rerun the builder, and
every consumer follows with no code change. Twenty five stale path fields came out of
the five system indexes, and seven root constants out of the loaders. One hardcoded
path is left in the whole application, which is the registry's own url, and that is
the one path a registry cannot resolve for itself.

**Uniqueness is enforced, not assumed.** The builder refuses to write a registry
containing a duplicate code and names both files, so a consumer may treat an id as an
address rather than as a hint.

| Before | After |
|---|---|
| 5 system indexes, each with a `LibraryRoot` and a `JsonUrl` per part | ids only |
| 7 loaders, each with its own `LIBRARY_ROOT_PATH` | 1 registry |
| a rename breaks a constant silently | a rename needs the builder rerun |

---

#### CONCAVE FACES WERE BEING FILLED IN

The end cap rendered as a solid block with its ends bricked up. It looked so much like
a bad export that the SketchUp component was rebuilt twice before the renderer was
suspected. The data was correct both times.

`MeshJson` fanned every face from its first vertex. A fan is exact for a convex loop
and **wrong for a concave one**, because it spans the hollow the loop turns back
around. The end cap is a 3mm shell swept into an arch, so each of its ends is a 54
point C:

| | area |
|---|---|
| the metal, as authored | 199.4 mm2 |
| triangles the fan produced | 1171.3 mm2 |

The C had filled in to a D. Concave loops are now ear clipped through
`THREE.ShapeUtils`; convex ones keep the fan, which is exact and free. **This was
never only the bar cap:** 44 faces across the library were affected, including 8 in
the ridge end cap and 2 in most swept profiles.

The first attempt at the fix then dropped those faces entirely, which drew them as
nothing and read on screen as see-through. The cause is worth recording because it is
a trap the schema sets: **positions are swapped into Three's Y-up frame as they are
read and the authored face normal is not**, so choosing a projection axis from the raw
normal picks an axis of the wrong frame. On faces normal to SketchUp +Y that chose the
one plane they are perpendicular to, collapsed the polygon to a line, and returned no
triangles. The swap now lives in one named function used on both.

---

#### PLACEMENT IS THREE ANGLES, IN DEGREES

The bar cap's authored orientation was guessed from screenshots four times and did not
converge. Two things made that loop worse than it needed to be. The fill fault above
meant the part on screen was **not the shape being reasoned about** - a bricked up
block gives no clue which way an arch faces - so three of those four turns were made
against corrupted evidence. And the orientation was expressed as an axis mapping,
which is exact but is not something anybody can nudge: reading a render and deciding
whether the answer is `-Across` or `Up` is a puzzle, where deciding to try another
ninety degrees is not.

It is now three angles about the asset's own axes, in the system index:

```
"RotationDegrees": { "LocalX": 90, "LocalY": 0, "LocalZ": 180 }
```

At 0, 0, 0 the part sits exactly as authored, its X down the bar, its Y across it, its
Z out through the roof. Each angle turns about those REST axes rather than about
wherever the previous turn left it, so one number always means the same thing however
the other two are set. Angles also cannot express a mirror, so the inverted-normal
class of fault is unreachable, and exact quarter turns are snapped so 90 gives a clean
zero rather than 6.1e-17.

`SeatSectionYMm` and `AlongBarOffsetMm` sit beside them for position. Between the
three, a re-exported asset is corrected in a JSON file rather than in three modules.

---

#### PROJECTED DRAWINGS CANNOT SEE A CODE CHANGE

Stored projected linework carries a fingerprint of the LANTERN, so a change to the
staged model left every stored render matching and being restored as current. A
drawing came back missing a part that was plainly there in 3D, with nothing on screen
or in the console to say why.

The store now carries a `MODEL_BUILD_TOKEN` as well, checked on restore, and **a
rejected block schedules its own render** - without that, a token bump opens every
drawing empty and leaves it empty, because the lantern has not changed and nothing
else asks for a redraw. Bump the token whenever the geometry ProjectedEdges stages
changes.

The Env2d component overlays are commented out rather than deleted. Drawings take
their components from the 3D projection now, but drawing an asset's own exported view
over the projection of the same asset is the fastest way there is to see whether a
component is seated where its author put it: if the two silhouettes sit on top of one
another the placement is right, and if they do not, the gap IS the error.

---

#### CHECKS

| Check | Proves |
|---|---|
| `DevCheck__RidgeEndCapAndFinial` | the 95mm cut, both cap variants, the finial seating, and the 2D debug draw across all 15 view and quarter turn combinations |
| `DevCheck__AssetRegistryAndBarEndCap` | every registered url exists, no duplicate code, every id a system index names resolves, no index still writes down a path, and the bar cap's placement and rotation |
| `DevCheck__MeshTriangulation` | every face of all 28 mesh assets, 10342 of them: none dropped, none covering more than its authored area, none facing inwards |

The triangulation check is written to **mirror the loader step for step** rather than
to take the shortest route to the same answer. An earlier version worked consistently
in SketchUp space, so it agreed with itself and passed while the loader - which mixed
two frames - was returning no triangles at all. A check that takes a shortcut the code
does not take is a check that tests itself.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.4.2 - 20-Aug-2026
### GLAZE BARS | Set out from the ridge, not from the eaves

The glaze bar set-out was normalising the target spacing across the WHOLE long
eaves length and letting the bars fall wherever that division put them. That is not
how Vale set a lantern out. It produced a roof where the bars drifted past the ridge
end block by an arbitrary amount that changed with every width edit, and where the
one junction the octagonal block exists to make - long slope bar, ridge, hip end
centre bar, all on one point - only happened by luck.

The set-out now starts from the RIDGE SPAN, the run between the two end blocks, and
replicates that pitch outward towards the hips. Two modes decide where the stations
sit relative to the block, and the user picks between them on two plan diagrams.

---

#### THE DIVISION

    1. Divide the RIDGE SPAN into the whole number of panes closest to the target
       spacing. That division is the resolved pitch.
    2. Place stations across the ridge span at that pitch.
    3. Replicate the same pitch outboard of each block, towards the hips.
    4. The last pane at each end is whatever is left over, and is flexible by design.

Because the pitch divides the ridge span exactly, every station either lands on a
block or is a whole number of pitches from one. The hip ends are wrapped from that
same station list, so the four-way convergence at the block is exact by construction
rather than by tolerance. The old `CentreMergeLimit` machinery - which existed only
to clean up slivers left by an arbitrary set-out - is gone with the arbitrariness
that made it necessary.

| Worked example | 6000 x 2500, target 390 |
|---|---|
| Ridge span | 3500 |
| Panes | 9 |
| Resolved pitch | 388.9 |
| Stations, Mode 01 | on the blocks at 1750, out to 2527.8 |
| Flexible end pane | 472.2 |

---

#### THE TWO MODES

**Mode 01, Glaze Bar Locked Central To End Blocks.** The default. A station lands ON
each block. Bar, ridge and hip end centre bar all converge on it.

**Mode 02, Glazed Panel Central To End Blocks.** Every station offset half a pitch,
so the block falls in the middle of a pane. There is no hip end centre bar in this
mode: the pane straddles the hip end centreline exactly as it straddles the block on
the long slopes, which is the whole point of choosing it.

They are two functions, not one function with a flag. They are two drawing office
conventions and a reader should be able to see each one whole. Everything after the
station list is identical for both, because a mode is nothing more than where its
stations sit.

**The flexible end pane is only intervened on when it stops being buildable.** Below
200mm the outermost bar is removed, as a symmetric pair, and one wider final pane
accepted. That is the drawing office answer and it is now the code's answer.

**A pyramid has no ridge span and no block.** The APEX is the anchor instead: the
pitch is the target as entered because there is nothing to normalise against, Mode 01
puts a station on the centreline through the apex, Mode 02 offsets by half. Same code
path, no special casing, including a rectangular pyramid whose hips are not at 45
degrees.

---

#### THE SECOND DIMENSION TIER

Plan only. Bar centreline to bar centreline along the long eaves and along the short
eaves, each chain closed out to the eaves datum corner so the flexible end pane is
stated rather than inferred.

It reads the station lists the layout module publishes on the bar set rather than
deriving bar positions of its own, so the chain and the bars it measures cannot
disagree - there is one set of numbers. That is why `GlazeBarSet` gained a `SetOut`
block: not as reporting, but as the single place the stations live.

Drawn subordinate on purpose - 60mm text against 85, a red at half the saturation,
and innermost with the overall chains stepped one place out past it. Normal drafting
order: detail nearest the drawing, overall outermost. Whether the tier drew is what
decides the shift, so switching it off in config closes the gap rather than leaving
the overall chain floating one step out from nothing.

A segment measuring the resolved pitch is typed-editable through the existing
`paneWidth` constraint, so a spacing can be changed on the drawing as well as on the
slider. The end panes never are. They are what the division leaves over, not a value
anybody sets.

---

#### THE MENU

Two picture cards, same reasoning as the finial and trim strips: the modes differ by
half a pane, which reads as a footnote in words and as an obvious difference in a
plan diagram. The diagrams are honest little plans of a 6000 x 3000 lantern with the
ridge, hips, blocks, long slope bars and hip end wrap all where the layout module
would actually put them.

The card renderer gained `PreviewMarkup` for an option whose picture is a whole
authored SVG rather than one baked outline path, and `CardLayout: 'diagram'` for a
strip of two wide landscape cards rather than a reflowing grid of square tiles.

---

#### WHAT MOVED

| | |
|---|---|
| `Geometry__GlazeBarLayout` | rewritten set-out. Publishes `SetOut` alongside `Meta`. `Meta` is unchanged, so the takeoff, the warning system and the exporters needed no edit |
| `AppData__GlazeBarSetOutModes` | new. Labels, hints and the two card diagrams |
| `Env2d__DimensionRenderer` | the setting out chain, and the chain-index shift |
| `Env2d__Styles__Main` | the muted second tier |
| `LanternEditor__ControlPanel` | `PreviewMarkup` and the diagram card layout |
| `LanternEditor__Section__GlazeBars` | the mode card control |
| `AppUtils__ProjectSchemaValidator` | `SetOutMode` seeded on load, canonicalised by the geometry module's own keys rather than a second copy of them |

`MAX_BARS_PER_SLOPE` went from 40 to 80. It was described as matching a schema clamp
on a field that has since been retired, so it matched nothing, and the widest lantern
the schema allows at the tightest spacing it allows resolves to 61 stations - a legal
configuration was silently truncatable. It is now documented as what it actually is,
a runaway guard on the station walk.

---

#### THE PLAN DIMENSION BLOCK, REWORKED AROUND IT

Adding a tier under the overall chain exposed how tight the whole plan block
already was. Both tiers moved out and apart:

| | |
|---|---|
| Setting out chain | 280 out from the extents, up from 120. Its value text now clears the glaze bar ends rather than sitting on them |
| Overall chain | pushed two chain steps rather than one. One step left the overall text overprinting the setting out ticks: this tier's glyphs and its 45 degree ticks together occupy most of a step on their own |
| `ViewFitMarginFactor` | 0.10 to 0.14, buying back the room the taller block needs |

How far the overall chain moves is now config (`OverallChainStepsPushed`) rather
than a hardcoded 1, and it is still applied only when the tier actually draws.

**A run table entry may now be an ARRAY.** One dimension is sometimes true in more
than one place, and the fix for that is not a second key naming the same quantity:

- **Upstand thickness at BOTH ends of the near edge**, and in the subordinate
  style. The upstand is the same thickness all the way round, so one corner
  stating it and the other left blank reads as though they might differ. And at
  full dimension size a three digit number about a builder's blockwork was
  shouting louder than the overall width beside it. Both ends now sit on the
  internal upstand's line, chained - see below.
- **Two hip end runs closing the top chain**, eaves corner to ridge end either
  side of the ridge length. Without them the top chain states the middle of the
  lantern and leaves the reader to subtract it from the width themselves, which
  is the arithmetic a setting out drawing exists to have already done.

**The overall size and the opening through the upstand are now stated as a pair,
and each is named on the dimension itself.** They are two numbers a builder must
not read for one another: one is what the lantern measures, the other is the hole
they cut. Position on the page is not enough to tell them apart, so the plan
follows the Vale sheet convention and says which is which:

    far edge     110 | 5780mm Internal Upstand | 110      second rank
    near edge    6000mm External Upstand                  first rank, editable

Both axes, because the reference sheets dimension both. The suffixes are config
strings rather than literals - the older sheets say INTERNAL OPENING where these
say Internal Upstand, and that is a wording decision, not a code one.

The suffix is appended to the DISPLAY only. `data-vgh-dimension-value` still
carries the bare number, so a named dimension is still typed-editable from the
number alone and the editor needed no knowledge of any of this.

Internal upstand is read only on purpose: it is the overall size less two upstand
thicknesses, so it is a consequence of two values that are each already editable
rather than a third input that could contradict them.

---

#### THREE RANKS, AND WHAT RANK IS FOR

Rank is not decoration. It is the drawing saying what governs:

| | | |
|---|---|---|
| **First** | 85mm, `#cc3333` | overall EXTERNAL upstand - what the lantern is ordered as, and what every other drawing on the job repeats |
| **Second** | 72mm, `#bf4a4a` | INTERNAL upstand and the thicknesses chained with it - derived from the size above |
| **Third** | 60mm, `#b36161` | glaze bar set-out - derived from that |

Each rank steps down one size and one step in saturation, and all three keep the
same 45 degree tick, the same font and the same witness gap. That is the whole
idea: one drawing convention stated at three volumes, not three systems competing
for one margin. A run declares its rank and `RankFor` resolves the sizes and the
group class; chain POSITION always comes from the main config, so every rank
stacks in one ladder rather than each measuring from its own origin. Only the
three values that actually set rank live in each tier's config block, and
everything else is inherited.

**The internal pair crossed to the far edge.** Stacked under the external size they
were two long strings one above the other, sharing a margin that already had the
setting out chain in it. On opposite edges each has a clear side of the drawing to
itself and the pairing reads ACROSS the lantern:

    far edge     110 | 5780mm Internal Upstand | 110      second
    far edge     1500 | 3000 | 1500                       second, one step in
    near edge    375 | 500 | 500 ...                      third
    near edge    6000mm External Upstand                  first
    left edge    2780mm Internal Upstand                  second
    right edge   3000mm External Upstand                  first

The ridge and its two hip end runs sit at the second rank too. They are a
BREAKDOWN of the width - the same relationship to it the opening has - so they
belong at the opening's volume rather than shouting at the volume of the size
they add up to. They also drop a step nearer the lantern: a value always sits on
the FAR side of its own line, which on this edge means it grows towards whatever
is outboard of it, and that step gives the text somewhere to go that is not the
internal upstand chain above it.

Fixed while in there: the hip end runs took their outer witness point off the NEAR
eaves corner, which drew a witness line the full height of the lantern to reach a
dimension line on the other side of it. Both witnesses now come off the edge the
dimension actually sits against.

Witness points are built on the edge the dimension sits against, so no witness
line crosses the lantern to reach its own dimension line. The 110s travel with the
opening they bracket, because the three of them are one chained dimension summing
to the size stated on the opposite edge - which is the addition the reader was
going to do anyway.

**Elevations carry the pair too**, named identically, so the two views cannot be
read as describing different things. They stack there rather than crossing to
opposite edges: the opposite edge of an elevation is the sky above the ridge, and
nothing else is competing under this one.

Two chain steps between them rather than one, for the reason the plan's overall
chain needed two: a chain step is sized for a dimension line and its ticks, and
the value hanging off each line takes most of the step on its own. One step apart
left the internal chain's ticks and the external value's glyphs 19mm from touching.
Skipping a step gives the pair room to read as a pair - 179mm of it.

The hip end run has no constraint descriptor, so it needed the documented
read-only-annotation path to actually work. It did not: `ReadCurrentValue`
returns null for a key the resolver does not know, and the loop skipped it. A run
may now carry its own `ValueMm`, consulted only when the resolver has nothing,
which makes derived annotation drawable without inventing a fake constraint for
it to hang off.

`Style: 'setOut'` on a run opts it into the subordinate look - smaller glyphs,
shorter ticks, the muted red. Chain POSITION still comes from the main config, so
a subordinate run stacks in the same ladder as everything else rather than
measuring itself from a different origin.

---

#### THE MENU, SETTLED

Target Spacing rose above the trim cards, to sit under the set-out cards it is
resolved inside, with a new `divider` descriptor parting that group from the bar
section group below it. A divider is a heading with the words taken out: the
boundary is obvious once seen and would be laboured if captioned.

Slider range tightened to 300 - 800mm.

The card diagrams settled on one weight and one light grey for shell, ridge and
ordinary bars, with the members that make each mode's point in the Vale brand
blue at that same weight. Nothing needs to be thicker for the eye to go straight
to the one coloured thing on a grey card, and the earlier accent red and pane
wash were both louder than the distinction they were drawing. Mode 02 now states
its pane by what is MISSING at the block rather than by a wash, which is the same
way the drawing itself states it.

---

#### STILL OPEN

The `paneWidth` constraint allows 100 to 3000mm, mirroring the schema, while the
Target Spacing slider allows 300 to 800, being the practical shop floor range. That
gap has always existed but was unreachable until the spacing dimensions became
typed-editable. A value typed on the drawing outside the slider range will be stored
and drawn correctly, and the slider will clamp it on the next drag.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.4.0 - 12-Aug-2026
### RELEASE | The Vale ridge and hip, end to end

A release entry rather than a change entry. The ridge and the hips were a single
placeholder profile swept along a centreline in one render environment; they are now
the real Vale assemblies in the 3D viewport, the drawing views, the specification
takeoff and the SketchUp round trip, adapted from one 22.5 degree standard library to
any pitch the app allows. Point releases 0.2.9, 0.3.0 and 0.3.3 carry the detail; this
records what was built, what was decided and why, and what is left.

Twelve new modules and two new hand authored system indexes, about 4,800 lines.
Eleven exported assets renamed and their metadata filled in. Versions 0.3.1 and 0.3.2
landed alongside this work and are unrelated to it.

---

#### THE SHAPE OF IT

| | |
|---|---|
| **Ridge** | six sections: aluminium core, Sapele beam, timber flashing block, lead flashing, capping block, aluminium capping. Two types - Aluminium Capped and Leaded Only, the second dropping the last two parts and with them finials and cresting. |
| **Hip** | four sections: aluminium core, Sapele beam, timber fillet, lead flashing. Two types - Hip Beam, and Glaze Bar Hip which is offered and recorded but not yet drawn. |
| **Block** | the octagonal turned block at each ridge end, which all five beams die into. |

One mesh per part in 3D, one prism per part in the export, one row per part on the
takeoff. Twenty-four selectable objects on a hipped lantern where the placeholder gave
five. The granularity is the point: a cutting list needs the lead lengths apart from
the timber lengths and they are not the same number.

---

#### THE DECISIONS THAT MATTER

**One library, transformed - not a library per pitch.** Every asset is authored for a
22.5 degree roof, which is the approach the eaves abutment already took. Beam depths
come from a standards table snapped to the nearest tabulated pitch, because these are
stock joinery sections and a 21 degree roof does not make a 232mm beam orderable.

**Nothing is scaled.** `Geometry__StretchTools` moves vertices and never scales, which
is the whole reason it exists. A ridge beam goes from 230mm to 250mm by translating
everything below its 24mm moulded bottom and letting the flanks lengthen. Scaling the
section by 1.087 would flatten an ogee, a bead and a half round nose - the only part of
that beam anybody in the room can see. Topology never changes, so a stretched section
extrudes into the same manifold solid the authored one does.

**Pitch adaptation is applied as a DELTA from the authored standard, never as an
absolute.** The hip fillet is drawn at 15.709 degrees where pure geometry says 15.045,
because the workshop cuts it slightly flatter so the lead dresses without stretching.
Overwriting a drawing office standard with a textbook would have been the easy mistake.
So the applied angle is `authored + (formula(pitch) - formula(22.5))`: at the authored
pitch nothing moves at all, and anywhere else the section moves by the correct
geometric increment. Same reference-and-delta discipline the head beam re-slope uses.

**Lead is folded, not stretched.** A flashing wing changes its fold ANGLE with the
pitch and keeps its length exactly. Each wing tip rotates about its own root, holding
the 51.7mm run and the 2mm sheet thickness to four decimal places.

**The two beam depths are one decision.** They are paired so the undersides of the two
plumb cuts finish level on the block facet - if they were picked apart they would step
past one another at the one junction in the roof where four moulded beams meet in plain
sight. One shared table, read by both systems, which is why `RidgeHipDepthTable` is its
own module rather than living inside either.

**The ridge and hip systems are otherwise independent.** A gable has a ridge and no
hips; a pyramid has hips and no ridge. Neither loader, geometry module or mesh builder
knows about the other, and they share exactly the depth table.

---

#### THE NUMBERS, ALL VERIFIED OUTSIDE THE BROWSER

Every figure below was checked numerically against the shipped modules rather than
read off a screen.

| | |
|---|---|
| Beam depths | match the standards table exactly at all ten tabulated pitches |
| Ridge seating faces and flashing wings | follow the roof pitch to 0.003 degrees |
| Hip fillet and flashing | follow the delta-form section angle to 0.001 degrees |
| Lead wing lengths | preserved to 4 decimal places through a re-fold |
| Hip covering oversail | lands on the glass corner to 1e-13 mm, agreeing with BOTH adjoining panes so no gap can open |
| Oversail distance | 238.6mm at 10 degrees, 231.4 at 22.5, 208.2 at 45 - it LENGTHENS as the pitch flattens |
| Block clearance | the authored 6mm above the beam undersides held at every pitch |
| 2D member frame | identical to the 3D extruder's basis to 1e-16 |
| Exported prisms | all 22 wound outward by their own signed volume |

**The ridge and hip undersides balance to between 0.3mm and 3.5mm across 17.5 to 40
degrees**, which is the agreement the depth pairing exists for. The 45 degree row is
17mm out and is listed under what is outstanding.

---

#### THE BUG THIS WORK SURFACED

`Geometry__SectionLoopBuilder` welded section endpoints on a lattice of ONE MICRON,
matching the three decimal places a SketchUp export carries. Setting the lattice AT the
export's own precision was the mistake: any two coordinates that should be identical
but differ in their last digit are then guaranteed to fall apart.

The hip blocking section exports one segment whose endpoints sit at x = -20.001 and
-6.001 while the segments meeting them sit at -20.000 and -6.000. Same points - the
mirrored side of the identical section comes out exactly 20.000 and 6.000 - but they
landed in adjacent cells, four vertices ended up with one edge each, five open chains
were discarded, and **the part produced no faces and no solid at all**. Silently.

Lattice is now ten microns, still an order of magnitude finer than the finest real
feature in the library. Every section in the profile library was re-stitched to confirm
no regression: the glaze bar, base frame and interior trim areas come out identical to
the figures their own indexes record.

---

#### THE DRAWINGS, AND A FALSE START WORTH RECORDING

The first attempt drew the ridge and hip as section silhouettes into the SVG layers.
It was written, reviewed on screen and removed the same day. It was a second
interpretation of the lantern sitting beside the projected one, which is the thing this
application deliberately does not do - and on screen the two did not agree.

The real fault was one file: `ProjectedEdges__ModelStage` stages the actual Env3d model
and projects it, and its own header says the build order mirrors the render pipeline
exactly. It had stopped doing so the moment three builders were added to the pipeline
and not to the stage. Three lines of import and two calls.

**Glass then had to stop hiding things.** Every staged mesh was both an edge source and
an occluder, and glazing is double sided so it is never backface culled - it behaved as
a solid wall. At 25 degrees the near slope of glass runs 214mm in front of the ridge
beam at its own mid height, so strict hidden line removal deletes every beam, the
interior joinery and every far side bar. `Model.GlazingOccludes` now defaults false and
`StageSampler` returns an EDGE set and an OCCLUDER set. That is the one place those two
deliberately differ, so both counts are reported and the divergence is a number
somebody can read rather than an assumption. It is what a drawing office does anyway:
glass goes on a layer the hidden line calculation ignores while still being plotted.

---

#### THE SKETCHUP ROUND TRIP

The exporter carries all twenty-four parts plus the block as a placed instance, and
computes nothing: every millimetre is asked of the same two geometry modules the
viewport asks, so a hip beam in SketchUp is cut where the hip beam on screen is cut.
Tags went from 14 to 24, one per real part family, matching what the glaze bar's three
already did.

**The importer needed no code change, and that is the design paying out rather than a
corner cut.** Verified rather than assumed: it carries no part vocabulary. Tags come
from the payload by key, materials from the material table, groups from the assembly
list, and the only part kinds are `prism`, `instance` and `linework` - all three already
handled. `Model.Definitions` is prepared once at the top level and instances resolve by
key, so the block's definition works from the roof frame assembly even though the
finials' come from components, and `Geom::Transformation.axes` takes the block's plan
rotation directly. Schema 1.1.0 is a MINOR, so `NA_SUPPORTED_MAJOR` stays at 1 and an
older plugin would still open the file.

---

#### WHAT IS OUTSTANDING

| | |
|---|---|
| **Glaze bar hip** | in the UI, recorded on the project, drawn as hip beams with the substitution visible in the warnings panel. Profiles and build logic still to author. |
| **The 45 degree depth row** | 250 ridge against 180 hip puts the two undersides 17mm apart where every other row holds within 3.5mm. A 166mm hip would balance it. Built as tabulated, because the standards table is the authority - but worth a word with the technical department. |
| **Ridge capping overhang** | the capping cantilevers past the block centre on the workshop drawings and that projection is not dimensioned in the 22.5 degree standard set. Carried as `OverhangPastBlockCentreMm: 0` in the ridge index, ready for a real number. |
| **Non-occluding glass is broad** | with the flag off you now see everything inside the roof, not only the beams. If the elevations read too busy the fix is a drawing decision rather than an engine one. |

---

#### THE CHECKS THIS LEAVES BEHIND

Five exporter dev checks pass, `RidgeAndHips` being new: real geometry brain, real
system loaders with `fetch` backed by the filesystem so the loaders run their own code
path rather than being stubbed into agreement with the thing under test, and the real
encoder. `EavesExtension` was rewritten for the four part hip - its old assertion was
true of one swept placeholder and is now true of the covering only, so it asserts that
and asserts the beam and core deliberately do not.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.3.3 - 12-Aug-2026
### The SketchUp export carries the real ridge and hip; the importer needed nothing

#### Added - `80__System__SketchUpExport/…Encoders__RidgeAndHips__.js`
- The six part ridge, the four part hip on every hip, and the octagonal block they die
  into. 24 selectable objects on a hipped lantern where the placeholder gave five. A
  cutting list needs the lead lengths apart from the timber lengths and they are not the
  same number.
- The encoder computes nothing. Every millimetre comes from `Geometry__RidgeAssembly` and
  `Geometry__HipAssembly` - the same two modules the 3D viewport asks - so the pitch
  adaptation, the depth stretch, the plumb cut planes and the hip covering's oversail are
  all applied before this module sees them. Asking rather than repeating is why a hip beam
  in SketchUp is cut where the hip beam on screen is cut.
- End treatments per part, and the differences ARE the detail: ridge beam plumb cut 67.5mm
  short of each block centre; the rest of the ridge running the full datum length over the
  block; hip beam plumb cut on the facet at its head and 18mm inboard of the eaves corner
  at its foot; hip core 42.5mm past the datum onto the extrusion it welds to; hip covering
  oversailing to the outer edge of the glass.
- Each beam carries `BeamDepthMm`, `StandardDepthMm` and `DepthStandardPitchDeg`, so a file
  found in six months says which standards row it was built to. A clamped depth override is
  pushed into the payload warnings rather than absorbed.
- The block is stretched before it is encoded, by the ridge beam's own depth delta, and
  travels as ONE definition however many placements - both blocks are the same component at
  the same depth.

#### Changed - the tag vocabulary was renumbered
- One ridge tag and one hip tag became six and four, matching the real assemblies the way
  the glaze bar's three already did. 14 tags became 24 and everything after them shifted up.
- A model carrying an import made before today keeps its old `VGH__05__RoofFrame__Ridge`
  alongside the new ones. The importer creates tags by name and has no way to know the old
  one was the same thing, so this is called out in the config note rather than papered over.

#### Changed - the ridge capping carries a third finish key
- It follows the exterior finish exactly as the glaze bar cap does, and a lantern may diverge
  it, so it gets its own material KEY while sharing the frame finish's NAMING. Where the two
  agree both keys resolve to one SketchUp material name and the importer reuses a single
  swatch; where they diverge the names differ and two are created. That falls out of naming a
  material after its finish, so no caller tests whether they match.

#### Changed - `Encoders__BaseAndRoof__.js` keeps the verge and loses the rest
- `ROOF_FRAME_ROLES` is down to `verge`. A gable's vergeboard genuinely IS one swept section
  and the roof form that needs it is disabled rather than deleted, so the role keeps working
  the day somebody enables it. The hip extension helper stays because the glazing encoder
  still runs its pane feet down to the cap ends with the same construction.

#### Changed - `Encoders__JoineryAndComponents__.js` splits fetch from encode
- `MeshDefinition` is now public and takes a mesh block rather than a component id. The
  finial path fetches then calls it; the ridge block stretches then calls it. One encoder,
  because the block's mesh never comes straight off an asset the component loader can fetch.

#### Added / Changed - the dev checks
- New `VghLantern__DevCheck__SketchUpExport__RidgeAndHips__.cjs`: real geometry brain, real
  loaders, real encoder. Asserts every part exported once per member, every tag and material
  key resolves, no NaN coordinate, **every prism wound outward by its own signed volume**,
  both beams reporting the same standards row, and a Leaded Only Ridge dropping exactly the
  capping and its block.
- `…EavesExtension__.cjs` rewritten for the four part hip. The old assertion - every hip nose
  reaches the cap end level - was true of one swept placeholder and is now true of the
  COVERING only, so it asserts that, and asserts the beam and core deliberately do NOT: the
  beam's foot sits 18mm inboard on the corner bisector and the core runs 42.5mm past. It also
  measures the beam's DATUM foot rather than its lowest vertex, which was the wrong number to
  compare against a cap end level 200mm out at the roof edge.
- Both checks now back `fetch` with the filesystem, so the ridge and hip system loaders run
  their own code path - index, asset, stitch, cache - rather than being stubbed into
  agreement with the thing under test.

#### The importer needed no change, and that is the design paying out
- Verified rather than assumed. It carries no part vocabulary: tags come from the payload's
  `Tags` table by key, materials from `Materials`, groups from `Assemblies`, and the only
  part kinds are `prism`, `instance` and `linework` - all three already handled.
- `Model.Definitions` is prepared once at the top level and instances resolve by key, so the
  block's definition works from the roof frame assembly even though the finials' come from
  components. `Geom::Transformation.axes` takes the block's plan rotation directly.
- Schema went to 1.1.0. That is a MINOR - eleven new tags, a third swatch, twenty-four new
  parts and a second definition are all new data rather than changed meaning - so
  `NA_SUPPORTED_MAJOR` stays at 1 and an older plugin would still open the file.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.3.2 - 12-Aug-2026
### Removed - the Finial Base dropdown and the Place at Ridge Ends toggle

Two controls sat under Fit Finials that no longer described a decision anybody makes. The
finial base was a moulded collar chosen from a list; since 0.2.9 the collar under a finial is
the octagonal ridge block `RidgeAssembly` builds at every ridge end and pyramid apex, sized off
the beam depth for the pitch, so choosing one would have seated a second base inside the first.
Place at Ridge Ends was a toggle that only ever said yes: it defaulted true, every project on
disk stored it true, and Fit Finials one row above it already asked the same question.

Tracing the base out turned up that it had never been drawn anywhere. The solver publishes
`ridgeEnd` and `apex` anchors and nothing else, and both map to the `finial` component role, so
the `finialBase` entry in the two anchor-to-role tables matched no anchor that has ever
existed. The 2D renderer, the 3D loader and the SketchUp encoder all resolve a component the
same way, so none of them ever placed one. It reached exactly one output in the whole
application: a row in the specification's Components table.

#### Removed - editor controls
- The `finialBaseComponentId` and `placeAtRidgeEnds` descriptors from
  `LanternEditor__Section__Finials`, with the `HasRidgeEnds` visibility predicate they were the
  only caller of.
- Seed defaults for both fields from `VghLantern__AppConfig__Main__.json`.
- The ridge-end write in `CreationWizard__Steps__ApplyFinial`. Choosing a finial on a PYRAMID
  still switches the apex placement on, because that toggle defaults off and the finial would
  otherwise be stored and never drawn. A ridged roof needs no equivalent now.

#### Removed - the finialBase role and the one asset that filled it
- `05__Data__LanternComponentLibrary/45__Roof__RidgeCaps/` and the `VGH_FIN0101` Finial Base
  Moulded 130mm asset in it, plus the folder's `CATEGORY_RULES` entry in the index build
  utility so a regeneration cannot bring the role back.
- `ComponentDataIndex` regenerated: 4 assets across 3 categories down to 3 across 2.
- The `finialBase` mapping from both anchor-to-role tables, the base id read in each
  `ComponentIdForRole`, the takeoff's Finial Base row, the InspectStats label, and the
  `FinialBase` SketchUp naming template. That template was dead too: the encoder names every
  placed component from the hardcoded `Finial` one.

#### Changed - anchor filtering in the three places that do it
`Env2d__FinialRenderer`, `Env3d__ComponentLoader__Glb` and the SketchUp components encoder each
lost the ridge-end branch of `AnchorWanted`. A ridge end takes a finial as soon as finials are
fitted. The 3D loader keeps its `ANCHOR_ROLE_RIDGE_END` constant, because the Leaded Only Ridge
veto added in 0.3.0 still reads it.

#### Schema
- Both fields added to `SCHEMA__RETIRED_FINIAL_FIELDS` and stripped on load, the same pattern as
  the already-retired pitch and upstand fields. Any project file that turns up later cleans
  itself on normalise.
- 52 stale keys removed from 17 saved projects in `07__LocalProjectData` as well, so the files
  on disk match now rather than whenever each is next opened.

#### Retained deliberately - Place at Apex
It reads as the same kind of toggle and is not. It defaults FALSE, so it is the only thing that
puts a finial on a pyramid, and dropping it would have silently added one to every pyramid ever
saved. Place at Ridge Ends could go precisely because it defaulted true and no project on disk
disagreed.

#### Known - two component library folders are still uncatalogued
`47_1000__Roof__RidgeElement__Components` and `48_1000__Roof__HipElement__Components` have no
`CATEGORY_RULES` entry, so the index builder warns and skips them. Unchanged by this pass and
unrelated to it, but the warning is now two lines of a much shorter build log and worth a
decision either way.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.3.1 - 12-Aug-2026
### The 3D view can be read from underneath, and its controls become a real menu

#### Added - the camera may go below the ground plane, on the two surfaces that review a model
- `Env3d__CameraRig` took a second argument. `AllowBelowGroundOrbit` swaps the polar clamp from
  `Camera.MaxPolarAngleDegrees` (88, just above the horizon) to
  `Camera.BelowGroundMaxPolarAngleDegrees` (178), so the underside of a lantern - glaze bar
  soffits, the ridge block, the builders upstand reveal - can actually be looked at.
- 178 rather than 180 because at exactly straight-up-from-below the orbit azimuth is undefined
  and the view spins on itself. The two clamps are resolved through `Math.max`, so a config edit
  that put them the wrong way round can only ever open the orbit further, never tighten it.
- Granted to the full-screen 3D View and, at Adam's request in the same session, to the Lantern
  Editor's 3D panel: configuring is exactly when the soffits matter. The drawing sheet
  viewports are deliberately NOT granted it - a sheet view photographed from underneath is
  never what the sheet wants - so they keep the clamp by mounting with no option at all.
- Both are config, not code: `DedicatedViewportMode.AllowBelowGroundOrbit` and the Lantern
  Editor's `Viewport3d.AllowBelowGroundOrbit`.

#### Added - the ground grid drops away while the eye is under it
- From below, a grid at y=0 draws straight across the underside of the lantern and hides the
  thing the view was moved to see. `GroundPlane.HideGridWhenCameraBelow` switches it off while
  the camera is under the plane and back on when it climbs above.
- Evaluated in the draw loop rather than on the orbit events, so it holds for orbit, pan, dolly,
  preset and zoom-extents alike instead of only for the paths that remember to ask. It returns
  without invalidating when nothing moved, so a per-frame check cannot hold the on-demand loop
  awake, and the flag is resolved once at mount rather than read every frame.
- `SetGroundGridVisible` became `SetGroundGridSuppressed(surface, reason, isSuppressed)`. Two
  systems now want that grid gone - the cross section while a cut is live, the camera while it
  is underneath - and a single visible flag let whichever spoke last win: clearing a cut while
  orbiting under the model put the grid back as a lid across the underside. Each reason is held
  separately and the grid returns only when both release.

#### Added - an Aluminium Structure element view
- A fourth element view after Structure Only, narrowing it to the metal. The ridge beam, the hip
  beams and the head beam are all Sapele and all drop out, leaving the ridge and hip cores, the
  eaves extrusion and the glaze bar cores. It is the extrusion order read as a picture.
- Filtered on the part's `SpecMaterial` from the profile library - the same string the
  specification tables and the takeoff quote - and NOT on the render material, which is a finish
  rather than a substance and would call a powder coated section and a painted timber the same
  thing. Matched as the lowercase substring `alumin`, so mill finish, powder coated and any
  anodised or American-spelled variant authored later all pass with no edit.
- A part that declares NO material is kept, which is the deliberate opposite of the type rule
  beside it. The unstamped meshes in this app are swept skeleton members carrying the lantern's
  frame finish, which is metal, so a strict keep-list would have emptied the view of real
  aluminium. Any timber authored into the library arrives declaring its Sapele and drops out on
  its own.
- Known and left alone: the builders upstand box stamps no element type, so it defaults to
  Structural and appears in this view and in Structure Only. The filter's own header says the
  kerb is By Others. One line in the upstand builder fixes it, and it changes Structure Only
  too, so it is a decision rather than a tidy-up.

#### Changed - the 3D View controls are a menu now, not a stack
- Six labelled clusters pinned to the top left had grown past the point a flat stack works:
  every control in the mode on screen at once, at equal weight, whether or not the reviewer was
  using it. Rebuilt on the ValeSpec document preview side menu - same card, same header, same
  rotating caret, same section panel - so the two applications read as one product.
- Four collapsible sections: Model Display (display mode and elements), Camera (presets and zoom
  to fit), Cross Section, Lantern (selector and the members readout). A section with an empty
  body is not rendered at all, so a config switch or a single-lantern project removes a heading
  rather than leaving one that opens onto nothing.
- Docked RIGHT: the camera presets frame the model centre-left and the reviewer's cursor lives
  over it. The setting-out key moved to the left as its counterweight.
- Draggable by the grip in the header, clamped inside the viewport, double click to dock it
  back. Position is held against the VIEWPORT CONTAINER rather than the window, so the menu
  lands in the same place on the canvas whatever the app chrome around it is doing.
- Section icons, the caret and the grip are inline SVG rather than image files: they take the
  brand colour from CSS, stay crisp at any UI scale, and there is no asset to keep in step with
  the markup. `01__AppAssets__VghLantern/UiIcons__MenuIcons__ToolsMenu` stays empty.
- Menu position and which sections are open persist per user through a new
  `Viewport3d__MenuDataHandler`, on the same debounced `/api/user-menu-config/{slug}` path the
  Preview and Send menu uses. Which sections a FIRST run opens with is read from the merged
  config rather than restated in the menu module, so it is a JSON edit. The web demo build has
  no server behind that endpoint and falls back to session-only state with a warning.
- The public API is unchanged, so `Viewport3d__Layout` needed no edit. The old `Overlay*` CSS
  classes are gone; nothing outside the module referenced them.

#### Fixed - two menus writing to one user file could wipe each other
- One file holds the preferences for every mode and the Flask endpoint REPLACES it with whatever
  is posted. Each mode was posting the copy it took at load time, so the moment the 3D menu
  started writing, the next Preview and Send save would have silently undone the 3D menu's
  position and section state, and vice versa.
- Both handlers now re-read the file, merge only their own block onto it, and post that. A mode
  can only ever overwrite its own keys. Found while wiring the new menu, not in the field.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.3.0 - 12-Aug-2026
### The ridge and hip reach the projected 3D linework, and two loose ends close

#### Fixed - `27__System__ProjectedEdges2d/…ModelStage__.mjs` was three builders behind
- That module stages the real Env3d solid model into a detached group and projects it, which
  is what makes the drawing linework the actual model measured rather than a second opinion
  about it. Its header says the build order mirrors Env3d RenderPipeline exactly - and since
  0.2.9 it had not, because the ridge assembly, the hip assembly and the ridge block were
  added to the pipeline and not to the stage.
- All three are now staged: ridge and hip under `IncludeFrame`, the block under
  `IncludeComponents`, in the pipeline's own order. Two `IncludeFrame` blocks rather than one,
  so the flag still matches the scene group each builder lands in AND the sequence still reads
  the same against the pipeline. Order has no bearing on the projection itself - every visible
  mesh is collected and given a BVH - it is purely about the two files staying readable
  against each other, which is exactly what stopped these three being noticed as missing.

#### Reverted - the hand drawn 2D ridge and hip linework from earlier in this session
- An `Env2d__RidgeHipRenderer` drawing section silhouettes into the SVG layers was written,
  reviewed on screen and removed the same day. It was a second interpretation of the lantern
  sitting beside the projected one, which is the thing this application deliberately does not
  do, and the two did not agree on screen.
- Removed with it: the renderer, its wiring into both view composers, its config section, its
  CSS, the `Draw2d` declarations added to the two system indexes, and the member section frame
  helper added to CoordHelpers. The profile trace renderer keeps its `ridge` and `hip` skip -
  those roles still point at retired placeholder profiles, and banding one over real projected
  geometry would be wrong however the geometry got there.

#### Fixed - finials are no longer placed on a Leaded Only Ridge
- `AllowsFinials` was declared on the ridge type and exposed by the loader in 0.2.9, then read
  by nothing, so a leaded only ridge placed finials with no capping to weld them to.
- The 3D component loader now vetoes the ridge-end anchors and the Finials editor section hides
  entirely. Both answer from the ridge system index rather than a type name test, so a third
  ridge type needs no edit in either. A stale reference to the retired `PlaceAtRidgeEnds` field
  went at the same time.
- A pyramid is unaffected by design: its apex is a four hip junction with no ridge and no
  capping in it, so what the ridge type allows has no bearing there.

#### Fixed - ridge and hip notes reach the warnings panel
- Three now surface in the editor: a glaze bar hip drawn as hip beams, a depth override that
  was clamped, and a depth table that failed to load and silently reverted both beams to the
  22.5 degree standard. They were reaching the console only.
- DERIVED in the WarningSystem from the lantern and its skeleton rather than read off a render
  surface. They are facts about the configuration, equally true on a lantern nobody has opened
  in 3D, and two surfaces can be alive at once with no reason to agree about which one the
  panel speaks for. Deriving them keeps that module a pure function of the configuration.
- The pitch snap is deliberately not surfaced: it is documented intended behaviour that would
  fire on most real pitches, and it belongs on the specification, which quotes the standard
  built to.

#### Added - glass draws its own edges without hiding what is behind it
- Staging the ridge and hip was necessary and not sufficient. The projection treated every
  staged mesh as both an edge source and an occluder, and glass is double sided so it is never
  backface culled - meaning it behaved as a solid wall. The ridge capping and hip flashing
  would have appeared, sitting above the roof plane, and the BEAMS would not: at 25 degrees the
  near slope of glass runs 214mm in front of the ridge beam at its own mid height. Textbook
  hidden line removal, and useless on a glazed roof.
- `Model.GlazingOccludes`, default false. StageSampler now returns an EDGE set and an OCCLUDER
  set: glass stays in the first and leaves the second. This is the one place those two sets
  deliberately differ - everywhere else they are the same list chosen by the same rules,
  precisely so the passes cannot quietly disagree - so both counts are reported and the
  divergence is a number somebody can read rather than an assumption.
- Glass is identified by the element type on the mesh, not by its name or material. The
  glazing builder now stamps `VghLantern__ElementType` explicitly rather than relying on the
  scene group default, because the projection stage flattens every builder into one group and
  a consumer there has no group to read.
- It is what a drawing office does anyway: glass goes on a layer the hidden line calculation
  ignores while still being plotted. Set the flag true to restore strict hidden line removal.
- The raster preview renders the occluder soup and so loses glass with it. That is correct
  rather than a side effect - the preview is defined as the same occluders seen from the same
  direction.
- Checked numerically against the shipped sampler: glass present in the edge set and absent
  from the occluder set, triangle counts and the exactly sized buffers correct in both modes,
  no unwritten slot.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.9 - 12-Aug-2026
### The real Vale ridge and hip replace the placeholder swept sections

The ridge and the hips were a single placeholder profile swept along a centreline. They are
now the assemblies they are on the shop floor: a ridge of up to six sections, a hip of four,
and the octagonal block all five members die into. Built on exactly the pattern the glaze bar
composite established, and dynamically adapted from ONE 22.5 degree standard library rather
than a library per pitch, the same way the eaves abutment already works.

#### Added - assets, renamed to the specification numbering
- The ridge profiles exported as `47_1001 / 47_1021 / 47_1101 / 47_1121 / 47_1201 / 47_1202`
  are renamed `47_2001 / 47_2021 / 47_2101 / 47_2121 / 47_2201 / 47_2202`. The old `47_1001`
  collided with the octagonal block component, which carries that id in the COMPONENT library.
- The hip lead flashing exported as `47_2121` is renamed `48_2121`, joining its three siblings
  in the `48_2xxx` range.
- All eleven assets (ten profiles plus the block) had empty metadata blocks. Descriptions,
  materials, finishes, element types and product names are now filled, plus a standards note
  on every one recording that it came from the 22.5 degree CAD standards library held by the
  technical department, captured 12-Aug-2026.
- `Na__Asset__ValeSpec__ElementType` stays inside the five word vocabulary the 3D element
  isolation and the specification tables filter on. The finer wording from the brief -
  Timber Substructure, Timber Packer, Decoration, Decorative Trim - is carried alongside it as
  `ElementRole`, which is descriptive and never filtered on. Inventing new filter types would
  have made every timber packer read as structure in the Structure Only view.

#### Added - `06__Data__LanternProfileLibrary/VghLantern__RidgeHipSystem__TimberDepthTable__.json`
- The pitch to beam depth standard, both columns in one file because the two depths are one
  decision. The hip depth is chosen so the undersides of the ridge and hip plumb cuts finish
  at the same height on the block facet; picked apart they stop agreeing at the one junction
  in the roof where four moulded beams meet in plain sight.
- Rows are SNAPPED, not interpolated. These are stock joinery sections and a 21 degree roof
  does not make a 232mm beam orderable. The snapped row travels with the answer so a
  specification can quote the standard it was built to.
- Pitches below 17.5 clamp to the shallowest row. The pitch slider goes down to 10 and the
  standards library does not.

#### Added - two hand authored system indexes
`06__Data__LanternProfileLibrary/47_2000__RidgeElements__Profiles/VghLantern__RidgeSystem__Index__.json`
`06__Data__LanternProfileLibrary/48_2000__HipElements__Profiles/VghLantern__HipSystem__Index__.json`
- Hand authored, like the glaze bar and base frame indexes and for the same reason: a folder
  scan cannot know which asset is the capping and which is the block it seats on, which two
  parts drop out on a leaded only ridge, or where the hinge sits on a section that re-slopes.
- Each declares its types, its parts in stack order, its end treatments, and per part the
  exact vertices a pitch adaptation moves.

#### Added - `04__MathUtils__LanternGeometry/VghLantern__Geometry__StretchTools__.js`
- The reusable 2D and 3D stretch. Nothing in it scales, which is the entire point.
- A ridge beam is 230 deep at 22.5 degrees and 250 at 40. Scaling the section by 250/230
  flattens the 24mm moulding at its bottom - an ogee, a bead and a half round nose - which is
  the only part of the beam anybody in the room can see. A stretch instead picks a split line,
  translates everything past it, and lets the segments crossing it lengthen. Topology never
  changes, so a stretched section extrudes into the same manifold solid the authored one does.
- `StretchFaces2d` for sections, `StretchMesh3d` for mesh components, plus
  `RotateSelection2d`, `ApplyMoveMap2d`, `MirrorMoves` and `BuildPitchMoveMap` for the
  re-slope work. `ApplyMoveMap2d` is the pattern `BaseFrameAssembly` already re-slopes the
  head beam with, lifted out so it stops being private to one module.

#### Added - two geometry brains
`04__MathUtils__LanternGeometry/VghLantern__Geometry__RidgeAssembly__.js`
`04__MathUtils__LanternGeometry/VghLantern__Geometry__HipAssembly__.js`
- Separate modules because a ridge and a hip are separate operations - a gable has one without
  the other - and they share exactly one thing, the depth table, which lives in its own module
  for that reason.
- Ridge: block placements, the plumb cut planes the beam dies into, the block prism stretch.
- Hip: the section angle solve, the plumb cut planes at both ends, the core's eaves extension.
- The hip section angle is applied as a DELTA, never as an absolute. In the plane normal to a
  hip, a roof plane of pitch p appears at `atan(t / sqrt((1+t*t)^2 + 1))` where `t = tan(p)`.
  At 22.5 degrees that returns 15.045 while the CAD standard is drawn at 15.709: the workshop
  cuts the fillet slightly flatter than pure geometry so the lead dresses without stretching.
  So the applied angle is `15.709 + (formula(pitch) - formula(22.5))`. At the authored pitch
  nothing moves and the drawing office number survives untouched; anywhere else the section
  moves by the correct geometric increment. Same reference-and-delta discipline the base frame
  head beam re-slope already works to.

#### Added - three data loaders
`02__AppData/VghLantern__AppData__RidgeSystemLoader__.js`
`02__AppData/VghLantern__AppData__HipSystemLoader__.js`
`02__AppData/VghLantern__AppData__RidgeHipDepthTable__.js`
- Fetch, stitch and memoise, in the shape the glaze bar loader already answers in. The capping
  is 1.1 MB and the block is 9.5 MB, so neither the fetch nor the stitch happens twice.
- A hip type declared `IsBuilt: false` - currently the glaze bar hip - is drawn as a hip beam
  and the substitution is REPORTED. Offering the type before its geometry exists is what lets
  a specification carry the intent; substituting silently would be the worst option available.

#### Added - `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__SectionSolid__.mjs`
- The manifold extruder, lifted out of the glaze bar composite because the ridge and hip need
  the identical construction and a second copy would have been the start of three. Same
  reasoning as before: assembled by hand rather than through `ExtrudeGeometry`, because these
  solids get cut and a boolean against an unwelded shell either fails or silently returns the
  wrong volume.
- `BuildRunSetMesh` is new - one section, many runs, one merged buffer, one span per run so a
  raycast can still name the member it hit.

#### Changed - the hip covering oversails to the outer edge of the glass
- First build showed the hip's timber fillet and lead stopping dead on the eaves datum
  corner while the glass and the glaze bar caps carried on past it. Weathering that stops
  short of the roof edge does not see water off the roof, it delivers it into the corner of
  the frame, which is the one place on a lantern water must never be put.
- `HipAssembly.OversailFoot` slides the foot of the BLOCKING and the FLASHING down the hip's
  own axis until its level drops by the cap extension times sin(pitch) - until it reaches the
  level the glaze bar cap ends sit at. The core and the beam are untouched: the core still
  stops on the eaves extrusion it welds to at 42.5mm, the beam still takes its 18mm plumb cut.
- The distance is not authored. It falls out of the roof and LENGTHENS as the pitch flattens,
  because the same vertical drop takes longer to reach along a shallower hip: 238.6mm at 10
  degrees, 231.4 at 22.5, 208.2 at 45.
- It lands exactly on the glass rather than near it. The glazing builder already extends each
  pane's eaves corner along that corner's own upslope boundary edge - which at a hip corner IS
  the hip - scaled so the slide's down-slope component equals the same cap extension. Sliding
  to the cap-end level and sliding until the down-slope component equals the extension are one
  construction written two ways. Checked against the glazing arithmetic on both adjoining
  panes at nine pitches: agreement to 1e-13 mm, so no gap can open at the corner.
- The takeoff measures the oversail off a real hip rather than recomputing it, so the length
  ordered is the length built.

#### Added - three mesh builders
`06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__RidgeAssembly__.mjs`
`06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__HipAssembly__.mjs`
`06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__RidgeBlock__.mjs`
- One merged mesh per part, so each is separately pickable, separately isolatable by element
  type, and separately countable. Four hips times four parts would otherwise be sixteen draw
  calls for geometry sharing four materials.
- Ridge beam plumb cut 67.5mm short of each block centre. Hip beam plumb cut on the block
  facet at its head and 18mm inboard of the eaves datum corner at its foot - the same 18mm the
  glaze bar trim takes, on the corner bisector. Hip core extended 42.5mm along its own pitch to
  the eaves extrusion it welds to, read from the base frame index so the two cannot drift.
- The block's straight prism stretches by the ridge beam's own depth delta, holding the
  authored 6mm between the beam underside and the top of the turning at every pitch. The
  turning travels rigid: it is a lathe profile, and one 9 percent taller reads as a different
  block.

#### Fixed - `04__MathUtils__LanternGeometry/VghLantern__Geometry__SectionLoopBuilder__.js`
- The endpoint weld lattice was one micron, matching the three decimal places a SketchUp export
  carries. Setting it AT the export's own precision was the mistake: any two coordinates that
  should be identical but differ in their last digit are then guaranteed to fall apart.
- The hip blocking section (48_2101) exports one segment whose endpoints sit at x = -20.001 and
  -6.001 while the segments meeting them sit at -20.000 and -6.000. Same points - the mirrored
  side of the identical section comes out exactly 20.000 and 6.000 - but at a one micron lattice
  they landed in adjacent cells, four vertices ended up with one edge each, five open chains
  were discarded, and the part produced no faces and no solid at all.
- Lattice is now ten microns, still an order of magnitude finer than the finest real feature in
  the library. Every section in the profile library was re-stitched to confirm no change: the
  glaze bar, base frame and interior trim areas come out identical to the figures their own
  indexes record.

#### Changed - `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__Skeleton__.mjs`
- `ridge` and `hip` join the roles this module does not build, alongside the glaze bars. The
  members stay in the solved skeleton because the ridge datum and the hip construction triangles
  are what the whole roof is set out from; they are simply never given a section here.
- The hip nose extension helper is retired with the placeholder it existed for. It slid each
  hip's foot down to the level of the glaze bar cap ends so the swept placeholder did not float
  short of the roof edge; the real hip takes real end cuts instead.

#### Changed - `20__System__LanternAssembly__EditorMode/VghLantern__LanternEditor__Section__RidgeAndHips__.js`
- The Ridge Section and Hip Section dropdowns are gone. There is no section to choose: a Vale
  ridge is a fixed stack and a hip is a fixed stack, so offering a profile was offering a choice
  that does not exist.
- In their place: Ridge Type (Aluminium Capped or Leaded Only), Hip Type (Hip Beam or Glaze Bar
  Hip), a capping finish that follows the exterior finish when left empty, and a depth override
  slider for each beam at plus or minus 100mm against the standard for the pitch.
- Cresting hides entirely on a leaded only ridge, because cresting is welded to the aluminium
  capping that type does not have. Answered from the index rather than a type name test.

#### Changed - `04__MathUtils__LanternGeometry/VghLantern__Geometry__QuantityTakeoff__.js`
- Two generic rows quoting a placeholder profile id become one row per part, read from the two
  system indexes the same way the base frame rows already are.
- Lengths are the CUT lengths. No long point correction is needed on either beam even though
  both ends are plumb cut: the two planes on a member are parallel, so the bottom arris is
  displaced equally at both ends and the piece is a parallelogram in elevation. That is NOT
  true of the glaze bar trim, where one end is plumb cut and the correction is real.

#### Retained deliberately
- `RidgeProfileId` and `HipProfileId` stay on every saved project. Nothing in the web app
  sweeps them now, but the SketchUp exporter still reads them, and dropping the fields would
  rewrite every project on disk to remove data another tool is using.
- The 2D SVG pipeline still traces those placeholder profiles for the ridge and hip bands in
  plan and elevation. The 3D model and the takeoff are the deliverable of this pass; bringing
  the drawing views onto the new assemblies is the next one.

#### Known - the 45 degree row does not balance
- Across 17.5 to 40 degrees the tabulated depths hold the ridge and hip undersides within
  0.3mm to 3.5mm of each other at the block facet, which is the agreement the pairing exists
  for. At 45 degrees the table's 250 ridge and 180 hip put them 17mm apart; a 166mm hip would
  balance. Built as tabulated rather than corrected in code - the standards table is the
  authority - but worth a word with the technical department.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.8 - 12-Aug-2026
### Authored edge and face state carried through to the SketchUp round trip

Component Editor Tools 0.6.2 (asset schema 1.2.0) now captures the soften, smooth, hide
and edge-colour state an author sets in SketchUp. This picks that up at the two places the
web application was silently discarding it. **The 3D render engine is untouched** - no
material, lighting or shading change, and no new linework drawn in the viewport.

#### Changed - `06__Env3d__ThreeRenderPipeline/…ComponentLoader__MeshJson__.mjs`
- Schema 1.2.0 stopped culling hidden geometry during capture, because a flag that says
  "hidden" is worthless if the thing it describes was dropped before the flag could be
  written. The consequence for this loader is that `Na__Geometry__Faces` now contains faces
  the author hid, which would render solid.
- `FaceIsHidden` filters them: `Na__Face__IsDisplayed === false` preferred (it already folds
  in tag visibility), `Na__Face__IsHidden === true` as fallback. Assets carrying neither key
  predate 1.2.0 and draw every face exactly as before. Count reported to the console.
- Header now records why edges are still not consumed here: the exporter already averaged
  vertex normals across smoothed edges via `face.mesh(7)`, so smooth shading is baked into
  `Normal_X/Y/Z` and this shaded mesh needs nothing from the edge list.

#### Changed - `80__System__SketchUpExport/…Encoders__JoineryAndComponents__.js`
- `BuildDefinition` read only `Vertices` and `Faces`, so every authored edge style was lost
  before the payload was written and the importer had nothing to work from. It now emits a
  `Definitions[].Edges` array of `{ A, B, Soft, Smooth }` index pairs.
- `Hidden`, `CastsShadows` and the colour triple are written **only when they differ from
  what `add_face` already produces**, so a 5,000 edge finial does not triple the payload for
  fields the importer would read as defaults anyway.
- `Soft`, `Smooth` and `Hidden` are kept as three separate flags rather than one "soften"
  boolean: soft hides the edge and merges its faces into a Surface, smooth blends shading
  and **leaves the edge visible on its own**, hidden hides it with no surface merge.
- `EdgeFlag` accepts both the `Na__Edge__` prefixed spelling and the flat 1.1.0 keys, so
  older library assets still export.
- Hidden faces carry `Hidden: true` rather than being dropped - a hidden face is still part
  of the solid, and dropping it would leave the rebuilt component with a hole.

#### Changed - `27__System__ProjectedEdges2d/…EdgeExtractor__.mjs`
2D drawing linework was derived solely by `dot <= thresholdDot` - the dihedral angle between
two faces. That is a guess at what an author meant, and it cannot represent three things they
can actually do: leave a shallow edge deliberately hard, deliberately soften a steep one, or
hide an edge outright. **Where the asset carries an authored classification, the author now
wins; the threshold remains the fallback.**

- The component loader attaches the authored list to `geometry.userData.VghLantern__AuthoredEdges`
  as `{ Coords: Float64Array, Modes: Uint8Array }` - raw stage-space coordinate pairs, not
  hashes, so the definition of "the same corner" stays inside the extractor next to the rule
  that produced the linework already on screen.
- Mapping, decided once in `MeshJson__EdgeDrawMode`: **hidden** drops the edge from every view
  including the silhouette pass and the boundary flush; **soft** demotes it to silhouette only,
  so a softened lathe keeps its profile without drawing its tessellation; anything still
  visible is a crease. **Smooth alone does not demote it** - a smooth edge stays visible in
  SketchUp, and is only mistaken for a hidden one because Soften/Smooth sets both flags at once.
- `AuthoredMap` hashes both directions of each edge, since a shared edge is walked one way by
  one triangle and the other way by its partner. Cached per geometry in a `WeakMap` alongside
  the candidate cache, so eight identical finials hash once.
- **`Math.fround` on the attached coordinates is load-bearing.** The position attribute is
  Float32 and the extractor hashes what it reads back out; the loader holds Float64. Measured
  over 2M lantern-scale coordinates, 0.0044% land in a different `1e-4` hash bucket between the
  two - roughly one silently unmatched edge per finial, which would have looked like the
  feature working while quietly doing nothing. Rounding to Float32 before hashing removes it.
  Parity verified end to end across the loader, buffer and extractor path.
- Geometry with no authored data falls back to the threshold untouched: every swept section and
  prism in a lantern, and every library asset older than schema 1.2.0.

#### Not changed - the 3D render engine
No material, lighting, shading or viewport linework change anywhere in `06__Env3d__ThreeRenderPipeline`
beyond skipping hidden faces and attaching the edge list to userData. The shaded 3D preview
looks exactly as it did.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.7 - 07-Aug-2026
### Lantern Editor default 3D preview share widened by 20%

#### Changed - `Na__LanternEditor__Config.json` layout defaults
- `Split3dSharePct` raised from **40** to **60** so the in-editor 3D viewport
  opens 20 percentage points wider by default (2D drawing left, 3D right).
- Bootstrap and CSS fallbacks in `VghLantern__LanternEditor__Layout__.js` and
  `VghLantern__LanternEditor__Styles__Main__.css` updated to match.

### Interior Joinery assembly, and Finishes and Materials as one place

Two related additions land together: the interior joinery that clads the inside
of the lantern upstand, and a proper Finishes and Materials section that stops
paint choices living as scattered dropdowns next to the things they finish.

#### Interior Joinery
The eaves datum ring from v0.2.4 is now also the sweep path for three interior
parts, authored in the same Plan2D section frame as the base frame (0,0 = eaves
datum, +x inboard into the room):

- **Wales Cornice** (`49_1001`, default) and **Classic Interior Cornice VG103**
  (`49_1002`) - selectable SVG cards in a new Interior Joinery editor section
- **12mm Ply Cornice Packer** (`49_1021`) - always fitted, bare plywood
- **Eaves Trim** (`49_1011`) - always fitted; its top edge remaps onto
  `y = x * tan(pitch)` so steeper roofs do not clip the board through the eaves

Hand-authored system index at `49_1000__InternalTrims/`, loader / geometry /
mesh builder mirroring the base frame stack. Wired into the live 3D pipeline and
the projected-edges model stage.

#### Finishes and Materials
New editor section before Ventilation:

1. **Exterior Finish** - swatch cards; the former Frame Finish, moved out of
   Frame and Builders Upstand
2. **Joinery Paint Finish** - job macro; writing it syncs glaze bar trim,
   cornice and eaves trim finishes
3. **Advanced Finishes** - expandable per-element swatches (cap, trim, cornice,
   eaves trim). Mixed joinery paints are allowed and surface a warning via
   `JoineryFinishSync` + WarningSystem

Cap / Trim finish dropdowns leave the Glaze Bars section. Frame Finish leaves
Builders Upstand. Finish options render as colour chips (`swatchCards`), not
product SVG cards.

#### Schema
- `Lantern__InteriorJoinery__Config` (cornice option, packer/trim flags, per-element finishes)
- `Lantern__FinishAndGlazing__Config__JoineryPaintFinish` (macro; migrates from existing trim finish)
- `Lantern__FinishAndGlazing__Config__AdvancedFinishesOpen`

#### Added
- `06__Data__LanternProfileLibrary/49_1000__InternalTrims/VghLantern__InteriorJoinerySystem__Index__.json`
- `VghLantern__AppData__InteriorJoinerySystemLoader__.js`
- `VghLantern__Geometry__InteriorJoineryAssembly__.js`
- `VghLantern__Env3d__MeshBuilder__InteriorJoineryAssembly__.mjs`
- `VghLantern__LanternEditor__Section__InteriorJoinery__.js`
- `VghLantern__LanternEditor__Section__FinishesAndMaterials__.js`
- `VghLantern__AppUtils__JoineryFinishSync__.js`
- Plywood fixed material role in `Na__PbrMaterials__Config.json` / MaterialLibrary

#### Changed
- Editor section order, ControlDescriptors / ControlPanel (swatch cards),
  schema seed/normalise, takeoff rows, RenderPipeline + projected edges,
  Init library load, App__.html script tags


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.6 - 07-Aug-2026
### Removed - The Upstand Section dropdown

The builders upstand is a site-built hollow box sized by height and thickness,
not a swept Vale section. The "Upstand Section" control always listed only
"- none selected -" because no `buildersUpstand` profile was ever authored, and
the solid mesh path (`MeshBuilder__BuildersUpstandBox`) never read the field.

#### Removed
- Editor descriptor `upstandProfileId` from Frame and Builders Upstand
- `ROLE_PROFILE_FIELDS` mappings for `buildersUpstand` / `buildersUpstandPost`
- Seed default and schema normalisation of
  `Lantern__BuildersUpstandAndBase__Config__UpstandProfileId`
- Legacy kerb migration of `KerbProfileId` into that field
- Takeoff read of the empty profile id (row stays; id is blank)

#### Schema
- Field added to `SCHEMA__RETIRED_UPSTAND_FIELDS` and stripped on load, same
  pattern as the already-retired `EavesProfileId`. Existing project files keep
  loading; the empty key is deleted on normalise.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.5 - 07-Aug-2026
### Lead flashing quieter, Sapele lighter

Tuned the two base-frame PBR roles that were reading wrong up close:

- **LeadFlashing** - soft wipe, less drag/mottle/tooth, narrower roughness and
  metalness bands, softer bump. The narrow cover flashing was reading as noisy
  mottled grey; it should read as even oiled metal with a quiet cloth pass.
- **SapeleHardwood** - base/dark/light figure tones lifted in lightness and pulled
  back in saturation (`#987465` / `#74574D` / `#AB988D`), grain contrast softened.
  The head beam was a dark mahogany plank; it should read as faded sealed joinery.

All changes are config-only in `Na__PbrMaterials__Config.json` - the procedural
builders already consume these values, and the texture cache keys include them so
a reload regenerates the maps.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.4 - 07-Aug-2026
### The eaves stop being a guess: a real Vale head beam, a real datum point, and a roof that finally springs from the right place

Every lantern the app had drawn until now sprang its roof from the wrong point. The
glaze bars seated on the outer top corner of a generic base-frame prism, projected
past the builders upstand by a slider - a construction with no Vale product behind
it. On a real lantern the roof springs from a specific point on a specific piece of
timber: the 125 x 96 Sapele head beam that seats atop the builders upstand, outer
face flush with the stated envelope, and the EAVES DATUM is the point on that beam's
INNER face, 100mm above the beam's underside - the underside being the +/-0000
benchmark every level on the sheet is signed from. Nothing in the geometry layer knew
any of that; it is now the thing everything else is built from.

Three exported profiles made the rebuild possible: the head beam itself (46_1001),
the mill aluminium eaves extrusion the glaze bar cores weld their reveal to
(46_1002), and the lead cover flashing that dresses down over the upstand (46_1003).
All three are authored in one shared section frame whose 0,0 IS the eaves datum
point, so placing them is a matter of sweeping around the datum ring rather than
guessing an offset.

#### The datum, not the envelope
The eaves ring used to sit AT the outer envelope, projected past it by
`EavesProjectionMm`. It now sits INSIDE the envelope, inset one head beam width
(125mm) from each stated Length/Width face, at the builders upstand top plus a fixed
100mm rise. Both `EavesProjectionMm` and the old `FrameHeightMm` slider are retired:
the base frame is a fixed Vale product section, not a number a user can type. Their
schema fields remain so an old project file still loads and normalises, but nothing
in the solve reads them any more.

#### The eaves interface - what the parts actually do at the roof edge
At the eaves end of every glazing bar the three parts terminate differently, and now
correctly:
- the **core** extends 42.5mm along the pitch past the datum, square cut, landing
  on the eaves extrusion it welds to
- the **cap** extends 170mm along the pitch past the datum - the visible overhang
- the **trim** stops SHORT of the datum with a true vertical PLUMB CUT, its plane
  18mm horizontally inboard of the datum point, reported on the cutting list to the
  LONG POINT (the sawn piece's ordering length, not the datum-line length)

Those three numbers - 42.5, 170, 18 - are not scattered through the codebase. They
live once, in the base frame system index, and every consumer (the 3D solids, the
takeoff, the glazing extension) reads them from the same place.

#### The head beam top re-slopes with pitch, it does not just sit there
The exported timber was cut for one reference pitch. A lantern is not built at one
pitch, so the beam's weathered top (the rebate and the lap face the lead flashing
sits on) is re-solved per lantern: rotated about the datum origin by the pitch
delta, then re-anchored - the seating face back onto the fixed inner face plane, the
lap face back onto the fixed 45 degree outer chamfer. Past roughly 28 degrees the lap
line runs off the bottom of the chamfer before it ever meets it, so the chamfer is
consumed and the lap dresses straight to the outer face instead; past a floor near
the beam's own underside the re-slope clamps and warns rather than punching through
the timber. The lead flashing takes the identical construction, because it lies on
the beam's lap face and has no top of its own.

#### Two fixes needed after the first pass, both about how far things reach past the datum
Extending the glass and the hip placeholders down to the cap ends looked right from
directly above and wrong from every other angle: every eaves vertex was being pushed
straight down its own pane's slope, so at a hip the two neighbouring panes moved in
different directions and their shared edge swung off the hip line - a wedge-shaped
gap opening right where the hip capping should read as one clean seam. The fix moves
each corner along its OWN boundary edge instead - the hip, or the pane's ridge-end
edge - scaled so the down-slope component still lands exactly on the cap-end level.
On an equal-pitch hip both neighbouring panes now extend along the identical 3D line
by the identical amount, so their corners coincide and the seam cannot open.

Verified the hips really are 45 degrees in plan, which the eaves inset does not
disturb: ridge length is width minus depth with the SAME 125mm inset cancelling on
both axes, so the plan legs of every hip stay equal by construction at any lantern
size - confirmed numerically on a 4000 x 2500 lantern (1125.000mm x 1125.000mm per
leg, exactly).

#### Added - `06__Data__LanternProfileLibrary/46_1000__BaseFrame/`
- **`VghLantern__BaseFrameSystem__Index__.json`** - hand-authored, the same pattern
  as the glaze bar system index: the three part slots, the datum geometry (head beam
  125 x 96, datum rise 100mm), the eaves interface numbers (42.5 / 170 / 18), and the
  named reference vertices the pitch re-slope solves against. A build utility
  scanning a folder cannot know which asset is the beam and which is the flashing, so
  this stays hand-maintained like its glaze bar counterpart.

#### Added - `02__Src__AppModules/02__AppData/`
- **`VghLantern__AppData__BaseFrameSystemLoader__.js`** - owns the index and the
  three asset fetches, and is the synchronous source for the datum numbers the
  skeleton solver and the constraint resolver both need mid-solve.

#### Added - `02__Src__AppModules/04__MathUtils__LanternGeometry/`
- **`VghLantern__Geometry__BaseFrameAssembly__.js`** - the one place the eaves datum
  construction is reasoned about. Resolves the datum ring from a solved skeleton,
  rotates the eaves extrusion to pitch, re-slopes the beam and flashing tops, and
  answers the per-part eaves-end length deltas and the trim's plumb-cut plane. Both
  render environments read this module rather than re-deriving any of it.

#### Added - `02__Src__AppModules/06__Env3d__ThreeRenderPipeline/`
- **`VghLantern__Env3d__MeshBuilder__BaseFrameAssembly__.mjs`** - sweeps the three
  base frame parts around the eaves datum ring with true mitred corners: each side's
  end vertices slide along the side axis onto the corner's vertical mitre plane, so
  adjacent sides meet on coincident faces and the assembly stays watertight for the
  cross-section capping pass.

#### Changed - `02__Src__AppModules/04__MathUtils__LanternGeometry/`
- **`VghLantern__Geometry__SkeletonSolver__.js`** - the eaves ring now sits on the
  datum (inset 125mm, +100mm above upstand top) instead of the projected outer
  envelope; `EavesProjectionMm` and the old frame prism height are retired from the
  solve; new `HeadBeamWidthMm` / `HeadBeamHeightMm` / `EavesDatumRiseMm` /
  `FrameTopLevelMm` published in Meta.
- **`VghLantern__Geometry__GlazeBarLayout__.js`** - every bar record now carries an
  `EavesEnd` stamp (`'start'` / `'end'` / `null`), so downstream consumers know which
  endpoint sits on the datum without re-deriving it from levels.
- **`VghLantern__Geometry__ConstraintResolver__.js`** - the overall-height back-solve
  and the short-slope run both read the datum inset instead of the eaves projection;
  the `eavesProjection` and `frameHeight` dimension descriptors are retired.
- **`VghLantern__Geometry__SettingOutModel__.js`** - the eaves datum is now its own
  published datum family (`Datum__Eaves`), separate from the head beam top
  (`Datum__Frame`, no longer aliased to the eaves level); new checks confirm the
  datum's rise above the seating benchmark and its inset from the stated envelope.
- **`VghLantern__Geometry__QuantityTakeoff__.js`** - the old placeholder `'frame'`
  row is replaced by three real rows (head beam, eaves extrusion, lead flashing) read
  from the base frame system; glaze bar part rows no longer share one length - each
  part's run is adjusted by its own eaves-end delta before it reaches the cutting
  list.
- **`VghLantern__AppUtils__ProjectSchemaValidator__.js`** - the legacy rise-driven
  pitch migration now measures its run from the datum inset, matching the solver.

#### Changed - `02__Src__AppModules/06__Env3d__ThreeRenderPipeline/`
- **`VghLantern__Env3d__MeshBuilder__Glazing__.mjs`** - every glazing face now
  extends past the eaves datum to the glaze bar cap-end level. Each eaves corner
  slides along its own boundary edge (hip or ridge-end edge, not a perpendicular
  drop), so a hip's two neighbouring panes extend along the same 3D line by the same
  amount and their shared edge stays closed.
- **`VghLantern__Env3d__MeshBuilder__Skeleton__.mjs`** - hip members are extended
  down their own axis to the same cap-end level, so the placeholder hip line reaches
  the roof edge instead of stopping short of it. Solved members are never mutated;
  only the swept copies move.
- **`VghLantern__Env3d__MeshBuilder__GlazeBarComposite__.mjs`** - the three parts now
  terminate correctly at the eaves: core and cap take a square-cut extension along
  the pitch, the trim takes a true vertical plumb cut through an arbitrary end plane
  - `BuildSolid` now accepts one per end and slides that end's vertex ring onto it.
- **`VghLantern__Env3d__MeshBuilder__BuildersUpstandBox__.mjs`** - the generic frame
  prism this module used to stack on the upstand is retired; the base frame is now
  the real head beam swept by the new assembly builder.
- **`VghLantern__Env3d__MaterialLibrary__.mjs`** - a `leadFlashing` role: patination
  oiled, partial metalness, flat shaded.
- **`VghLantern__Env3d__RenderPipeline__.mjs`**,
  **`27__System__ProjectedEdges2d/VghLantern__ProjectedEdges__ModelStage__.mjs`** -
  both call the new base frame builder, so the headless projection stage matches the
  live viewport with no separate wiring.

#### Changed - `02__Src__AppModules/05__Env2d__SvgRenderPipeline/` and `20__System__LanternAssembly__EditorMode/`
- The Eaves Projection and Frame Height sliders are removed from the editor; their
  dimension runs are removed from the plan and elevation views. The eaves datum
  reads as a new line style (`Datum__Eaves`) in the 3D setting-out overlay.

#### Considered and rejected - spot welds at the core-to-extrusion junction
A first pass added a small merged blob mesh at every glazing bar foot, marking the
welded connection between the core and the eaves extrusion. Pulled before landing:
worthwhile detail, wrong session to be adding decoration on top of a geometry rebuild
this size. `VghLantern__Geometry__BaseFrameAssembly__.js` and the new mesh builder
carry no trace of it.

#### Known limits
- **The head beam top re-slope clamps at steep pitches.** Past the point where the
  lap face would exit through the beam's own underside, the timber top stops
  steepening and a console warning names the pitch it clamped at. The aluminium
  extrusion still rotates to the true pitch regardless; only the fixed 96mm timber
  section has a ceiling.
- **Ridge and hip end cuts on the glaze bar parts are still square.** The eaves end
  is now correct for all three parts; where a bar meets the ridge or a hip the true
  cut is a compound mitre, and `BuildSolid` already takes an arbitrary plane per end
  so the remaining work is deciding which plane, not rebuilding the builder.
- **The base frame system index is not in the generated profile catalogue**, by the
  same reasoning the glaze bar system is not: a hand-authored three-part assembly is
  not something a folder-scanning build utility can assign roles to. It will not
  appear in the Component Index gallery until (and unless) that gallery is taught
  about hand-authored systems.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.3 - 07-Aug-2026
### The projected linework stops being something you wait for: a rewritten engine, and a drawing that keeps itself up to date

v0.2.1 added projected linework and was honest about its cost: 7 to 11 seconds per
view, three views to a lantern, and a note in the config saying repeated attempts to
bring that down had not succeeded. It was therefore built as a deliberate step. You
settled the sheet, pressed a button, and waited half a minute.

That step is gone. The projection now keeps itself current: change a dimension and a
picture of every view appears almost at once, with the exact vector linework
following a second or so behind it. Nobody presses anything.

The measured change on a real lantern, all three views:

    Before   21 to 33 seconds        7 to 11 per view, every view paying full price
    After    around 1.4 seconds      1.2 to 1.5 for the first, about 0.1 for each of the rest

#### The vendored library had a bug, and it was costing roughly half the work
`three-edge-projection` v0.0.10 culls back faces inside its innermost loop with
`tri.plane.normal.dot(UP_VECTOR) !== inverted` - a NUMBER compared against a BOOLEAN
using strict inequality, which is true for every triangle ever tested. Front side
materials, which is nearly everything on a lantern once the glazing is set aside,
therefore culled nothing at all and the clip pass carried about twice the occluders
it was designed to. The library's own WebGPU kernel has the predicate right, so this
is a transcription slip upstream rather than a decision. Worth reporting.

#### Why the rewrite was possible at all, and what it turns on
The occlusion pass asks one question per edge: which parts of it does something pass
over. Answering it reads the occluders, which never change, and writes only that
edge's own answer. No edge consults another, and covered ranges merge as a union,
which does not care what order they arrived in.

That single property is what everything else rests on. It makes the work splittable
across cores with a result identical to the serial one - not approximately, as a
property of the algorithm - and it makes an edge abandonable the moment its covered
ranges reach the whole of it.

The second decision was to have the kernel take TYPED ARRAYS rather than meshes.
Import maps are scoped to the document, so a module worker cannot resolve the bare
specifiers the vendored libraries use internally, and the usual answer is a bundler
this application does not have and does not want. Taking numbers instead means there
is nothing to resolve: the worker loads three plain files and starts. That constraint
is load bearing and is stated at the head of every file it touches.

#### What made the second and third views nearly free
Work divides into what belongs to a LANTERN and what belongs to a VIEW, and the
expensive half turned out to be the first: reading every mesh, analysing every
geometry for candidate edges, and finding every line where two solids cut through one
another. None of that changes when the drawing does.

The cut lines are the clearest case. The pass expresses each mesh pair in the frame of
the first, so turning the lantern to face a different view multiplies both matrices by
the same rotation and the inverse cancels it. The answer is identical for the plan,
the front and the side. The vendored generator had no way to exploit that - its entry
point takes a scene and hands back finished lines, with nowhere to put a result that
outlives one call - so it recomputed all of it, three times, every render.

#### Added - `02__Src__AppModules/27__System__ProjectedEdges2d/`
- **`VghLantern__ProjectedEdges__ClipKernel__.mjs`** - the occlusion pass. Imports
  nothing. Carries the fixed back face predicate, hoists per triangle work that was
  being recomputed for every edge pairing, drops a full separating axis update that
  the vendored code computed per pair and then read two fields of, and abandons an
  edge the moment its covered ranges reach [0, 1]. Descent is ordered highest child
  first so the tall occluder that saturates an edge is usually met early.
- **`VghLantern__ProjectedEdges__FlatBvh__.mjs`** - binned SAH tree over flat typed
  arrays. Exists rather than reusing three-mesh-bvh for two reasons stated in its
  header: bare specifiers cannot resolve in a worker, and the clip pass needs a
  stable triangle number to look up hoisted data, which MeshBVH's index reordering
  takes away.
- **`VghLantern__ProjectedEdges__SoupBuilder__.mjs`** - turns the lantern to face a
  view and culls what cannot occlude. A view basis is a signed permutation of the
  axes, so facing a view is moving three numbers and occasionally flipping a sign,
  exactly, with no trigonometry. Culled triangles are never built rather than merely
  skipped, so the tree is around half the size and every traversal through it shorter.
- **`VghLantern__ProjectedEdges__StageSampler__.mjs`** - the last module in the chain
  that knows three.js exists. Everything downstream sees numbers.
- **`VghLantern__ProjectedEdges__EdgeExtractor__.mjs`** - hard, silhouette and
  intersection edges. Per geometry candidate analysis is cached, so a lantern carrying
  eight identical finials analyses one. Self intersections are cached per geometry
  too, which is the library's own unfinished TODO. Pairs whose world boxes miss each
  other are settled by six comparisons rather than a tree descent.
- **`VghLantern__ProjectedEdges__WorkerPool__.mjs`** and
  **`VghLantern__ProjectedEdges__ClipWorker__.mjs`** - a persistent pool taking one
  fewer worker than the machine has cores. Occluders go out once per view; the slices
  that follow are four numbers each, so the edge list can be cut far finer than the
  worker count and dealt out as workers fall idle. Below 8,000 edges the pool is not
  woken at all, because every worker needs its own copy of the occluders and that is
  not repaid on small work.
- **`VghLantern__ProjectedEdges__CpuBackend__.mjs`** - orders the work and decides
  what is worth keeping between views.
- **`VghLantern__ProjectedEdges__WebGpuBackend__.mjs`** - drives the compute shader
  implementation that already ships inside the vendored package, on a compute-only
  renderer this module creates and keeps to itself. Off by default. Its rough edges
  are documented in the file rather than discovered later: a 128 MB buffer allocated
  per call whose dispose is commented out upstream, an unguarded progress callback
  that throws if omitted, and single precision that makes it near-identical rather
  than identical.
- **`VghLantern__ProjectedEdges__RasterPreview__.mjs`** - the provisional picture.
  Renders the SAME culled triangles and the SAME extracted edges the kernel is about
  to work through, through an orthographic camera whose frustum is the same millimetre
  bounds, so it lands on the drawing with no fitting step. Its camera up vector is
  world negative z, because the drawing's y runs down the page while world z runs up
  it; getting that backwards mirrors the preview and is not subtle.
- **`VghLantern__ProjectedEdges__LineworkStore__.mjs`** - the project file block.
  Coordinates are plain readable numbers on purpose: the point of storing them is that
  something other than this module can read them later.
- **`VghLantern__ProjectedEdges__DiffHarness__.mjs`** - written before the
  optimisations it exists to check. Compares two projections as multisets of
  order-normalised, quantised segments, and reports total drawn length alongside,
  because bucketing can be fooled by a segment on a boundary and a continuous measure
  cannot.

#### Changed - `02__Src__AppModules/27__System__ProjectedEdges2d/`
- **`VghLantern__ProjectedEdges__Projector__.mjs`** - keeps the view basis table and
  the read-back that makes alignment unnecessary, and gains backend dispatch. Three
  backends: `cpu` is the default and the reference output, `webgpu` is opt-in with
  automatic fallback, and `legacy` is the unmodified vendored generator, kept working
  for one reason - the DiffHarness needs something known-good to hold the rewrite to,
  and "what shipped before" is the only definition of that which matters.
- **`VghLantern__ProjectedEdges__Pipeline__.mjs`** - realtime scheduling, two-pass
  rendering, view prioritisation, persistence and the automatic cache restore.
- **`VghLantern__ProjectedEdges__SvgLayer__.mjs`** - places and retires the
  provisional image. `Clear` deliberately does not touch it: the Pipeline repaints
  every surface whenever any one view finishes, so clearing there would strip the
  placeholders off the views still computing.
- **`VghLantern__ProjectedEdges__ToolbarButton__.mjs`** - the button is no longer
  required for anything and is now mainly a show and hide toggle. `ForceRender` is
  exported for the hotkey and the export gate.
- **`VghLantern__ProjectedEdges__Scheduler__.mjs`** - yield budget 250 ms to 64 ms.
  That number used to govern throughput on a render nobody could interrupt. It now
  governs how long an ABANDONED render takes to notice, which is a different question
  with a different answer.
- **`VghLantern__ProjectedEdges__ProgressOverlay__.mjs`** - marked REDUNDANT and left
  working. See the known limits below.
- **`Na__ProjectedEdges__Config.json`** - `Render.Realtime`, `Render.RealtimeDebounceMs`,
  `Performance.Backend`, `Performance.MaxWorkers`, `Performance.MinimumEdgesForWorkers`,
  `Performance.ClipBvhMaxLeafSize`, and the `Preview` and `Persistence` blocks.
  `Lantern__ProjectedLinework__Data` is added to `CacheKey.IgnoredLanternBlocks`, and
  that entry is not optional: storing linework on a lantern would otherwise change
  that lantern's own fingerprint and invalidate the linework just stored.

#### The drawing now renders itself, and in the right order
Every change to a lantern schedules a render. The debounce is the whole design:
dragging a dimension emits a render per frame, and starting a projection on each one
would be a queue whose every entry is obsolete before it finishes. So each change
pushes the start back, and a change arriving mid-render abandons it.

Jobs are then ordered by what the user is actually looking at, in three tiers: on
screen with real size, mounted but zero-size, and not mounted at all. Without this the
order was whatever `Meta.Views` happened to list, and that list ends with the plan -
so editing a dimension while looking at a plan meant waiting for both elevations
before the view on screen was touched. Unseen views are still rendered, just
afterwards, so switching tabs a moment later still finds them ready.

A render also covers every configured view rather than only the mounted ones. Before,
rendering from the Drawing Editor left the Lantern Editor blank and the reverse, because
each computed only its own frames and the other's cache keys were never filled.

#### Changed - elsewhere
- **`02__Src__AppModules/01__AppCore/VghLantern__AppCore__Init__.js`** - the
  `FORCE_RENDER_LINEWORK` hotkey action, and a forced render before the Preview and
  Send screen composes anything.
- **`02__Src__AppModules/02__AppData/VghLantern__AppData__Hotkeys__Main__.json`** -
  Alt+Shift+R, listed twice. The matcher compares `event.key` exactly and does not
  fold case, and holding Shift makes the browser report an uppercase R, so both
  spellings are registered rather than relying on one.
- **`02__Src__AppModules/40__System__DocumentPreviewMode/VghLantern__DocPreview__PdfExporter__.js`**
  - nothing is issued showing less than the model says. The export waits for the
  linework every time. It also clears the sheet bake cache when that render produced
  something new: baked sheets are keyed on the lantern's signature, and that signature
  does not change when linework is added to a lantern that already had a sheet, so
  without this the pack would be written from sheets composed before the linework
  existed - which looks exactly like the render having silently done nothing.
- **`VghLantern__FlaskServer__Localhost__.py`** - per-key project change logging is
  now a development flag, off by default: `-D`, `--d`, `--D`, `--dev`, `--Dev`,
  `--DevMode`, `--devmode`, accepted on the command line and typed at the running
  console, where it toggles. A project carrying rendered linework holds tens of
  thousands of coordinates that are rewritten whenever the shape changes, so leaving
  it on buried every other line. The whole diff is skipped rather than merely
  silenced, because walking both trees costs real time on every save and there is no
  point paying it to build a list nobody reads.

#### Verification
The kernel is checked numerically outside the browser - occlusion, the back face fix,
the coverage early out, the three axis maps, and that a sharded run equals a whole
run. Cross-module named imports are checked to resolve, which caught a rename that a
syntax check could not see and that would have broken the module at load.

For the real model, `VghLantern__ProjectedEdges__Debug.Diff('cpu', 'legacy')` renders
the views on screen through both the new kernel and the untouched vendored generator
and reports every segment that moved. The rewrite is mathematically equivalent, not
bit for bit identical - some expressions are rearranged and some normalisations were
proved redundant and removed - so that harness is how the claim is held up rather
than asserted.

#### Known limits
- **The intersection pass is the remaining floor.** It is around 900 ms of a first
  render and cannot be shortened by ordering, because exact linework genuinely needs
  the cut lines before it can clip anything. It is paid once per lantern and shared by
  all three views, but a dimension change rebuilds every frame and bar geometry, so the
  per-geometry caches miss by design. Parallelising it across the worker pool is the
  next real win and needs a zero-import triangle-triangle intersection kernel.
- **Stored linework has a ceiling.** A busy lantern is a few hundred kilobytes, and
  autosave puts the whole project through localStorage, whose quota is shared across
  every project. A view over 25,000 segments, or a block over 900 kB, is not stored
  and says so in the console - the linework stays on screen, it simply does not
  survive the session. If those warnings appear in normal use, storage should move off
  localStorage to the Flask side.
- **The progress overlay is dormant, not deleted.** Realtime rendering has not yet
  been proven on every machine in the office. If it turns out to be slow on other
  hardware the way back is two config values and no code: `Render.Realtime` false and
  `Progress.ShowOverlay` true, and the original press-the-button-and-watch-the-spinner
  behaviour returns intact. Do not delete that module or its stylesheet rules on the
  grounds that nothing calls them.
- **WebGPU is opt-in and unproven here.** It accelerates the occlusion pass alone and
  cannot use the per lantern caching, so on a warm cache it can genuinely LOSE to the
  CPU backend on the second and third views. Measure with the harness before trusting
  it, and expect visible against hidden to flip where two faces are nearly coincident.
- **A sheet baked during a render would catch a preview image.** It would equally
  catch half-finished linework, so there is nothing here worth guarding beyond it.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.2 - 07-Aug-2026
### The split 2D view stops fighting the user: one drawing scale for both panes, and a pan is only ever a pan

Two faults in the editor's split 2D view, with one shared cause between them: the
chrome and the drawing surface were not properly separated.

The first was visible on every open. Each pane fitted itself to its own view, so a
5000 x 2500 plan and a 5000 x 820 front elevation landed on scales that differed by
more than a factor of two. Two views of the same lantern, drawn at two different
sizes, one above the other. Nothing about that reads as a design decision; it reads
as something broken.

The second was worse to use than to look at. Dragging to pan inside either pane made
the drawing shudder and then jump to a different view. The tab handler matched on the
`data-vgh-view` attribute, and the Env2d root carries that same attribute to identify
which view it is drawing. So every pointer-up inside a viewport bubbled into the tab
handler with the surface itself as the target: a click in the upper pane re-emitted
the view it was already on and forced a full redraw, and a click in the lower pane
switched the upper pane onto the lower pane's view.

#### Changed - `02__Src__AppModules/20__System__LanternAssembly__EditorMode/`
- **`VghLantern__LanternEditor__ViewportHost__2d__.js`**
  - The tab listener now matches the tab class, never the view-key attribute. That
    boundary is the fix and the file says so at the listener, at the routing helper
    and in the header, because the attribute selector will look like the tidier
    option to anyone who meets this code cold.
  - The lower pane's "Second view" dropdown is gone, replaced by the same three
    button strip the upper pane has. The upper strip writes the active view to
    StateManager because the hotkeys and the drawing editor both read it; the lower
    strip stays local, exactly as the dropdown did, and must never touch that state.
  - Re-emitting the view the primary is already showing is now a no-op rather than a
    surface rebuild. The host tracks the view its primary surface actually holds, so
    a redundant `activeView2dChanged` cannot discard the user's pan and zoom.
  - New framing pass: every mounted pane is fitted to the solved geometry, then all
    of them are re-framed onto the tightest of the resulting scales. Tightest, never
    loosest, so the shared value can never push a pane past its own frame. It runs at
    init, when the split is opened, when either pane changes view, and on the Fit
    button. It does not run on a geometry solve, so editing a dimension never yanks
    the view out from under the person editing it.
  - The initial pass is deferred by one frame on purpose. The editor applies the 3D
    split share immediately after this host mounts, so a fit measured during the
    mount is measured against a pane width that is about to change. A pass that
    cannot measure the panes reports failure and leaves the retry flag down, so the
    next redraw tries again rather than baking in a meaningless frame.
- **`Na__LanternEditor__Config.json`** - `ViewFitMarginFactor`. The fit is measured
  from the skeleton members alone, so the dimension chains, the finials and the view
  title all sit outside it. The shared scale steps back by this fraction so they land
  inside the frame rather than against its edge.
- **`VghLantern__LanternEditor__Styles__Main__.css`** - the three dropdown rules are
  deleted, not left orphaned. The lower strip reuses the upper strip's control with a
  top rule to separate it from the drawing above.

#### Changed - `02__Src__AppModules/05__Env2d__SvgRenderPipeline/`
- **`VghLantern__Env2d__RenderPipeline__.js`** - `GetViewScale` and `ApplyViewScale`,
  added as a pair so a host showing more than one surface can put them on one drawing
  scale without reaching inside a surface handle. `GetViewScale` returns the tighter
  of the two axis ratios, because `preserveAspectRatio` is `meet` and the viewBox
  width alone is not what the user is looking at. `ApplyViewScale` rebuilds the
  viewBox to the host's own aspect, so `meet` letterboxes nothing and the scale asked
  for is the scale that lands. Neither re-renders; only the viewBox moves.

#### Known limits
- The shared scale is a starting point, not a lock. Each pane still pans and zooms
  entirely on its own afterwards, and the F hotkey still fits whichever single pane
  the pointer is over. Only the Fit button restores the pair.
- Nothing re-frames when the editor's panels are resized. The SVG rescales itself
  cleanly, and Fit is one click away.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.1 - 06-Aug-2026
### The 3D model can now draw itself in 2D: projected linework sits under the authored drawing, on request

Keeping the 2D renderers and the 3D mesh builders in step has always been hand
work. Every view a product needs - plan, front, side - is a separate piece of 2D
drawing code, and every one of them can drift from the model it claims to
describe. Drawing them all by hand for every product would be an enormous amount
of labour, and the labour buys something that is only as true as the last person
to edit both sides.

This release adds the other half of a joint approach. The real Env3d solid model
is now built off screen, projected orthographically through three-edge-projection,
and painted as a grey underlay BENEATH the existing 2D drawing. The 2D system
keeps what it is good at - dimensions, the auto-dims chain, editable values,
authored finial paths - and the projection supplies clean visual linework that is
guaranteed to reflect the 3D model, because it IS the 3D model measured rather
than a second interpretation of it.

The whole thing runs on one pleasing piece of arithmetic. three-edge-projection
projects along a fixed axis and emits points of the form (x, 0, z). Model space is
+Z up in millimetres, Env3d world is +Y up in metres, and Env2d draws in
millimetres with y down. Solve for the rotation that puts the viewer on +Y for
each view and the library's own output falls out equal to the Env2d projector,
scaled by the world-per-millimetre factor. All three views then share one
read-back - `sx = px / s`, `sy = pz / s` - so the blue underlay landed on top of
the authored linework with no fitting, centring or alignment step of any kind.
Plan needs no rotation at all; it is the library's native orientation.

#### Nothing is projected until asked for, and that is a measured decision
A full lantern is around 40,000 triangles once the finials are in, and a single
view costs 7 to 11 seconds. The per-phase breakdown puts 86 percent of that inside
the library's edge clipping pass, 13 percent in intersection edges and 1 percent in
extraction - so the expensive part is not reachable from this side of the boundary.
A render is therefore an explicit step the user takes once the sheet layout is
settled, not something that happens behind every redraw.

#### Two optimisations that were tried, measured, and removed
Both are recorded in the source rather than quietly reverted, because both look
obviously correct on paper and would otherwise be attempted again.

- **Welding vertices to drawing resolution.** At 1:50 a 0.25mm pen cannot resolve a
  12.5mm feature, so finer detail cannot appear on paper - a sound argument that
  made the projection SLOWER, 11.5 seconds against 7.5, while thinning the linework.
  Welding rewrites the triangle set, and the clipping pass reacts worse to the long
  thin triangles it produces than to the many small regular ones it replaced.
- **A scale-derived minimum segment length.** Raising the floor from 0.5mm to a
  drawing-resolution 3.1mm cut the output from 4,442 segments to 1,528 and visibly
  lost detail. Short segments carry real geometry, not just clipping crumbs.

#### Added - `02__Src__AppModules/27__System__ProjectedEdges2d/`
- **`VghLantern__ProjectedEdges__Bootstrap__.mjs`** - the only file that touches
  anything outside the folder, and it wraps rather than edits. Env2d publishes its
  pipeline as an object on window; this replaces two function properties with
  wrappers that call the originals unchanged. Env2d has no knowledge of the feature,
  carries no call site for it, and gains no layer in its stack.
- **`VghLantern__ProjectedEdges__ModelStage__.mjs`** - builds the solid model into a
  detached group using the SAME Env3d mesh builders the live viewport uses. No
  renderer, no camera, no WebGL context. Nothing here is ever disposed and the file
  says why at length: the stage is never rendered so no GPU resource exists for it,
  and the GLB components are `clone(true)` of a session cache that SHARES geometry
  with the live 3D view - a dispose pass here would empty the finials out of the
  real viewport.
- **`VghLantern__ProjectedEdges__Projector__.mjs`** - the orientation basis per view
  and the only call into three-edge-projection. Carries the full derivation of the
  three bases, so a projection that ever lands rotated or mirrored has exactly one
  place to be wrong.
- **`VghLantern__ProjectedEdges__SvgLayer__.mjs`** - owns a group inserted as the
  first child of the viewport root, which is what puts it underneath every authored
  layer. Deliberately outside the Env2d LAYER_ORDER stack; the header records the
  three Env2d behaviours checked to confirm that is safe.
- **`VghLantern__ProjectedEdges__Pipeline__.mjs`** - caches results by lantern and
  view, caches the staged model by lantern alone so three views build the meshes
  once, and runs every projection through one serial queue. That queue is a
  correctness requirement, not a preference: orienting a stage re-parents it, so two
  concurrent projections sharing a cached stage would silently project one view
  through the other's basis.
- **`VghLantern__ProjectedEdges__Scheduler__.mjs`** - drives the library's generators
  on our own time slice. Its own async wrapper waits a full animation frame after
  every 30ms work slice, spending about a third of the elapsed time sitting still.
- **`VghLantern__ProjectedEdges__ToolbarButton__.mjs`** - the render control, injected
  into the Lantern Editor viewport cluster and the Drawing Editor toolbar from the
  outside. Three states rather than a toggle, because a toggle implies the thing
  behind it is cheap: Render is the press that costs, Hide and Show are instant.
  Both buttons drive one pipeline, so they can never disagree.
- **`VghLantern__ProjectedEdges__ProgressOverlay__.mjs`** - the ValeVision3D loading
  overlay pattern, reused so staff meet one animation for "something is rendering"
  across both applications. It covers the window on purpose: the projection yields
  often enough to keep the interface painting, so without a cover the sheet looks
  editable and an edit made mid-render invalidates the work being waited on.
- **`VghLantern__ProjectedEdges__ConfigAccess__.mjs`** - fetches this module's own
  config rather than registering with AppCore__ConfigLoader, which holds a hardcoded
  manifest and a module variable per section. Keeps the feature liftable whole.
- **`Na__ProjectedEdges__Config.json`** - every number the module uses, each with the
  measurement or reasoning behind it. The cache key block is the one to read: the
  lantern carries its own sheet setup, so without an exclusion list adjusting a
  gutter would discard a render the user had just waited half a minute for.
- **`VghLantern__ProjectedEdges__Styles__Main__.css`** - Vale tokens throughout. Line
  colour, width and opacity are NOT here; they are written as presentation
  attributes, because a CSS rule would beat the attribute and take the config file
  out of the loop - and because attributes are what carry the layer through
  `ToSvgMarkup` onto a sheet and into a PDF, where this stylesheet does not reach.

#### Changed - Application shell
- **`VghLantern__App__.html`** - one module script tag.
- **`03__Style__AppStylesheets/VghLantern__CoreUi__Styles__Index__.css`** - one import.
  With the wrapping bootstrap, these two lines plus the folder are the entire
  footprint: delete them and the application returns to its previous behaviour with
  no orphan calls anywhere.
- **`Na__ServiceWorker__VghLantern.js`** - cache version token bumped. Renaming a
  module mid-session left the browser running an old bootstrap against a new
  pipeline, which surfaces as an import error naming an export that does exist.

#### Known limits
- A first sheet compose serialises its frames to markup before the projection has
  finished, so the underlay reaches an exported PDF from the second compose onward.
  Making the sheet wait would put the most expensive operation in the application on
  the critical path of every redraw.
- Hidden edges are computed by the library and discarded. `result.hiddenEdges` is
  ready for a dashed layer whenever that is wanted.
- The remaining performance lever is `IncludeIntersectionEdges`, worth roughly 13
  percent. Beyond that the honest options are a Web Worker, which makes the cost
  invisible rather than smaller, or the vendor's WebGPU generator.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.2.0 - 06-Aug-2026
### The app learns who you are: a landing screen greets the user by name, and a Vale job number now builds the whole project

Until now the app booted straight into the project table, and creating a
project meant typing the code, the name, the client and the document by hand -
four fields the Vale business database already knows. The app also had no idea
who was using it.

Boot now lands on a welcome card: the Lantern Designer logo, a greeting that
writes itself out character by character with the signed in user's name, and
two doors - View Project Library and Create New Project. Every navigation tab
sits greyed and unclickable until one of those doors is taken, so the landing
screen is a true front porch rather than just another tab. A sign in gate
covers the card on first visit; a successful sign in is remembered in a cookie
for a month, so the gate only ever asks once per device. Sign out lives as a
small link on the card footer.

Create New Project is now database-first. The modal asks for a Vale standard
job number (4 or 5 digits, no leading zero), validates it in red as it is
typed, fetches the client record behind it, and shows the details for
confirmation - accept (or press Enter) and the project builds itself with the
client name, composed site address and account manager already in the
metadata, then drops straight into the Creation Wizard as before. The real
Vale SQL database does not exist here yet: a phoney client table stands in
for it, shaped like the SELECT the future integration will run.
The old manual form survives behind a "Not in the Database? Click Here" link
for ad hoc and test projects.

#### Added - `02__Src__AppModules/08__System__UserLogin/`
- **`VghLantern__UserLogin__SessionManager__.js`** - cookie-backed session over the
  test account list. A cookie rather than localStorage because the PWA cache
  purge wipes localStorage; the cookie survives maintenance and carries its
  own one month expiry, so no code has to check a stored date.
- **`VghLantern__UserLogin__LoginModal__.js`** - the sign in gate. It owns its own
  overlay above the shared modal layer rather than using #VghLantern__Modal__Root,
  because the shared root is rewritten by whichever feature speaks last and a
  gate must survive all of them.
- **`Na__UserLogin__UserAccounts__.json`** - three plain text test accounts (Adam
  Noble among them). Deliberately not a security boundary; the file says so.

#### Added - `02__Src__AppModules/11__System__LandingScreen/`
- **`VghLantern__LandingScreen__Controller__.js`** - the landing card and its
  typewriter greeting, re-typed on every entry and on every sign in. The tab
  lock is one modifier class on the nav bar container rather than per-tab
  disabling, because Init's project gating rewrites the per-tab classes on
  every projectChanged and would fight any per-tab lock.

#### Added - `02__Src__AppModules/12__System__ValeDatabaseApi/`
- **`VghLantern__ValeDatabase__ClientLookup__.js`** - job number validation and the
  simulated fetch. Async by contract even against a local JSON file, so every
  caller is already written for the real SQL round trip; a config latency
  makes the fetching state visible in demos.
- **`Na__ValeDatabase__ClientRecords__.json`** - the phoney client table: a Columns
  block mirroring the future result set and five hand-authored Rows. The
  preview modal renders whatever Columns declares, so a new database column
  appears in the UI without code changes.
- **`Na__ValeDatabase__FutureDeveloperNotes__.md`** - what this placeholder is, how
  it is wired, and the four things the real integration replaces.
- **`Na__ValeDatabase__ValidTestCodes__.md`** - the five job numbers that resolve,
  with their clients.

#### Changed - `02__Src__AppModules/10__System__DocumentManagementMode/`
- **`VghLantern__DocManagement__ProjectActions__.js`** - the + New Project button and
  the landing screen both open the database modal now; the original four-field
  form was renamed to the manual fallback and is reached only through the
  modal's link. The database flow fills SiteAddress and Author, the two
  metadata fields the schema always had but no UI ever collected.

#### Changed - core wiring
- **`VghLantern__AppCore__StateManager__.js`** - gains currentUser plus a
  'userChanged' event, so the greeting reacts to sign in rather than polling.
- **`VghLantern__AppCore__ModeManager__.js`** - a LandingScreen mode descriptor;
  **`VghLantern__AppCore__Init__.js`** boots the three new systems and renders the
  landing mode; **`VghLantern__AppCore__ConfigLoader__.js`** merges the three new
  config overlays; the app shell gains the landing panel and script tags; the
  main config's DefaultMode is now LandingScreen; the modal stylesheet gains
  an invalid-input state and an info variant of the validation line; the
  service worker cache token was bumped.

#### Changed - the database record now reaches the paperwork
- The welcome letter's recipient block printed its literal
  `{{ClientAddress__*}}` placeholder tokens even on a database-created
  project, because nothing ever wrote real values over the seeds. The accept
  step now feeds the record's structured address into the letter's four
  address fields through the LetterModel, and the composed site address and
  account manager ride into the project metadata on the create call itself -
  `ProjectFileManager` CreateProject grew trailing siteAddress and author
  parameters so one write carries everything, rather than a second save
  racing the first.
- **`VghLantern__ClientDoc__LetterModel__.js`** - the sign-off now belongs to
  whoever is signed in: seed and render-time fallback both prefer the session
  user's name and role over the `{{UserName}}`/`{{UserJobTitle}}` tokens, a
  stored value that is still a literal placeholder re-resolves instead of
  freezing the token, and the unsigned-letter warning judges the resolved
  name so a letter signed by the session user stops warning.

#### Fixed - three ways the new flows could misbehave
- An in-flight database lookup ignored Cancel and the manual-entry link: the
  resolved fetch could re-open a dismissed modal or overwrite the manual form
  mid-typing. Both escape routes now freeze during the fetch, and a stale
  resolution is abandoned if the entry step is no longer on screen.
- A held Enter key could ride from the job number field straight through the
  preview's focused Accept button and create the project unconfirmed; key
  repeats are now ignored on both steps.
- Signing out mid-greeting left the old typewriter chain running against the
  rebuilt card; every card rebuild now cancels the chain first. The sign-out
  path also clears the reshown login gate's fields, and the landing tab lock
  now holds against keyboard activation, not just pointer clicks.
- The client lookup cached the phoney table in memory for the whole session,
  so edits to Na__ValeDatabase__ClientRecords__.json kept serving the old
  records until the app was fully reloaded - immune to every cache bust
  because the request never left the page. The table is now fetched fresh
  from disk on every lookup, exactly as a real database round trip would be.
- The localhost server now stamps a fresh PWA_SW_VERSION_TOKEN into the
  service worker on every start and every console --r restart, so a server
  restart pushes a complete client cache purge; --no-cache-bust opts out.
### The document pack learns to count: every lantern gets its own drawing, its own notes and its own specification

Preview and Send could only ever issue one drawing. The pack was four fixed
pages - letter, drawing, specification, terms - and on a three-lantern job the
drawing was whichever lantern happened to be selected, while the specification
ran all three takeoffs together in one list. The T codes that mark glaze bar
types are per lantern and are going onto the plan views, so a reader holding the
Kitchen drawing was being asked to find T04 in a schedule covering the whole job.

The pack is now walked rather than listed. Each lantern contributes its drawing,
its own drawing notes where any have been written, and its own specification, in
that order, and the pack closes with the general drawing terms and the business
terms of engagement.

#### Added - `02__Src__AppModules/30__System__DrawingEditorMode/`
- **`VghLantern__DrawingEditor__SheetBaker__.js`** - composes a sheet per lantern on an
  offscreen stage, using that lantern's own recorded paper, scale, gutter shares
  and camera, and its own solved geometry. It never switches the active lantern:
  doing so would fire `lanternSelected` and rebuild three modes per lantern to
  compose a page none of them are showing. It borrows the session sheet setup
  through `CaptureSessionSetup` / `AdoptLanternForBake` / `RestoreSessionSetup`
  and hands it back in a `finally`, so a lantern that throws mid-bake cannot
  leave the Drawing Editor on someone else's paper. Results are cached against
  the lantern serialised, which is a complete description of what its sheet would
  look like, so nothing anywhere has to remember to invalidate anything.

#### Added - `02__Src__AppModules/37__System__ClientDocumentMode/`
- **`VghLantern__ClientDoc__DrawingNotesEditor__.js`** - a tab per lantern, each showing
  its note count, over the same BlockEditor card list the terms use. Notes are
  stored on the lantern rather than in a map keyed by index on the project,
  because a map would need resequencing on every add, delete or reorder and one
  missed resequence attaches the Kitchen notes to the Dining Room drawing.

#### Added - `02__Src__AppModules/38__System__TermsAndConditions/`
- **`Na__Terms__Library/Na__Terms__11__GeneralDrawingTerms__.md`** - the omissions and
  limitations covering every drawing in the pack, numbered in its own series.

#### Changed - Three documents from one engine
`VghLantern__Terms__DocumentModel__.js` now assembles any numbered document from
a section table: the business terms, the general drawing terms, and one lantern's
own notes. They differ only in which table they draw on and which config block
titles them, so they are one function with a spec rather than three near-copies
that would drift a clause number apart. The screen renderer and the PDF painter
both already took a model, so both were reused unchanged.

#### Changed - The page plan
`DocumentState` returns an ordered list of `{ Kind, LanternIndex }` instead of a
flat list of kinds. `PageOrder` gains a `perLantern` marker - not a page, but the
point at which the schedule is walked - and `PerLanternOrder` says what each
lantern contributes. Both the preview and the exporter read that one plan, and a
per-lantern builder takes its lantern from the plan entry rather than inferring
one from where it sits in the pack.

#### Fixed - Three ways a baked sheet could show the wrong lantern
- The PDF painter and `BuildBakedSlotContent` both framed views against
  `GetSolvedSkeleton()`, which publishes the ACTIVE lantern only. Painting four
  sheets in a row would have centred every one of them on whichever lantern the
  editor was showing. The skeleton now travels on the sheet descriptor.
- The titleblock read its scale label from the live `ScaleManager`, so a pack
  would have stamped all four sheets with whatever scale the editor was last left
  on. `BuildForSheet` now takes the descriptor and reads the scale off it.
- `ViewPlacement`'s markup and snapshot caches are keyed by SLOT, not by lantern.
  A slot that failed to render for lantern two would have handed back lantern
  one's linework and the descriptor would have looked perfectly composed. Added
  `ResetComposedOutput`, called between lanterns, which clears the caches and the
  2D surfaces but deliberately keeps the GL context alive.

#### Fixed - An infinite render loop waiting to happen
The bake re-renders on completion and the render queues a bake, so a lantern
whose geometry cannot be solved - never composing, leaving the pack permanently
incomplete - would have spun forever. The bake is now attempted once per state of
the lantern schedule, and an unbakeable lantern is named in the issue banner and
left alone until something about it changes.

#### Changed - Per-lantern QR codes
Every sheet encodes `?doc=drawingTerms&project=...&lantern=N`, so scanning the
Kitchen sheet lands on the Kitchen notes. The code is the same whether or not
that lantern has notes yet - the application resolves it on arrival, falling
through to the General Drawing Terms - so writing a lantern's first note does not
invalidate a code already printed on an issued sheet.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.9 - 06-Aug-2026
### A new lantern starts as a conversation: the Creation Wizard asks the four questions that matter and spawns the answer

A new lantern used to arrive silently. Create a project and a 3000 x 2000 seed
lantern was already standing; press + and a schema default appeared, and either
way the real sizes were then teased out of the accordion one section at a time.
The four decisions that actually shape a lantern - length, width, pitch, and
whether anything crowns the ridge - deserve to be asked for once, up front, and
answered while a picture of the consequence draws itself alongside.

#### Added - `02__Src__AppModules/09__System__LaternCreationWizard/`
- **`Na__CreationWizard__Config.json`** - step order, titles, prompts, hints and every
  line of copy, plus the behaviour switches: `Enabled` false restores the old
  silent creation on every path, `RunForFirstLantern` false limits the wizard to
  the + Add Lantern button. A future parameter is one entry here plus one binding
  line in Steps.
- **`VghLantern__CreationWizard__Steps__.js`** - the data layer. Every step binds to a
  field the project schema already carries (`WidthMm`, `DepthMm`, `PitchDegrees`,
  the finials block, the identity title), so a wizard-made lantern is
  indistinguishable from one built in the editor and the schema needed no change.
  The wizard labels the long axis Length and the short axis Width for the way the
  question is asked out loud; they land in `WidthMm` and `DepthMm` respectively.
  Bounds come from the editor's ControlDescriptors, so the wizard cannot accept a
  value the sliders would refuse; the finial cards come from the same component
  option resolver the Finials section draws its picture cards from.
- **`VghLantern__CreationWizard__Overlay__.js`** - the modal surface: linear sections
  with indicator lamps (hollow while waiting, pulsing ring while active, green
  with a drawn-on tick once confirmed), collapsed summary rows that reopen on
  click without losing anything, a progress bar and step counter, Enter to
  advance, Escape to cancel, focus trapped, and every keydown stopped at the
  overlay so the editor hotkeys sleep underneath.
- **`VghLantern__CreationWizard__PreviewSketch__.js`** - the live schematic beside the
  steps: plan and front elevation redrawn on every keystroke, hips at true 45
  degrees in plan, roof height from the real pitch trigonometry standing on the
  lantern's own frame and upstand heights, dimensions in the app's red drawing
  language, and the chosen finial's baked elevation planted on the ridge ends at
  honest scale from its overall height.
- **`VghLantern__CreationWizard__Controller__.js`** - session brain and spawn. The
  first-lantern flow shapes the seeded lantern in place once a new project lands
  in the editor; the additional flow holds a fresh default lantern off to the
  side and only pushes it on Create, so a cancelled wizard adds nothing and a
  cancelled first lantern keeps its seed defaults. Additional lanterns get a
  name step feeding the identity title the tab strip and schedule already read;
  everything the wizard does not ask about keeps its defaults.
- **`VghLantern__CreationWizard__Styles__Main__.css`** - entrance, section and lamp
  animation on the Vale token set, grid-rows expand/collapse timed by the config
  value stamped in as a CSS variable, reduced motion honoured.

#### Changed - integration points
- **`VghLantern__LanternEditor__Layout__.js`** - `AddLantern` accepts an optional
  prebuilt lantern and joins the public API; the + button consults the wizard
  first and falls back to the legacy silent add whenever it declines.
- **`VghLantern__DocManagement__ProjectActions__.js`** - the new-project flow raises
  the wizard over the freshly opened editor after the mode switch.
- **`VghLantern__AppCore__ConfigLoader__.js`** - `Na__CreationWizard__Config.json`
  joins the overlay list and reads back as `GetSection('CreationWizard')`.
- **`VghLantern__App__.html`** / **`VghLantern__CoreUi__Styles__Index__.css`** - the four
  module scripts and the module stylesheet registered.
- **`Na__ServiceWorker__VghLantern.js`** - cache version token bumped to
  `2026-08-06-2` so the edited shell files are not served stale.

#### Refined after the first hands-on pass
- **Preview pane** - plan and front elevation now share one scale and one
  centreline, solved together so the stacked pair fills the pane instead of
  floating as two small thumbnails at unrelated sizes; the preview column
  widened to carry the larger sketch.
- **Dimension prompting** - only the value being asked for right now renders in
  the red dimension language, with a gentle opacity pulse as the visual prompt;
  every resting dimension and the pitch indicator sit in Vale blue.
- **Finial cards** - square tiles on both the wizard grid and the editor strip
  (the preview fills whatever the name line leaves), the No Finials / None cells
  reduced to quiet light grey text on white rather than a boxed grey panel, and
  the wizard cards gained arrow-key cycling with Enter selecting the focused
  card and moving the flow on in one stroke.
- **Anthracite by default** - the schema's frame finish default was an empty
  string, and library components are coated to match the frame, so the finials
  of a freshly added lantern rendered in the neutral fallback grey. The default
  is now Anthracite Grey, matching the palette's own DefaultFinishName. The
  glaze bar cap already defaulted to the RAL 7016 anthracite entry, which the
  cap palette names Powder Coated Aluminium.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.8 - 05-Aug-2026
### The glazing bar becomes a real Vale glaze bar: three parts, three materials, and solids a boolean can cut

A Vale roof glaze bar is not a section. It is a powder coated aluminium cap over a
concealed structural extrusion, clad on the inside with a douglas fir moulding, and
the model said none of that. It swept one hand-authored outline - a 50 x 82 mm block
with a stepped cap, marked in its own file as "representative pending a traced Vale
section" - along every rafter and called it a bar.

That was fine while the 3D view only had to be looked at. It stops being fine the
moment the tool is asked for a cutting list, because three parts of different
materials are cut to different lengths and a single lump cannot report any of it.

#### Added - `VghLantern__Geometry__SectionLoopBuilder__.js`
- Turns an exported 2D view into closed, wound, triangulated faces. The Component
  Editor exports a section as an unordered soup of line segments, which is all a
  viewer that draws linework has ever needed; a solid needs to know which segments
  form which loop, which way round it runs, and which loops are holes.
- Stitches on a one micron lattice, walks the graph into cycles, classifies each
  loop by nesting depth, bridges holes into their boundary and ear clips the result.
- Winding is discarded on arrival and rebuilt from nesting depth rather than
  trusted. The five glaze bar assets do not agree with each other: measured by
  signed area the core and the 45 and 90 mm trims come out counter clockwise while
  the cap and the 70 mm trim come out clockwise. A silhouette walk has no reason to
  prefer a direction, but an extruder that believes it builds two parts of five
  inside out, and the fault only shows as backface culling swallowing a part at
  certain camera angles.
- Pure arithmetic. No THREE, no DOM, no fetch, so the 2D renderers can consume it
  when they need filled sections rather than linework.

#### Added - `VghLantern__Env3d__MeshBuilder__GlazeBarComposite__.mjs`
- Extrudes each of the three sections along every bar datum into its own merged
  mesh. Three meshes rather than one is the point: each part is separately
  pickable, separately isolatable by element type, and separately countable.
- Assembles the buffers by hand rather than calling `THREE.ExtrudeGeometry`, which
  is what the retired sweep used. ExtrudeGeometry emits unwelded triangles with the
  end cap vertices separate from the wall vertices, so its output is a shell that
  renders correctly and is not a solid - no edge is shared, so nothing downstream
  can tell inside from outside. The cutting list comes from booleans against the hip
  and ridge, and a boolean against a shell either fails outright or silently returns
  the wrong volume, which would surface as a specification table quietly under
  reporting a bar length nobody re-measures.
- One vertex per section point per end, walls raised ring by ring so every section
  edge produces exactly one quad, both ends capped over those same vertices. Every
  edge is shared by exactly two triangles and every normal points out.
- Verified against the real assets: triangle counts are exactly n-2 per face
  (19 to 17, 205 to 203, 45 to 43), triangle sum area matches the shoelace area to
  five decimal places, zero non-manifold edges, zero inconsistently oriented edges,
  volume exact to nine significant figures against section area times length, and an
  Euler characteristic of 2 for the bars and 0 for a hollow test prism.
- Reuses the retired sweep's orientation basis unchanged, so the composite lands
  where the single section did and no other module has to be re-reasoned about.

#### Added - The glaze bar system as its own small library
- `06__Data__LanternProfileLibrary/45_1000__GlazeBars/` holds the five exported
  assets and a hand-authored `VghLantern__GlazeBarSystem__Index__.json`. Hand
  authored deliberately: this is a fixed three part system rather than a catalogue,
  and a folder scan cannot know which asset fills which slot.
- **New `VghLantern__AppData__GlazeBarSystemLoader__.js`** caches the fetch and the
  stitch per asset, and offers two paths - an async one that returns geometry and a
  synchronous one answered from the index alone. The takeoff needs a part's name,
  element type, material and section area inside a synchronous solve and never needs
  the outline, so it does not pull the 650 kB cap file to read five fields.
- All three parts share one section frame taken from the Top Plan view, with
  section 0,0 on the glaze bar datum. Because the frame is shared they assemble with
  no fitting, which is checked rather than assumed: cap against core, core against
  trim and cap against trim all return zero solid overlap.

#### Added - Trim depth chosen from pictures
- 45 mm (default), 70 mm and 90 mm, picked from cards in the same way finials are.
  Three numbers in a list ask the user to hold a moulding in their head; each card
  instead draws the whole assembled bar - cap, core and that trim - so the depths
  are compared as the shapes they are. Card art is generated from the real section
  geometry, so it cannot drift from what gets extruded.
- Composite section areas: 1961.4, 2936.4 and 3714.4 mm2 respectively, across an
  overall bar width of 40.584 mm.

#### Added - Element type, and a structural view in the 3D tab
- `Na__Asset__ValeSpec__ElementType` on the asset schema, with the vocabulary
  Structural, Trim, By Others, Flashing, Glazing. Alongside it
  `Na__Asset__ValeSpec__SpecMaterial`, which is the downstream schedule line
  ("Powder Coated Aluminium") and is deliberately distinct from Finish.
- **New `VghLantern__Env3d__ElementFilter__.mjs`** switches between the finished
  lantern and the carcass inside it. Held apart from DisplayMode because "which
  elements" is orthogonal to "solid or setting out" - a reviewer can want the
  structure with its setting out over it, and folding the two into one list would
  need an entry per combination.
- Meshes that do not yet declare a type take one from the scene group they sit in,
  so the other builders can start declaring theirs one at a time with no change to
  the filter. The kerb is the interesting default: a builders upstand is exactly
  what By Others means, so it correctly drops out of a Vale structural view.

#### Added - Bare mill aluminium, and a brushed grain to carry it
- The core is never coated because it is never seen, and in the structural view it
  is the only thing on screen, so it has to read unmistakably as bare metal rather
  than as one more grey. Three things do that and none of them is the colour:
  metalness at a full 1.0 kills the diffuse term so the surface is reflection alone,
  `EnvMapIntensity` at 1.6 against the powder coat's 0.9 because bare metal returns
  the sky where a coating scatters it, and a grain map.
- **New `ProceduralTextures__BrushedGrain`** generates a seamless anisotropic grain
  that varies sharply across the texture and barely at all along it. Applied as a
  roughness map rather than a bump map: roughness is what carries anisotropy in a
  standard PBR model, which has no true anisotropy term, and real die lines are
  microns deep. A trace of bump at 0.00012 world units catches a grazing highlight.
- The composite now emits UVs, with U running across the section perimeter and V
  along the bar, both in world units. A texture that varies in U and holds steady in
  V therefore lands as lines running the length of the bar, which is what an
  extrusion's die lines are. Without them no map could have applied at all.

#### Added - Three finish palettes rather than one
- The frame reads `Finishes`, the glaze bar cap reads `CapFinishes` and the trim
  reads `JoineryFinishes`. The cap does not follow the frame: the frame is painted
  joinery and the outside of the roof carries lead flashing, so what the frame is
  painted has no bearing on the capping above it.
- Cap Finish and Trim Finish close the Glaze Bars section. A bar has two finished
  faces, they point in opposite directions, and they are not one decision.

#### Changed - The takeoff counts three parts, not one bar
- One row per part per run, each carrying its section area, element type and
  specification material. Area times run gives a volume and volume times density
  gives a weight, which is what a materials schedule is costed from.
- Section areas are read from the stitched geometry rather than from the index, so
  the number multiplied by a bar length is measured from the outline that was
  actually extruded.

#### Changed - Hover inspector reports what was built
- A glaze bar part has no profile index entry to look up. Left on the ordinary
  member path it reported "Profile: Not assigned", a placeholder section size it
  does not have, and the frame's material and finish, none of which is true of a
  bare aluminium core. It now reads the userData the builder stamps.

#### Removed - The eaves section
- The eaves ring is where the roof plane meets the upstand, not a part. The metal
  along that line belongs to the upstand and the frame beneath it, both already
  measured, so sweeping it put a length of extrusion round the roof that nothing is
  ordered for and no drawing shows.
- Gone from the mesh build, the takeoff, the Frame and Builders Upstand menu and the
  role to profile map. `Lantern__BuildersUpstandAndBase__Config__EavesProfileId` is
  stripped on load with nothing to migrate - its own control hint read "Reserved for
  future cornice profiles" and no eaves profile was ever authored.
- The ring itself stays in the solved skeleton. It is the datum every hip, every
  slope and the whole bar set-out is measured from, and the setting-out view draws
  it. It is simply never given a section.

#### Removed - The monolithic glazing bar
- `PRF__GlazingBars/` and `PRF_GLB0001` deleted, with the category and entry taken
  out of the profile index. `glazingBar` and `transom` are gone from the role to
  profile map, which is what stops anything resolving a Vale glaze bar to a lone
  outline, and `MeshBuilder__Skeleton` now skips both roles so a second section can
  never end up inside the first.
- `Lantern__GlazingBars__Config__BarProfileId` retired on load, and the
  "no bar section chosen" warning deleted along with it - the composite is always
  fitted, so the condition can no longer arise.
- The stored block keeps its `GlazingBars` name while the section the user sees is
  now Glaze Bars. Renaming a persisted key would force a migration over every saved
  project on disk to change a name that appears nowhere but inside the file.

# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.7 - 05-Aug-2026
### Drawing Editor cycles multi-lantern sheets and keeps each layout on disk

Multi-lantern projects such as Walkers Palace (Gary Lineker) used to share one
Drawing Editor sheet. Switching lanterns rebuilt the geometry but kept the same
paper, scale, grid and camera, and Flask had nowhere to store a second sheet.

#### Added - Per-lantern `Lantern__DrawingLayout__Config`
- Each lantern now owns its own sheet size, orientation, scale, grid shares,
  zoom and 3D camera states.
- Schema migration seeds empty lantern layouts from the legacy project-level
  `VghLantern__ProjectFile__DrawingLayout` block, so existing composed sheets
  are not lost on first open.
- SheetManager reads and writes the active lantern's block. MarkDirty still
  drives the Flask autosave of the whole project JSON, so each drawing layout
  is persisted with its lantern.

#### Added - Drawing Editor lantern selector
- Toolbar dropdown between Scale and Download PDF when a project has two or
  more lanterns (`ShowLanternSelector` in `Na__DrawingEditor__Config.json`).
- Switching lanterns flushes the outgoing sheet, restores the incoming
  lantern's layout, and re-solves so Kitchen and Dining Room drawings stay
  independent. The same flush/restore path runs when lantern tabs change in
  the Lantern Editor.

# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.6 - 05-Aug-2026
### Lantern Editor section order and accordion behaviour

#### Changed - `Na__LanternEditor__Config.json` sections
- Moved **Lantern Info** to the last position in the control panel menu.
- Set `CollapseOthersOnOpen` to `true` so opening one section closes any other open section.

# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.6 - 05-Aug-2026
### Lantern Editor controls panel 20% wider

#### Changed - `Na__LanternEditor__Config.json` layout defaults
- `ControlsPanelDefaultWidthPx` 420 → 504, min 320 → 384, max 640 → 768.
- Config remains the SSOT; layout module applies via `--VghLantern_EditorControlsWidth`.

# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.6 - 05-Aug-2026
### Per-asset 3js transform override for quick seating alignment

#### Added - `Na__Asset__3jsOveride__Transform` on component JSON
- Optional block at the end of a component asset: `X_mm` / `Y_mm` / `Z_mm`
  (Three.js world axes, Y = up). `+200` lifts 200 mm; `-200` lowers it.
- Missing block, missing keys, or zero values are ignored.
- Ball and Spire finials set to `Y_mm: 200` for initial seating nudge.

#### Added - `VghLantern__Env3d__ComponentTransformOverride__.mjs`
- Reads the override block and adds millimetre offsets after the component
  is seated on its anchor. Wired into `ComponentLoader__Glb__Build`.

# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.5 - 05-Aug-2026
### The library speaks the SketchUp exporter's language, finials are chosen from pictures, and every material comes from one file

The component library now holds real exported geometry instead of hand-authored
placeholders. Two finials came out of SketchUp through the new Component Editor
Export tab - a ball and a spire - and everything downstream had to learn to read
that format.

#### Added - Unified component schema, read end to end
- The library carries `Na__Asset__Elevation2D__Front / __Right`, `Na__Asset__Plan2D__Top`,
  `Na__Asset__Mesh3D` and `Na__Asset__ObjectHierarchy3D`. The earlier
  `Na__Asset__Profile2D` format is still read, so a library part way through
  re-export keeps rendering rather than blanking out.
- **New `VghLantern__Env2d__ComponentPathRenderer__.js`** flattens a
  `Na__Geometry__Paths` list - Line, Arc, Circle, Polygon - into one SVG path
  string placed at an anchor. One path element per component, not one per
  primitive: a 157-segment spire at two ridge ends is two DOM nodes, not 314.
- **New `VghLantern__Env3d__ComponentLoader__MeshJson__.mjs`** builds a
  `THREE.BufferGeometry` from the inline mesh, with per-vertex normals and the
  Z-up to Y-up swap that matches `ConfigAccess__PointToWorld` exactly. Geometry
  is cached per asset and cloned per placement, so four identical finials cost
  one build.
- The 3D loader now prefers the inline mesh, falls back to a GLB, then to the
  placeholder. Mesh first because it arrives in the same file the 2D views come
  from, so the two environments cannot drift apart.

#### Fixed - 3D finials were never placed at all
The solver names an anchor by **where** it is (`ridgeEnd`, `apex`); the lantern
names a component by **what** goes there (`finial`). The 3D loader compared the
two directly, which silently matched nothing, so every ridge end stayed empty
while the 2D view drew finials perfectly. The two vocabularies are now joined by
an explicit map in the loader. `PlaceAtRidgeEnds` and `PlaceAtApex` are honoured
in both environments too - previously the solver's anchors were taken as final.

#### Added - The origin point is the insertion point
Every asset is authored about its `00__OriginPoint` group, so placing a
component is putting its local 0,0,0 on the anchor - in 2D and in 3D, with no
per-asset offset table. The ball finial reaches 30 mm below its origin as a
spigot that buries into the ridge, and that lands correctly with no special case.

#### Added - Finials are chosen from picture cards
- New `cards` control type in the editor: same value, same option source and the
  same "stored value is not in the current library" contract as a select, shown
  as selectable previews. Choosing a finial is a visual decision, and a list of
  product names asks the user to hold a shape in their head that the app already
  knows.
- **The previews cost nothing.** Fetching every asset to draw thumbnails would
  defeat on-demand loading entirely, so the build utility bakes each asset's
  front elevation into the index as one compact SVG path. The whole index
  including every preview is **13 kB against 3.9 MB of asset files.**

#### Added - On-demand loading with a session cache
- **New `VghLantern__AppData__ComponentAssetCache__.js`.** A unified export is
  one to three megabytes; the spire alone is 2.8 MB. Nothing is fetched until
  something asks for it, and an asset is then held for the life of the page, so
  toggling between two finials costs one fetch each, ever.
- The cache trims to a byte budget on a least-recently-used basis, with a floor
  of two entries so a single large asset cannot thrash it.
- **Memory only, deliberately.** Persisting would buy a faster second visit at
  the price of a cache-busting scheme to invalidate a re-exported asset, and
  during authoring that trade is the wrong way round. A new session re-fetches.
- The 2D renderer draws what is resident and requests what is not, then redraws
  when the asset lands. The user sees a placeholder for one frame instead of a
  stalled viewport.

#### Added - One PBR materials file
- **New `02__Src__AppModules/02__AppData/Na__PbrMaterials__Config.json`** is now
  the single source of truth for the palette and the surface response. The
  finish list migrated out of `VghLantern__AppConfig__Main__.json` and the role
  colours out of `Na__Env3d__Config.json`; both keep a migration note where the
  block used to be.
- Finishes are **Anthracite Grey (RAL 7016)**, **White Painted** and **Lead**.
  The white is a warm off white rather than a stark brilliant white, so it sits
  with painted joinery instead of fighting it.
- The first two are powder coated aluminium and carry a clear coat value, which
  promotes them to `MeshPhysicalMaterial` - a matt pigment layer under a thin
  lacquer. Lead is real metal instead: high metalness, rough broken reflection,
  no clear coat.
- The material cache is now keyed on the finish **name** rather than its colour.
  Two finishes can share a hex value and still differ in roughness or clear
  coat; keying on colour handed the second one the first one's surface.
- `AppCore__ConfigLoader` derives the old `FinishOptions` section from the new
  file at load time, so every existing consumer reads it without knowing it moved.

#### Fixed - Dark finishes read as black silhouettes
Anthracite grey came out looking almost black. The cause was that the renderer
had no environment map at all: a metalness / roughness material with nothing to
reflect gets all its brightness from direct lights, and a dark powder coat is
mostly specular response, so it collapsed to near black and read as a shape
rather than a surface. The materials were already carrying EnvMapIntensity
values with no environment to apply them to.
- **New `VghLantern__Env3d__EnvironmentMap__.mjs`** loads the same 1024p autumn
  field skydome ValeVision3D MaxEngine uses, copied into
  `01__AppAssets__VghLantern/05__AppAssets__SkyDomes/`. A lantern reviewed here
  and the same lantern dropped into a ValeVision scene are now lit by one sky.
  Decoded once through PMREMGenerator and shared by every surface.
- The studio rig is dimmed once the sky lands rather than left at full strength,
  or the two stack and every surface washes flat. The key light survives at
  reduced strength because it is what gives the glazing bars their edge.
- **The renderer had no tone mapping curve assigned**, so it was running
  NoToneMapping and clipping every specular highlight. Now set to the Khronos
  PBR Neutral curve, which rolls highlights off without the desaturation ACES
  applies - a powder coat on screen still reads as its RAL swatch.
- The base colour was left at the true RAL 7016 value. Lightening the swatch
  would have made the model look better while making the drawing, the schedule
  and the 2D preview all wrong. Brightness is controlled by the two documented
  dials instead: Environment Intensity and ToneMappingExposure, both at 1.15.
- Loading is not awaited. The viewport draws on the studio rig immediately and
  re-renders when the 1.5 MB sky arrives; a failed load warns and carries on.

#### Added - Glazing has real thickness, and every face of it is glass
The glass was a single plane. A plane has no edge to catch light where it meets
a bar and only one surface to reflect from, which is a large part of why flat
glass reads as a tinted sheet however carefully the material is tuned.
- Each glazed slope is now built as a **20 mm slab** (`GlazingThicknessMm`),
  which is about right for a sealed unit over its two panes, spacer and seals.
  It gives a visible edge at every eaves, bar and ridge junction and a second
  reflection off the back face.
- Extrusion runs **inward** from the inset plane, so the outer glass surface
  stays exactly where the old single plane sat. Changing the thickness never
  moves the visible face. Setting it to 0 falls back to the old plane.
- **Outer cap, inner cap and edge band are one buffer and all wear the glazing
  material.** An untextured reverse or edge face would read as flat grey
  wherever the frame does not cover it, which on a lantern is every eaves and
  ridge junction and the whole underside seen from indoors.
- A slab needs its winding to be right where a plane did not, because
  computeVertexNormals derives normals from winding and a reversed cap would
  light as though the sky were under the roof. The point ring is normalised to
  an outward winding once and every cap and wall is built consistently from it.
  Verified numerically rather than by eye: on a pitched quad all twelve
  triangles face outward, cap up the slope, inner cap down, four edges
  perpendicular.

#### Changed - Glass reflects harder
Opacity 0.2 to 0.3, roughness 0.03 to 0.02, EnvMapIntensity 1.0 to 1.8. Opacity
is doing more than it looks: it multiplies the whole shaded result including the
reflection, so on a near-black base it behaves as a reflection strength dial as
much as a transparency one. At 0.2 the pane read faint against bright sky.

#### Fixed - Glass read as tinted acrylic, and the drawing sheet was lit differently
Two related faults in one pass.
- **Glass is now ValeVision3D MaxEngine glass.** Ported the recipe rather than
  guessing at one: the shared DataLib entry MAT101__Glass__ClearDefault gives
  the near-white base, 0.2 opacity and double sided no-depth-write setup, and
  MaxEngine glass overrides give the rest. The move that matters is the
  brightness multiplier of 1/4096, which takes the base colour almost to black
  so the diffuse term contributes nothing and every visible thing about the pane
  is environment reflection. A pane painted flat translucent blue - which is
  what it was - reads as tinted acrylic at any opacity; a pane that is black
  plus a sharp 0.03-roughness reflection reads as glass.
- Glass carries its own envMap and envMapIntensity rather than inheriting
  scene.environment, exactly as MaxEngine does, so tuning the frame brightness
  down no longer drags the glass reflection down with it. The two are now
  independently tunable.
- **Lighting parity across all three 3D surfaces - the real cause.** The sheet
  and the 3D tab rendered markedly darker than the configurator viewport. Two
  faults, found in that order:
  1. A timing race. The sky loads asynchronously and the sheet viewport draws
     exactly once before being captured to a PNG, so it photographed itself
     before the sky arrived. Each surface now records its environment promise
     and RenderPipeline__Render awaits it before drawing.
  2. **The actual culprit: the radiance map was being shared across renderers.**
     PMREMGenerator is constructed around one WebGLRenderer and returns a render
     target living in that renderer's GL context. Every 3D surface here builds
     its own WebGLRenderer, so every surface after the first was handed a
     texture its context could not resolve - it rendered as though there were no
     environment, while its studio rig had already been dimmed on the assumption
     that there was one. Doubly dark, and only ever on the surfaces that did not
     happen to generate the map.
     Now split: the equirectangular HDR is CPU side and genuinely shareable, so it
     downloads and decodes once; the pre-filtered radiance map is built per
     renderer and held in a WeakMap so it is freed with its renderer. Filtering is
     a handful of GPU passes on an already resident image, which is the right price
     for every surface being lit.
- Glass consequently inherits scene.environment rather than carrying its own
  map, because one shared material cannot hold the right per-context texture for
  every surface. Its configured EnvMapIntensity is divided by the scene
  environment intensity when applied, so the number in config still means the
  effective reflection strength of the glass and the frame dial does not drag it
  around.
- **Anthracite lifted without touching the RAL swatch.** A finish may now declare
  an optional RenderAlbedoHex used only by the 3D material. RAL 7016 renders at
  #4A5157 while the specification and the 2D fill keep the true #383E42, because
  a swatch is a paint chip measured under studio light and a renderer wants
  diffuse albedo - the two genuinely differ, and the gap is widest on dark
  colours, which is why anthracite was the finish that looked wrong.

#### Added - GRP material for the builders kerb
The kerb was rendering as a flat tinted prism, which reads as CAD rather than as
the site work it represents. It now carries a proper GRP material - glass
reinforced plastic, the same thing that covers the kerb and any abutting flat
roof - with a light grey satin topcoat and a procedural bump so the surface is
not optically perfect.
- **New `VghLantern__Env3d__ProceduralTextures__.mjs`** generates seamless
  fractal value noise on a canvas and returns it as a THREE.CanvasTexture. No
  image file ships, so there is nothing to cache-bust when the grain is retuned.
- **Seamless by construction**: lattice lookups wrap, so the right edge
  interpolates back into the left. A tile seam repeating every few hundred
  millimetres along a kerb would read as a defect in the moulding.
- **Deterministic by construction**: the lattice is filled from a seeded
  generator rather than Math.random, so the same grain appears on every reload
  and in every exported snapshot. Two screenshots of one lantern must not differ.
- The bump repeat is expressed in tiles per world unit, and the kerb mesh is an
  ExtrudeGeometry whose UVs are already in metres, so the grain holds its true
  physical size on a 900 mm lantern and a 5 m one alike.
- The kerb declares `UsesMaterial: "Grp"` rather than carrying a colour, so
  refinishing it is one config key. `MaterialLibrary__Grp()` is exported in its
  own right for the flat roof areas that will want it later.

#### Changed - Environment lighting dialled back and fully exposed
First pass overlit the model. Every dial the environment responds to is now in
`VghLantern__Env3d__Config__Environment`, with the order of operations stated in
the block: Intensity scales the sky, four Dim factors scale the studio rig
underneath it, and ToneMappingExposure scales the final image after both.
- Environment Intensity 1.15 down to **0.55**, ToneMappingExposure 1.15 down to
  **0.95**.
- Fill and ground bounce gained their own dim factors instead of borrowing the
  ambient one, so the balance between sky and direct light is adjustable per
  light rather than in two lumps.
- Added `RotationDegrees` to spin the sun patch without touching the rig, plus
  `BackgroundIntensity` and `BackgroundBlurriness` for when the sky is used as
  the backdrop.

#### Added - Specification lists which component, not just what kind
The Components table gained a **Type** column: the Component column says what
the item is on the lantern ("Finial"), Type says which one was specified ("Ball
Finial"). No schema change was needed - the name resolves in priority order from
`Na__Asset__ValeSpec__ProductName` once the Vale spec audit fills it in, then a
hand-authored metadata name, then the file naming standard.

#### Added - The missing index builder
`60__Dev__WebBuildUtils/VghLantern__BuildUtil__ComponentDataIndex__.py` was
referenced by the library README but absent from the repo. Written and run. It
reads placement role, category and sort order from a folder-name table, because
the unified exporter leaves `ApplicableRoles` empty - SketchUp has no concept of
a lantern placement role, but the folder it lives in does.

#### Changed - Library reorganised and legacy asset retired
Folders renamed to the main component library standard
(`45__Roof__RidgeCaps`, `50__Roof__Finials`, `55__Roof__Crestings`). The legacy
hand-authored `VGH_FIN0001` ball-and-spike finial is removed, superseded by the
measured `50_1001` export; the two saved projects referencing it were migrated,
and the seed lantern now starts on the Ball Finial in Anthracite Grey.

#### Files
New: `Na__PbrMaterials__Config.json`, `VghLantern__AppData__ComponentAssetCache__.js`,
`VghLantern__Env3d__EnvironmentMap__.mjs`, `VghLantern__Env3d__ProceduralTextures__.mjs`,
`HdriSkydome__RuralLandscape__AutumnField__SunnyDay__OptimisedVersion__1024p__.hdr`
(copied from ValeVision3D),
`VghLantern__Env2d__ComponentPathRenderer__.js`,
`VghLantern__Env3d__ComponentLoader__MeshJson__.mjs`,
`VghLantern__BuildUtil__ComponentDataIndex__.py`.
Changed: `ComponentIndexLoader`, `Env2d__FinialRenderer`, `Env3d__ComponentLoader__Glb`,
`Env3d__MaterialLibrary`, `Env3d__ConfigAccess`, `AppCore__ConfigLoader`,
`LanternEditor__ControlPanel`, `LanternEditor__ControlDescriptors`,
`LanternEditor__Section__Finials`, `LanternEditor__Styles__Main.css`,
`Geometry__QuantityTakeoff`, `Na__Specification__Config.json`,
`VghLantern__AppConfig__Main__.json`, `Na__Env3d__Config.json`,
`VghLantern__App__.html`, component library README and index.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.4 - 04-Aug-2026
### The letter is written in one box, the terms say once that they are unreviewed, and the drawing's terms cell reads properly

Review of v0.5.0 in the running app. Six changes, all of them things that only became
obvious once there was something to look at.

#### Changed - The welcome letter is one field, not six boxes
- **The paragraph cards are gone.** The letter was edited as one card per paragraph, which is writing into six little boxes rather than writing a letter: text could not be selected across a paragraph break, moving a sentence between paragraphs meant retyping it, and the shape of the thing on screen looked nothing like the shape of the thing being produced. The body is now a single field holding the whole letter.
- **It supports a small markdown subset**, and deliberately only this: `##` heading, `###` sub-heading, `---` divider, `**bold**`, `*italic*`, and a blank line for a new paragraph. Every one of those has to be drawn into a PDF by hand, so a feature that cannot be drawn on paper has no business in the editor. The grammar is printed as a legend under the box rather than hidden in a help panel.
- **New module `VghLantern__ClientDoc__MarkdownParser__.js`** is the single parse. The screen renderer wraps its runs in spans; the PDF painter draws the same runs with jsPDF. One parse, two renderers, no second interpretation to drift.
- Bold and italic in a PDF meant real work: jsPDF sets one font style per text call, so `WriteRunBlock` measures word by word in each run's own style and packs them into lines by hand. `splitTextToSize` cannot do this, because it takes one string in one style.
- **Migration.** A project already holding paragraph records has them joined with blank lines into the new body and the retired `LetterBlocks` field stripped, so a letter already written comes back word for word rather than being lost or re-seeded from the template.

#### Changed - The terms say it once
- **`{{Vale-Legal-Team-To-Confirm}}` is removed from all 44 clauses**, and the reserved-token machinery with it. Forty-four red markers made the document unreadable and buried the very point they were making.
- **One notice at the end instead**, printed in the critical red, saying the terms have not been reviewed or approved by Vale's legal advisers. It is `ReviewNoticeText` in `Na__Terms__Config.json`; setting `ReviewNoticeEnabled` to false removes both the notice and the Preview and Send warning that accompanies it. One flag, never two things to remember.
- The clauses themselves are unchanged: still 44 subject lines stating what each must cover, still awaiting Vale's wording.

#### Changed - The drawing's terms cell
- **It is a title block cell, not a box beside one.** v0.5.0 put a taller box above the strip; it now sits at the right-hand end of the strip itself, mirroring the logo cell, with the same dividing rule and the QR sized to the strip height. `SheetPdfLayout` no longer solves a rectangle for it at all - the title block keeps its full width and `SheetChrome` solves the cell inside it.
- **The copy reads properly.** Bold "Drawing Terms" over lighter, muted supporting text: "Scan the code or see your document pack for the full terms, limitations and omissions applying to this drawing." This inverts the caption-over-value rhythm of the other cells on purpose - those caption a value the reader is looking for, this one tells them to go and read something, so the instruction leads.
- The placeholder notice line under the code is gone. The placeholder status is recorded in the config note and here.

#### Fixed - The preview was not paginating
- **Flowing documents overflowed one page shell.** A 44-clause terms document ran off the bottom of the paper and kept going, so the preview showed neither where the pages break nor how many there are, which is most of what a preview is for. **This also affected the specification pages**; it had just never been long enough to notice.
- **New module `VghLantern__DocPreview__FlowPaginator__.js`** measures a flowing body and cuts it into real pages. It measures inside a copy of the actual page body, because that box is a flex column with a gap and a plain div measures differently. Blocks taller than a page are broken open recursively, so a 15-clause section splits at a clause boundary and keeps its heading and border on each page rather than overflowing.
- The on-screen footer now prints the same "Page 2 of 7" the file will, using the PDF writer's own `PageNumberFormat`. It can, because the preview finally knows how many pages there are. Pages are built first and stamped second, for the same reason the PDF writer stamps its footers last.

#### Added - The Client Doc columns are draggable
A pointer-driven splitter between the edit and preview columns, bounded to between a quarter and three quarters so neither column can be dragged to nothing. Arrow keys nudge it, because a separator that only answers a pointer is a control some people cannot reach. The position is a per-browser UI preference, so it goes to localStorage rather than onto the project file - nothing about a quotation depends on how wide someone likes their edit column.

#### Files
New: `VghLantern__ClientDoc__MarkdownParser__.js`, `VghLantern__DocPreview__FlowPaginator__.js`.
Changed: `VghLantern__ClientDoc__LetterModel__.js` (body is one string), `LetterEditor`, `LetterScreenRenderer`, `LetterPdfPainter` (run-based emphasis), `ClientDoc__Layout` (splitter), `ClientDoc__Styles`, `Na__ClientDocument__Config.json`, `DocumentTokens` (reserved token removed), `Terms__DocumentModel`, `Terms__ScreenRenderer`, `Terms__PdfPainter`, `Terms__Styles`, `Na__Terms__Config.json`, all four clause markdown files, `SheetChrome`, `SheetPdfLayout`, `Terms__QrLink`, `DocPreview__PageRenderer`, `DocIssueHandler`, `Na__DocPreview__Config.json`, `ProjectSchemaValidator` (LetterBlocks migration), `ProjectFileManager`.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.3 - 04-Aug-2026
### Client Doc tab, a terms and conditions system with citable clause numbers, and a drawing that points at them

#### Added
- **A Client Doc tab**, between Specification and Preview and Send. Two columns: the welcome letter, the project's critical and special terms and the standard section switches on the left, a live document preview on the right. Every edit is a block card with a drag handle, a delete and, on a paragraph that came from the template, a reset. Writes are debounced and flow through `MarkDirty`, so it autosaves exactly like the job notes editor and there is no save button.
- **A welcome letter**, seeded from a template in JSON and then owned by the project. The template is materialised onto the project file the first time the tab opens it, so editing the template changes what the *next* project starts with and never rewrites a letter already sent. Per-block reset is what keeps the template useful after that.
- **A terms and conditions system** in its own `38__System__TermsAndConditions` folder: a markdown clause library, the numbering authority, a screen renderer, a PDF painter and the QR link builder.
- **`VghLantern__AppUtils__QrEncoder__.js`**, a first-party QR encoder. Byte mode, error correction M, versions 1 to 10. No new dependency, because `04__Src__Dependencies__VersionLocked` is a deliberate CDN-independent set and the app is an installable PWA that has to work offline. Verified against the published ISO/IEC 18004 format-information and version-information strings.
- **A flow paginator for the preview.** Flowing documents are now measured and cut into real pages on screen. A forty-clause terms document used to run off the bottom of one page shell and keep going, so the preview showed neither where the pages break nor how many there are.

#### Clause numbering
The rule that everything else follows: **the section number is fixed in config and never moves; the term number renumbers within its section.**

| | |
|---|---|
| Sections | 1 Critical, 2 Special, 3 General and Legal, 4 Payment, 5 Access to Site, 6 Builders Upstand |
| Format | `{section}.{term}`, term zero-padded to 2, giving `1.01`, `4.08`, `5.02` |
| Add a special term | Section 2 renumbers. Nothing else moves. |
| Switch Payment off | Document runs 1, 2, 3, 5, 6. Access is still `5.01`. |

A clause number is a citation. If Payment were section 4 on one document and section 3 on the next because Access happened to be switched off, then "clause 4.08" would mean two different things to two people holding two versions of the same quotation. That is why a switched-off section leaves a gap rather than closing one. `VghLantern__Terms__DocumentModel__.js` is the only place a number is assigned; the editor labels its cards from it, and both renderers print from it.

#### The clause library
Four markdown files under `Na__Terms__Library/`. One blank-line separated paragraph is one clause, lines starting with a chevron are editor notes, and nothing else is parsed. Adding a clause is adding a paragraph.

**The 44 clauses are subjects, not wording.** Each states what the clause must cover and ends with `{{Vale-Legal-Team-To-Confirm}}`. That token is reserved: it is never substituted, it prints in red on screen and on paper, and it raises a Preview and Send warning naming the clauses that still carry it. A warning rather than an error, so an internal draft is still previewable and exportable while the wording is written - `terms:pendingWording` moves into `BlockExportOnError` to make it blocking once the library is finished.

#### Document order
`PageOrder` is now `["welcomeLetter", "drawing", "specification", "terms"]`. **This reverses the previous default**, which put the specification before the drawing.

Toggles in Preview and Send are in two groups. The page-level switches are per-user preferences and persist to `08__LocalUserData` like every other toggle. The per-section terms switches are **document content**, so they live on the project file and are written by the Client Doc tab and this toolbar through the same call. One value, two surfaces, nothing to drift.

#### Changed - Drawing sheet
- **The notes block is gone.** It printed three standing sentences about millimetres, figured dimensions and glazing. Those are now clauses in the terms document, and a summary of three of them beside the views is worse than a pointer to all of them. `VghLantern__DrawingEditor__AnnotationLayer__.js` is deleted, along with the `Notes` rectangle in the layout solve, `BuildNotes` in the chrome, and the `Config__Annotations` block.
- **Job notes are unaffected.** They are stored on `GlobalSettings.JobNotes`, typed in the Specification tab and printed on the specification document under its existing `ShowJobNotes` toggle. Only the drawing sheet's copy of them went.
- **The titleblock gained a terms cell** at its right-hand end, mirroring the logo cell at the left. It is a titleblock cell and not a box parked beside one: same height, same label and value type sizes, same baselines, same dividing rule as every other cell. The field cells divide what is left between the two fixed cells, so they squeeze up as intended.
- The QR is drawn as a **new `Qr` chrome primitive**, not a raster. `SheetChrome` builds one primitive list and renders it to SVG and to jsPDF, so the code is vector on screen and vector in the file, and inherits that rule for free. Horizontal runs of dark modules are merged into single rectangles first, which takes a 37-module symbol from 688 marks to 375.

#### Config
- `Na__ClientDocument__Config.json` - letter template, editor limits, letter typography.
- `Na__Terms__Config.json` - the section table with its fixed numbers, the numbering format, the clause library path, terms typography, and the drawing QR block.
- `Na__DocPreview__Config.json` - new `PageOrder`, two new toggle defaults and labels, five new issue messages.
- `Na__DrawingEditor__Config.json` - `Config__Annotations` deleted whole; the four orphaned `SheetStyle` note keys replaced by a note explaining that the terms cell has no styling of its own.

**The QR address is a placeholder.** `TermsQrBaseUrl` is `http://localhost:8006/VghLantern__App__.html`, chosen so the printed code is scannable and testable today rather than dead until a client portal exists. Replacing it with the hosted Vale terms URL is the whole migration - no JS anywhere knows the address. The app reads `?doc=terms&project={code}` back at boot, opens the named project and lands on its terms, and `VghLantern__Terms__QrLink__.js` both builds that link and answers it so the two cannot drift.

**Size warning, recorded in config as `QrScanSizeNote`.** At the default 10 mm titleblock height the code prints about 8.8 mm square. The default localhost URL produces a version 5 symbol, giving a 0.24 mm module, which is below what most phone cameras resolve reliably from a printed A3 sheet. Two levers, neither of which needs code: raise `Sheet.TitleBlockHeightMm` from 10 to about 16, or shorten the base URL. The hosted address is expected to be far shorter, which on its own drops the symbol to version 2 or 3 and roughly doubles the module size.

#### Files
New: `VghLantern__AppUtils__QrEncoder__.js`, `VghLantern__AppUtils__DocumentTokens__.js`, the eight `37__System__ClientDocumentMode` modules, the seven `38__System__TermsAndConditions` modules plus four markdown clause files, `VghLantern__DocPreview__FlowPaginator__.js`.
Deleted: `VghLantern__DrawingEditor__AnnotationLayer__.js`.
Changed: `VghLantern__App__.html`, the CSS index, `ConfigLoader`, `ModeManager`, `Init`, `ProjectSchemaValidator` (new `VghLantern__ProjectFile__ClientDocument` block), `ProjectFileManager`, `SheetManager`, `SheetPdfLayout`, `SheetChrome`, `DocumentState`, `PageRenderer`, `PdfExporter`, `DocIssueHandler`, `MenuDataHandler`, the service worker (`.md` added to the network-first pattern).



# ---------------------------------------------------------
## Vale__LanternDesigner v0.1.1 - 04-Aug-2026
### One drawing renderer and one PDF writer: the Drawing Editor sheet is now the drawing everywhere

#### Fixed
- **Preview and Send drew its own version of the drawing.** It laid out its own view grid from raw config, drew its own frame boxes and caption strips at its own stroke widths and greys, and drew its own titleblock with no Vale logo and equal-width columns. That was a second description of a sheet that already had one, and the two had drifted: `VghLantern__PdfExporter__SlotRect` re-derived the grid straight from `Columns`, `Rows` and `GutterMm`, so it **ignored gutter share drags entirely and did not reserve the notes band**. Drag a gutter in the Drawing Editor and nothing moved on the Preview and Send page or in its export. The drawing page is now the composed Drawing Editor sheet, baked in whole.
- **The two surfaces baked the same views at different fidelities.** The Drawing Editor rasterised at PNG 12 px/mm; Preview and Send rasterised the identical SVG at JPEG 6 px/mm quality 0.92, which haloes thin dark linework into grey. One density and one format now, PNG at `DrawingEditor.PdfExport.RasterPixelsPerMm`.
- **`{lanternTitle}` had never resolved in a Preview and Send filename.** `PdfMetadataResolver` looked the identity block up under `VghLantern__Lantern__Identity__Config`; every project file on disk uses `Lantern__Identity__Config`. The token, and the lantern name in the PDF keywords, silently came out empty. Tokens now come from `TitleBlockRenderer__ResolveFields`, which is the resolver the titleblock printed on the drawing already uses, so a file is named from the values printed inside it.
- **A latent rotated-MediaBox bug.** jsPDF rewrites the format array when the orientation string disagrees with the dimensions: ask for landscape with `[210, 297]` and you get a 297 x 210 page. The old exporter passed a config orientation string alongside an explicit size, which happened to agree only because `DescribePage` pre-swapped the axes. The writer now derives orientation from `WidthMm >= HeightMm` for every page including overflow pages, so the two cannot contradict each other.

#### Changed
- **One PDF writer for the whole application.** `VghLantern__PdfWriter__Document__Write(pages, options)` takes an ordered list of page descriptors, each carrying its own paper size, and opens, foots and saves the file. Both routes are now descriptor lists: the Drawing Editor's Download PDF is `[drawingSheet]`, and Preview and Send is `[specification, ..., drawingSheet]`.
- **A Preview and Send document is a mixed-size PDF.** The drawing page takes the Drawing Editor's own paper, so a default project exports A4 portrait schedules followed by an A3 landscape drawing sheet in one file. Set the Drawing Editor to A1 and the drawing page is A1, with the schedules still A4. Per-page paper meta is a property of the descriptor, so a future Terms and Conditions page is a descriptor away.
- **One HTML sheet builder.** `SheetSurface__BuildHtml` builds the sheet for the Drawing Editor (empty frames it mounts live views into, gutter handles armed) and for Preview and Send (composed views baked in, inert). Same layout, same chrome overlay, same frame rectangles.
- **One view framing function.** `SheetSurface__FrameViewMarkup` rewrites a serialised view's viewBox to span exactly (body rectangle x denominator) of model space. The screen preview and the PDF rasteriser both call it, so a view shows the same model window on the sheet, in the preview and in the file. It also sizes the SVG explicitly, which detaches a static preview from the Env2d stylesheet that was still styling it as a live pannable viewport, grab cursor and all.
- **The four Preview and Send view toggles are now one Drawing Sheet toggle.** With the sheet baked whole, switching one view off would leave a hole in a fixed 2x2 grid rather than reflowing it. Which views appear is decided where the sheet is composed. A user file written before this still carries the four old keys; they are simply not read, and `ShowDrawingSheet` falls back to its config default, so an old file heals itself on the first toggle.
- **No footer on a drawing sheet page.** The titleblock is the sheet's identification, and a running footer printed against the drawing border reads as a defect. Numbering still counts every physical page, so "Page 3 of 5" on the document pages stays truthful. The on-screen preview reads the same footer block the writer stamps from, so what is previewed is what is written.
- The paper selector is labelled **Document Paper**, because it now sizes the specification pages only.

#### Removed
- `VghLantern__DrawingEditor__ViewportFrame__.js` - the frame markup moved into `SheetSurface` and the sheet size table into `SheetPdfLayout`, which is the module that solves every other paper rectangle. Nothing was left.
- `VghLantern__DocPreview__PdfMetadataResolver__.js` - merged into `VghLantern__PdfWriter__Metadata`, so there is one filename sanitiser rather than two with identical regexes.
- The drawing half of `DocPreview__PdfExporter` (`SlotRect`, `DrawViewSlot`, `DrawTitleBlock`, `RenderDrawingPage`, `RasteriseSvg`, `LoadSvgImage`, `StampFooters`) and the drawing half of `DocPreview__PageRenderer` (`ResolvePrintedSlots`, `BuildViewFrame`, `BuildDrawingBody`).
- `TitleBlockRenderer__BuildMarkup` / `__Render` / `__BuildLogoCell` / `__BuildFieldCell` and `AnnotationLayer__BuildMarkup` / `__Render` - the HTML titleblock and notes block that only Preview and Send used. Both modules keep the part that was always shared: what the values are.
- 170 lines of `DocPreview` CSS: the view grid, view frames, view labels, the titleblock host and every `.VghLantern__Sheet__TitleBlock*` and `.VghLantern__Sheet__Notes*` rule. The sheet arrives styled by the Drawing Editor stylesheet.
- Verified-dead exports: `ScaleManager__ModelMmToPaperMm`, `ScaleManager__PaperMmToModelMm`, `SheetPdfLayout__MeasureNotesBand`, `SheetPdfLayout__PageSize`, `DocumentState__ResetToDefaults`, `ViewportFrame__SlotAttribute`, and `SheetChrome__Build` / `__MeasureTextMm` / `__Style` demoted to internal.
- `SheetChrome__Style`'s fallback to a duplicate set of colours and stroke widths under `PdfExport`, and those five config keys. A colour could be changed in `SheetStyle`, the obvious place, and silently overridden from the other block.

#### Config
- **New** `02__Src__AppModules/45__System__PdfDocumentWriter/Na__PdfWriter__Config.json`, ConfigLoader section `PdfWriter`. Holds the document unit and compression, the footer (text, format, type size, insets, colour, and `SkipOnPageKinds` which is how a drawing sheet opts out), and the writer's failure messages.
- `Na__DocPreview__Config.json`: `DrawingSheetOrientation`, `JpegQuality` and `RasterPixelsPerMm` removed, along with `FooterText`, `ShowPageNumbers` and `PageNumberFormat` which now live in the writer config. The four `DefaultShow<view>` toggles collapse to `DefaultShowDrawingSheet`. Six values the old exporter hardcoded in JS are now keys: `LineSpacing`, `TableCellPaddingMm`, `SectionGapMm`, `FooterReserveMm`, `HeadingColour`, `BodyTextColour` and `UserWarningColour`. Added `DocumentAuthor` and `PaperSizeLabel`.
- `VghLantern__AppData__UserMenuConfig__Defaults__.json`: the four drawing-view keys replaced by `...__ShowDrawingSheet`.
- The export refusals now read `EmptySelectionMessage` and `NoDrawingSheetMessage` out of the existing `Config__Issues` block rather than carrying their own JS copies of that copy. The banner above the toolbar and the toast that refuses the export therefore say the same thing in the same words, and changing either is one JSON edit.

#### Files
- **New** `45__System__PdfDocumentWriter/` - `Na__PdfWriter__Config.json`, `VghLantern__PdfWriter__Document__.js`, `VghLantern__PdfWriter__Metadata__.js`
- **New** `VghLantern__DrawingEditor__SheetSurface__.js` - the one HTML sheet builder and the shared view framing
- **New** `VghLantern__DrawingEditor__SheetPdfPainter__.js` - the one drawing sheet PDF painter
- **New** `VghLantern__DocPreview__SpecificationPdfPainter__.js` - the flowing specification pages, moved out of the exporter
**Reshaped, with before and after:**

| File | Before | After |
|---|---:|---:|
| `VghLantern__DocPreview__PdfExporter__.js` | 722 | 198 |
| `VghLantern__DocPreview__PageRenderer__.js` | 536 | 500 |
| `VghLantern__DocPreview__Styles__Main__.css` | 555 | 385 |
| `VghLantern__DrawingEditor__SheetPdfExporter__.js` | 423 | 99 |
| `VghLantern__DrawingEditor__SheetManager__.js` | 1304 | 1172 |
| `VghLantern__DrawingEditor__TitleBlockRenderer__.js` | 257 | 143 |
| `VghLantern__DrawingEditor__AnnotationLayer__.js` | 197 | 144 |

`PageRenderer` barely moves on line count but changes character entirely: the drawing page went from ~110 lines of its own grid, frames and titleblock host to one call into `SheetSurface`, and the room went into the two page shells and the shared footer.

**Also touched:** `VghLantern__DrawingEditor__SheetPdfLayout__.js` (owns the sheet size table now), `VghLantern__DrawingEditor__SheetChrome__.js`, `VghLantern__DrawingEditor__ViewPlacement__.js`, `VghLantern__DrawingEditor__ScaleManager__.js`, `VghLantern__DocPreview__DocumentState__.js`, `VghLantern__DocPreview__MenuDataHandler__.js`, `VghLantern__AppCore__ConfigLoader__.js` (`PdfWriter` overlay and section accessor), `VghLantern__App__.html` (script manifest), `Na__ServiceWorker__VghLantern.js` (cache token to `2026-08-04-1`).

#### Verification
Static only - the app was not run as part of this change. Checked: every JS file parses, every JSON config parses, all 97 script tags in `VghLantern__App__.html` resolve to files on disk, every module in the three touched folders is loaded by the app, no dangling reference to any removed function survives anywhere in the tree, and no module still reads a config key this entry deleted.

#### Known limitations
- **Browser Print cannot honour mixed page sizes.** `window.print()` applies one paper size to the whole job, so a document whose drawing sheet is A3 while its schedules are A4 prints the drawing scaled to the chosen paper. This is pre-existing and unchanged. Export PDF is the route that keeps each page on its own paper at true size.
- **Three version numbers disagree** and this entry did not change any of them: the DEVLOG runs a `v0.0.x` series, `VghLantern__Application__Config__AppVersion` says `0.4.0`, and recent commit subjects say `v0.4.7`.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.18 - 31-Jul-2026
### A new project is created with its first roof lantern already in it

#### Fixed
- **A brand new project opened on an empty configurator.** `BuildNewProjectData` created the project with an empty lantern schedule, and the editor only selects a lantern when the schedule holds one (`EnsureLanternSelected` returns early on a zero length array), so `currentLanternIndex` stayed at `-1` and the control panel rendered its "nothing selected" state. The project looked broken on the way in and only came good after a reload and a reopen. Creating a project now seeds Lantern 1 with it, so the configurator is populated the moment the New Project modal closes.

#### Changed
- The seed lantern is **3000 x 2000 mm**, and every other value on it matches the Glebe House lantern: Hipped Ridge at 22.5 degrees, 25 mm eaves projection, 390 mm target bar spacing on `PRF_GLB0001`, `PRF_RDG0001` ridge and `PRF_HIP0001` hips, `VGH_FIN0001` finials on `VGH_FIN0101` bases at the ridge ends, a 150 mm builders upstand at 110 mm wall with a 75 mm base frame, and Vale Painted Hardwood in RAL 7016 Anthracite Grey with Double Glazed Laminate Over, clear. A new project therefore starts on a real, buildable Vale lantern rather than on schema defaults.
- The seed is written in the **project file's own lantern schema** and merged block for block over `BuildDefaultLantern`, so it is always a fully formed lantern block, any key left out of the template keeps its schema default, and the identity Id stays generated per lantern rather than copied from config.

#### Config
`VghLantern__AppConfig__Main__.json` -> new `VghLantern__NewProject__SeedLantern__Config` block: `SeedLanternOnCreate` (true) switches seeding on, `LanternTemplate` holds the lantern itself. This is the only place the seed values exist; changing what a new project starts as is a JSON edit. Reachable as ConfigLoader section `NewProjectSeed`.

#### Files
- `VghLantern__AppConfig__Main__.json` - seed lantern block
- `VghLantern__AppData__ProjectFileManager__.js` - `BuildSeedLanterns` and `ApplySeedTemplate`, called from `BuildNewProjectData`
- `VghLantern__AppCore__ConfigLoader__.js` - `NewProjectSeed` section accessor


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.17 - 31-Jul-2026
### Pitch annotation measured from the eaves corner, with real terminators and sheet-consistent text

#### Fixed
- **The pitch angle was drawn from the middle of the hip.** The vertex sat at the hip midpoint, so the arc and the value floated halfway up the slope with the angle's horizontal leg hanging in mid-air over the glazing. A pitch is the angle between the eaves and the rafter, and it exists at the corner where the hip springs. The vertex now sits on that corner in every elevation.
- **The terminator ticks were invisible because they were drawn along the arc.** The tick direction was taken as perpendicular to the *radius*, which is the arc's own tangent - so each "tick" simply extended the arc by 60 mm and no terminator appeared at either crossing. The Vale terminator is a 45 degree slash **across** the dimension line, and on an angular dimension the dimension line is the arc, so the tick now sits at 45 degrees to the local tangent. Same glyph as a linear dimension, rotated to suit.
- **The arc was a fixed 960 mm regardless of the lantern.** One hardcoded radius had to serve a 1200 mm hip and a 4000 mm one, so it overwhelmed small hip triangles and looked lost on large ones. Radius is now a fraction of the hip's drawn length in the active view (`AngleArcRadiusFactorOfHip`, 0.42), between JSON-owned min and max rails that exist only for legibility at 1:50.
- **The bisector was computed as `atan2(slope) / 2`, which is only right when the slope rises to the right.** On a mirrored silhouette that put the label roughly beneath the vertex rather than inside the wedge. The bisector is now taken between the two legs properly, so both hands work.

#### Changed
- **The pitch value is sized from the sheet, not from the geometry.** It was a fixed 115 mm against 85 mm dimension text, so it already read as oversized; sizing it off the available wedge instead made that worse, pushing it to 160 mm on a 3000 mm elevation. A value that scales with the lantern shouts on a big one and whispers on a small one when every other number on the sheet is one height. It now takes `TextFontSizeMm` x 0.95 (81 mm) and is only ever allowed to **shrink** from there, never grow, and never below 0.70x.
- **Space for the label is found by moving it, not by resizing it.** The wedge widens with distance from the corner, so on a shallow pitch or a small lantern the value slides out along the bisector to where the room is, capped at `AngleTextMaxStationFactorOfHip` (0.82) of the hip run so it can never drift past the ridge. Only if the capped station still cannot clear it does the text shrink. In practice it holds full size down to about 12 degrees and down to a 1500 x 900 lantern.
- **Terminator ticks are the sheet's tick length**, off `TerminatorLengthMm` rather than a fraction of the arc, so angular and linear dimensions carry the same terminator at the same size.
- **The horizontal leg is no longer stroked by default.** With the vertex on the eaves, that leg *is* the eaves line, already drawn - the witness stroke only painted annotation red over black. `AngleShowBaselineLeg` (default `false`) restores it for any sheet that wants the leg restated.

#### Config
Replaces `AngleArcRadiusMm`, `AngleTextFontSizeMm`, `AngleTextOffsetFromSlopeMm` and `AngleTickLengthMm`, which were absolute millimetre values that could not scale. `Na__Env2d__Config.json` -> `AngleArcRadiusFactorOfHip` (0.42), `AngleArcRadiusMinMm` (160), `AngleArcRadiusMaxMm` (900), `AngleTextSizeFactorOfDimensionText` (0.95), `AngleTextSizeMinFactorOfDimensionText` (0.70), `AngleTextHeightFactorOfWedge` (0.55), `AngleTextOffsetFactorOfRadius` (0.12), `AngleTextMaxStationFactorOfHip` (0.82), `AngleTickLengthFactorOfTerminator` (1.0), `AngleShowBaselineLeg` (false). `AngleBaselineOverrunFactor` (1.15) is unchanged and now only applies when the leg is switched on.

#### Files
- `VghLantern__Env2d__DimensionRenderer__.js` - vertex at the springing point, oblique terminator ticks, sheet-sized label, slide-not-shrink placement, bisector fix
- `Na__Env2d__Config.json` - angle block replaced with factors tied to the sheet's own text and tick sizes


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.16 - 31-Jul-2026
### Working datum is now the top of the builders upstand, and the key reports levels

#### Changed
- **The setting-out datum is the top of the builders upstand, and it is zero.** Every reported level is now signed from it. On a 150 mm upstand with a 75 mm base frame:

| Level | From datum |
|---|---|
| Ridge | `+544.7 mm` |
| Top of framework at eaves | `+75 mm` |
| **Top of builders upstand** | **`0 mm`** |
| Top of roof deck | `-150 mm` |
| Glazing plane (sloped) | `+75 to +544.7 mm` |

  The solver keeps working in a model space whose zero is the roof deck, because that is where it builds upward from. That is an implementation origin, not a working one. On site the top of the upstand is the surface Vale's framework lands on - the last thing built by others, the first thing Vale touches - so it is the level a fitter measures from and a saw is set to.

- **Nothing moved.** Geometry keeps its solver coordinates exactly; only the reported levels changed frame. Every datum now carries **both** `LevelMm` (solver coordinates, so the checks still compare against what the solver actually publishes) and `RelativeLevelMm` (working coordinates, for reading). All 14 datum checks still pass unchanged.
- Datum rows in the key are **ordered highest first**, so the block reads as a level schedule rather than in build order. The zero row is weighted to read as the reference it is.
- A sloped datum has no single level, so the glazing plane reports the **range** it spans rather than nothing.
- `Deck Datum` relabelled **`Top of Roof Deck`**, matching how the level is described on site.

#### Fixed
- **The right-hand column of the key was reporting stamped dash segments, which is meaningless and looked like a measurement.** A dashed datum is cut into hundreds of dashes, so "Top of Builders Upstand Datum ... 743" was counting dashes. The column now reports what the row is actually about: a datum reports its level in mm, a construction triangle reports how many of that triangle exist, a centreline reports how many members it traces.

#### Files
- `VghLantern__Geometry__SettingOutModel__.js` - datum origin, relative levels and ranges, level ordering
- `VghLantern__Env3d__SetOut__Builder__.mjs` - manifest carries levels and instance counts instead of segment counts
- `VghLantern__Viewport3d__SetOutLegend__.js`, `VghLantern__Viewport3d__Styles__Main__.css`, `Na__Env3d__Config.json`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.15 - 31-Jul-2026
### Setting Out key moved to the top right and enlarged for reading at distance

#### Changed
- **Setting Out key** repositioned from bottom left to **top right**, diagonally opposite the Display and Views controls. As well as separating the two panels, this keeps the key clear of the hover readout, which follows the cursor over the model and could previously land on top of it.
- Panel widened 320px to **400px**, capped at `34vw` so it never eats the viewport on a narrow window.
- Max height now runs the full viewport less the top and bottom margin rather than 55%, so all thirteen line classes plus the datum checks fit without scrolling on a normal screen.
- Body text raised from Small to **Standard** (12px to 14px at the 0.9 UI scale). Row padding and section gaps roughly doubled. The key is read while comparing a colour against linework several metres away in the model, not skimmed.
- Colour swatches widened 34px to **52px**, stroke 2.5 to 3.

#### Fixed
- The swatch `viewBox` was `0 0 34 8` and had to be re-proportioned to `0 0 52 10` alongside the CSS box. Widening the box alone would have letterboxed the line rather than filling the wider column, because the default `preserveAspectRatio` centres and fits. Dash arrays lengthened to suit; dash-dot in particular needed the extra room to still read as dash-dot rather than as two dashes.

#### Confirmed working
First run against a real lantern reports **14 of 14 datum checks agreeing within 0.5 mm**, with all thirteen line classes drawing and the hover readout still resolving individual glazing panels while in Setting Out mode.

#### Files
- `VghLantern__Viewport3d__Styles__Main__.css`, `VghLantern__Viewport3d__SetOutLegend__.js`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.14 - 31-Jul-2026
### Setting Out mode: see the datums and construction triangles the factory cuts to

#### Added
- **Display toggle** in the 3D View overlay, three states: **Model** (as before), **Model + Setting Out** (the model ghosted with the linework over it), **Setting Out** (linework alone).
- **Construction and datum linework** drawn as screen-thick coloured lines, to the stated key:
  - Glaze bar centre lines - **purple, solid**
  - Roof and hip-end construction triangles - **yellow, dotted**
  - Hip construction triangles - **green, dotted**
  - Ridge datum - **red, dash-dot**
  - Top of builders upstand / top of framework at eaves / deck / glazing plane datums - own hues, dash-dot and dashed
- **Setting Out key** panel, bottom left, built from what was *actually drawn* rather than a hardcoded list, so a line class switched off in config leaves the key by itself.
- **Datum checks.** Every level and triangle is drawn from real solved member end points, then compared against the scalar the solver publishes for it. Disagreements are listed on screen with the delta. This is what makes the mode an audit of the engine rather than a picture of it.

#### The naming rationalisation
Three classes of geometry had all been called some variant of "line", "geometry" or "skeleton". They are now named apart and cannot be confused:

| Class | Means | Wrong means |
|---|---|---|
| `Solid3d` | mesh geometry the user sees and a snapshot captures | a bad-looking render |
| `Construction` | the derivation triangles - run, rise, hypotenuse | a datum lands in the wrong place |
| `Datum` | a named level or plane the factory sets to | wrong metal |
| `Centreline` | a member axis; where construction becomes solid | a profile registers to the wrong line |

Entity keys are three stage, same delimiter style as the config JSON: `<Class>__<Family>__<Item>` - `Datum__Upstand__TopLevel`, `Construction__Roof__PitchTriangle`, `Centreline__GlazeBar__Set`.

**The naming IS the styling.** A line's appearance is looked up by `<Class>__<Family>`, composed from the entity's own fields. There is no mapping table between geometry and appearance to drift, and adding a datum family plus a config style is the whole of adding a line class.

#### Scene groups renamed and centralised
`skeleton` / `glazing` / `components` / `highlight` became `solid3d__frame` / `solid3d__glazing` / `solid3d__components` / `overlay__highlight`, plus the new `setOut__lines`. The old name `skeleton` held **every solid mesh in the model** while reading as though it held setting-out linework - the exact confusion this release resolves.

The names and the meaningful *sets* of them are now exported from SceneManager. Four separate lists previously spelled these as literals (the stack, the rebuild clear, the hover picker's raycast roots, the highlight layer's ghosting sweep) and forgetting any one failed silently.

#### Why dash patterns are stamped into geometry
The vendored `LineMaterial` dash mode was rejected on four specific grounds: it cannot draw dash-dot at all (one dash length, one gap); dash phase accumulates across disjoint segments in one buffer; dashed lines lose their end caps; and the vendor source carries an unresolved defect note on its dash handling. Patterns are instead cut into discrete segments in real millimetres, so every line type is ordinary solid geometry with caps intact and no phase management. Lengths being in model mm means they scale with the lantern, as drawn linework does.

#### Files - new
- `04__MathUtils__LanternGeometry/VghLantern__Geometry__SettingOutModel__.js` - the published datums, triangles, centrelines and checks. **Additive**: renames nothing, changes no existing published number.
- `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__SetOut__DashStamp__.mjs` - line types cut into segments
- `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__SetOut__LineFactory__.mjs` - the only place the fat-line addon is touched
- `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__SetOut__Builder__.mjs` - model to linework
- `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__DisplayMode__.mjs` - the three-state mode
- `25__System__Viewport3dMode/VghLantern__Viewport3d__SetOutLegend__.js` - key and check results

#### Files - changed
- `VghLantern__Env3d__SceneManager__.mjs` - group vocabulary exported, `setOut__lines` group added
- `VghLantern__Env3d__RenderPipeline__.mjs` - builds setting out alongside the solid model; display mode API; snapshot guard
- `VghLantern__Env3d__PickIndex__.mjs`, `__HighlightLayer__.mjs` - consume the shared group sets
- `VghLantern__Viewport3d__Controls__.js`, `__Layout__.js`, `__Styles__Main__.css`, `VghLantern__App__.html`, `VghLantern__Env3d__ConfigAccess__.mjs`

#### Config
- `Na__Env3d__Config.json` → new `VghLantern__Env3d__Config__SetOut`: master switch, per-class gates, check tolerance, depth test, the four named dash patterns in mm, and all thirteen line styles.
- `DedicatedViewportMode` → `ShowDisplayModeToggle`.

#### Drawing safety
Setting out is **never** captured into a snapshot. `BeginCapture` forces the surface to Model mode and restores after, because the Drawing Editor prefers the live 3D View surface for its sheet viewports.

#### Two defects this surfaced, neither fixed here
1. **`Meta.HipLengthMm` and `HipAngleDegrees` are wrong on a rectangular Pyramid.** `RoofPitchCalculator` hardcodes the hip run as `HipRun(shortRun, shortRun)`, valid only when the hip's two plan components are equal. A Pyramid forces `ridgeHalfLength = 0`, so the true components are `(eavesHalfLong, eavesHalfShort)`. At 2400 x 1600, 25 degrees that is a **295.69 mm error**. Cut lists are safe because `QuantityTakeoff` sums real member lengths, but any annotation quoting `Meta.HipLengthMm` is wrong. **The new Hip length check catches this on screen.** Left unfixed because correcting it changes published numbers on drawings already issued.
2. **2D and 3D place a profile cross-section differently.** 3D lands outline `(0,0)` on the centreline with the section above it; 2D discards the outline entirely and draws a symmetric band of the section's *width* straddling the line. They agree only in plan and only for an x-symmetric outline. Masked today because `ProfileTrace.Enabled` is false. Relevant directly to adding real authored profiles - see the profile origin note below.

#### Note for authoring real profiles
The convention "y = 0 is the registration line, section lives in +Y" is asserted only in prose in each asset's `OriginNote` and demonstrated only by the fallback rectangle. **Nothing validates or normalises it.** A section authored with y centred (say -55 to +55) will sweep half its depth below the centreline silently, and will not change the 2D view at all. Also: `ProfileSweep` reads only lowercase `x`/`y`, while the Component Index preview accepts `X_mm`/`Y_mm` - a profile exported with the capitalised keys previews correctly and then sweeps to NaN.



# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.13 - 31-Jul-2026
### Pitch arc size is JSON-owned, and local config fetches never cache

#### Fixed
- Pitch angle arc radius is controlled only by `Na__Env2d__Config.json` → `AngleArcRadiusMm` (960). The JS no longer invents a fallback radius and no longer clamps against hip length, so the JSON value is what you see.
- Baseline overrun factor moved out of JS (`1.15` magic number) into `AngleBaselineOverrunFactor` in the same JSON block.
- ConfigLoader now fetches every JSON file with `cache: 'no-store'`, and the local Flask/stdlib server sets `Cache-Control: no-store` on all responses. Stale browser-cached config was the main reason arc-size edits looked like they did nothing.

#### Philosophy (enforced)
- Tunable numbers live in JSON. JS reads via `ConfigLoader.RequireNumber` / `RequireString` / `RequireBoolean` and must not hardcode a parallel default for any key that belongs in config.

#### Config
- `Na__Env2d__Config.json` → `AngleArcRadiusMm` (960), `AngleTickLengthMm` (70), `AngleTextFontSizeMm` (115), `AngleTextOffsetFromSlopeMm` (80), `AngleBaselineOverrunFactor` (1.15).

#### Files
- `Na__Env2d__Config.json`, `VghLantern__Env2d__DimensionRenderer__.js`, `VghLantern__AppCore__ConfigLoader__.js`, `VghLantern__FlaskServer__Localhost__.py`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.12 - 31-Jul-2026
### Lantern Info: naming + delete, and staff Warnings & Comments

#### Added
- **Lantern Info** section (new, open by default) on every lantern tab:
  - **Lantern Name** field overrides the sequential "Lantern 1" / "Lantern 2" label used on the tab strip, the Specification schedule and every downstream document. Leaving it blank restores the sequential label rather than printing an empty name.
  - **Delete Lantern** button under a "Danger Zone" heading. Only rendered when the project holds more than one lantern - a project must always keep at least one - and routes through a confirmation modal before Layout splices the lantern out and re-selects a neighbour.
- **Warnings and Comments** section with two free-text fields:
  - **Warning (appears on documents)** - printed in red on the Specification document (on-screen, Preview and Send, and the exported PDF) for anything the automatic manufacturability checks cannot catch, e.g. a site access or delivery constraint. Also surfaces as a red "Document Warning" badge in the live editor warnings strip, ranked above the automatic checks because a human flagged it - but it never blocks issue, since the app cannot judge free text.
  - **General Comments (internal only)** - staff coordination notes that are never printed on any document.
- Shared `VghLantern__AppCore__ConfirmModal__` module wrapping the existing `#VghLantern__Modal__Root` overlay behind a single `Show({ Title, Message, ConfirmLabel, Danger, OnConfirm })` call, so new destructive actions do not need to hand-roll modal wiring.
- Three new control-panel primitives so section builders are no longer limited to sliders/dropdowns: `text` (single-line, debounced commit), `textarea` (multi-line, debounced commit) and `button` (optional `VisibleWhen` + `Confirm`).

#### Why the text controls needed a debounced commit path
Every other control commits on `change` and lets ControlPanel do a full structural re-render, because a slider or dropdown only fires occasionally. A textarea firing that same re-render on every keystroke would drop focus mid-word. `CommitValue` now excludes `text`/`textarea` from its "structural" check, and input on those roles queues a debounced commit (`TextCommitDebounceMs` in `Na__LanternEditor__Config.json`) flushed early on `focusout`, matching the existing pattern in `VghLantern__Specification__JobNotes__.js`.

#### Changed
- `Na__LanternEditor__Warnings__.json` gains a `userWarning` severity (Rank 4, `BlocksIssue: false`, label "Document Warning") - ranked above the rule-based severities since a person wrote it, but never gates issue the way `error` does.
- Project schema now normalises a `Lantern__Notes__Config` block (`DocumentWarning`, `InternalComments`) on every lantern, old and new.
- Specification `DocumentModel` carries a `DocumentWarning` per lantern entry and a document-level `UserWarnings` list (`"Title: message"`, same shape as the existing rule-based `Warnings`). All three Specification surfaces - the on-screen ScheduleRenderer, the Preview/Send print-faithful renderer, and the PdfExporter - print `UserWarnings` in red immediately above the existing orange rule-based warnings, so the human-flagged note reads first.
- `PdfExporter__WriteHeading` / `WriteParagraph` take an optional `colorRgb` override (defaults unchanged) so the PDF's new "Document Warnings" block can print red without a parallel set of drawing helpers.

#### Files - new
- `VghLantern__AppCore__ConfirmModal__.js`
- `VghLantern__LanternEditor__Section__LanternInfo__.js`
- `VghLantern__LanternEditor__Section__WarningsAndComments__.js`

#### Files - changed
- `VghLantern__AppUtils__ProjectSchemaValidator__.js` - `Lantern__Notes__Config` normalisation
- `VghLantern__LanternEditor__ControlDescriptors__.js` - `text` / `textarea` / `button` types, new section registrations
- `VghLantern__LanternEditor__ControlPanel__.js` - text/textarea/button rendering, debounced commit, action button + Confirm wiring
- `Na__LanternEditor__Config.json` - `TextCommitDebounceMs`, `lanternInfo` and `warningsAndComments` sections
- `VghLantern__LanternEditor__Layout__.js` - `DeleteLantern`
- `Na__LanternEditor__Warnings__.json`, `VghLantern__LanternEditor__WarningSystem__.js` - `userWarning` severity and collector
- `VghLantern__LanternEditor__Styles__Main__.css` - text input / textarea / button (incl. danger variant) / user-warning badge styles
- `VghLantern__Specification__DocumentModel__.js` - `DocumentWarning` field, `CollectUserWarnings`, `UserWarnings`
- `VghLantern__Specification__ScheduleRenderer__.js`, `VghLantern__Specification__SectionManager__.js`, `VghLantern__Specification__Styles__Main__.css` - `BuildUserWarnings` and red on-screen styling
- `VghLantern__DocPreview__PrintDocumentRenderer__.js`, `VghLantern__DocPreview__Styles__Main__.css` - `BuildUserWarnings`, red heading modifier
- `VghLantern__DocPreview__PdfExporter__.js` - colour param on `WriteHeading` / `WriteParagraph`, Document Warnings block
- `VghLantern__App__.html` - new script tags


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.11 - 31-Jul-2026
### Local dev server: HTTP/1.1 keep-alive stops ERR_NO_BUFFER_SPACE on load

#### Fixed
- Chrome intermittently failed a random `<script>` request on startup with `net::ERR_NO_BUFFER_SPACE`. The app boots via ~90 individual `<script>` tags, and the dev server's request handler never set `protocol_version`, so it defaulted to HTTP/1.0 and opened + closed a brand-new TCP socket for every single file. That rapid socket churn exhausts Windows' socket buffer space; whichever request lost the race got reported as a network error even though the file itself was never missing or broken.
- `Na__Server__RequestHandler` now sets `protocol_version = "HTTP/1.1"`, so the browser reuses a handful of persistent connections for the whole page load instead of opening one per file. Every response path already sent `Content-Length` (required for safe keep-alive framing), so no other handler logic needed to change.
- `do_OPTIONS` now sends an explicit `Content-Length: 0` on its 204 response, removing any ambiguity for keep-alive clients.

#### Changed
- Listen backlog raised via a new `Na__Server__HttpServer(ThreadingHTTPServer)` subclass (`request_queue_size = 128`), giving the initial page-load burst of concurrent connections more headroom.

#### Verified
- Restarted the local server and fired all ~90 script/style requests from `VghLantern__App__.html` concurrently (`curl --parallel`) - all returned `200`. A sequential multi-request `curl` trace confirmed a single TCP connection now serves multiple files instead of one connection per file.

#### Files
- `VghLantern__FlaskServer__Localhost__.py`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.10 - 31-Jul-2026
### 3D View: hover to isolate and inspect any object in the model

#### Added
- **Hover inspection** in the 3D View tab. Moving the cursor over the model picks out the single object beneath it and reads the rest of the lantern back, so the thing under the cursor is unmistakable while the model around it still reads as a lantern.
- Three shading tiers: the **instance** under the cursor in full accent, its **siblings** (every other member of the same role) in a mid accent, and **everything else** ghosted.
- A **cursor-following readout panel** naming the object and listing its figures: member id, length, slope, instances in the model, total length, profile name and id, section size, material and finish. Glazing panels report slope, gross area, pitch, panel count, total gross area, glazing spec and tint. The base assembly reports height, wall thickness, outer size, reveal and perimeter. Placed components report anchor, asset, overall height and whether what is drawn is the authored GLB or the placeholder.
- **Click to pin.** A pin locks both highlight and panel so the model can be orbited right around a member while its figures stay on screen. Click it again, click empty space, or press Escape to release. A press that travels past the click tolerance is an orbit drag and never pins.

#### Why it needed new plumbing
The mesh builders merge every member of a role into **one** mesh - that is what keeps a sixty bar lantern at one draw call - so a raycast against it reports *the glazing bars*, not *bar 7*. Each merged mesh now carries a table of which triangle span belongs to which solver record, binary searched at pick time. The instance highlight is sliced straight out of that same buffer rather than re-swept, so it matches what is on screen to the vertex and needs no async profile load.

#### Files - new
- `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__PickIndex__.mjs` - span tables and hit resolution
- `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__InspectStats__.mjs` - naming and figures, composed at hover time from live config
- `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__HighlightLayer__.mjs` - the three shading tiers
- `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__HoverInspector__.mjs` - pointer, raycast and pin controller
- `25__System__Viewport3dMode/VghLantern__Viewport3d__InspectorPanel__.js` - the DOM readout

#### Files - changed
- `VghLantern__Env3d__RenderPipeline__.mjs` - AttachInspector / DetachInspector / ClearInspector on the public surface; holds the last skeleton and lantern per surface
- `VghLantern__Env3d__SceneManager__.mjs` - new `highlight` group in the fixed stack, cleared with the model
- `VghLantern__Env3d__MeshBuilder__ProfileSweep__.mjs` - the merge now reports the triangle span each member occupies
- `VghLantern__Env3d__MeshBuilder__Skeleton__.mjs`, `__Glazing__.mjs`, `__BuildersUpstandBox__.mjs`, `VghLantern__Env3d__ComponentLoader__Glb__.mjs` - register pick tables
- `VghLantern__Env3d__MaterialLibrary__.mjs` - six cached inspector materials
- `VghLantern__Viewport3d__Layout__.js`, `VghLantern__Viewport3d__Styles__Main__.css`, `VghLantern__App__.html`

#### Config
- `Na__Env3d__Config.json` → new `VghLantern__Env3d__Config__HoverInspector` block: master switch, a per-category pick gate (members / glazing / base / components), pin behaviour and tolerances, cursor offset, and every tier colour.
- `VghLantern__Env3d__Config__DedicatedViewportMode` → `ShowHoverInspector`. The 3D View opts in; the editor's small 3D panel and the drawing sheet viewports deliberately do not.
- The ghost tier fades by **colour** rather than opacity by default. This scene has no order-independent transparency, so genuinely translucent ghosting makes members behind members flicker as the camera turns. `GhostOpacity` is exposed if that trade is ever wanted.

#### Drawing safety
Snapshot capture and 3D View mode exit both clear the inspector unconditionally. The Drawing Editor prefers this surface for its sheet 3D views, so a member left pinned in accent blue must never be captured into an issued drawing.

#### Noted, not changed
`ComponentLoader__Glb` matches anchor roles against `'finial'` / `'finialBase'` / `'cresting'`, but `SkeletonSolver` emits anchors with `Role` of `'ridgeEnd'` or `'apex'`. Nothing matches, so `ComponentIdForRole` always returns empty and **no finial, base or cresting is ever placed in 3D**. This predates the inspector and is left alone here because fixing it changes what the model renders, which is a separate decision. Component picking is wired and correct; the category is simply inert until components are actually placed.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.8 - 31-Jul-2026
### Projects table: tighter Actions column and Client Name for drawings

#### Added
- **Client Name** column on the Projects table (sortable, searchable, inline-editable).
- Client Name field on the New Project modal.
- Value writes to `VghLantern__ProjectFile__Metadata__ClientName`, which already drives the Drawing Editor title block, Specification schedule, and Document Preview / PDF metadata.
- Seeded Client Name `"David Brent"` on project 6969.

#### Changed
- Actions column shrinks to content width so Open / Edit / Delete no longer leave a wide empty strip.
- Project list / manifest / server list responses now carry `clientName`.

#### Files
- `VghLantern__DocManagement__Styles__Main__.css`, `Na__DocManagement__Config.json`
- `VghLantern__DocManagement__ProjectList__.js`, `VghLantern__DocManagement__ProjectActions__.js`
- `VghLantern__AppData__ProjectFileManager__.js`, `VghLantern__FlaskServer__Localhost__.py`
- `07__LocalProjectData/VghLantern__ProjectFile__6969__David_Brent__.json`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.9 - 31-Jul-2026
### Pitch annotation arc tripled in size

#### Changed
- `AngleArcRadiusMm` raised 3x (320 → 960) per direct request for a more prominent arc. The existing `len * 0.22` safety cap is left in place, so on shorter hips the rendered radius is still clamped below that ceiling rather than sprawling the whole symbol away from the hip midpoint.

#### Config
- `Na__Env2d__Config.json` → `AngleArcRadiusMm` (960).


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.7 - 31-Jul-2026
### Pitch annotation arc sized to stay compact and centred on the hip

#### Fixed
- The mid-hip pitch arc introduced in v0.0.5 used a radius small enough that a 22.5° sweep produced almost no visible curvature - it read as a flat, tick-ended line rather than an arc.
- A first attempt enlarged the radius to 900mm, but because a shallow 22.5° arc's bow is a fixed proportion of its own chord, this dragged the whole symbol (baseline, arc, ticks) a long way out from the pivot - the horizontal reference line ended up floating below the roofline and the text drifted off-centre toward the ridge.
- Settled on a modest radius (320mm) that keeps the whole assembly (baseline + arc + ticks + text) tight at the true hip midpoint, and tightened the radius safety cap (`len * 0.22`) so it only ever engages on genuinely small lanterns rather than routinely overriding the configured size.

#### Config
- `Na__Env2d__Config.json` → `AngleArcRadiusMm` (320), `AngleTickLengthMm` (55), `AngleTextOffsetFromSlopeMm` (60).

#### Files
- `VghLantern__Env2d__DimensionRenderer__.js`, `Na__Env2d__Config.json`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.6 - 31-Jul-2026
### Inline project row edit and simplified status tracker

#### Added
- **Edit** action on each Projects table row. Pressing Edit turns Project Name and Document Name into text inputs and Status into a dropdown; the Edit button becomes **Save** (with Cancel alongside). Save writes via the existing `POST /api/projects/{code}` path through `ProjectFileManager.SaveProject`.

#### Changed
- Document status options simplified to three values with a clear traffic-light scheme:
  - **Draft** (red)
  - **For Approval** (yellow)
  - **Issued** (green)
- Status config, CSS tokens, badge classes, and sort order updated to match. Legacy five-status values (`In Progress`, `Pending Approval`, `Approved`, `Completed`) are no longer offered.

#### Files
- `Na__DocManagement__Config.json`, `VghLantern__CoreUi__Styles__Variables__.css`, `VghLantern__DocManagement__Styles__Main__.css`
- `VghLantern__DocManagement__ProjectList__.js`, `VghLantern__DocManagement__ProjectActions__.js`


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.5 - 31-Jul-2026
### Elevation pitch annotation centred on the hip

#### Changed
- Pitch angle annotation on front and side elevations sits at the **midpoint of the silhouette hip** instead of crowding the eaves corner.
- Restored the arched angle line: horizontal baseline, arc from horizontal to the slope, and tick marks at both arc ends - matching issued Vale drawing convention.
- Angle text uses a larger config-sized font (`AngleTextFontSizeMm`) and a paper-white halo (`--angle` modifier) so it stays readable at 1:50 sheet scale.
- `paint-order` is included in Env2d SVG style serialisation so the halo survives PDF export.

#### Config
- `Na__Env2d__Config.json` → `AngleTextFontSizeMm` (115), `AngleTextOffsetFromSlopeMm` (55, radial clearance past the arc), `AngleArcRadiusMm` (280), `AngleTickLengthMm` (50).


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.4 - 31-Jul-2026
### Full PWA support on Windows, iOS and Android, a real caching service worker, an honest read-only notice for the hosted build, and Component Index thumbnails at a consistent line weight and scale

**Status: the PWA and web demo work is written, not yet run.** Every file is syntax-checked, every path and precache entry is verified to resolve, and the URL resolver and service worker routing are unit-tested against all four deployment surfaces. None of it has been exercised in a browser. The Component Index work at the end of this entry is the exception - that is confirmed working in the running app.

#### The problem
- Installability was a copy of the ValeSpec scaffolding and had never worked. The manifest and the head both pointed at `01__AppAssets__VghLantern/Na__VghLanternApp__Icon__192x192.png` and its 512 sibling; the folder contained nothing but an empty `UiIcons__MenuIcons__ToolsMenu`. Six references, two files, zero of them present. Chromium will not offer an install for a manifest whose icons 404.
- The service worker was a no-op with **no fetch handler at all**. It existed purely to satisfy the "has a service worker" criterion. No offline, no caching, nothing.
- The manifest declared `"scope": "/"` and `"start_url": "/VghLantern__App__.html"`. Correct only where the app root is the origin root, which is true on localhost:8006 and false on any hosted sub-path. Under GitHub Pages both pointed at the wrong place.
- There was no iOS path. Safari has no `beforeinstallprompt` and no programmatic install, so a manifest alone gets an iPhone user nowhere.

#### Assets (`01__AppAssets__VghLantern`)
- **The 404 is fixed.** ValeSpec's 192 and 512 icons copied in under the VghLantern names, as agreed, pending a lantern-specific icon.
- The Vale header logo copied in as well. It previously resolved through `../assets__CommonApplicationAssets/`, which sits **above** the app folder and therefore outside any Lantern-scoped service worker, so it could never be cached for offline use.

#### PWA module set (`62__Feature__AppInstallability` - rebuilt)
Ported from the Whitecardopedia stack, which was by a wide margin the best of the three implementations in the codebase, with two of its decisions deliberately **not** carried over. Whitecardopedia puts its worker at the WebApps root and pulls the logic in via `importScripts()` purely so one worker can cover two apps; Lantern is a single app, so its worker belongs at its own root. Whitecardopedia also hand-maintains a ninety-entry precache list, which is why its version token needs bumping on nearly every commit.

- **`Url__Constructor`** resolves the app root three ways in order: a `<meta name="vale-pwa-base">` override, the `Vale__LanternDesigner` path segment, then the directory of the current document. The app is a single page served from its own folder root, so the last of those is always correct and the segment probe is belt-and-braces for a hosted sub-path. Everything else in the stack reads its paths from here, and the static manifest and apple-touch-icon hrefs are rewritten to absolute URLs at load so the manifest, the worker scope and the start URL can never resolve from three different bases.
- **`PlatformDetector`** produces twelve platform tokens. Handles the iPadOS-reports-as-MacIntel quirk through `maxTouchPoints`, the legacy `navigator.standalone` flag, and four display-mode queries including `window-controls-overlay` for the Windows app shell.
- **`SessionState`** holds a per-platform dismissal ladder of 1 minute, 1 hour, 1 day, 1 week, 1 month, in localStorage with an in-memory fallback so private browsing cannot throw.
- **`PromptUi`** renders two variants in vanilla DOM so it can mount before the app finishes booting: a compact bottom bar and a centred instruction sheet with an animated arrow.
- **Five handlers.** Chromium captures `beforeinstallprompt` and drives the native dialog; iOS Safari walks through the share sheet with the arrow pointing down on iPhone and up on iPad; iOS non-Safari explains that only Safari can install and offers to copy the link; macOS Safari covers File then Add to Dock; InstalledStandalone is a real handler rather than a null so the controller needs no special case.
- **The Chromium handler attaches its listener at module load, not at `activate()`.** Chromium can fire `beforeinstallprompt` before the controller has initialised and the event is never replayed. Whitecardopedia papers over this with a retry loop; capturing early removes the race instead.
- **`InstallController`** waits 4.5 s then retries up to six times at 1.5 s, probes `getInstalledRelatedApps()`, and subscribes to live standalone changes. It also **defers while the web demo notice is on screen**, so a first-time web visitor reads one panel at a time.
- **`ServiceWorker__Registrar`** gates on secure context, bridges `controllerchange` to a single guarded reload, and offers three escalating resets. `purgeAppCache()` preserves `VghLantern__Project__*` and `VghLantern__ProjectManifest` **by prefix** - on the hosted build that mirror is the only copy of a user's work, so a purge that took it would be destructive. It aborts rather than proceeding if it cannot snapshot those keys first. `ClearCache` typed into the console still works as it does elsewhere.

#### Service worker (`Na__ServiceWorker__VghLantern.js` - rewritten in place)
- **The filename is unchanged on purpose.** Registering a differently named worker would leave the old registration in place as an orphan rather than replacing it.
- Two buckets, `vghlantern-shell-vN` and `vghlantern-data-vN`. The superseded `na-vghlantern-cache-` prefix is still in the owned list so anything the stub left behind is cleaned up on first activate.
- **`/api/*` is bypassed entirely.** Those routes carry live project state and health checks; a cached answer there would be actively wrong. On GitHub Pages they fall outside the scope anyway, but on localhost the scope is the origin root and the explicit bypass is what makes it safe.
- HTML is network-first so a stale document cannot load against a newer module graph. **All JSON is network-first**, with `cache: 'no-store'` on the network leg so a "network-first" read cannot be quietly satisfied by the browser's own HTTP disk cache. Treating the whole extension this way is simpler than an allow-list and safer during development, where an edited config must never be shadowed. Everything else is stale-while-revalidate.
- **Precache is twelve entries**, not ninety: the document, the stylesheet index, the two vendor builds the app actually loads, the icons, and the boot-critical JSON. The rest enters the cache through stale-while-revalidate as it is first requested, so the app is fully offline after one visit with no file list to keep in step with the source tree.

#### Manifest (`VghLantern__Pwa__Manifest__.webmanifest` - new)
- `start_url` and `scope` are now **relative to the manifest**, so the same file is correct on localhost, on GitHub Pages and on any future custom domain.
- `id` is `vghlantern-designer`, resolved against the origin. This matters: every Vale app shares the `github.io` origin, so a path-based id risks colliding with another app's.
- Gains `display_override` led by `window-controls-overlay`, `handle_links`, `categories`, `lang`, and **`maskable` icon entries**, which were absent before and are why an installed Android icon would otherwise render badly.

#### Web demo mode (`63__Feature__WebDemoMode` - new)
The app runs perfectly well without the Flask server. Every loader already falls back to a static file, and `ProjectFileManager` already catches an unreachable server and falls back to localStorage. What it cannot do is **write to disk**, and that gap is invisible: a save succeeds into localStorage and the user has no way to know their work never reached a file. This exists to make it visible.

- **`EnvironmentDetector`** classifies hostname-first so the answer is available with no race against boot, then confirms with a health probe. Not localhost means demo, resolved immediately. Localhost with a live health route means full mode. **Localhost with a dead one also means demo**, which catches opening the app without starting the server. The probe only runs on localhost; probing the hosted build would add a guaranteed 404 for no information.
- **`NoticeModal`** shows once per browser session, then leaves a persistent badge in the header that reopens it. It states plainly that projects live in this browser alone and are lost if browser data is cleared, and points at the localhost build for real editing.
- **Editing stays enabled.** Locking the app down would make it useless for showing the tool to someone. The warning plus an escape hatch covers the real risk, which is silent data loss.
- That escape hatch is **Export all projects**, which writes every stored project into one JSON bundle. One file rather than a loop of downloads, because a loop trips popup blocking and a bundle is easier to hand back to the local build later.

#### Verification performed
- All fourteen new and rewritten JS files pass `node --check`.
- Manifest parses; `start_url`, `scope` and all four icon entries resolve to files that exist. An initial `../../../` was one level too deep and was caught here.
- All 95 local references in the app HTML and all 18 stylesheet imports resolve.
- All 12 precache entries resolve.
- The URL resolver was run against localhost, GitHub Pages, a custom-domain sub-path and a root-mounted custom domain. All four produce correct roots, scopes and start URLs.
- Service worker routing was tested against 14 representative URLs covering all five classifications. No misroutes.
- No global is read that is not defined, beyond `VghLantern__AppData__ProjectFileManager` and the opt-in `VghLantern__App__SuppressReload` flag, which nothing sets yet by design.

#### Known and accepted
- `ComponentIndexLoader` and `ProfileIndexLoader` request the origin-absolute `/api/component-index` and `/api/profile-index` first. On the hosted build those 404 before the static fallback succeeds, so the console shows two expected 404s on load. Harmless, and left alone rather than reworked as part of a PWA change.
- The install prompt covers Chromium, both iOS paths and macOS Safari. Desktop and Android Firefox get no handler, because neither offers a usable install route worth prompting for.

#### Component Index (`50__System__ComponentIndex`) - consistent thumbnails and an insertion origin marker
**Confirmed working in the browser**, unlike the PWA work above.

The gallery traced every profile with an inline `stroke-width` of `max(Width, Height) / 120 * 6` while the stylesheet also applied `vector-effect: non-scaling-stroke`. Those two together make the attribute a **screen-pixel** width that is then scaled by the size of the section, so the 120mm eaves drew at well over twice the line weight of the 50mm glazing bar. Nothing marked where a profile is inserted onto the skeleton, either.

- **The outline weight is a fixed `1.5` owned by the stylesheet** and no inline attribute is emitted at all. Paired with the non-scaling stroke that was already there, every section now reads at one weight whatever it measures. This is what `ProfilePathTracer` in the SketchUp plugin has always done, and this change brings the two galleries into line.
- **The viewBox is square and centred on the outline**, sized off the longer edge plus 12% either side, rather than padded per axis. Padding each axis independently left a wide eaves tight to the sides of its square well while a narrow glazing bar floated with slack all round. A square box frames every section to the same proportion of its well.
- **The insertion origin carries a red diagonal cross** at `(0, 0)`, which needs no transform because only Y is negated when the path is built. It is turned 45 degrees so it cannot be read as part of the section - an upright crosshair lies along the outline edges on most lantern profiles. Its arms are sized off the framed span, so like the stroke it is the same size on every card. `--VghLantern_SvgOriginLine` is the new token.
- **The cross is drawn after the path, not before.** `ProfilePathTracer` draws its marker first because its profile line has no fill; the Lantern preview path *is* filled, so a marker underneath is buried on any profile whose origin sits inside the section rather than on its boundary.
- **A small / medium / large thumbnail toggle** sits in the toolbar at 140 / 190 / 260px. Grid columns are a **fixed width per setting rather than a `1fr` stretch**, so a card is the same size whatever the viewport - which is the point of having the control at all. Below 600px the row falls back to a fluid fill so the large setting cannot overflow the panel. Changing size swaps classes on the live DOM instead of re-rendering, so the grid does not drop back to loading shims on every click.

The detail panel picks all of this up for free. It already called `BuildPreviewSvg` rather than tracing its own copy, so there was one place to change.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.3 - 30-Jul-2026
### Drawing Editor: one layout and one chrome description shared by sheet and PDF, 3D snapshots framed at the frame's own aspect, and sheet setup persisted on the project file

**Status: tested and confirmed working.** Sheet and export are in parity, the 3D frame matches on both surfaces, and sheet setup survives a session.

#### The problem
- The sheet and its PDF were drawn by two independent authors. The screen was a CSS grid inside a flex column with the notes block and titleblock as DOM; the exporter re-solved the same rectangles in millimetres and re-drew the same furniture with jsPDF. Anything not expressed as a shared config number drifted: font stack, font weight, letter spacing, text baselines, rule colours, and the position of every caption.
- The 3D view was the worst of it. The snapshot was captured into a fixed **2000 x 1400** buffer whatever shape the frame was. On screen `object-fit: contain` letterboxed it; on paper `addImage` stretched it to fill. Same lantern, two different framings.
- Nothing about the sheet was saved. Sheet size, orientation, scale, gutter positions, zoom and the 3D viewpoint were session variables, so every reopen started from the config defaults.

#### One geometry source (`SheetPdfLayout__.js`, `SheetManager__.js`, `ViewportFrame__.js`)
- **The screen sheet is now positioned from the layout solve.** Each frame and its drawable body are placed at the solved paper rectangle divided by `ScreenPixelsPerMm` and nothing else. The CSS grid, the flex column and the per-surface layout maths are gone.
- `Solve()` returns the grid's **column and row tracks**, so the gutter handles sit on the solved gutter centre lines rather than on a second implementation of the same division. It also returns `LabelMm` and `ScreenPixelsPerMm`.
- `ViewportFrame__CellSizeMm()` and `SlotBodySizeMm()` are **removed**. They were a parallel copy of the layout arithmetic, including a second implementation of the notes-band reservation, which is exactly the kind of duplicate that drifts.
- `ViewPlacement__ApplyTrueScale()` takes the body rectangle from the solve instead of measuring the laid-out element, so screen rounding can no longer reach the drawn scale. `BuildFitRequests()` fits against the same rectangles.
- The paper's outline is an **outline, not a border**: a border comes out of the content box and would leave the chrome overlay scaled a couple of pixels smaller than the frames positioned inside it.

#### One chrome description (`SheetChrome__.js` - new)
- Everything printed on a sheet that is not a view - frame boxes, caption strips, captions, scale labels, the notes block, the titleblock - is built **once** as a flat list of paper-millimetre primitives (`Rect`, `Line`, `Text`, `Image`).
- That one list is rendered **two ways**: to an SVG overlay whose viewBox is the paper in millimetres for the Drawing Editor, and to jsPDF calls for the export. Same order, same coordinates, same face, same weights. The overlay is pointer-transparent, so clicking a dimension or double-clicking the 3D frame still reaches the view underneath.
- **Baselines are absolute and derived from cap height.** A baseline is the only vertical anchor SVG and PDF agree on exactly; line boxes, half-leading and flex baseline alignment have no equivalent in a PDF content stream.
- **Text is measured through jsPDF.** A throwaway document holds the Helvetica metrics the export will use, so a titleblock value truncated on paper is truncated at the same character on screen. The font stack leads with Helvetica for the same reason - Arial is metrically identical and is what Windows substitutes.
- New **`Config__SheetStyle`** block owns colours, strokes, weights, letter spacing and the font stack for both surfaces at once. `Config__PdfExport` keeps its colour values as fallbacks only.
- The Document Preview mode still renders `TitleBlockRenderer` and `AnnotationLayer` markup as DOM, so their CSS moved to the Document Preview stylesheet, with its one consumer.

#### 3D snapshot parity (`ViewPlacement__.js`)
- The snapshot is rendered at the frame's paper millimetres times `PdfExport.SnapshotPixelsPerMm`, so it has the **frame's exact aspect** and fills its rectangle on both surfaces with no fitting in between.
- The offscreen stage is sized to that aspect **before** the camera preset is fitted. The preset fits against whatever aspect the surface is at, and the capture then renders without refitting; if the two disagree the fit is wrong, and a frame taller than the stage had its model clipped at the sides.
- The snapshot cache fingerprint now includes the frame size, so changing sheet size or dragging a gutter re-shoots rather than reusing an image fitted to the previous frame.

#### Sheet setup persisted (`ProjectSchemaValidator__.js`, `ProjectFileManager__.js`, `SheetManager__.js`)
- New **`VghLantern__ProjectFile__DrawingLayout`** block on the project file: sheet size key, orientation, scale denominator, whether the scale was chosen by hand, column and row shares, sheet zoom, and the 3D view camera states.
- Restored on `projectChanged` **before** the redraw, so a project opens on the paper, scale and viewpoint it was saved with rather than on the defaults followed by a visible correction. Every field may be null, and null means fall back to config, which is what a project created before this block existed needs to do.
- Writes go through `MarkDirty()`, so the existing AppCore debounce turns a gutter drag or a run of zoom steps into a single disk write rather than one per event.
- A saved sheet size is checked against the size table and a saved scale against the denominator list before either is applied, so a stale value cannot put the sheet on an unreadable scale.

#### PDF export
- `SheetPdfExporter__.js` no longer draws anything of its own. It rasterises the views into the solved body rectangles, then hands the shared chrome primitives to the shared renderer. It **reuses the layout the editor laid the screen sheet out with** rather than re-solving, so an export cannot disagree with the sheet the user approved.
- Draw order is unchanged and still deliberate: views first, chrome over the top, because a view is an opaque raster that fills its body rectangle to the millimetre. The on-screen overlay stacks the same way.


# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.2 - 30-Jul-2026
### Preview & Send and Drawing Editor: drawings last, compact title block, PDF-faithful preview, true scale sheet views, sheet navigation, live 3D camera, and true-size PDF export

#### Document Preview (`40__System__DocumentPreviewMode`)
- **Page order** is now config-driven (`Config__Page.PageOrder`: specification then drawing). Both on-screen preview and PDF export read the same `DocumentState.ListPageKinds()` path so they cannot diverge.
- **Drawing title block** is height-capped from `TitleBlockHeightMm` (reduced to **14 mm**, logo **28 mm**) so the four view frames reclaim page space. Preview wraps the title strip in `DocPreview__TitleHost`; PDF strip height uses the same config value and row Labels.
- **WYSIWYG specification pages** — new **`PrintDocumentRenderer`** builds print-faithful HTML from `DocumentModel` (same sequence as `PdfExporter`). Specification Mode keeps its interactive card UI; Preview & Send no longer dumps that abstraction into the paper preview.
- **Drawing Editor viewport gutters** — drag the space between the 2×2 frames to rebalance column/row shares. Hover shows a grab cursor and blue handle; scale stays fixed (larger frame shows more model at the same 1:N). Shares persist for the session and feed PDF layout via `GetGridShares`.
- **Env2d corner view titles** — in-viewport draftsman labels (not sheet frame captions) at **0.25×** size (`ViewLabelSizeFactor` 0.00875), with a text-width underline rule, and plan renamed **Plan View**. Labels anchor just under the drawn content (not the empty viewBox edge). Gutter resize handles idle as light dotted lines; hover/drag keeps the solid blue accent.
- **Sheet ↔ PDF WYSIWYG parity** — Drawing Editor and PDF export now share one millimetre SSOT (`Sheet.BlockGapMm`, titleblock paddings/logo caps, notes typography/columns, frame label font). Screen chrome is driven by CSS variables injected from config; PDF titleblock/notes/logo use the same numbers; `CellSizeMm` reserves the notes band like `SheetPdfLayout.Solve`.

#### Scale correctness (the headline fix)
- **Sheet views were never drawn at the quoted scale.** Every frame caption and the titleblock quoted the `ScaleManager` denominator, but nothing applied it: each view was independently fitted to its frame by `Env2d__RenderPipeline__FitIfNeeded`, so a 4000 mm side elevation drew larger than a 6000 mm front elevation on the same sheet at the same stated scale.
- **`ViewPlacement__ApplyTrueScale()`** now gives each orthographic frame a viewBox spanning exactly **(frame body millimetres x scale denominator)** of model space, centred on that view's projected extents. The quoted scale and the drawn scale are the same number.
- The body rectangle is **measured from the laid-out frame** rather than taken from the requested grid cell. The notes block takes its height off the grid, so the two differ, and a viewBox whose aspect does not match its box is letterboxed by `preserveAspectRatio` and quietly draws under scale.
- **A manually chosen scale now sticks.** Auto fit re-ran on every rebuild and silently overwrote the toolbar selection, which is why changing the Scale dropdown appeared to do nothing. Auto fit still picks the opening scale, then stands down for the session once the user chooses.
- Frame caption strips are pinned to their configured paper height, because the body maths subtracts `FrameLabelHeightMm` and a font-driven strip height put the drawn scale slightly off its quoted value.

#### PDF export (`SheetPdfLayout__.js`, `SheetPdfExporter__.js` - both new)
- **`SheetPdfLayout__.js`** solves the paper millimetre rectangle of every element on a sheet: view grid, each frame and its drawable body, notes block, titleblock strip. Pure arithmetic, no DOM and no jsPDF. Honours `ColumnSharesPct` / `RowSharesPct`, preferring the live session shares from `SheetManager__GetGridShares()` so an exported sheet matches frames the user has dragged.
- **`SheetPdfExporter__.js`** writes the sheet as a single-page PDF and is the owner of scale correctness in print. Three things have to agree and all three are forced: the page is created at the sheet's real millimetre size; each view's viewBox is **rewritten** to span exactly one scale window before rasterising; the raster is placed into that same rectangle so nothing is refitted between the maths and the paper.
- Verified end to end on an A3 landscape export: PDF MediaBox came out as **1190.55 x 841.89 pt**, which is exactly 420 x 297 mm, and a 10,000 mm lantern drew 100 mm wide at 1:100.
- Views are rasterised at **12 px/mm (about 305 dpi) as PNG**, because a drawing is thin dark lines on white that JPEG turns into grey haloes. Frame chrome, notes and the titleblock are drawn **natively**, so issued text stays selectable and searchable.
- **Draw order matters and is deliberate.** Views are laid down in one pass and every rule and caption drawn over them in a second. A view is an opaque raster filling its body rectangle to the millimetre, so chrome drawn first is painted over along every shared edge.
- Page size and drawn scale are written into the **document properties** as well as the page geometry, so a short print can be diagnosed from the file itself.
- New **`VghLantern__DrawingEditor__Config__PdfExport`** block: filename pattern and tokens, raster density, block gaps, stroke weights, print colours and metadata author strings.

#### Env2d export fidelity
- **`Env2d__RenderPipeline__ToSvgMarkup()` now bakes computed styles inline** before serialising. The live SVG is styled entirely through CSS classes and custom properties, none of which travel with a detached markup string, so serialised raw the views rasterised as black shapes with no strokes. This was a **latent bug affecting the existing Document Preview PDF export** as well, which is fixed by the same change. Only the eighteen properties that decide how a shape is painted are copied, so an exported sheet is not inflated by hundreds of irrelevant declarations.

#### Sheet navigation and direct editing
- **Wheel zooms about the cursor; right drag or middle drag pans.** Pan was originally on left click, whose pointer capture swallowed every click before it reached a dimension or the 3D frame. Left click is now completely free for editing. The browser context menu is suppressed inside the sheet stage and middle-button autoscroll is blocked.
- Zoom is a CSS transform on the sheet plus an explicit size on the scaler, so the sheet keeps its true paper-pixel dimensions for export while the host's own scrollbars provide the pan surface. Zoom survives sheet rebuilds within a session.
- **Dimensions are editable directly on the sheet**, through the same `ConstraintResolver` path as the Lantern Editor. The floating input is positioned through the sheet's zoom transform, so it lands centred on the text at any zoom rather than only at 100 percent.
- **Fit Views and Refresh are removed** along with their config flags. The sheet live-updates on every geometry solve and every toolbar change, so both were dead weight. Double-click zoom reset is removed too; the gesture belongs to the 3D frame.

#### Live 3D camera editing on the sheet
- **Double-click the 3D frame** to swap the snapshot for a live orbitable surface. The frame takes a blue border to show which viewport owns the keyboard, and **Escape** ends the session.
- On exit the snapshot is **re-captured from wherever the camera was left**, and that camera is remembered: later geometry edits and sheet rebuilds re-shoot the 3D view from the chosen angle instead of snapping back to the isometric preset.
- **`RenderPipeline__GetCameraState()` / `SetCameraState()`** expose camera position and orbit target as plain data, so classic scripts can hold and replay a camera without touching Three.js types.
- Sheet pan and wheel stand down over a live camera canvas so the two navigation systems never fight, and a sheet rebuild or mode exit mid-session tears the session down safely.

#### Drawing output no longer carries modelling aids
- The **Env2d construction grid** is cleared from each sheet frame after it renders. Cleared after the fact rather than suppressed inside the renderer, so the Lantern Editor viewport keeps its grid untouched. Config: `ViewGrid.ShowConstructionGrid`.
- The **Env3d ground grid is never built** into a sheet viewport. `SceneManager__Create()` and `RenderPipeline__Mount()` now take options, and the Drawing Editor mounts both of its 3D surfaces with `{ ShowGroundPlane : false }`.
- **Suppressed at build time, not hidden at capture time, and this matters:** the lighting rig attaches into the same `helpers` group as the grid, so hiding that group removes every light and renders the lantern as an unlit black silhouette.
- Sheet snapshots frame tighter than the live view via `Snapshot.FramePaddingFactor`, because the bounding-sphere fit plus the interactive padding left a wide flat lantern tiny in its frame.

#### Performance and resource fixes
- **The 3D snapshot is cached against a fingerprint** of the lantern config and camera preset. Every entry to the mode previously mounted a fresh WebGL context, rebuilt the scene, rendered a supersampled frame and PNG-encoded it on the main thread (about 1 s of a measured 1.3 s entry), then threw it all away on exit. Re-entry with unchanged geometry now does no WebGL work at all.
- **WebGL contexts are actually released.** `renderer.dispose()` does not free a context; that waits for garbage collection, so repeated tab switching stacked live contexts toward the browser's hard cap, at which point the browser starts killing the oldest context. `SceneManager__Destroy()` now calls `forceContextLoss()`.
- **Sheet redraws are no longer dropped.** A request arriving while a build was in flight was silently discarded, leaving the sheet showing stale geometry. Requests are latched and replayed when the build lands.
- **`THREE.Color: Unknown color role-fixed`** warning fixed: the material builder parsed a sentinel string as a colour on every glazing and line material build. The colour is now constructed only in the branch that uses it.
- Toolbar render order fixed so the Scale dropdown shows the settled denominator on first entry rather than a stale one.

#### Document Preview - visit requirement removed
- **The Drawing Editor visit requirement is gone** (open item from v0.0.1). Preview and Send previously showed empty drawing frames unless the Drawing Editor had been opened that session. Entering Preview now composes the sheet headlessly when nothing is cached, then releases the hidden surfaces immediately. This became safe because the true-scale viewBox maths never reads on-screen layout.

#### Files touched (Drawing Editor, PDF export and supporting environments)

| Area | Path |
|------|------|
| Drawing Editor (new) | `02__Src__AppModules/30__System__DrawingEditorMode/VghLantern__DrawingEditor__SheetPdfLayout__.js` |
| Drawing Editor (new) | `02__Src__AppModules/30__System__DrawingEditorMode/VghLantern__DrawingEditor__SheetPdfExporter__.js` |
| Drawing Editor | `VghLantern__DrawingEditor__SheetManager__.js`, `ViewPlacement__.js`, `ViewportFrame__.js`, `Na__DrawingEditor__Config.json`, `Styles__Main__.css` |
| 2D environment | `05__Env2d__SvgRenderPipeline/VghLantern__Env2d__RenderPipeline__.js`, `DimensionEditor__.js` |
| 3D environment | `06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__SceneManager__.mjs`, `RenderPipeline__.mjs`, `SnapshotExporter__.mjs`, `CameraRig__.mjs`, `MaterialLibrary__.mjs`, `Na__Env3d__Config.json` |
| App core | `01__AppCore/VghLantern__AppCore__Init__.js` |
| App shell | `VghLantern__App__.html` (two new Drawing Editor scripts) |

#### Open items

- **`ProfileTraceRenderer` full silhouette**, **provisional library dimensions**, **Gable and Mono Pitch roof forms** and **empty dev tooling folders** all stand as recorded in v0.0.1.
- **Vector PDF output** - jsPDF cannot place vector SVG, so orthographic views are rasterised at 12 px/mm. True vector linework in the PDF needs either a different writer or an SVG-to-PDF path drawer. Worth revisiting before drawings are issued to the workshop at A1.
- **A manually chosen scale can overflow its frame.** Picking too fine a scale for a large lantern clips the view at the frame edge, which is honest CAD behaviour but currently silent. A toolbar warning when the chosen scale does not fit would be kinder.
- **Notes are truncated to one line each** in the PDF, because the notes block height is measured on one line per note. A long project note is cut rather than wrapped.

# ---------------------------------------------------------
## Vale__LanternDesigner v0.0.1 - 30-Jul-2026
### Initial wireframe release — app shell, geometry solver, 2D/3D environments, drawing sheet, specification, PDF

First build of the **VghLantern Roof Lantern Designer**, a parametric roof lantern configurator for Vale Garden Houses. Structure, naming, interaction model, and project-file workflow are deliberately **modelled on ValeSpec** so the two apps read as one family. The app is a static HTML/CSS/JS shell with a **Flask localhost server on port 8006** for project read/write and per-user menu state. Where ValeSpec drives a single **SVG** pipeline, VghLantern runs **two render environments side by side** — a 2D SVG pipeline for plan/elevation linework and dimension editing, and a Three.js pipeline for the 3D rendition — both fed from one **geometry solver** so they can never disagree about the model.

#### App shell and core (`VghLantern__App__.html`, `01__AppCore`)
- **Seven modes** in `VghLantern__AppCore__ModeManager__.js`: **`DocManagement`**, **`LanternEditor`**, **`Viewport3d`**, **`DrawingEditor`**, **`Specification`**, **`DocumentPreview`**, **`ComponentIndex`**. Descriptor table maps each mode to its panel id plus an **`IsFullBleed`** flag so viewport modes lose panel padding.
- **`VghLantern__AppCore__StateManager__.js`** — event emitter holding `currentProject`, active lantern index, and the last solved geometry; emits **`appConfigLoaded`**, **`componentIndexLoaded`**, **`profileIndexLoaded`**, **`projectChanged`**, **`lanternSelected`**, **`lanternUpdated`**, **`geometrySolved`**, **`modeChanged`**, **`dirtyStateChanged`**.
- **`VghLantern__AppCore__Init__.js`** — boot order, delegated listener binding via **`VghLantern__AppCore__InitSystemModules()`** (bound once, not per render), debounced autosave, and **`VghLantern__AppCore__OnModeExited`** so heavyweight systems can release resources. The 3D viewport drops its GL context on exit; Drawing Editor and Specification flush pending edits.
- **`VghLantern__AppCore__ConfigLoader__.js`** — loads the app config SSOT then merges each system's local overlay (`Na__LanternEditor__Config.json`, `Na__Env2d__Config.json`, `Na__Env3d__Config.json`, `Na__DrawingEditor__Config.json`, `Na__Specification__Config.json`, `Na__DocPreview__Config.json`, `Na__DocManagement__Config.json`, `Na__LanternEditor__Warnings__.json`).

#### Configuration SSOT (`02__AppData/VghLantern__AppConfig__Main__.json`)
- App identity, port **8006**, data folder paths, autosave debounce, default mode.
- **`VghLantern__RoofForm__Options__Config`** — selectable forms **Hipped Ridge**, **Pyramid**, with **Gable** and **Mono Pitch** present but listed in `DisabledRoofForms` (visible, not yet selectable). Labels must match the canonical set in `ProjectSchemaValidator` because **`SkeletonSolver`** branches on them.
- **`VghLantern__Lantern__GlobalDefaults__Config`** — every new lantern seeds from here (2400 × 1400 mm, 150 mm builders upstand, 25° pitch, 500 mm target bar spacing).
- **`VghLantern__DataLibraries__Config`** — locations of the two generated library indexes and the GLB asset folder.

#### Geometry solver (`04__MathUtils__LanternGeometry`)
The single source of geometric truth; both render environments and the takeoff consume its output rather than deriving their own.
- **`VghLantern__Geometry__SkeletonSolver__.js`** — resolves a lantern config into a named member skeleton (eaves, ridge, hips, verges, closing sections) as 3D points in millimetres, branching on roof form.
- **`VghLantern__Geometry__RoofPitchCalculator__.js`** — pitch angle is the stored property and roof height derives from it; this is the one place angle ⇄ rise conversion happens (`DefaultPitchDegrees`).
- **`VghLantern__Geometry__GlazeBarLayout__.js`** — distributes glazing bars per slope by **target spacing**, rounded to whole panes, returning bar lines with their slope association.
- **`VghLantern__Geometry__ConstraintResolver__.js`** — clamps interdependent dimensions so the editor cannot produce an unbuildable lantern.
- **`VghLantern__Geometry__QuantityTakeoff__.js`** — pure function over solved skeleton + bar set returning linear metres per member role, glazing areas, and component counts. No DOM, no config reads.

#### 2D environment (`05__Env2d__SvgRenderPipeline`)
- **`VghLantern__Env2d__RenderPipeline__.js`** orchestrates layer renderers: **`PlanViewRenderer`**, **`ElevationViewRenderer`**, **`SkeletonRenderer`**, **`GlazeBarRenderer`**, **`ProfileTraceRenderer`**, **`FinialRenderer`**, **`DimensionRenderer`**.
- **`VghLantern__Env2d__DimensionEditor__.js`** — click a dimension, type a value, commit. Ported from the ValeSpec inline-dimension pattern so the interaction feels identical.
- **`VghLantern__Env2d__ViewportInstance__.js`** / **`ViewportControls__.js`** — pan/zoom per viewport instance, with **`ActiveController`** tracking so **zoom-extents** hotkeys hit the viewport the user is actually in.
- **`VghLantern__Env2d__ProfileTraceRenderer__.js`** — draws true section outlines from the profile library at member positions, resolving profile ids through `ProfileIndexLoader`.

#### 3D environment (`06__Env3d__ThreeRenderPipeline`)
- **ESM boundary:** Three.js is module-only, so **`VghLantern__Env3d__Bootstrap__.mjs`** is the single `<script type="module">` entry. It publishes the pipeline onto `window` and dispatches **`vghlantern-env3d-ready`**, with a `WhenReady` queue so classic scripts can call in before the module graph settles.
- **`SceneManager`**, **`CameraRig`** (OrbitControls + named view presets), **`LightingRig`**, **`MaterialLibrary`** (whitecard finish set).
- **Mesh builders:** **`MeshBuilder__ProfileSweep__.mjs`** sweeps a 2D library profile along a solved skeleton member (hand-rolled merge rather than `BufferGeometryUtils`, because every member needs its own material slot); **`MeshBuilder__Skeleton__.mjs`** builds the frame from solved members; **`MeshBuilder__Glazing__.mjs`** fills the panes.
- **`ComponentLoader__Glb__.mjs`** — loads finials, bases, cresting, and vents from GLB, falling back to a proportional placeholder when an asset is missing rather than dropping the component.
- **`SnapshotExporter__.mjs`** — offscreen render at a requested size for placement on drawing sheets.

#### Lantern Editor (`20__System__LanternAssembly__EditorMode`)
- **`ControlDescriptors__.js` is the SSOT for controls** — every slider, dropdown, and toggle is declared as data (bounds, step, options source, visibility predicate). **`ControlPanel__.js`** is a generic renderer over those descriptors, so a new control is a data edit, not new DOM code.
- **Seven section modules** supply descriptors: **`FormAndSize`**, **`GlazingBars`**, **`RidgeAndHips`**, **`Finials`**, **`BuildersUpstandAndBase`**, **`Ventilation`**, **`FinishAndGlazing`**. Dropdown options come from the library indexes filtered by **`ApplicableRoles`**, so no module hardcodes a category-to-role mapping.
- **`WarningSystem__.js`** + **`Na__LanternEditor__Warnings__.json`** — declarative rules evaluated against lantern metrics and solved geometry; renders inline warnings and errors in the editor.
- **`ViewportHost__2d__.js`** / **`ViewportHost__3d__.js`** — host the two environments inside the editor split layout, with view tabs (plan / front / side) and an optional live 3D preview.

#### 3D View mode (`25__System__Viewport3dMode`)
- Full-bleed dedicated 3D mode with a floating control overlay (**`Viewport3d__Controls__.js`**): lantern selector, view presets, zoom extents, skeleton-mode label.
- Reuses the same **`VghLantern__Env3d__RenderPipeline__`** API as the editor host — no second pipeline. Configured from a **`DedicatedViewportMode`** block inside `Na__Env3d__Config.json` rather than a new config file, keeping all 3D settings in one place.

#### Drawing Editor (`30__System__DrawingEditorMode`)
- **All layout maths in paper millimetres**, scaled to pixels only for screen, so print and preview share one geometry model.
- **`ScaleManager__.js`** — standard scale ladder, fit-to-frame selection, model ⇄ paper conversion.
- **`ViewportFrame__.js`** builds captioned frames from the config's view slots; **`ViewPlacement__.js`** fills them, taking 2D views as static SVG and the 3D view as a snapshot. Rendered output is **cached** (`CachedSvgMarkup`, `CachedSnapshots`) so Document Preview can compose a sheet after the Drawing Editor has been exited.
- **`TitleBlockRenderer__.js`** — Vale-branded title block resolving fields from project metadata; **`AnnotationLayer__.js`** — general plus project-specific notes block.
- **`SheetManager__.js`** — orchestrates sheet size/orientation, drives scale fitting, and renders. Redraws are **debounced** and gated on **`IsModeVisible()`**, and it subscribes only to `geometrySolved` and `projectChanged` (not `lanternUpdated`, which already triggers a solve) to avoid redundant passes.
- **`DescribeSheet()`** exposes sheet size, orientation, view snapshots, and an `IsComposed` flag as the contract for Document Preview.

#### Specification (`35__System__SpecificationMode`)
- **`DocumentModel__.js`** — solves each lantern in the project independently, runs the takeoff, then aggregates. Handles single- and multi-lantern projects and collects warnings alongside the numbers.
- **`TakeoffTableRenderer__.js`** — one generic table builder driven by configurable column definitions, unit suffixes, and decimal places; renders linear, area, and component tables without per-table code.
- **`ScheduleRenderer__.js`** — lantern schedule, finish schedule, document header.
- **`JobNotes__.js`** — editable job notes with debounced autosave via **`VghLantern__StateManager__MarkDirty()`**, which the core autosave listener picks up through `dirtyStateChanged`. **`BuildStatic()`** returns print-safe markup instead of a live editor.
- **`DescribeDocument()`** builds header and section markup **on demand** rather than scraping the DOM, so the preview and PDF work even if Specification mode was never opened.

#### Document Preview and PDF (`40__System__DocumentPreviewMode`)
- **`DocumentState__.js`** — view toggles and page geometry (paper size, orientation, margins). Toggle keys mirror `VghLantern__UserMenu__ModeDocumentPreview__Config` exactly so persistence needs no key translation.
- **`MenuDataHandler__.js`** — loads and debounce-saves per-user menu state through `GET`/`POST /api/user-menu-config/{slug}` into `08__LocalUserData`.
- **`DocIssueHandler__.js`** — classifies errors and warnings from project state, the geometry solve, and the specification model; **errors block PDF export**.
- **`PdfMetadataResolver__.js`** — filename pattern plus embedded document properties, with filename sanitisation.
- **`PageRenderer__.js`** — paginates the document from `DescribeSheet()` and `DescribeDocument()`; **`PdfExporter__.js`** writes it out via version-locked jsPDF. Drawing views are rasterised (jsPDF cannot place vector SVG), 3D snapshots pass through as images, and the title block, notes, and specification tables are drawn **natively from structured data** so body text stays selectable.

#### Component Index (`50__System__ComponentIndex`)
- Sortable, searchable gallery of every profile and component in the two libraries, with a detail view showing metadata, outline data, and bounding box — the same inspection workflow as the ValeSpec Product Index.

#### Data libraries (`05__Data__LanternComponentLibrary`, `06__Data__LanternProfileLibrary`)
- **Unified asset schema** shared by both libraries: metadata block, 2D profile points, optional 3D mesh (inline or GLB URL), and behaviour block (sweep or placement).
- **Profile coordinate convention:** origin sits on the skeleton line at the section's bottom-centre; **x** spans ±half-width, **y** rises into the member. Each asset carries its own origin note.
- **Component coordinate convention:** finials and bases use the seating point; cresting uses the centre of one repeat; vents use the centre of the pane they replace.
- **Worked examples** so the whole pipeline renders end to end: three profiles (**`PRF_GLB0001`** 50 mm capped glazing bar, **`PRF_RDG0001`** 90 mm capped ridge, **`PRF_HIP0001`** 75 mm hip) and four components (**`VGH_FIN0001`** ball-and-spike finial, **`VGH_FIN0101`** moulded finial base, **`VGH_CRS0001`** fleur cresting, **`VGH_VNT0001`** manual roof vent). Dimensions are provisional pending real Vale sections.
- **`VghLantern__ProfileDataIndex__.json`** / **`VghLantern__ComponentDataIndex__.json`** are **generated output** — marked `DoNotEditByHand`, served by the Flask server at `/api/profile-index` and `/api/component-index` with `no-store`, with the static files as a fallback.

#### Version-locked dependencies (`04__Src__Dependencies__VersionLocked`)
- Coordinated 3D / projection set **01–04**: **three 0.184.0**, **three-mesh-bvh 0.9.9**, **clipper2-js 0.9.0**, **three-edge-projection 0.0.10 @ f794481**. Upgraded together, never independently.
- **05**: **jsPDF 4.1.0**, independent of that set. UMD classic script, so it is loaded by a plain `<script src>` and reaches the app as `window.jspdf` — deliberately **not** in the import map.
- **`Vale__Dependencies__ImportMap__Index__.json`** is the SSOT for the path map. A browser cannot read an import map from JSON, so the inline `<script type="importmap">` in `VghLantern__App__.html` mirrors it by hand.
- `package.json` / `package-lock.json` pin the same versions exactly for `npm ci`; the browser loads the vendored copies, not `node_modules`.

#### Styles (`03__Style__AppStylesheets`)
- **`VghLantern__CoreUi__Styles__Index__.css`** is a hub that `@import`s the core sheets plus every system-local stylesheet, so each mode's CSS lives beside its modules.
- **`Variables__.css`** carries the Vale brand token block verbatim, then a **`VghLantern_`** extension block for viewport overlays, warning and error backgrounds, and sheet chrome. System sheets reference tokens only — no stray hex literals.

#### Server (`VghLantern__FlaskServer__Localhost__.py`)
- Port **8006**; project CRUD backed by `07__LocalProjectData/`; per-user menu config in `08__LocalUserData/`; generated library indexes served with `no-store`; `.webmanifest` MIME mapping for PWA install; health endpoint and console restart flags carried over from ValeSpec.

#### PWA (`62__Feature__AppInstallability`)
- Web app manifest and a minimal service worker (`skipWaiting` on install, legacy `na-vghlantern-cache-` eviction on activate, no `fetch` handler).

#### Housekeeping — folder numbering and vendor consolidation
- Root folder numbers were duplicated (`03__` used three times, `04__` twice). Renumbered so each root series entry is unique, with the data libraries starting after the dependency store: **`05__Data__LanternComponentLibrary`**, **`06__Data__LanternProfileLibrary`**, **`07__LocalProjectData`**, **`08__LocalUserData`**. All config paths, loader constants, server constants, `.gitignore`, and README references updated.
- A partial **r160** Three.js copy had been vendored into `02__Src__AppModules/08__Vendor__ThreeJs__VersionLocked`, shadowing the curated **0.184.0** locked set. Removed; the import map now points at `04__Src__Dependencies__VersionLocked`. jsPDF moved out of `02__Src__AppModules/41__SystemHelper__PdfExportLibrary__VersionLocked` into the same store. The 3D modules import only `three`, `three/addons/controls/OrbitControls.js`, and `three/addons/loaders/GLTFLoader.js`, and use none of the APIs removed between r160 and 0.184, so the version jump needed no code changes.

#### Files touched (representative)

| Area | Path |
|------|------|
| App shell | `VghLantern__App__.html` |
| Server | `VghLantern__FlaskServer__Localhost__.py` |
| Launchers | `Start__VghLantern__Localhost__8006__.bat`, `...__.ps1`, `Start__VghLantern__WindowsStartUp__Silent__8006__.bat` |
| Service worker | `Na__ServiceWorker__VghLantern.js` |
| App core | `02__Src__AppModules/01__AppCore/VghLantern__AppCore__Init__.js`, `ModeManager__.js`, `StateManager__.js`, `ConfigLoader__.js` |
| App config SSOT | `02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json` |
| Project IO | `02__Src__AppModules/02__AppData/VghLantern__AppData__ProjectFileManager__.js` |
| Library loaders | `02__Src__AppModules/02__AppData/VghLantern__AppData__ProfileIndexLoader__.js`, `ComponentIndexLoader__.js` |
| App utils | `02__Src__AppModules/03__AppUtils/VghLantern__AppUtils__UnitConverter__.js`, `ProjectSchemaValidator__.js`, `HotkeyHandler__.js`, `DateFormatter__.js`, `AutofillGuard__.js` |
| Geometry | `02__Src__AppModules/04__MathUtils__LanternGeometry/VghLantern__Geometry__SkeletonSolver__.js` + 4 siblings |
| 2D environment | `02__Src__AppModules/05__Env2d__SvgRenderPipeline/*` (13 modules + config + CSS) |
| 3D environment | `02__Src__AppModules/06__Env3d__ThreeRenderPipeline/*` (12 `.mjs` + config + CSS) |
| Notifications | `02__Src__AppModules/07__AppNotifications__UserAlerts/*` |
| Projects mode | `02__Src__AppModules/10__System__DocumentManagementMode/*` |
| Lantern Editor | `02__Src__AppModules/20__System__LanternAssembly__EditorMode/*` (17 files) |
| 3D View mode | `02__Src__AppModules/25__System__Viewport3dMode/*` |
| Drawing Editor | `02__Src__AppModules/30__System__DrawingEditorMode/*` (8 files) |
| Specification | `02__Src__AppModules/35__System__SpecificationMode/*` (7 files) |
| Document Preview | `02__Src__AppModules/40__System__DocumentPreviewMode/*` (8 files) |
| Component Index | `02__Src__AppModules/50__System__ComponentIndex/*` |
| PWA | `02__Src__AppModules/62__Feature__AppInstallability/*` |
| Stylesheets | `03__Style__AppStylesheets/*` (7 sheets) |
| Dependencies | `04__Src__Dependencies__VersionLocked/Vale__Dependencies__ImportMap__Index__.json`, `05__Vendor__JsPdf__v4.1.0/jspdf.umd.js` |
| Component library | `05__Data__LanternComponentLibrary/*` (4 assets + index + READMEs) |
| Profile library | `06__Data__LanternProfileLibrary/*` (5 assets + index + README) |
| npm pins | `package.json`, `package-lock.json` |

#### Open items

- **`ProfileTraceRenderer` full silhouette** — only the section-cut trace mode is implemented. The full-silhouette sweep (projecting every profile vertex along a member to build the outer outline) is the next pass.
- **Library dimensions are provisional** — all nine worked assets carry plausible but invented sections. They must be replaced with measured Vale profiles before any output goes to a client or the workshop.
- **Drawing Editor visit requirement** — Document Preview composes drawing views from `ViewPlacement`'s cache, so the Drawing Editor must be opened once per session for sheet views to appear in the preview and PDF. Worth removing by having `DescribeSheet()` compose headlessly.
- **Gable and Mono Pitch roof forms** are listed but disabled; `SkeletonSolver` does not branch for them yet.
- **Dev tooling folders** (`60__Dev__WebBuildUtils` index builders, `65__Dev__CadObjectBuilder`) are scaffolded but empty. Until the builders exist, both library indexes are maintained by hand despite being marked as generated output.




# ---------------------------------------------------------
