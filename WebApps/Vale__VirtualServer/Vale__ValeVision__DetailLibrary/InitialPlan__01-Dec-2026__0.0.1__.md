# ValeVision | Detail Library - Master Architecture and Buildout Plan (v0.0.1)

**Status**: Approved Decisions Locked 01-Dec-2026 (Waves 1 to 5 in buildout; Wave 6 awaiting Adam's SketchUp window casement detail source files). Nothing committed to git or pushed to the live VPS until Adam says.
**Created**: 01-Dec-2026
**Version**: 0.0.1
**Owner**: Adam Noble - Noble Architecture / Vale Garden Houses
**App Root**: `D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary`
**Skill Root**: `D:\08__Cloud__Repo__AgentSkills__Private\66-vgh-vale-detail-library\vgh-vale-detail-library`

---

## 1. Purpose and Business Case

Vale Garden Houses currently has no single source of truth (SSOT) for approved orangery, conservatory, and roof lantern construction details. Individual departments (Sales, Concept, Technical, Production, Installation) maintain separate detail folders that drift apart over time, making onboarding slow and technical handovers error-prone.

**ValeVision | Detail Library** solves two long-term strategic needs in one unified application:

1. **Approved Construction Detail Maquettes (Visual Gallery + Interactive 3D Viewer):** A curated gallery and interactive 3D studio where approved standard details (window panel stiles, side-hung and top-hung casement arrangements, entablature mouldings, pilasters, eaves gutters, roof constructions) are inspected, animated, sectioned, measured, and shared with clients or consultants via revocable links.
2. **The Canonical Vale Object Library (Object Library 2.1 Realised):** Built directly on the six-tier hierarchy established in `ValeObjectLibrary__Demo__2.0.0__.html`:
   - **Resources** (`RES-` / `60_`, `61_`, `62_` series, `MAT###`, `MTE###`, Vale Paint Card, profiles, specifications)
   - **Components** (`CMP-` / `NN_NNNN` series: workshop-fabricated configurable parts such as stiles, rails, mullions, cills, cornices, friezes)
   - **Products** (`PRD-` / `NN_NNNN` series: discrete catalogued or bought-in items such as hinges, handles, locks, finials, crestings, actuators)
   - **Assemblies** (`ASM-` / `NN_NNNN` series: built-up details and sub-assemblies composed from Components, Products, and child Assemblies)
   - **Families** (`FAM-`: bundled architectural systems grouping related Assemblies)
   - **Schemes** (project-level configurations consuming the Object Library)

---

## 2. Locked Decisions (Adam, 01-Dec-2026)

| # | Decision | Adam's Direction (01-Dec-2026) and Architectural Consequence |
|---|---|---|
| D01 | App folder | `Vale__ValeVision__DetailLibrary` is the sole canonical app folder (`Vale__ValeVision__Detail` was removed by Adam). |
| D02 | Public route, ports, and prefix | Route `/detail-library/` (mapping id `detaillibrary`), Flask API `Server__Api/Api__ValeVision__DetailLibrary` (`vale@ValeVision__DetailLibrary` on `127.0.0.1:8007`, proxied at `/detail-library/api/`), local testing server `8033` (agent sandboxes `8046+`), file prefix `DetailLibrary__` / `Na__DetailLibrary__*`. |
| D03 | Single-entry SPA shell | One `index.html`: `/detail-library/` renders the Detail Gallery; `/detail-library/?detail=<id>` opens the 3D Viewer with a breadcrumb back to the Gallery; client links `/detail-library/?detail=<id>&share=<token>` boot straight into the streamlined Client 3D Viewer (`<html class="na-client-mode">`) with the Gallery hidden. |
| D04 | Zero-copy MaxEngine sharing | **Direct cross-app ES module imports** via `index.html` import map pointing straight to `/valevision/02__Src__AppModules/...` and `/valevision/04__Lib__ThirdParty__VersionLocked/...`, isolated behind `10__System__EngineHost` in Detail Library. Prominent header warnings in both apps enforce that `Vale__ValeVision3D` owns the sole render engine codebase. |
| D05 | Maquette Studio Stage | `MaxEngine` composer (RenderPass + ProfileLines + SSAO + AO Blur + FXAA) paired with a Studio Daylight Stage (`PureSky-01` HDRI reflections, key/fill/ground-bounce rig, toggleable studio ground grid, full below-horizon orbit for cill/soffit inspection, and Employee PBR vs Whitecard toggle). |
| D06 | One Master PBR Material Library | Extend `Na__Common__DataLib__CoreSuEntityStandards` (`MAT###__`) and `Vale__ValeVision3D/02__Src__AppModules/20__System__MaterialsSystem/` with deterministic procedural textures (Sapele, Oak, Accoya, weathered lead, brushed mill aluminium), `MeshPhysicalMaterial` (`ClearCoat`), and Vale Paint Card `RenderAlbedoHex`. Note recorded: Lantern Designer will consolidate onto this same master material library in a future pass ("only 1 master material lib for all apps"). |
| D07 | Object Library at app root | `Vale__ValeVision__DetailLibrary/10__ObjectLibrary__ValeStandards/` holds `00__Schemas/`, `01__Resources/`, `02__Components/`, `03__Products/`, `04__Assemblies/`, `05__Families/`, and generated `ObjectLibrary__MasterIndex__.json`. |
| D08 | Hybrid PC + Server sync lanes | Geometry exports (`Content__*`) push PC to Server; `ServerMadeContent` allows online Admin/Manager detail edits and saved thumbnails to collect safely down to the PC; client share links and user preferences live in `UserData__*` (collected Server to PC, never overwritten by pushes). |
| D09 | Gallery cards + Save Thumbnail | Gallery defaults to Approved Detail Maquettes (Assemblies and Families), with filter tabs for `Details`, `Components`, `Products`, and `Resources`, Collection shelves (`Columns`, `Interior`, `Openings`, `Roof`), instant search, and a **Save Thumbnail** button inside the 3D Viewer (`Management` / `AppAdmin` and MCP `vvdl_thumbnail_bake`) that captures a clean 4:3 WebP card image straight into the item's folder and updates the index. |
| D10 | Left-to-Right Nested Assembly Outliner | Interactive **Left-to-Right Nested Tree Outliner** (opening and collapsing branches from Family/Assembly -> Sub-Assemblies -> Components & Products -> Resources) synced two-way with the 3D viewport for fast visual inspection, isolation, testing, and auditing. |
| D11 | Four-state SSOT Governance | `Draft` (Managers/Admins only) -> `Under Review` -> `Approved Standard` (Gold SSOT badge, visible to Employees, shareable with Clients, versioned `0.0.1` up with approver `USR` code and date) -> `Superseded` (archived permanently). |
| D12 | Strict house-style JSON + GLB support | Component Editor Unified Asset JSON (upgraded to Adam's strict three-stage columnified JSON key and spacing conventions) is the primary format for Components and Products (carrying 2D Front/Right/Top views, `Mesh3D`, `MTE###` edge flags/colours, `MAT###` face materials, and `00__OriginPoint`), converted on load into MaxEngine PBR meshes + `LineSegments2` fat lines, with optional `.glb` pair support for heavy cast items. |
| D13 | Full SketchUp MCP export & decomposition | Extend `Na__ComponentEditorTools` + `Na__SketchUpMcp` so agents can export individual Components/Products AND decompose a parent SketchUp assembly into unique library parts + a columnified `AssemblyData__.json` placement/kinematics recipe. |
| D14 | Co-located `.skp` / 2D CAD files + Two-Way Parity + Security Gate | Source `.skp` and future `.dxf`/`.dwg` 2D CAD files sit right beside each item's JSON inside `ServerData__SourceCadFiles/`, **protected from outsiders** (see Section 3.1 below for the exact two-layer security proof), AND we include a **reverse Detail-to-SketchUp builder tool** so any asset or assembly authored/modified by an agent in Detail Library can be reconstructed cleanly inside SketchUp 2027 for human editing and auditing. |
| D15 | Separate Gallery entries for Side-Hung vs Top-Hung | Side-Hung Casement Window and Top-Hung Casement Window are **two separate Detail Assembly entries** in the Gallery (not hidden behind one card's variant toggle), while both reference the same shared frame/rail/stile Components from `02__Components/`. |
| D16 | First SketchUp Window Assets | Build the entire application, API, engine host, outliner, kinematics, SketchUp plugin seam, MCP server, and skill now (with clean seed fixtures so every tool can be tested immediately); request Adam's real SketchUp window casement files once the platform is ready for Wave 6 ingestion. |
| D17 | Kinematics: Click + Angle Sliders + Exploded View | Generalised multi-axis hinge pivots (vertical Y for side-hung, horizontal X/Z for top-hung, pitched axes for roof vents) + linear slides + **Exploded View slider** separating parts along authored assembly vectors, driven both by clicking the 3D casement (with ValeVision 3D's hover prompt and highlight) and precision UI sliders. |
| D18 | Employee vs Client 3D Viewer tools | Employees get full tools (Orbit, Kinematics + Exploded sliders, Hover/Click Part Inspector, Left-to-Right Assembly Outliner, 2D Orthographic Views, Live 3D Cross-Section Plane with `#f0f0f0` caps, 3D Measure Tool, 3D Callouts, Saved Camera Scenes, CAD/SKP Download, Share Link). Clients get streamlined 3D Viewer (Orbit, Saved Scenes, Click-to-open casement + Open/Close slider, and Client-approved 3D Callout Pins only). |
| D19 | Share Link permissions | Matches ValeVision 3D: `Employee` and up create client share links and revoke their own; `Management` and `AppAdmin` view and revoke any link; `Affiliate` is read-only. |
| D20 | Share Link UI & Email | Reuses ValeVision 3D's Share UI (`93__Feature__ClientLinks`): Internal Staff Link + External Client Link (label, expiry days, live badge, open count, one-click Revoke, Copy Link, and shared Microsoft Graph email send). |
| D21 | In-App Authoring Mode | Dedicated `Management` / `AppAdmin` Authoring Mode in the 3D Viewer (paired 1:1 with MCP tools): compose/position library parts, set hinge axes/limits & exploded vectors, place 3D callout pins, capture camera scenes, **Save Thumbnail**, and set SSOT Approval Status. |
| D22 | Detail Library MCP Server | `Vale__ValeVision__DetailLibrary/96__Dev__McpServer__Python` registered as `valedetaillibrary` (`vvdl_*` tools): library/assembly CRUD, schema/columnify validation, two-way SketchUp bridge, headless Edge automation (`vvdl_open`, `vvdl_animate`, `vvdl_section_cut`, `vvdl_thumbnail_bake`), and safe `VirtualServerManager__SyncEngine__.py` wrappers. |
| D23 | Agent Skill `vgh-vale-detail-library` | `D:\08__Cloud__Repo__AgentSkills__Private\66-vgh-vale-detail-library\vgh-vale-detail-library\` built to the 27-Nov-2026 map-and-notes rule (`SKILL.md` < 3,000 words, `references/` notes < 30 KB each, `document-images/`, `scripts/skill_memory.py`, `~/.claude/skills` junction, `NA-DELEGATION-RULE`). |

---

## 3. Security Proof for Co-Located `.skp` and 2D CAD Files (Answering Question 14)

Adam asked (01-Dec-2026):
> *"Keep the [SketchUp files] beside the files in the new library... in the future the app will allow for 2D CAD Downloads and SketchUp File Downloads so I have no issue putting them in that file as the app will be password protected like the other apps are, (Expect for the viewer which allows outsiders to view only) are you saying this approach risks exposing the sketchup and cad source files to outsiders?"*

**Why naive placement would have risked exposure, and how our architecture eliminates that risk completely:**

1. **How nginx serves app folders:** The JavaScript sign-in card protects the HTML UI in a browser, **not** direct static file URLs under `/detail-library/...`. Any file placed in a plain folder (such as `02__Components/11_1001/file.skp`) would be downloadable by an unauthenticated outsider or a client-link holder if they guessed the URL, unless nginx blocks direct static access.
2. **Built-in nginx `ServerData__` shield + `X-Accel-Redirect`:** Both live nginx (`/etc/nginx/snippets/vale-site.conf`) and `ValeDev__LocalServer__.py` already enforce:
   ```nginx
   location ~ /(?:[^/]*__)?(?:UserData|UserConfig|ServerData|Revisions)(?:__[^/]*)?/ { return 404; }
   location ^~ /_internal/ { internal; alias /srv/vale/; }
   ```
   By placing each item's `.skp`, `.dxf`, and `.dwg` files inside a co-located **`ServerData__SourceCadFiles/`** subfolder right beside its `AssetData__.json` (for example `02__Components/20_1001__CasementStile/ServerData__SourceCadFiles/20_1001__CasementStile__.skp`):
   - **Outsiders and Client Share Links:** Any direct HTTP request to `.../ServerData__SourceCadFiles/...` immediately receives **404 Not Found** from nginx before touching disk. Client share links can never access `.skp` or `.dxf` files.
   - **Signed-in Vale Staff (`Employee` and up):** Clicking **Download SketchUp (.skp)** or **Download 2D CAD (.dxf)** calls `GET /detail-library/api/library/<id>/source-download/<filename>`, decorated with `@Na__Auth__Require('Employee')`. Flask verifies the staff cookie, records `source.download` in the Activity Ledger, and hands the transfer to nginx via `X-Accel-Redirect: /_internal/...` (`send_private_file`).
3. **Sync Map & Public GitHub Protection:**
   - In `VirtualServerManager__SyncMap__.json`, the `detaillibrary` mapping explicitly lists `10__ObjectLibrary__ValeStandards/**/ServerData__SourceCadFiles` in its `Content` lane (overriding the default `userdata` match for `ServerData`) and removes `*.skp` from `detaillibrary`'s exclude list so source `.skp` and `.dxf` files push cleanly from PC to VPS!
   - Because `github.com/Adam-Noble-01/ValeCodebase` is currently a **public** GitHub repository, `.gitignore` excludes `**/ServerData__SourceCadFiles/*.skp`, `*.skb`, `*.dxf`, `*.dwg`, and `**/UserData__*/` so proprietary Vale CAD and SketchUp masters never leak onto public GitHub while staying right beside the JSON records on your PC and on the private Vale VPS.

---

## 4. Shared Datum Block

```text
App Root     : D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary
Mirror Root  : D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer  (== valevps:/srv/vale)
API Root     : D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Server__Api\Api__ValeVision__DetailLibrary
Engine SSOT  : D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision3D  (MaxEngine + MaterialsSystem)
DataLib SSOT : %APPDATA%\SketchUp\SketchUp 2027\SketchUp\Plugins\Na__Common__DataLib__CoreSuEntityStandards
SU Plugin    : %APPDATA%\SketchUp\SketchUp 2027\SketchUp\Plugins\Na__Noble3dModellingTools__Modules__\10__PluginModules\21__SourceCode__ComponentEditorTools
SU MCP       : %APPDATA%\SketchUp\SketchUp 2027\SketchUp\Plugins\Na__SketchUpMcp__Modules__
Skill Root   : D:\08__Cloud__Repo__AgentSkills__Private\66-vgh-vale-detail-library\vgh-vale-detail-library

Public URL   : https://app.valegardenhouses.com/detail-library/
API Port     : 127.0.0.1:8007  (systemd: vale@ValeVision__DetailLibrary, proxied at /detail-library/api/)
Mirror Dev   : http://127.0.0.1:8030/detail-library/  (ValeDev__LocalServer__.py - writes real mirror)
Test Server  : http://127.0.0.1:8033/detail-library/  (Adam's local sandbox; agent MCP sandboxes use 8046+)

Coordinates  : SketchUp = inches (exported in Component Editor JSON as decimal mm, +X Right, +Y Back/Depth, +Z Up).
               Three.js = metres, +Y Up: three = (su_mm.x / 1000, su_mm.z / 1000, -su_mm.y / 1000).
               Assembly & Config JSON = integer or 0.01 mm in Three.js or SketchUp frame (explicitly named in key).
               One conversion boundary only: Na__DetailCoords__SuMmToThreeUnits / ThreeUnitsToSuMm.
Versions     : App starts at v0.1.0; every new module, schema, config, and asset starts at 0.0.1 (+0.0.1 per bump).
```

---

## 5. Single Core Render Engine Architecture (`MaxEngine` Host Seam)

**CRITICAL INVARIANT:** We maintain **one** core 3D render engine across ValeVision 3D and ValeVision Detail Library, never two.

```mermaid
flowchart LR
    subgraph VV3D["Vale__ValeVision3D (Sole Render Engine Owner)"]
        THREE["04__Lib__ThirdParty__VersionLocked (Three r184, BVH, Clipper2)"]
        MAX["05__RenderPipeline/02__Engine__MaxEngine (RenderPass + ProfileLines + SSAO + FXAA)"]
        AO["07__Scene__EnvironmentEffects (Log-Depth SSAO)"]
        MAT["20__System__MaterialsSystem (DataLib Loader + MaterialSwap + Procedural PBR)"]
        LIGHT["06__Scene__LightingEffects (HDRI PMREM + Lighting)"]
    end

    subgraph VVDL["Vale__ValeVision__DetailLibrary (This App)"]
        HOST["10__System__EngineHost (Thin Adapter Seam Only)"]
        STAGE["11__System__MaquetteStage (Studio Rig, Grid, Orbit Below Horizon)"]
        MESH["15__System__AssetMeshBuilder (Unified Asset JSON -> PBR Mesh + Fat Lines)"]
        KIN["25__System__DetailKinematics (Multi-Axis Hinges, Sliders, Exploded View)"]
        OUT["26__System__AssemblyOutliner (Left-to-Right Interactive Tree)"]
        TOOLS["40__System__ViewerTools (Inspector, Section Caps, 3D Measure, Callouts)"]
    end

    THREE --> HOST
    MAX --> HOST
    AO --> HOST
    MAT --> HOST
    LIGHT --> HOST
    HOST --> STAGE
    HOST --> MESH
    MESH --> KIN
    MESH --> OUT
    MESH --> TOOLS
```

### 5.1 How Import Mapping Works Across Environments
Detail Library's `index.html` defines an `<script type="importmap">` mapping:
- `"three"`, `"three/addons/"`, `"three-mesh-bvh"`, `"clipper2-js"` -> `/valevision/04__Lib__ThirdParty__VersionLocked/...`
- `"vv3d-engine/"` -> `/valevision/02__Src__AppModules/`

Because `/valevision/` is served on the same origin by production nginx, by `ValeDev__LocalServer__.py` (`8030`), and by `DetailLibrary__TestServer__LocalServer__.py` (`8033` / `8046`), every browser loads the exact cached vendor and `MaxEngine` modules with zero file duplication and zero CORS issues.

### 5.2 Shared Master PBR Material Upgrade (`20__System__MaterialsSystem`)
To support close-up construction details (joinery mouldings, end-grain/long-grain hardwood, lead flashings, extruded aluminium, ironmongery, and the Vale Paint Card) without forking `MaterialSwap`:
1. Add `Na__MaterialsSystem__ProceduralPbr__.js` inside `Vale__ValeVision3D/02__Src__AppModules/20__System__MaterialsSystem/`:
   - Deterministic seeded procedural maps (never `Math.random()`, so two renders are byte-identical):
     - `ProceduralType: "timber_hardwood"` (Sapele, Oak, Accoya, Tulipwood, Douglas Fir subtle pore and grain roughness/albedo modulation)
     - `ProceduralType: "weathered_lead"` (oiled cloth-pass patina roughness + subtle normal)
     - `ProceduralType: "brushed_aluminium"` (directional die-line roughness + micro-bump in world-unit UVs)
     - `ProceduralType: "painted_joinery"` (satin micropore brush/spray finish + `ClearCoat` promotion to `THREE.MeshPhysicalMaterial` when `PbrClearCoat > 0`)
2. `Na__MaterialsSystem__CreatePbrMaterial` in `Na__MaterialsSystem__MaterialSwap.js` checks optional `PbrClearCoat`, `PbrClearCoatRoughness`, `RenderAlbedoHex`, and `ProceduralRecipe` fields cleanly, remaining 100% backwards-compatible with every existing ValeVision 3D project while giving Detail Library (and future MaxModels, and later Lantern Designer) studio-grade close-up PBR materials from one library.

---

## 6. Folder and File Hierarchy

### 6.1 Application Root (`Vale__ValeVision__DetailLibrary/`)

```text
Vale__ValeVision__DetailLibrary/
|-- 01__AppAssets__DetailLibrary/
|   |-- AppIcons/                                              PWA icons and header marks
|   |-- SkyDomes/                                              Studio HDRI symlink/asset (PureSky-01 1024p)
|   `-- UiIcons__MenuIcons/                                    24px Vale house-style #172b3a stroke icons
|-- 02__Src__AppModules/
|   |-- 01__AppCore/                                           Boot, StateManager, Router (Gallery <-> Viewer), Viewport, Session
|   |-- 02__AppData/                                           Na__DetailLibrary__AppConfig__.json, Hotkeys, Finish Palettes
|   |-- 03__AppUtils/                                          ApiClient, DomHelpers, Toast, Formatters, ActivityLog bridge
|   |-- 04__MathUtils/                                         Na__DetailLibrary__Coords__.js (SU mm <-> Three m), Bounds
|   |-- 10__System__EngineHost/                                SOLE door into ValeVision 3D MaxEngine + MaterialsSystem + RenderLoop
|   |-- 11__System__MaquetteStage/                             Studio lights, HDRI env, ground grid, below-horizon OrbitControls
|   |-- 15__System__ObjectLibraryLoader/                       MasterIndex loader, Unified Asset JSON -> PBR Mesh + FatLines + GLB
|   |-- 20__Feature__DetailGallery/                            Search box, Tier tabs, Collection shelves, Status badges, Cards
|   |-- 25__System__DetailKinematics/                          Multi-axis ROT hinges, MVE slides, Hover Prompt, Sliders, Exploded View
|   |-- 26__System__AssemblyOutliner/                          Left-to-Right expandable Tree Canvas/Outliner synced with 3D scene
|   |-- 30__System__ViewerTools/                               Hover/Click Part Inspector, Ghost/Isolate, 2D Orthographic Views modal
|   |-- 41__System__CrossSectionCut/                           Live X/Y/Z clipping planes with Clipper2 #f0f0f0 solid caps
|   |-- 44__System__MeasureTool3d/                             Vertex-to-Vertex & Face-to-Face 3D measurement overlay (SVG)
|   |-- 48__System__CalloutAnnotations/                        3D anchored leader pins (Staff notes vs Client-visible callouts)
|   |-- 60__Feature__SaveThumbnail/                            4:3 studio offscreen/live WebP thumbnail capture -> API save
|   |-- 70__Feature__AuthoringStudio/                          Admin/Manager authoring panel (assembly composer, hinges, approval)
|   `-- 93__Feature__ClientLinks/                              ValeVision-styled Share modal, revocable client tokens, Email, Client mode
|-- 03__Style__AppStylesheets/
|   |-- Na__DetailLibrary__Styles__Index__.css                 Cascade manifest (@import in strict order)
|   |-- Na__DetailLibrary__Styles__TokensAndShell__.css        --Vale_* tokens, 60px top header, layout shell
|   |-- Na__DetailLibrary__Styles__Gallery__.css               Search bar, shelf pills, detail cards, Gold SSOT badges
|   |-- Na__DetailLibrary__Styles__Viewer3d__.css              #renderCanvas, right Tools dock, bottom kinematics bar, hover chip
|   |-- Na__DetailLibrary__Styles__AssemblyOutliner__.css      Left-to-Right expandable nested tree outliner
|   |-- Na__DetailLibrary__Styles__Authoring__.css             Management/AppAdmin authoring controls
|   `-- Na__DetailLibrary__Styles__ClientMode__.css            na-client-mode rules hiding staff chrome before first paint
|-- 10__ObjectLibrary__ValeStandards/                          THE VALE OBJECT LIBRARY (Section 6.2)
|-- 50__UserData__DetailLibrary/                               Server->PC user data: UserData__ShareLinks/, UserData__UserConfigs/
|-- 80__Testing__LocalTestServer/                              PC-only sandbox config & fake user switcher
|-- 96__Dev__McpServer__Python/                                PC-only Python MCP server (valedetaillibrary: vvdl_* tools)
|-- DetailLibrary__DEVLOG__.md
|-- DetailLibrary__Pwa__Manifest__.webmanifest
|-- DetailLibrary__Pwa__ServiceWorker__.js
|-- DetailLibrary__README__.md
|-- DetailLibrary__TestServer__LocalServer__.py
|-- INITIAL_BRIEF__.md
|-- InitialPlan__01-Dec-2026__0.0.1__.md
|-- Start__DetailLibrary__TestServer__8033__.bat
`-- index.html
```

### 6.2 Object Library Structure (`10__ObjectLibrary__ValeStandards/`)

Tailored directly to Object Library 2.1 (`ValeObjectLibrary__Demo__2.0.0__.html` and `Vale__IdSeries`):

```text
10__ObjectLibrary__ValeStandards/
|-- ObjectLibrary__MasterIndex__.json                          Generated fast lookup index (all tiers, shelves, search tokens, thumbnails)
|-- ObjectLibrary__Register__SeriesAndShelves__.json           Hand-kept columnified register of Vale__Id series (10_ to 62_+) & Shelves
|-- 00__Schemas/
|   |-- ObjectLibrary__Schema__UnifiedAsset__0.0.1__.json      Component / Product geometry + 2D views + metadata schema
|   |-- ObjectLibrary__Schema__AssemblyDetail__0.0.1__.json    Assembly / Detail maquette composition + kinematics + callouts schema
|   |-- ObjectLibrary__Schema__Family__0.0.1__.json            Family bundle schema
|   `-- ObjectLibrary__Schema__Resource__0.0.1__.json          Shared Resource (profile, timber, paint, sheet, spec) schema
|-- 01__Resources/
|   |-- Res__Profiles/                                         Ogee, Astragal, Bolection, Lambs Tongue, Cornice, Extrusions
|   |-- Res__Materials/                                        Accoya, Oak, Sapele, Tulipwood, Douglas Fir, Lead, Aluminium, Glass
|   |-- Res__PaintAndFinishes/                                 Vale Paint Card (no01 Vale White...), RAL, Ironmongery Brass/Nickel/Bronze
|   `-- Res__Specifications/                                   Double glazing units, seals, fixings, casting specs
|-- 02__Components/
|   |-- 11_1000__ColumnParts/
|   |-- 14_1000__EntablatureParts/
|   |-- 20_1000__WindowComponents/                             Window frame head, cill, jamb, transom, mullion, casement stiles/rails, beads
|   `-- <Code>__<Name>/
|       |-- <Code>__<Name>__ComponentData__.json               Columnified metadata + unified Mesh3D + 2D Front/Right/Top projections
|       |-- Content__Thumbnails/<Code>__<Name>__Thumbnail__.webp
|       `-- ServerData__SourceCadFiles/                        404-gated to outsiders; Employee+ API download (.skp, .dxf)
|-- 03__Products/
|   |-- 30_1000__IronmongeryHinges/                            Butt hinges, friction stays, casement fasteners, stays
|   |-- 50_1000__RoofFinialsAndCrestings/
|   `-- <Code>__<Name>/
|       |-- <Code>__<Name>__ProductData__.json                 Columnified SKU data + Mesh3D / optional GLB pair + 2D views
|       |-- Content__Thumbnails/<Code>__<Name>__Thumbnail__.webp
|       `-- ServerData__SourceCadFiles/                        404-gated (.skp, .dxf, supplier datasheet PDF)
|-- 04__Assemblies/
|   |-- 21_1000__WindowArrangements/
|   |   |-- 21_1001__WindowCasement__SideHungArrangement/      SEPARATE GALLERY CARD 1 (Decision D15)
|   |   |   |-- 21_1001__WindowCasement__SideHungArrangement__AssemblyData__.json
|   |   |   |-- Content__Thumbnails/21_1001__Thumbnail__.webp
|   |   |   `-- ServerData__SourceCadFiles/                    Assembled .skp & 2D detail .dxf
|   |   `-- 21_1002__WindowCasement__TopHungArrangement/       SEPARATE GALLERY CARD 2 (Decision D15)
|   |       |-- 21_1002__WindowCasement__TopHungArrangement__AssemblyData__.json
|   |       |-- Content__Thumbnails/21_1002__Thumbnail__.webp
|   |       `-- ServerData__SourceCadFiles/
|   `-- <SeriesFolder>/<Code>__<Name>/
`-- 05__Families/
    `-- <Code>__<Name>/<Code>__<Name>__FamilyData__.json
```

---

## 7. Strict Columnified JSON Contracts

Every hand-kept and plugin-exported JSON file in Detail Library follows Adam's Restart (`Block__Field`) or Record (`System__Record__Field`) dialect, 4-space indentation, root keys hugging `:`, inner keys padded to the block's longest key + 1 space before `: `, blank lines between top-level blocks, and unit suffixes (`Mm`, `Deg`, `Ms`, `Px`).

### 7.1 Component / Product Unified Asset JSON (`<Code>__<Name>__ComponentData__.json`)

```json
{
    "DetailAsset__Component__Meta": {
        "Meta__FileName"      : "20_1001__WindowFrame__HeadSection__ComponentData__.json",
        "Meta__SchemaVersion" : 1,
        "Meta__Version"       : "0.0.1",
        "Meta__Created"       : "01-Dec-2026",
        "Meta__Author"        : "Adam Noble - Noble Architecture"
    },

    "DetailAsset__Component__Identity": {
        "Identity__ValeId"     : "20_1001",
        "Identity__Tier"       : "component",
        "Identity__Name"       : "Window Frame Head Section",
        "Identity__Collection" : "Doors and Windows",
        "Identity__Range"      : "Standard Casement Windows",
        "Identity__Status"     : "Approved Standard",
        "Identity__ApprovedBy" : "USR00000001",
        "Identity__ApprovedOn" : "01-Dec-2026"
    },

    "DetailAsset__Component__Specification": {
        "Spec__Summary"        : "Rebated Accoya outer window head section with weather-seal groove and drip mould.",
        "Spec__ResourceIds"    : ["RES-MAT-ACCOYA", "RES-PRF-OGEE", "ValePaintFinish__no01-ValeWhite__"],
        "Spec__DefaultFaceMat" : "MAT302__Paint__FarrowAndBall__Wevet",
        "Spec__DefaultEdgeMat" : "MTE102__LineColour__SoftBlack__L20",
        "Spec__WidthMm"        : 920.0,
        "Spec__DepthMm"        : 95.0,
        "Spec__HeightMm"       : 70.0,
        "Spec__Parameters"     : ["Length"]
    },

    "DetailAsset__Component__OriginAndBounds": {
        "Origin__MarkerName"  : "00__OriginPoint",
        "Origin__Frame"       : "SketchUpMm_ZUp",
        "Bounds__MinMm"       : [0.0, 0.0, 0.0],
        "Bounds__MaxMm"       : [920.0, 95.0, 70.0]
    },

    "DetailAsset__Component__Views2d": {
        "Views2d__FrontElevation" : { "View__Label": "Front Elevation", "View__PolylinesMm": [], "View__ArcsMm": [] },
        "Views2d__RightElevation" : { "View__Label": "Right Elevation", "View__PolylinesMm": [], "View__ArcsMm": [] },
        "Views2d__TopPlan"        : { "View__Label": "Top Plan",        "View__PolylinesMm": [], "View__ArcsMm": [] }
    },

    "DetailAsset__Component__Geometry3d": {
        "Geometry__Mode"        : "InlineMesh3d",
        "Geometry__GlbMeshUrl"  : null,
        "Geometry__GlbLinesUrl" : null,
        "Geometry__VerticesMm"  : [],
        "Geometry__Normals"     : [],
        "Geometry__Uvs"         : [],
        "Geometry__Faces"       : [],
        "Geometry__Edges"       : []
    },

    "DetailAsset__Component__SourceFiles": {
        "Source__SketchUpFile" : "ServerData__SourceCadFiles/20_1001__WindowFrame__HeadSection__.skp",
        "Source__Cad2dFile"    : "ServerData__SourceCadFiles/20_1001__WindowFrame__HeadSection__.dxf"
    }
}
```

### 7.2 Assembly / Detail Maquette JSON (`<Code>__<Name>__AssemblyData__.json`)

Supports nested sub-assemblies (for example an `OuterFrame` static group and a `CasementLeaf` moving sub-assembly containing stiles, rails, glazing, and moving hinge leaves), multi-axis `Kinematics__Joints`, `ExplodedView__Vectors`, `Callouts`, and `SavedScenes`:

```json
{
    "DetailAssembly__Record__Meta": {
        "Meta__FileName"      : "21_1001__WindowCasement__SideHungArrangement__AssemblyData__.json",
        "Meta__SchemaVersion" : 1,
        "Meta__Version"       : "0.0.1",
        "Meta__Created"       : "01-Dec-2026",
        "Meta__Author"        : "Adam Noble - Noble Architecture"
    },

    "DetailAssembly__Record__Identity": {
        "Identity__ValeId"         : "21_1001",
        "Identity__Tier"           : "assembly",
        "Identity__Name"           : "Side-Hung Casement Window Arrangement",
        "Identity__Subtitle"       : "Standard rebated Accoya frame with flush side-hung casement and butt hinges",
        "Identity__Collection"     : "Doors and Windows",
        "Identity__Range"          : "Casement Window Details",
        "Identity__Departments"    : ["Concept", "Technical", "Production", "Sales"],
        "Identity__Status"         : "Approved Standard",
        "Identity__ApprovedBy"     : "USR00000001",
        "Identity__ApprovedOn"     : "01-Dec-2026",
        "Identity__ThumbnailUrl"   : "Content__Thumbnails/21_1001__Thumbnail__.webp"
    },

    "DetailAssembly__Record__Nodes": [
        {
            "Node__Uid"              : "GRP-OUTER-FRAME",
            "Node__ParentUid"        : null,
            "Node__Kind"             : "SubAssemblyGroup",
            "Node__Label"            : "Outer Window Frame",
            "Node__PositionSuMm"     : [0.0, 0.0, 0.0],
            "Node__RotationSuDeg"    : [0.0, 0.0, 0.0],
            "Node__ExplodeOffsetMm"  : [0.0, 0.0, 0.0]
        },
        {
            "Node__Uid"              : "PART-HEAD-01",
            "Node__ParentUid"        : "GRP-OUTER-FRAME",
            "Node__Kind"             : "ComponentInstance",
            "Node__RefValeId"        : "20_1001",
            "Node__Label"            : "Frame Head",
            "Node__Quantity"         : 1,
            "Node__PositionSuMm"     : [0.0, 0.0, 1130.0],
            "Node__RotationSuDeg"    : [0.0, 0.0, 0.0],
            "Node__ExplodeOffsetMm"  : [0.0, 0.0, 140.0],
            "Node__MaterialOverrides": {}
        },
        {
            "Node__Uid"              : "GRP-CASEMENT-LEAF",
            "Node__ParentUid"        : null,
            "Node__Kind"             : "AnimatedSubAssembly",
            "Node__Label"            : "Side-Hung Casement Leaf",
            "Node__JointId"          : "JNT-CASEMENT-OPEN",
            "Node__PositionSuMm"     : [58.0, 18.0, 58.0],
            "Node__RotationSuDeg"    : [0.0, 0.0, 0.0],
            "Node__ExplodeOffsetMm"  : [0.0, -180.0, 0.0]
        }
    ],

    "DetailAssembly__Record__Kinematics": {
        "Kinematics__HoverPromptsEnabled" : true,
        "Kinematics__ExplodeMaxFactor"    : 1.0,
        "Kinematics__Joints": [
            {
                "Joint__Id"              : "JNT-CASEMENT-OPEN",
                "Joint__Label"           : "Open Side-Hung Casement",
                "Joint__PromptLabel"     : "Click casement to open or close",
                "Joint__Type"            : "HingePivot",
                "Joint__TargetNodeUid"   : "GRP-CASEMENT-LEAF",
                "Joint__PivotPointSuMm"  : [58.0, 18.0, 58.0],
                "Joint__AxisSuVector"    : [0.0, 0.0, 1.0],
                "Joint__MinAngleDeg"     : 0.0,
                "Joint__MaxAngleDeg"     : 85.0,
                "Joint__DefaultAngleDeg" : 0.0,
                "Joint__DurationMs"      : 650,
                "Joint__ClientInteractive": true
            }
        ]
    },

    "DetailAssembly__Record__Callouts": [
        {
            "Callout__Id"            : "CAL-01",
            "Callout__Number"        : 1,
            "Callout__Title"         : "100mm Solid Brass Butt Hinge",
            "Callout__Body"          : "Recessed flush into Accoya jamb and casement stile; stainless fixings.",
            "Callout__AnchorSuMm"    : [58.0, 18.0, 960.0],
            "Callout__OffsetSuMm"    : [-140.0, -80.0, 60.0],
            "Callout__TargetNodeUid" : "PRD-HINGE-TOP",
            "Callout__ClientVisible" : true
        }
    ],

    "DetailAssembly__Record__Scenes": [
        {
            "Scene__Id"          : "SCN-HERO",
            "Scene__Label"       : "3/4 Exterior View",
            "Scene__PositionMm"  : [1450, 1150, 1650],
            "Scene__TargetMm"    : [460, 600, -48],
            "Scene__FovDeg"      : 32.0,
            "Scene__JointPoses"  : { "JNT-CASEMENT-OPEN": 35.0 },
            "Scene__Explode"     : 0.0
        }
    ]
}
```

---

## 8. User Interface, Left-to-Right Tree Outliner, and Client Sharing

### 8.1 App Styling and Header
- Identical Vale house aesthetic (`--Vale_PrimaryBrand: #172b3a`, `--Vale_AccentBlue: #3498db`, `#f8f9fa` page canvas, 60 px fixed white header with `#172b3a` 2 px bottom rule, `/AppAssets__CommonApplicationAssets/Logo__ValeGardenHouses` horizontal header logo, shared `ValeUserLogin` initials avatar, and `#172b3a` 24 px stroke icons).

### 8.2 Gallery View (`/detail-library/`)
- **Search Bar:** Instant filtering across title, `Vale__Id` (`21_1001`), part codes (`T`, `RU`, `VG...`), materials, and department tags (hotkey `/`).
- **Tier Filter Tabs:** `Details (Assemblies & Families)` (default) | `Components` | `Products` | `Resources`.
- **Collection Shelves:** `All Shelves` | `Columns` | `Interior` | `Openings` | `Roof` (matching Object Library 2.1).
- **Detail Cards:** 4:3 studio WebP thumbnail, Gold `Approved Standard` (or `Draft` / `Under Review` for Managers/Admins) pill, `Vale__Id` chip, part count, interactive animation badge (e.g. `Interactive Casement + Hinges`), quick **Share** button, and click to launch 3D Viewer.

### 8.3 3D Viewer (`/detail-library/?detail=<id>`)
- **Left-to-Right Interactive Assembly Tree Outliner (`26__System__AssemblyOutliner`):**
  - Docked/expandable drawer (or split-pane mode) rendering the detail's hierarchy in columns from **Left to Right** (`Assembly` -> `Sub-Assemblies` -> `Components & Products` -> `Shared Resources`), with expand/collapse chevrons on every branch.
  - Clicking any node highlights its 3D geometry, frames or isolates it, and displays its live attributes; hovering or clicking any part in the 3D scene expands and highlights its branch in the Left-to-Right Outliner.
  - Includes an **Audit Check** badge verifying missing `Vale__Id`s, unresolved `MAT###`/`MTE###` materials, or zero-volume parts.
- **Kinematics & Hover Prompt (`25__System__DetailKinematics`):**
  - Hovering over a casement leaf or movable part shows ValeVision 3D's crisp floating prompt chip (`Click casement to open or close`) and subtle rim highlight.
  - Clicking smoothly animates open/closed (`650 ms` ease-in-out); dragging the bottom/panel **Opening Angle Slider (`0°` to `85°`)** or **Exploded Assembly Slider (`0%` to `100%`)** scrubs every joint and component offset in real time!
- **Employee Inspection & Authoring Tools:**
  - **Part Inspector** (Component vs Product badge, `Vale__Id`, profile, material, L x W x H in mm, quantity, Isolate / Ghost Others, and **View 2D Orthographic Drawings** showing Front, Right, and Top projections).
  - **Live 3D Cross-Section Plane** (X, Y, Z axis selector, millimetre position slider, flip normal, `#f0f0f0` Clipper2 solid cut caps with `#323232` outlines).
  - **3D Measure Tool** (Vertex-to-Vertex and Face-to-Face in mm over an SVG overlay).
  - **Save Thumbnail** (`Management` / `AppAdmin`): frames the current 3D view, hides UI helpers/gizmos, renders a crisp 4:3 WebP card thumbnail, POSTs to `/detail-library/api/library/<id>/thumbnail`, and updates `ObjectLibrary__MasterIndex__.json`.
  - **CAD / SketchUp Source Downloads** (`Employee+`): gated download buttons for `.skp` and `.dxf` files in `ServerData__SourceCadFiles/`.
- **Client Share Links (`93__Feature__ClientLinks`):**
  - Same two-tab modal as ValeVision 3D (**Internal Staff Link** vs **External Client Sharing**): create token with label & expiry days, copy production URL, send via Microsoft Graph email with pre-send check modal, view open counts, and one-click **Revoke** (`RevokedIso` stamped, never deleted).

---

## 9. Two-Way SketchUp 2027 Plugin & Dual MCP Architecture

### 9.1 SketchUp Component Editor Tools + `Na__SketchUpMcp` Upgrade
1. **House-Style Columnified Exporter (`09__ExportTools` + `12__McpOperations`):**
   - Upgrades `Na__ComponentEditorTools` export output to produce strict columnified JSON matching Section 7.1 (`DetailAsset__Component__*` / `DetailAsset__Product__*`), preserving `00__OriginPoint`, `MAT###` face materials, `MTE###` edge colours and soft/smooth/hidden flags, and 2D Front/Right/Top projections, plus copying the clean `.skp` into `ServerData__SourceCadFiles/`.
   - Adds **Assembly Decompose & Export** (`export_detail_assembly`): inspects a selected SketchUp assembly group/component, exports each unique child Component/Product once, reads `ROT###` / hinge markers and part transforms in mm, and writes `<Code>__<Name>__AssemblyData__.json`.
2. **Reverse Detail-to-SketchUp Builder (`import_detail_to_sketchup`):**
   - Two-way parity tool: reads any Detail Library `ComponentData__.json`, `ProductData__.json`, or `AssemblyData__.json` created or edited by an agent/admin in the web app and reconstructs the exact nested SketchUp 2027 `ComponentDefinition`s, `00__OriginPoint` markers, `MAT###` materials, `MTE###` edge colours, soft/smooth edge flags, tags, and assembly placements inside an open SketchUp 2027 session (as a single undoable operation) and saves the `.skp` into `ServerData__SourceCadFiles/`!

### 9.2 Detail Library Python MCP Server (`valedetaillibrary` / `vvdl_*`)
Located at `Vale__ValeVision__DetailLibrary/96__Dev__McpServer__Python/Na__DetailLibraryMcp__Server__Main__.py` (registered in `~/.claude.json` and Antigravity's `mcp_config.json`):
- `vvdl_status`: App version, library counts per tier, test server status, SketchUp bridge status.
- `vvdl_library_list`, `vvdl_library_get`: Browse and inspect Resources, Components, Products, Assemblies, and Families.
- `vvdl_asset_upsert`, `vvdl_assembly_upsert`: Create or update Components, Products, and Assemblies (auto-columnifying JSON in house style, rebuilding `ObjectLibrary__MasterIndex__.json`, and validating every `Vale__Id` and resource link).
- `vvdl_validate`: Full schema, broken-reference, coordinate-bounds, and JSON columnification check across `10__ObjectLibrary__ValeStandards/`.
- `vvdl_sketchup_export_part`, `vvdl_sketchup_export_assembly`, `vvdl_sketchup_build_from_library`: High-level two-way bridge orchestrating `Na__SketchUpMcp` <-> `10__ObjectLibrary__ValeStandards/`.
- `vvdl_sandbox_start`, `vvdl_sandbox_stop`, `vvdl_open`, `vvdl_close`: Headless Edge Playwright automation against sandbox port `8046` as `AppAdmin`, `Management`, `Employee`, `Affiliate`, or `Client`.
- `vvdl_animate`, `vvdl_section_cut`, `vvdl_screenshot`, `vvdl_thumbnail_bake`, `vvdl_ui_read`: Pose casement joints at `0° / 45° / 85°`, scrub exploded view, cut 3D sections, verify visual output, and bake 4:3 WebP Gallery thumbnails automatically.
- `vvdl_server_compare`, `vvdl_server_push`, `vvdl_server_collect`: Safe wrappers around `VirtualServerManager__SyncEngine__.py` (`dry_run` by default).

---

## 10. Vale Server Registration (`VirtualServerManager` & NGINX)

1. **`Server__Api/Api__ValeVision__DetailLibrary/wsgi.py`:**
   - Flask app `ValeVisionDetailLibrary` on `127.0.0.1:8007`, mounting shared `/api/accounts` and `/api/activity`, plus `/api/health`, `/api/library/index`, `/api/library/item/<id>`, `/api/library/assembly`, `/api/library/<id>/thumbnail`, `/api/library/<id>/source-download/<filename>`, `/api/shares/<id>` (list, create, revoke), and `/api/client-link/<id>`.
2. **`VirtualServerManager__SyncMap__.json`:**
   - Mapping `detaillibrary` (`Local: "Vale__ValeVision__DetailLibrary"`, `Remote: "Vale__ValeVision__DetailLibrary"`, `Kind: "web"`, `DefaultLane: "code"`, `Content` including `Content__*` and `ServerData__SourceCadFiles`, `UserData` including `50__UserData__DetailLibrary`), plus `ServerMadeContent` entry for server-saved detail records/thumbnails.
3. **`VirtualServerManager__UrlRoutes__.json`:**
   - Route `Id: "detaillibrary"`, `Path: "detail-library"`, `Target: "Vale__ValeVision__DetailLibrary"`, `Entry: "index.html"`, `Api: true`, `ApiPort: 8007`.
   - Validated locally via `engine routes` and `ValeDev__LocalServer__.py` (`http://127.0.0.1:8030/detail-library/`); live VPS push, `vale@ValeVision__DetailLibrary` systemd enablement, and `engine nginx-apply` held strictly for Adam's explicit go-ahead after local review.

---

## 11. Buildout Waves

1. **Wave 1 (Plan & Shared MaxEngine PBR Extension):** Write this plan; add `Na__MaterialsSystem__ProceduralPbr__.js` and `ClearCoat`/`RenderAlbedoHex` support to `Vale__ValeVision3D` `20__System__MaterialsSystem` so both apps share one master PBR engine.
2. **Wave 2 (Object Library 2.1, Seed Casement Details, Flask API & Server Config):** Scaffold `10__ObjectLibrary__ValeStandards/` with schemas, resources, shared window frame/casement/hinge components & products, and two seed Detail Assemblies (`21_1001` Side-Hung Casement Window and `21_1002` Top-Hung Casement Window) so every feature works live immediately; build `Api__ValeVision__DetailLibrary` (`8007`), update `.gitignore`, `SyncMap`, and `UrlRoutes`.
3. **Wave 3 (Gallery & 3D Viewer Web Application):** Build `Vale__ValeVision__DetailLibrary` (`index.html`, stylesheets, Gallery with search/shelves, `10__System__EngineHost` loading `MaxEngine`, Studio Stage, Left-to-Right Nested Assembly Outliner, Kinematics hover prompt + angle & exploded sliders, Part Inspector, 2D Views, Cross-Section Caps, 3D Measure, 3D Callouts, Save Thumbnail, Authoring Studio, and Client Share Links).
4. **Wave 4 (Two-Way SketchUp Component Editor & `Na__SketchUpMcp` Upgrade):** Add columnified Detail Library JSON export, Assembly Decomposition export, and reverse Library-to-SketchUp reconstruction to `Na__ComponentEditorTools` and `Na__SketchUpMcp`.
5. **Wave 5 (Detail Library Python MCP Server & `66-vgh-vale-detail-library` Skill):** Build `96__Dev__McpServer__Python` (`vvdl_*` tools + self-test), register MCP config, author `66-vgh-vale-detail-library/vgh-vale-detail-library` (`SKILL.md`, `references/`, `scripts/skill_memory.py`, `document-images/`), link junction, and pass `check_skill_layout.py`, `check_skill_images.py`, `check_skill_delegation.py`, ES module syntax checks, and API/MCP self-tests.
6. **Wave 6 (Production Window Casement Ingestion from Adam's SketchUp Details):** Once Adam supplies the exact Vale window casement `.skp` / profile details, run the SketchUp -> Detail Library pipeline end-to-end to replace the seed geometry in `21_1001` (Side-Hung) and `21_1002` (Top-Hung) with exact production profiles and bake final thumbnails.
