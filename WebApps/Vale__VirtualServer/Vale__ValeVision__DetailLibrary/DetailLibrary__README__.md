# ValeVision | Detail Library

Approved construction detail maquettes and **Vale Object Library 2.1** single source of truth for Vale Garden Houses.

## Purpose

`ValeVision | Detail Library` (`/detail-library/`) consolidates standard joinery, entablature, roof, glazing, and ironmongery details into one visual gallery and interactive 3D maquette viewer:

1. **Single Render Engine Rule:** Loads `MaxEngine`, `MaterialsSystem`, and version-locked Three.js `r184` directly from `/valevision/` via ES module import map (`vv3d/`). Render engine files are never duplicated here.
2. **Vale Object Library 2.1 Hierarchy:** Stores `01__Resources`, `02__Components`, `03__Products`, `04__Assemblies`, and `05__Families` under `10__ObjectLibrary__ValeStandards/` in columnified house-style JSON.
3. **Interactive 3D Maquette Stage:** Supports multi-axis casement kinematics (hover prompt chip, click-to-open/close, degree sliders, and exploded view slider), a left-to-right nested Assembly Tree Outliner, live capped cross-section cuts, 3D measurement, 2D orthographic part views, and 4:3 WebP thumbnail baking.
4. **Staff vs Client Modes:** Full inspection and authoring tools for Vale staff behind `ValeShared__UserLogin`, plus revocable tokenised client share links (`?detail=<Vale__Id>&share=<token>`) with source `.skp` and `.dxf` files kept private behind `ServerData__SourceCadFiles/`.
5. **Two-Way SketchUp & Agent MCP Workflow:** Integrates with `Na__ComponentEditorTools` in SketchUp 2027 (forward export and reverse `.skp` reconstruction) and the `valedetaillibrary` Python MCP server (`96__Dev__McpServer__Python/`).

## Key Paths

| Path | Role |
|---|---|
| `index.html` | Single-entry SPA shell (Gallery + 3D Viewer + Client Link mode) |
| `02__Src__AppModules/` | ES modules (`10__System__EngineHost` is the sole `vv3d/` adapter seam) |
| `03__Style__AppStylesheets/` | Vale navy/gold/white stylesheet set |
| `10__ObjectLibrary__ValeStandards/` | Canonical 5-tier Vale Object Library 2.1 records and `MasterIndex__.json` |
| `50__UserData__DetailLibrary/` | Server-authoritative revocable client share links (`UserData__ShareLinks/`) |
| `60__Dev__WebBuildUtils/` | Object Library schema validator, seeder, and house-style JSON formatter |
| `80__Testing__LocalTestServer/` | Local sandbox testing server config and overlay (`localhost:8033`) |
| `02__Src__AppModules/80__System__SsotSharedRuntime/` | The SSOT shared runtime: other apps (the Lantern Designer's roof vents) fetch a detail through the API's bundle options, build it and open and shut it with this, never a copy; the viewer's SceneBuilder and Kinematics are adapters over it (v0.7.16) |
| `96__Dev__McpServer__Python/` | `valedetaillibrary` stdio MCP server (`vvdl_*` tools) |

## Running Locally

- **Sandbox Testing Server (port 8033, fake users at every permission level):**
  ```bat
  Start__DetailLibrary__TestServer__8033__.bat
  ```
- **Shared Vale Mirror Dev Server (port 8030, real mirror):**
  ```powershell
  python ..\Server__DeveloperTools\ValeDev__LocalServer__.py --port 8030
  ```
  Open `http://127.0.0.1:8030/detail-library/`.
