# ValeVision | Detail Library - Development Log

---

## ValeVision Detail Library v0.3.0 - 01-Dec-2026

### Production VG03 SketchUp Asset Ingestion, Two-Way Parity & Studio Rendering Polish
1. **Production VG03 SketchUp Deliverables (`10__ObjectLibrary__ValeStandards/`):** Audited and ingested all `27` production SketchUp 2027 items from `Vale__DetailLibrary__FirstTestAsset__.skp` (`2` casement window assemblies `21_1001` Side-Hung & `21_1002` Top-Hung, `15` window frame, sash, mitred ovolo bead/glazebar, glazing, trim & dwarf masonry components `20_1001..20_1008` and `20_1011..20_1017`, and `10` ironmongery hinge products `30_1001`, `30_1002`, `30_1005..30_1012` spanning surveyed `104 x 100 x 4 mm` flush-back bronze casement hinges and Simonswerk `VG_IRN0101` / `VG_IRN0102` standard & decorative urn door hinges) alongside co-located `.skp` and `.dxf` CAD masters inside `ServerData__SourceCadFiles/`.
2. **Real-Bay Parametric Configurator Alignment (`Na__DetailLibrary__ParametricBuilder__.js`):** Aligned Custom Configurator Mode to the exact `VG03` `971 x 1055 mm` structural bay (`841 x 903.07 mm` sightline aperture, `20_1017` mitred vertical ovolo glazebars, `20_1010` horizontal astragals, `20_1007` divided `20 mm` 4-12-4 DGUs, `20_1006` mitred beads, `20_1008` glazing seals), returning untouched SketchUp geometry at baseline (`2V x 0H`) and rebuilding any custom Georgian/Regency division, bay size, or DataLib finish dynamically.
3. **Logarithmic Depth Edge Bias & Studio Stage Calibration (`Na__DetailLibrary__SceneBuilder__.js` & `Na__DetailLibrary__AppConfig__.json`):** Ported ValeVision 3D's `LineMaterial` `onBeforeCompile` logarithmic fragment depth bias (`gl_FragDepth -= 0.000035000`) to eliminate coplanar edge stippling without rear-rebate bleed, auto-grounded the studio grid beneath each asset's bounding box minimum, tuned macro camera `ZoomExtents` (`min 0.11 m`), and baked `1200 x 900` (`4:3`) studio WebP thumbnails across all `30` Object Library records (`21_1001`, `21_1002`, `22_1001`, `10` hinges, `17` components).
4. **Win32 Long-Path SketchUp Ruby Hardening (`Na__ComponentEditorTools__McpOperations__DetailLibrary__.rb`):** Added `IoPath` (`\\?\` extended-length path prefix on Windows paths >= 230 chars), `EnsureDir`, and `SaveSkpSafe` temp-bounce saving, plus verified `0.00 mm` two-way SketchUp round-trip reconstruction parity (`ImportDetailToSketchUp`) inside an isolated scratch SketchUp session.

---

## ValeVision Detail Library v0.2.0 - 01-Dec-2026

### Custom Configurator Mode & Client Demonstrations Management System
1. **Parametric Astragal Glaze Bar Components (`20_1009` & `20_1010`):** Added double-sided Accoya ovolo/putty vertical and horizontal astragal glaze bar components with internal warm-edge duplex DGU spacers, plus declarative `DetailAssembly__Record__Configurator` schemas on `21_1001` (Side-Hung) and `21_1002` (Top-Hung).
2. **Non-Destructive Parametric Engine (`72__Feature__CustomConfigurator/Na__DetailLibrary__ParametricBuilder__.js`):** Derives custom window arrangements in memory without mutating SSOT library standards, supporting Equal Georgian Grid, Regency Marginal Border Bars, and Upper Transom Split layouts, `18 / 22 / 26 mm` bar widths, `550` to `1800 mm` window resizing, and DataLib PBR joinery and ironmongery finish swaps. Generated bars mount under the casement leaf so hinges, exploded views, cross-sections, and the Assembly Outliner work automatically.
3. **Interactive Custom Configurator Drawer (`Na__DetailLibrary__CustomConfigurator__.js`):** Added one-click Georgian/Regency presets, `+/-` glaze bar steppers and sliders, live pose-preserving 3D updates, and project demonstration saving with baked `4:3` WebP thumbnails (`50__UserData__DetailLibrary/UserData__CustomDemos/`).
4. **Demo-Scoped Client Share Links (`DetailLibrary__Api__ClientLinks__.py` & `Na__DetailLibrary__ClientLinks__.js`):** Bound client share tokens strictly to `?detail=<Vale__Id>&demo=<Demo__Id>&share=<Token>` so a client link opens the exact custom glaze bar and colour arrangement while rejecting tampered `demo` parameters.
5. **Client Demonstrations Management System (`73__Feature__DemoManager/Na__DetailLibrary__DemoManager__.js`):** Added KPI strip, `Client Demos (N)` Gallery tab and header shortcut, project/client/status search and filters, Open 3D, Configure, Share Links, Duplicate, Archive/Restore, and Delete (with automatic revocation of linked client URLs).
6. **MCP Extensions (`valedetaillibrary`):** Added `vvdl_configure`, `vvdl_demo_save`, `vvdl_demo_list`, and `vvdl_demo_status` (`28` total `vvdl_*` tools).

---

## ValeVision Detail Library v0.1.0 - 01-Dec-2026

### Initial Platform Buildout
1. **Single-Engine Host (`10__System__EngineHost`):** Built `Na__DetailLibrary__EngineHost__.js` importing `MaxEngine` (`Na__RenderPipeline__MaxEngine__SetupComposer`), `Na__ViewportSize__Get`, and `MaterialsSystem` directly from `/valevision/02__Src__AppModules/` over the `vv3d/` import map with zero duplicated engine files, studio HDRI lighting, ground contact shadow stage, and 4:3 WebP thumbnail capture.
2. **Shared Master PBR Materials (`ValeVision3D v2.99.21` + DataLib `1.15.0`):** Added procedural canvas-synthesised timber grain, brushed/cast metal micro-anisotropy, and EPDM/putty roughness generators in `ValeVision3D`, plus new `MAT###` standards (`MAT180`, `MAT310`..`MAT312`, `MAT541`..`MAT543`, `MAT621`..`MAT622`).
3. **Vale Object Library 2.1 (`10__ObjectLibrary__ValeStandards/`):** Implemented the 5-tier schema (`Resources`, `Components`, `Products`, `Assemblies`, `Families`), validator/seeder (`DetailLibrary__BuildUtil__ObjectLibrary__.py`), and seeded shared joinery parts (`20_1001`..`20_1008`, `PRD-BUTT-HINGE-100`, `PRD-CASEMENT-FASTENER-01`, `PRD-CASEMENT-STAY-250`) and two separate window detail assemblies:
   - `21_1001`: Standard Side-Hung Flush Casement Window Arrangement
   - `21_1002`: Standard Top-Hung Fanlight Casement Window Arrangement
4. **Gallery, Outliner, Kinematics & Viewer Tools:**
   - Visual Gallery with instant search (`/`), tier tabs, category shelves, approval badges, and share button.
   - Left-to-right expandable Nested Assembly Tree Outliner (`O`) synced two-way with 3D picking and Highlight / Ghost Others / Isolate Part modes.
   - Multi-axis hinge & linear kinematics (`ROT###` markers + assembly joint overrides), hover prompt chip, smooth cubic-out click animation, degree sliders, and radial/axial Exploded View slider (`0%` to `100%`).
   - Live X/Y/Z Cross-Section plane with `#f0f0f0` cut caps and `#323232` outlines, 3D vertex/surface Measure tool (`M`), 2D SVG orthographic part elevations, 3D anchored Callout pins, Authoring Studio, and Save Thumbnail.
5. **Flask API, Private CAD Storage & Revocable Share Links:** Built `Server__Api/Api__ValeVision__DetailLibrary` (`127.0.0.1:8007`), registered `/detail-library/` in `VirtualServerManager`, gated `ServerData__SourceCadFiles/` downloads behind `Employee+` `X-Accel-Redirect`, and added ValeVision-styled revocable client share links.
6. **Testing Server, Two-Way SketchUp Authoring, MCP & Agent Skill:** Added `DetailLibrary__TestServer__LocalServer__.py` (`8033`), two-way SketchUp 2027 `Na__ComponentEditorTools` + `Na__SketchUpMcp` detail export/import, `valedetaillibrary` Python MCP server (`vvdl_*`), and `66-vgh-vale-detail-library/vgh-vale-detail-library`.
