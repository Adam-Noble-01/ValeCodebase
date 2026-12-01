# ValeSpec Hinges, Ironmongery, Finishes, and Material Cross-Map Audit

- **Date**: 01-Dec-2026
- **Author**: `ASSISTANT__ValeSpecAndCad__Researcher`
- **Companion JSON**: `ValeSpec__HingesAndIronmongery__Audit__.json`
- **Catalogue JSON**: `ObjectLibrary21__ExistingCatalogue__Audit__.json`

## 1. Source Path Note

The prompt pointed to `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeSpec`. That directory exists on disk but is empty. The complete live ValeSpec application, hardware data library, configuration files, project samples, and early-stage ironmongery briefs live at:

- **Live ValeSpec Root**: `D:\10_CoreLib__ValeCodebase\WebApps\ValeSpec`
- **CoreSuEntityStandards Materials SSOT (v1.15.0, dated 01-Dec-2026)**: `C:\Users\adamw\AppData\Roaming\SketchUp\SketchUp 2027\SketchUp\Plugins\Na__Common__DataLib__CoreSuEntityStandards\Na__DataLib__CoreIndex__Materials__.json`
- **CoreSuEntityStandards Edge Colours SSOT (v2.4.0, dated 18-Nov-2026)**: `C:\Users\adamw\AppData\Roaming\SketchUp\SketchUp 2027\SketchUp\Plugins\Na__Common__DataLib__CoreSuEntityStandards\Na__DataLib__CoreIndex__EdgeMaterials__.json`
- **ValeVision Object Library 2.1 Root**: `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\10__ObjectLibrary__ValeStandards`

---

## 2. ValeSpec Hinge Products

