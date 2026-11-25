# ValeVision 3D - Furnishings System: Adam's Furniture Library, Placed by Drag and Drop, Synced With SketchUp

**Status**: Planned 25-Nov-2026, being built by a MANAGER and three WORKER sessions (section 7). Nothing committed or pushed until Adam says.
**Created**: 25-Nov-2026
**Owner**: Adam Noble
**Base**: ValeVision3D v2.99.0. The pattern is the Entourage system (`ValeVision__PLAN__EntourageSystem__.md`, `02__Src__AppModules/23__System__Entourage/`). This file is the interface contract every session builds to: a change to it goes through the MANAGER.

## 1. Adam's Brief

Adam, 25-Nov-2026:

> "Update ValeVision 3D so as it has a Furnishings Assets library. It should feature a drag and drop system similar to the entourage system. Ensure there is a furniture assets folder and a script for the SketchUp Asset -> ValeVision Asset, I may also build the same drag and drop furniture tool to TrueVision in the future but not yet desiced"

> "the aim is in the future i can ask a agent to port a asset from my assets library D:\06_CoreLib__Web3D\SketchUp__SourceFiles\10__SketchUp__CoreComponentLib into ValeVision, so use the same asset codes etc for the GLBs"

> "first task is to add the feature, then I will give you the first assets in .skp to port after the system is ready"

## 2. Decisions

### Adam's answers (25-Nov-2026: "1. Yes 2. Yes 3. Yes 4. Only Category graphics 5. A 6. A 7. A 8. B. 9. B 10. A")

| # | Decision | What it means |
|---|---|---|
| F01 | Library folders mirror the core library | `55__Furnishings__AssetLibrary` at the app root. One level of series folders named exactly as the core library's, all made now (section 4.1). The core library's `19__` set has no series folders, so `19_4000__PottedPlants` and `19_4100__DecorVases` are added |
| F02 | The id is the core code; files carry the SketchUp name without its size, plus the version | `18_1001__Lounge__Armchair__TubChair__Type-01__0.0.1__MeshModel__.glb`. The longest path on the PC is 237 of Windows' 260 characters |
| F03 | Eleven categories | Section 4.2. Electrical (`17_8000`) and Heating (`17_9000`) are services, left out |
| F04 | Category graphics only | The Dev row's armchair (`Icon__ToolsMenu__Furnishings__.svg`, 05-Nov-2026) stays. Eleven new category glyphs |
| F05 | Card pictures drawn by ValeVision's own whitecard engine | The converter renders each version's GLB pair headless into a WebP beside it |
| F06 | Projects keep the version they placed | A project pins each asset's version; Update to Latest is a click; old versions stay in the library for ever |
| F07 | 3D now, drawings later | The live view, stills, thumbnails, video and a sheet's 3D pictures, on both engines. Plans and elevations are a later stage: off |
| F08 | On for every project from the first push | As people and plants: only a saved `Enabled` false turns it off, for everyone |
| F09 | SketchUp both ways now | Cloud Sync's Sync Furnishings tab (section 5.6) |
| F10 | MANAGER, three WORKERs and a VALIDATOR | Section 7 |

### Defaults taken (Adam saw them in the plan and did not change them)

| # | Default |
|---|---|
| D01 | Furniture keeps its real size: no Bigger or Smaller, no scale in the record |
| D02 | It turns about the vertical only: a handle on the ring snapping to 15 degrees (Alt for free), R turns 90, Shift+R back 90 |
| D03 | It lands on whatever faces up (floor, terrace, a table top), as people do |
| D04 | The saved position is the asset's own SketchUp insertion point, so the SketchUp sync is exact. The ring and the turn work about the footprint's centre |
| D05 | Access as people: Employee and up place on a computer or tablet; an AppAdmin has the Dev row; clients and Affiliates only see; phones look |
| D06 | Show Furnishings and Transparency for everyone where something is placed. A new project starts solid (0%) |
| D07 | Release v2.99.1. Every new module, schema and tool file starts at 0.0.1, and every bump is +0.0.1 (Adam's global rule of 19-Nov-2026) |
| D08 | The library is plain app content (generic furniture, no client data): no nginx change |
| D09 | GLBs are exported with the GLB Builder's `:indexed_only` material mode: whitecard on PureEngine, `MAT###` materials on MaxEngine |
| D10 | The Entourage panel's pattern: Assets (category tabs, search, picture cards), In This Project, Changes; Save, Undo, Redo |
| D11 | The shared tool host, overlay and surface pick STAY in `24__System__Vegetation/20__System__Tools`, and Furnishings imports them from there as Entourage's figure tool does. Changed 25-Nov-2026 (MANAGER, on the app WORKER's evidence): TrueVision carries the same three files at the same paths, and joint plants changes (v2.99.0 with TrueVision v2.189.0) rely on the two trees diffing cleanly (lesson L076). The Entourage working memory's "move them when Furnishings comes" is withdrawn. A move, if ever wanted, is a rename in both apps together |