ValeSpec defines exactly two hinge hardware records in `03__Data__HardwareDataLibrary\ValeSpec__HardwareDataIndex__.json` and `03__Data__HardwareDataLibrary\VG_IRN0100__Ironmongery__Hinges\`. Both store 2D front-elevation knuckle vector profiles only (no leaf plan width, no leaf thickness, and no screw hole positions are encoded in ValeSpec).

| Field | Regular Hinge (`VG_IRN0101`) | Decorative Urn Hinge (`VG_IRN0102`) |
|---|---|---|
| **ValeSpec Product Code** | `VG_IRN0101` | `VG_IRN0102` |
| **Product Name** | Standard Hinge | Standard Hinge with Urns |
| **UI Style Toggle Value** | `Basic` | `Decorative` (default) |
| **Description** | A standard hinge for a door / window. | A standard hinge for a door / window with urns. |
| **Complementary Item** | Yes (`true`) | Yes (`true`) |
| **Supplier in JSON** | `TBC` | `TBC` |
| **Supplier in Brief** | Simonswerk (`ValeSpec__EarlyStagePlan__1.1.0__.md` L211) | Simonswerk (`ValeSpec__EarlyStagePlan__1.1.0__.md` L211) |
| **Available Finishes** | Unlacquered Brass, Satin Nickel, Bronze | Unlacquered Brass, Satin Nickel, Bronze |
| **Barrel Height** | `100.00 mm` | `100.00 mm` |
| **Barrel Outer Diameter** | `12.60 mm` (radius `6.30 mm`) | `12.60 mm` (radius `6.30 mm`) |
| **Knuckle Segments (5)** | `19.00, 18.00, 18.00, 18.00, 19.00 mm` | `19.00, 18.00, 18.00, 18.00, 19.00 mm` |
| **Washer Rings (4)** | `2.00 mm` thick x `12.60 mm` dia | `2.00 mm` thick x `12.60 mm` dia |
| **Pin Cap Diameter & Height** | `10.686 mm` dia x `2.098 mm` high | `10.686 mm` dia x `2.098 mm` high |
| **Turned Urn Finials** | None | Top & Bottom, each `27.253 mm` above barrel shoulder; max rim collar dia `13.442 mm` |
| **Overall Vector Height** | `104.196 mm` (`Y = -52.293..+51.903`) | `154.507 mm` (`Y = -77.448..+77.059`) |
| **Overall Vector Width** | `12.600 mm` (`X = -6.300..+6.300`) | `13.442 mm` (`X = -6.777..+6.665`) |
| **Source File** | `VG_IRN0101__Hinge__StandardHinge__.json` | `VG_IRN0102__Hinge__StandardHinge__WithUrns__.json` |

### 2.1 Other Hardware Suppliers Cited in ValeSpec

- **Non-bifold Hinges**: Simonswerk (`ValeSpec__EarlyStagePlan__1.1.0__.md` L211; CAD Dump also notes Allart as fallback for non-stock 350 mm cabin hooks).
- **Lever Handles**: Croft (`VG_IRN0001..0003`; 3 complementary handles: Plan/Plain, Scroll, Newton; 6 upgrade handles: Fitzroy, Empire, Lindum, Griffin, Aspen, Lipsham).
- **Bifold Door Track and Gear**: Centor (spelled `Centaur` in `ValeSpec__EarlyStagePlan__1.1.0__.md` L210; `CENTOR ARCHITECTURAL BI-FOLD DOOR E3 TRACK SYSTEM` and `CENTOR DCAS` in `CAD Files Dump dxf.dxf`).
- **Multi-Point Locking**: Winkhaus (`ValeSpec__EarlyStagePlan__1.1.0__.md` L212; 5-point on double doors, 3-point on single doors).
- **Bifold Hook Lock**: Banham M5000 Euro Cylinder Hook Lock (`ValeSpec__EarlyStagePlan__1.1.0__.md` L432).

---

## 3. Hinge Projections, Sizes, Leaf Details, and Parliament Hinges

### 3.1 Door and Extended-Projection Hinge Sizes (ValeSpec App)

Sources: `02__Src__AppModules\02__AppData\ValeSpec__AppConfig__Main__.json` (L68-L77), `02__Src__AppModules\20__System__ProductAssembly__EditorMode\ValeSpec__AssemblyEditor__DoorConfigurator__Hinges__.js` (L34-L39, L123), and `ValeSpec__AssemblyEditor__WarningSystem__ConfigAndConditions__.json` (L6, L111-L124).

The word "parliament" does not appear anywhere in ValeSpec. Instead, extended clear-throw hinges are modelled through the four projection sizes below on a nominal 4-inch (`101.6 mm` / `100.0 mm` CAD barrel) height:

| Projection Label | Nominal Size (Inches) | Opened Total Width (`mm`) | Metric Nominal (`mm`) | Single Leaf From Pin CL (`mm`) | Approval Rule |
|---|---|---|---|---|---|
| `4 inch` | `4" x 4"` | `101.6` | `100 x 100` (or `102 x 102`) | `50.8` | Standard; also specified for side-hung casement windows and internal doors |
| `5 inch` | `4" x 5"` | `127.0` | `100 x 127` (or `102 x 127`) | `63.5` | Standard; also fallback value if the 8-inch modal is cancelled (`Hinges__.js` L123) |
| `6 inch` | `4" x 6"` | `152.4` | `100 x 152` (or `102 x 152`) | `76.2` | Standard; explicitly cited in `CAD Files Dump dxf.dxf` (`4" x 6" FINIAL HINGES`) and matched by Ref 04 photo |
| `8 inch` | `4" x 8"` | `203.2` | `100 x 203` (or `102 x 203`) | `101.6` | Triggers `WARN_HINGE_PROJECTION_8`: requires mandatory Senior Architect / Senior Management confirmation modal |

### 3.2 Window and Internal Door Hinge Sizes (Provisional Brief & Spreadsheet)

Sources: `85__EarlyStage__StarterInfoAndBrief\ironmongery spreadsheet design-(Provisional 06-02-26).pdf`, high-resolution crops of `ironmongery spreadsheet design-(Provisional 06-02-26)_-_Converted_From_PDF.png`, and `ValeSpec__EarlyStagePlan__1.1.0__.md` (L581).

1. **Top-Hung Casement Windows**: Original spreadsheet states **`2 x 2 5/8" HINGES FOR TOP HUNG`** (`50.8 x 66.7 mm`).
   - **Transcription discrepancy flagged**: `ValeSpec__EarlyStagePlan__1.1.0__.md` L581 mis-transcribed this as `2 x 2 1/2" Hinges`. Always trust the original spreadsheet (`2 x 2 5/8"`).
2. **Side-Hung Casement Windows**: Original spreadsheet states **`4 x 4" HINGES FOR SIDE HUNG`** (`101.6 x 101.6 mm`, matching the `100.00 mm` barrel height in CAD).
3. **Internal Doors**: Provisional brief states **`INTERNAL DOORS WILL NEED 4 x 4 BUTTS`** (`101.6 x 101.6 mm`).

### 3.3 Leaf Width, Thickness, and Screw Hole Counts

- **In ValeSpec codebase**: Not recorded anywhere in ValeSpec JSON or JS files.
- **In Ref 04 photograph (`IMG_c4cca6e5__Image__.png`)**: Visually verified **8 staggered countersunk screw holes total (4 per leaf)** on the unfolded `4" x 6"` solid brass urn hinge.
- **Leaf thickness**: Not recorded in ValeSpec or DXF; heavy-duty solid brass 4-inch architectural butt hinges typically use `3.5 to 4.0 mm` leaf thickness (existing Object Library placeholder `30_1001` records `4.0 mm`).

---

## 4. Hinge Count, Placement, Casement Stay, and Fastener Rules

### 4.1 Door Hinge Calculation Rules (Live Code vs Config Discrepancy)

1. **Live calculator (`02__Src__AppModules\04__MathUtils\ValeSpec__MathUtils__HingeCalculator__.js` L30-L83)**:
   - Wide door threshold: `>= 1000 mm` (single door) or `>= 1800 mm` (double door) gives **4 hinges per leaf**, hanging type `Double Top`.
   - Tall door threshold: `>= 2200 mm` high (and under wide threshold) gives **4 hinges per leaf**, hanging type `Standard`.
   - Standard door (`< 2200 mm` high and under wide threshold): **3 hinges per leaf**, hanging type `Standard`.
   - Vertical centres: Top hinge = `height_mm - 201 mm`; Bottom hinge = `251 mm`; intermediate hinges evenly spaced between Top and Bottom.
2. **Config and spreadsheet discrepancy (`20__System__ProductAssembly__EditorMode\Na__AssemblyEditor__Config.json` L81-L93)**:
   - Uses `TallDoorThresholdMm: 2250`, `WideLeafThresholdMm: 950`, `MaxSingleDoorWidthMm: 1050`, `MaxDoubleDoorWidthMm: 1899`.
   - Adds review note: doors wider than `950 mm` per leaf may move to `Double Top and Bottom` (5 hinges total) subject to review; doors taller than `2400 mm` require a non-standard hinge specification; doors taller than `2650 mm` require written Senior Architect approval.

### 4.2 Casement Window Hinge, Stay, and Fastener Rules

Sources: `85__EarlyStage__StarterInfoAndBrief\ValeSpec__EarlyStagePlan__1.1.0__.md` (L376-L418) and `ValeSpec__AssemblyEditor__WarningSystem__ConfigAndConditions__.json` (L169-L254).

1. **Casement Hinge Counts**:
   - Top-hung casement, width `< 849 mm`: **2 hinges**.
   - Top-hung casement, width `> 850 mm`: **3 hinges**.
   - Side-hung casement, height `< 1299 mm`: **2 hinges** (note: the GreenHouse 3-pane casement at `1075 mm` tall falls cleanly under `< 1299 mm`, so it takes **2 hinges**!).
   - Side-hung casement, height `> 1300 mm`: **3 hinges**.