## 3. Shared Datum Block

```text
App      : D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision3D (live checkout, main, PUBLIC repo)
Job      : C:\Users\adamw\AppData\Local\Na__AgentJobs\2026-11-25__ValeVision3D__Furnishings\06__Reports (notes, console)
Source   : D:\06_CoreLib__Web3D\SketchUp__SourceFiles\10__SketchUp__CoreComponentLib\Na__CoreLib__3dAssets
Frames   : SketchUp inches, Z up. three.js metres, Y up: three = (su.x, su.z, -su.y). Saved: integer mm in three.js axes.
           A turn about SketchUp +Z is the same turn about three +Y: positive is counter-clockwise seen from above.
GLB      : metres, Y up, origin at the asset's SketchUp insertion point, written by the GLB Builder for one instance
           at the origin with no turn (Z_UP_TO_Y_UP_MATRIX only).
Versions : app v2.99.1; new files 0.0.1; MCP server 1.2.0 -> 1.2.1; Cloud Sync 0.7.1 -> 0.7.2; asset versions 0.0.1 up.
Ports    : never 8020, 8030, 8031, 8032. App WORKER 8043, converter WORKER 8044, VALIDATOR 8045 (testing servers).
```

## 4. The Library

### 4.1 Folders and files

```text
55__Furnishings__AssetLibrary/
|-- FurnishingsLibrary__Register__.json                    hand-kept: numbering, naming, series, categories
|-- FurnishingsLibrary__Index__.json                       generated by the build util: what the app reads. Never edit
|-- FurnishingsLibrary__Schema__AssetData__0.0.1__.json    JSON schema of one AssetData file
|-- Na__Furnishings__BuildUtil__Library__.py               convert, index, validate, folders (PC only: *.py is never pushed)
|-- 17_1000__Kitchen/  17_2000__Utility/  17_4000__Bathroom/  17_7000__Lighting/
|-- 18_1000__Lounge/  18_1100__Ottomans/  18_1200__ModularSofas/  18_1300__ModularSofaArrangements/
|-- 18_1400__Televisions/  18_1500__MusicalInstruments/  18_2000__Bedroom/  18_2100__Beds/
|-- 18_3000__Dining/  18_9000__OutdoorLiving/  18_9400__BarFurniture/
`-- 19_4000__PottedPlants/  19_4100__DecorVases/
```

Per asset, in its series folder:

| File | Name |
|---|---|
| Mesh, per version | `{Code}__{Name}__{Version}__MeshModel__.glb` |
| Linework, per version | `{Code}__{Name}__{Version}__LineworkModel__.glb`, absent when the asset has no visible edges (section 4.3) |
| Card picture, per version | `{Code}__{Name}__{Version}__Thumbnail__.webp` (4:3, white ground) |
| The asset's record | `{Code}__{Name}__AssetData__.json` (one per asset, every version listed) |

- `{Code}` is the core library's code, unchanged (`18_1001`). Pattern `^[0-9]{2}_[0-9]{3}[1-9]$`. Codes are never renumbered or reused; a retired one is listed in the register.
- `{Name}` is the SketchUp file's name segments after the code, less the last segment when it is a size (`L595mmxW595mm`, `W1300mm_x_D1050mm`, `Dia454mm_x_H450mm`): `18_1001__Lounge__Armchair__TubChair__Type-01__.skp` gives `Lounge__Armchair__TubChair__Type-01`. The sizes live in the AssetData.
- Every path from the library root stays within 150 characters; the build util refuses one longer.
- An empty series folder holds `README__{SeriesFolder}__.md`, one line naming its core library source folder, so git carries it.

### 4.2 Categories (the browser's tabs, in this order)

| Key | Label | Series | Icon (from the app root) |
|---|---|---|---|
| `Lounge` | Lounge | `18_1000`, `18_1100`, `18_1200`, `18_1300` | `01__AppAssets__ValeVision/UiIcons__MenuIcons__FurnishingsCategories/Icon__FurnishingsCategory__Lounge__.svg` |
| `Dining` | Dining | `18_3000` | `...Icon__FurnishingsCategory__Dining__.svg` |
| `Kitchen` | Kitchen | `17_1000` | `...Icon__FurnishingsCategory__Kitchen__.svg` |
| `Bedroom` | Bedroom | `18_2000`, `18_2100` | `...Icon__FurnishingsCategory__Bedroom__.svg` |
| `Bathroom` | Bathroom | `17_4000` | `...Icon__FurnishingsCategory__Bathroom__.svg` |
| `Utility` | Utility | `17_2000` | `...Icon__FurnishingsCategory__Utility__.svg` |
| `OutdoorFurniture` | Outdoor Furniture | `18_9000` | `...Icon__FurnishingsCategory__OutdoorFurniture__.svg` |
| `TvAndMusic` | TV and Music | `18_1400`, `18_1500` | `...Icon__FurnishingsCategory__TvAndMusic__.svg` |
| `GamesAndBar` | Games and Bar | `18_9400` | `...Icon__FurnishingsCategory__GamesAndBar__.svg` |
| `Lighting` | Lighting | `17_7000` | `...Icon__FurnishingsCategory__Lighting__.svg` |
| `PlantsAndDecor` | Plants and Decor | `19_4000`, `19_4100` | `...Icon__FurnishingsCategory__PlantsAndDecor__.svg` |

A missing icon file shows the label alone, so the app never waits on the graphics.

### 4.3 One AssetData file (sidecar dialect, `Block__Field`)

```json
{
    "Asset__Id"          : "18_1001",
    "Asset__Name"        : "Tub Chair",
    "Asset__Description" : "A tub armchair, Type 01",
    "Asset__Meta"        : { "Meta__Version": "0.0.1", "Meta__Created": "25-Nov-2026", "Meta__Author": "Adam Noble - Noble Architecture", "Meta__Status": "Active" },
    "Asset__Identity"    : { "Identity__Code": "18_1001", "Identity__Set": "18", "Identity__Series": "18_1000", "Identity__SeriesFolder": "18_1000__Lounge", "Identity__Category": "Lounge", "Identity__FileStem": "18_1001__Lounge__Armchair__TubChair__Type-01" },
    "Asset__Source"      : { "Source__SketchUpFile": "18__Objects__Furniture/18_1000__Lounge/18_1001__Lounge__Armchair__TubChair__Type-01__.skp", "Source__DefinitionName": "...", "Source__FileSha256": "...", "Source__FileModified": "..." },
    "Asset__Size"        : { "Size__WidthMm": 800, "Size__DepthMm": 825, "Size__HeightMm": 780 },
    "Asset__Placement"   : { "Placement__BoundsMinMm": [0, 0, 0], "Placement__BoundsMaxMm": [800, 825, 780], "Placement__FootprintCentreMm": [400, 412] },
    "Asset__Catalogue"   : { "Catalogue__Keywords": ["armchair", "tub chair", "lounge"] },
    "Asset__Versions"    : [
        { "Version__Number": "0.0.1", "Version__Created": "25-Nov-2026", "Version__MeshFile": "18_1000__Lounge/...__0.0.1__MeshModel__.glb", "Version__LineworkFile": "...", "Version__ThumbnailFile": "...", "Version__MeshBytes": 0, "Version__LineworkBytes": 0, "Version__Triangles": 0, "Version__LineSegments": 0, "Version__SourceSha256": "...", "Version__GlbBuilderVersion": "2.16.2", "Version__MaterialMode": "indexed_only" }
    ]
}
```

- Sizes and bounds are integer mm in the component's own SketchUp axes: x across, y front to back (green), z up, from the insertion point. Size is the bounds' extent.
- `Source__SketchUpFile` is relative to the Source root in section 3, forward slashes.
- **An asset may have no linework** (25-Nov-2026, MANAGER, on the converter WORKER's find): when every edge is soft, smooth or hidden, the GLB Builder writes no linework file. Then `Version__LineworkFile` is null and `Version__LineworkBytes` and `Version__LineSegments` are 0, all three together; the piece draws with the Sobel profile lines alone. The exporter counts the hard visible edges itself, so "no visible edges" is told apart from a builder failure (refused). First case: `18_1001`, all 14,431 edges softened.
- A conversion whose GLBs are byte-identical to the latest version adds nothing. One that differs adds the next version (+0.0.1) and keeps every older file.

### 4.4 The index (generated)

```json
{
    "FurnishingsLibrary__Index__Meta"       : { "Meta__Description": "Generated by Na__Furnishings__BuildUtil__Library__.py index: never edit by hand", "Meta__Generated": "25-Nov-2026" },
    "FurnishingsLibrary__Index__Categories" : [ { "Category__Key": "Lounge", "Category__Label": "Lounge", "Category__Icon": "01__AppAssets__ValeVision/...", "Category__Series": ["18_1000", "18_1100", "18_1200", "18_1300"] } ],
    "FurnishingsLibrary__Index__Assets"     : [
        {
            "Asset__Id": "18_1001", "Asset__Name": "Tub Chair", "Asset__Category": "Lounge", "Asset__Series": "18_1000", "Asset__Status": "Active",
            "Asset__LatestVersion": "0.0.1", "Asset__DataFile": "18_1000__Lounge/18_1001__...__AssetData__.json",
            "Asset__WidthMm": 800, "Asset__DepthMm": 825, "Asset__HeightMm": 780, "Asset__FootprintCentreMm": [400, 412],
            "Asset__Keywords": ["armchair", "tub chair", "lounge"],
            "Asset__Versions": { "0.0.1": { "Version__MeshFile": "...", "Version__LineworkFile": "...", "Version__ThumbnailFile": "...", "Version__MeshBytes": 0, "Version__LineworkBytes": 0 } }
        }
    ]
}
```

Paths in the index and AssetData are relative to the library root, forward slashes. A version's `Version__LineworkFile` may be null (section 4.3). Nothing lists a directory on the server: an asset not in the index does not exist to the app.

## 5. The App

### 5.1 Folders

| Folder | What |
|---|---|
| `02__Src__AppModules/19__System__Furnishings/` | The system, laid out as `23__System__Entourage`: the door `Na__Furnishings__.js`, `Na__Furnishings__AppConfig__.json`, `02__Core__Data`, `03__System__SceneLayer`, `10__Ui__Panels`, `20__System__Tools`. The 20s band for scene-object systems is full; 19 is free beside it (registry row) |
| `02__Src__AppModules/22__System__SceneAssets/` | Unchanged in layout: Furnishings uses its Hub, Changes panel and routes. The tool host stays in 24 (D11) |
| `55__Furnishings__AssetLibrary/` | Section 4 |

### 5.2 The record: `Furnishings__SceneData` (Record dialect)

```json
"Furnishings__SceneData": {
    "Furnishings__SceneData__SchemaVersion"              : 1,
    "Furnishings__SceneData__Enabled"                    : true,
    "Furnishings__SceneData__ShowByDefault"              : true,
    "Furnishings__SceneData__DefaultTransparencyPercent" : 0,
    "Furnishings__SceneData__Assets": {
        "18_1001": {
            "Furnishings__Pin__Version"           : "0.0.1",
            "Furnishings__Pin__Name"              : "Tub Chair",
            "Furnishings__Pin__MeshFile"          : "18_1000__Lounge/18_1001__...__0.0.1__MeshModel__.glb",
            "Furnishings__Pin__LineworkFile"      : "18_1000__Lounge/18_1001__...__0.0.1__LineworkModel__.glb",
            "Furnishings__Pin__ThumbnailFile"     : "18_1000__Lounge/18_1001__...__0.0.1__Thumbnail__.webp",
            "Furnishings__Pin__SizeMm"            : [800, 825, 780],
            "Furnishings__Pin__FootprintCentreMm" : [400, 412]
        }
    },
    "Furnishings__SceneData__Items": [
        {
            "Furnishings__Item__Uid"         : "F0001",
            "Furnishings__Item__AssetId"     : "18_1001",
            "Furnishings__Item__PositionMm"  : [10200, 0, -8600],
            "Furnishings__Item__RotationDeg" : 90
        }
    ]
}
```

- No key, or a key without `Enabled`, is on (F08). Only an admin saves `Enabled` false.
- An asset is pinned the first time a project uses it, as its version's row; every item of that asset draws the pin. `Furnishings__Pin__LineworkFile` is null for an asset with no linework (section 4.3). Update to Latest moves the pin. Pin sizes and footprint are SketchUp axes, as AssetData.
- `PositionMm` is the asset's SketchUp insertion point, integer mm in three.js axes. `RotationDeg` is about +Y (section 3), one decimal, absent at 0. No scale, no mirror.
- Saved through the placed-assets routes item by item, never the whole key: `NA_SYSTEMS` in `Server__Api/Api__ValeVision3D/ValeVision3D__Api__SceneAssets__Logic__.py` gains Furnishings (list `Furnishings__SceneData__Items` by `Furnishings__Item__Uid`, named assets `Furnishings__SceneData__Assets`), so Owners, Changes and Remove My Changes work as for people. The key joins `ProjectData__EditorOwnedKeys__Keys` and `NA__VV3D__KEYS` ("Saved furnishings"). A push needs `vale@ValeVision3D` restarted.

### 5.3 Drawing

- Each pinned version's GLB pair is loaded once and drawn with the model loader's own preparation (`LoadSingleMesh`'s material rule, `UpgradeLineworkRoot`, the engine material swap), so a placed piece looks exactly like furniture exported with the project, on PureEngine and MaxEngine.
- Answer note 11's eleven questions in the system's README before building, as Entourage's plan section 3 does: picture element, every render path (live, stills, thumbnails, video, a sheet's 3D pictures; elevations and plans off, F07), section planes cut it, walk mode passes through it, fog and Sobel as model furniture.

### 5.4 Placing (while the Furnishings panel is open)

| Gesture | What it does |
|---|---|
| Drag a card onto the model | The piece and its ring follow the pointer and land on release, on what faces up |
| Click a card, click the model | Drops one each click; Escape or the card stops |
| Hover a piece | A ring round its footprint, and a grab cursor |
| Press a piece and drag | Moves it. A press and release selects it. A press anywhere else orbits, as ever |
| Drag the ring's turn handle | Turns it about its footprint centre, snapping to 15 degrees; Alt for free |
| `R`, `Shift+R` | Turn the selected piece 90 degrees one way or the other |
| `M`, `Ctrl+D`, `Delete` | Follow the pointer until a click (Escape puts it back), copy beside it, delete |
| Right-click a piece | Turn 90, Copy Beside It, Replace (a grid of pictures from its category; resting on one shows it there), Delete, and who added it and when |

### 5.5 MCP tools

| Tool | Owner |
|---|---|
| `vv3d_furnishings_library`: every asset, its versions and sizes | Converter WORKER |
| `vv3d_furnishings_import_skp`: port by code or file name from the core library, through an empty SketchUp 2027 window; changes nothing in the open model | Converter WORKER |
| `vv3d_furnishings_get`, `vv3d_furnishings_edit`, `vv3d_furnishings_preview` | App WORKER |

### 5.6 SketchUp both ways: Cloud Sync's Sync Furnishings

`Na__ValeVisionCloudSync__Modules__/04__Plugin__SyncFeatures/12__FurnishingsSync/`, following `11__EntourageSync`:
- A proxy is the real library component: its definition loaded from the core library file named in `Asset__Source`, a root-level instance at the item's position and turn, on tag `05__ValeVision__FurnishingsProxies` (the 02 to 06 skip range: never exported). Its definition carries the dictionary `Na__ValeVisionCloudSync__FurnishingsAsset` (`AssetId`, `Version`).
- Position is the instance origin; the turn is about Z only. A scaled or mirrored instance is refused, and the report says which.
- A three-way merge against a base kept in the model dictionary, written in the same undo step; ValeVision wins a clash and the report names it. A library component Adam puts on the proxy tag in SketchUp comes back to ValeVision.
- On unless `Furnishings__SceneData__Enabled` is false. Writes go through the same placed-assets routes as the page, signed in as the user (the Aura tab's kept session, as Sync Entourage).

## 6. Gates

| Who | Must pass before a release |
|---|---|
| App | `vv3d_check.py changed` clean; plants' engine hash and prototype pixels unchanged (the Vegetation working memory's method) wherever a shared file in 22, 23 or 24 was touched; Entourage's same seed, same figure; `vv3d_check.py graph` for a client link's boot; `vv3d_api_sandbox.py smoke` and `try` on the scene-assets routes; JSON columnified; its MCP tools in the selftest |
| Converter | Build util `validate` and `index --check` exit 0; every ported version's pair read back (triangles over 0; line segments over 0 with every line coloured and none black, or no linework file with null and 0 together, section 4.3; bounds equal SketchUp's within 1 mm, paths within 150); the open model's entity count and undo stack unchanged by a run; the MCP selftest; Cloud Sync's Ruby through the Ruby plugin skill's offline syntax check and the plugin's own tests |
| Graphics | 1024 artboard, stroke `#172b3a` at the ToolsMenu set's 34, round caps and joins, white fills only; each glyph drawn from a real asset of its category; legible at 24 and 48 px; checked in a mock of the real panel |