2. **Casement Stays**:
   - Types: `Peg Stay` and `Sliding Stay`.
   - Side-hung casement: **1x stay** per window.
   - Top-hung casement wider than `650 mm`: **2x stays** per window.
   - Top-hung casement narrower than `650 mm` and taller than `850 mm`: **2x fasteners** required (unless isolated).
   - **Motorised override**: Selecting Motorised (`ETR` or `Rocker Switch`) removes standard stays and locking hardware.
3. **Casement Fasteners**:
   - Visibility: Side-hung casements, or top-hung casements taller than `1800 mm`.
   - Types: `Traditional` (default pattern: `Standard`) and `Multi Point`.
   - Side-hung casement taller than `1200 mm` with Traditional fasteners: **2x fasteners** per sash (the `1075 mm` GreenHouse casement therefore takes **1x fastener**).
   - **Isolated override**: Isolated windows (Bathroom, Porch, or Masonry over worktops) omit fasteners throughout.
4. **Sash Windows (for completeness)**:
   - Width `> 800 mm` or with central vertical glazing bar: **2x sliding sash fasteners**; fixed **2x sash lifting hooks** per instance; fixed **2x sash pulleys** per opener.

---

## 5. Ironmongery Finishes and CoreSuEntityStandards Material Cross-Map

### 5.1 ValeSpec Ironmongery Finish Options

Sources: `ValeSpec__AppConfig__Main__.json` (L12-L33) and `ValeSpec__AssemblyEditor__GlobalSettings__.js` (L37-L42).

1. **Unlacquered Brass**: `MAT612__Metal__Ironmongery__Brass` (`#c0ae8a`). Exact match in CoreSuEntityStandards v1.15.0.
2. **Satin Nickel**: `MAT614__Metal__Ironmongery__SatinNickel` (`#aaacb0`).
   - **Spelling bug flagged**: `ValeSpec__AppConfig__Main__.json` L20 spells this `MAT614__Metal__Ironmongery__SatinNickle`. Always use the canonical CoreSuEntityStandards spelling `SatinNickel`.
3. **Bronze**: `MAT613__Metal__Ironmongery__Bronze` (`#433d37`). Exact match in CoreSuEntityStandards v1.15.0.
4. **Other (free text)**: UI option in `GlobalSettings__.js` L41 for bespoke finishes (Polished Chrome, Satin Chrome, Brushed Steel, Antique Brass, Black).
5. **GenericGrey (internal test only)**: Assigned only to `VG_IRN999_` (Vale Ghost Guy); references `MAT600__Metal__Generic` (`#999999`), which **does not exist** in CoreSuEntityStandards v1.15.0.

### 5.2 Complete `MAT###` Face Material Cross-Map

| Role | ValeSpec / Project Name | CoreSuEntityStandards `MAT###` Code | SketchUp Name | Base Colour (`RGB`) | Roughness | Metallic | EnvMap | Status |
|---|---|---|---|---|---|---|---|---|
| Ironmongery (Primary 1) | Unlacquered Brass | `MAT612__Metal__Ironmongery__Brass` | `MAT612__Metal__Ironmongery__Brass` | `rgb(192, 174, 138)` | `0.35` | `0.85` | `0.70` | Exact Match |
| Ironmongery (Primary 2) | Satin Nickel | `MAT614__Metal__Ironmongery__SatinNickel` | `MAT614__Metal__Ironmongery__SatinNickel` | `rgb(170, 172, 176)` | `0.45` | `0.85` | `0.60` | Fix ValeSpec `SatinNickle` typo |
| Ironmongery (Primary 3) | Bronze | `MAT613__Metal__Ironmongery__Bronze` | `MAT613__Metal__Ironmongery__Bronze` | `rgb(67, 61, 55)` | `0.50` | `0.70` | `0.50` | Exact Match |
| Ironmongery (Other) | Polished Chrome | `MAT615__Metal__Ironmongery__Chrome` | `MAT615__Metal__Ironmongery__Chrome` | `rgb(205, 210, 214)` | `0.10` | `1.00` | `1.00` | Available in SSOT |
| Ironmongery (Other) | Brushed Stainless Steel | `MAT616__Metal__Ironmongery__BrushedSteel` | `MAT616__Metal__Ironmongery__BrushedSteel` | `rgb(176, 181, 186)` | `0.60` | `0.85` | `0.50` | Available in SSOT |
| Ironmongery (Other) | Satin Chrome | `MAT617__Metal__Ironmongery__SatinChrome` | `MAT617__Metal__Ironmongery__SatinChrome` | `rgb(214, 218, 222)` | `0.35` | `0.50` | `0.30` | Available in SSOT |
| Painted Joinery (Standard) | Vale White (frame, casement, cill, windowboard) | `MAT310__Paint__ValeCard__ValeWhite` | `MAT310__Paint__ValeCard__ValeWhite` | `rgb(244, 242, 236)` | `0.42` | `0.00` | N/A | Exact Match |
| Painted Joinery (Option) | Vale Lichen | `MAT311__Paint__ValeCard__Lichen` | `MAT311__Paint__ValeCard__Lichen` | `rgb(184, 188, 174)` | `0.44` | `0.00` | N/A | Exact Match |
| Painted Joinery (Option) | Vale Anthracite | `MAT312__Paint__ValeCard__Anthracite` | `MAT312__Paint__ValeCard__Anthracite` | `rgb(56, 62, 66)` | `0.40` | `0.00` | N/A | Exact Match |
| Cut Timber (Joinery) | Accoya | `MAT542__Timber__Accoya` | `MAT542__Timber__Accoya` | `rgb(214, 192, 158)` | `0.62` | `0.00` | N/A | Exact Match |
| Cut Timber (Cill Core) | European Oak | `MAT543__Timber__EuropeanOak` | `MAT543__Timber__EuropeanOak` | `rgb(186, 154, 114)` | `0.58` | `0.00` | N/A | Exact Match |
| Cut Timber (Hardwood) | Sapele | `MAT541__Timber__Sapele` | `MAT541__Timber__Sapele` | `rgb(148, 96, 68)` | `0.56` | `0.00` | N/A | Exact Match |
| Glazing | 20 mm (4-12-4) DGU Glass | `MAT101__GenericGlass` | `MAT101__Glass__ClearDefault` | `rgb(46, 48, 51)` (`opacity 0.32`) | `0.05` | `0.00` | N/A | Exact Match |
| Seals, Tapes & Spacer | EPDM / Edgetech Spacer / Tapes | `MAT180__Seal__EpdmGasket__Black` | `MAT180__Seal__EpdmGasket__Black` | `rgb(34, 36, 38)` | `0.78` | `0.00` | N/A | Exact Match |
| Packers & Outriggers | 10 mm Aluminium Packers | `MAT622__Metal__Extrusion__MillAluminium` | `MAT622__Metal__Extrusion__MillAluminium` | `rgb(206, 211, 216)` | `0.28` | `0.92` | N/A | Exact Match |
| Low Wall Masonry | Brickwork, Blockwork, Plasterboard, PIR | None in SSOT v1.15.0 | N/A | N/A | N/A | N/A | N/A | **SSOT Gap**: see note below |

**Masonry Gap Note**: `Na__DataLib__CoreIndex__Materials__.json` v1.15.0 stores `MAT202__Npr__Brick`, `MAT201__Npr__Render`, and `MAT203__Npr__Stone` ONLY inside `MAT200__PainterlyNprSeries__` (`MAT000E__` exempt swatches carrying the warning: *"Keep them out of ValeVision 3D and TrueVision presentation models"*). For clean architectural context faces in the low-wall maquette, either allocate approved PBR masonry codes to CoreSuEntityStandards or use neutral non-exempt swatches (`MAT301__Paint__FarrowAndBall__Ammonite` for blockwork/masonry tone, `MAT302__Paint__FarrowAndBall__Wevet` for plastered internal face, or `MAT010__ModelingUtility__MatCap`).