## 7. The Team

| Session | Owns | Effort |
|---|---|---|
| `MANAGER__AppFeature__ValeVision3dFurnishings` | This file, the skills' notes and lessons, the ledger, every push and commit (on Adam's word) | Adam's session |
| `WORKER__FurnishingsConverterAndSync__PluginDeveloper` | `55__Furnishings__AssetLibrary/**`; in `96__Dev__McpServer__Python`: `Na__ValeVisionMcp__Tools__FurnishingsLibrary__.py`, `Na__ValeVisionMcp__FurnishingsSkpExporter__.rb`, the card-picture renderer, `Na__ValeVisionMcp__Server__Main__.py`, `Na__ValeVisionMcp__Selftest__.py`, `README__ValeVisionMcp__.md`; Cloud Sync's `12__FurnishingsSync`, its tab, its DEVLOG and version | xhigh |
| `WORKER__FurnishingsSystem__WebAppDeveloper` | `02__Src__AppModules/19__System__Furnishings/**`; any change Furnishings needs in 22, 23 or 24 (the tool host stays in 24, D11), and the withdrawn line in `ValeVision__WORKING_MEMORY__EntourageSystem__.md`; additive hooks only (25-Nov-2026, MANAGER) in `01__AppCore/Na__AppFlow__LoadingSequence.js`, `15__ModelLoader/Na__ModelLoader__MultiModel.js` and `51__System__LayoutEditor/25__System__RenderStyles/Na__LayoutEditor__SnapshotRenderer__.js`, with a project that has no placed furnishings proved unchanged; `index.html`; `70__System__DevTools/Na__UiFeature__AssetsSection__DevControls__.js`; `Server__Api/Api__ValeVision3D/**`; `Na__ValeVisionMcp__Tools__Furnishings__.py` and `Na__ValeVisionMcp__FurnishingsSums__.mjs`; `ValeVision__DEVLOG__.md`, `ValeVision__README__.md`, `ValeVision__NOTES__FolderNumberRegistry__.md`, `ValeVision__WORKING_MEMORY__FurnishingsSystem__.md` | xhigh |
| `WORKER__FurnishingsCategoryGraphics__GraphicDesigner` | `01__AppAssets__ValeVision/UiIcons__MenuIcons__FurnishingsCategories/**`, its 20-Series output folder and production files | high |
| `VALIDATOR__FurnishingsBuild__QualityControl` | `Furnishings__ErrorConsole__.md` in the job folder | Sonnet, medium |

A file has one owner. Anyone needing a change in another's file asks its owner, by SendMessage to its `local_` id (`list_sessions {linked: true}`).