### 5.3 Complete `MTE###` Edge Colour Cross-Map

Source: `Na__DataLib__CoreIndex__EdgeMaterials__.json` (v2.4.0, dated 18-Nov-2026).

| Element Role | `MTE###` Code | Hex Colour |
|---|---|---|
| Outer Window Frame (Headbeam, Cill, Uprights), Low Wall, Ironmongery (Hinges, Fastener, Stay) | `MTE102__LineColour__SoftBlack__L20` | `#333333` |
| Casement Leaf (Stiles, Head/Bottom Rails, Glazebars, Glazing Beads, Staff Beads, DGU Glass & Seals) | `MTE103__LineColour__DarkGrey__L40` | `#666666` |
| Subtle Internal Joints / Context Hatch / Leaded Lines | `MTE104__LineColour__MidGrey__L60` | `#999999` |

---

## 6. Object Library 2.1 Audit Summary (Upgrade vs New Codes)

Full structured audit lives in `ObjectLibrary21__ExistingCatalogue__Audit__.json`. Key findings:

1. **All 12 existing 3D parts (`20_1001..20_1008` and `30_1001..30_1004`) are Wave 0 placeholder box meshes** (`Spec__GeometryNote: "Representative clean joinery geometry seeded for platform verification; exact SketchUp workshop section replaces in Wave 6."`, `HasSkpSource: false`, `HasCadSource: false`).
2. **Product code collision on `30_1002`**: Existing `30_1001` uses `VG-IRN-0101` (Vertical Butt Hinge) and `30_1002` uses `VG-IRN-0102` (Horizontal Top-Hung Butt Hinge). In ValeSpec, `VG_IRN0102` is the **Urn Finial Hinge** (`154.51 mm` tall). Keep `30_1002` unbroken for `21_1002` Top-Hung Arrangement while resolving its ProductCode clash, upgrade `30_1001` to the true Regular Hinge (`VG_IRN0101`), and allocate `30_1005+` cleanly for the Urn Finial Hinge (`VG_IRN0102`) and projection variants (`4"`, `5"`, `6"`, `8"`).
3. **Major window dimension mismatches vs CAD**:
   - `20_1001` Head: placeholder `95 x 70` vs CAD `94 x 70` Headbeam.
   - `20_1002` Cill: placeholder `145 x 72` Oak with horns vs CAD `216 x 70` Painted Hardwood Window Cill (`40 mm` projection past brickwork, `5.00 deg` weathering slope, `R5.00` drip groove).
   - `20_1003` Jamb: placeholder `70 x 95` vs CAD `44 x 94` Frame Upright with twin `R5.00` grooves.
   - `20_1004` Stile: placeholder `68 x 56` vs CAD `65 x 56` Panel Stile (`62 mm` timber + `3 mm` clearance/seal).
   - `20_1005` Rail: placeholder single `68 x 56` vs CAD distinct `95 x 56` Head Rail AND `70 x 56` Bottom Rail.
   - `20_1006` Bead: placeholder `16 x 14` vs CAD `10 x 12` Internal Ovolo Glazing Bead.
   - `20_1007` DGU: placeholder `24 mm` (`4-16-4`) single pane vs CAD `20 mm` (`4-12-4`) across **3 panes** (`263 mm` sightline each) separated by **2x `26 x 56` Glazebars** inside a `971 mm` clear bay.
4. **New component & resource codes recommended**:
   - `20_1009`: `70 x 56` Bottom Rail
   - `20_1010`: `26 x 56` Vertical Glazebar
   - `20_1011`: `15 x 25` Internal Staff Bead
   - `20_1012`: `194 x 30` MDF Bullnose Windowboard
   - `20_1013`: Low Wall `302 mm` Cavity Masonry Base + Plasterboard + `10 mm` Aluminium Packers
   - Resources: `RES-FIN-SATIN-NICKEL` (`MAT614`), `RES-FIN-BRONZE` (`MAT613`), and `RES-SPC-DGU-20MM` (`4-12-4`).
