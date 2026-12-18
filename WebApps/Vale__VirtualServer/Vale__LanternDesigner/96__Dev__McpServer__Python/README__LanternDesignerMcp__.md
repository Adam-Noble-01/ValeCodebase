# Vale Lantern Designer MCP Server

Local PC-only Model Context Protocol (MCP) server for the **VghLantern Roof Lantern Designer**. It creates and configures Lantern Designer projects in `Vale__Projects__MasterLibrary` (or an isolated agent sandbox), runs the real shipped JavaScript geometry brain and SketchUp payload exporter in Node, smoke-tests and opens the isolated testing server logged in as sandbox `AppAdmin`, and imports exported v1.3.1 build JSON files directly into an open SketchUp 2027 model through `Na__ValeLantern.na_import`.

## Architecture

- **Zero pip dependencies:** Python 3 standard library for stdio JSON-RPC 2.0 MCP transport and `ValeShared__Library__` atomic file locking.
- **One geometry brain:** `Na__LanternDesignerMcp__NodeRunner__Engine__.cjs` loads the real classic scripts from `02__Src__AppModules/` (`03__AppUtils`, `04__MathUtils__LanternGeometry`, `02__AppData`, `80__System__SketchUpExport`) with filesystem-backed `fetch()`, producing byte-identical geometry and SketchUp v1.3.1 payloads to the browser app.
- **PC-only:** `96__Dev__*/`, `*.py`, and `*.cjs` never sync to the live server and require no app version or service worker bump.

## Tools

| Tool | Purpose |
|---|---|
| `vgh_lantern_status` | App version, Master Library counts, Node.js and SketchUp bridge readiness |
| `vgh_lantern_catalog` | Live option lists from app configs (roof forms, finishes, glazing, cornices, validation bounds) |
| `vgh_lantern_project_list` | List projects and Lantern designs in `sandbox` or `real` library |
| `vgh_lantern_project_get` | Read one project's metadata, `_rev`, and lantern schedule |
| `vgh_lantern_project_create` | Create a new Master Library project (if needed) and start its seeded Lantern design |
| `vgh_lantern_lantern_configure` | Update or append a lantern, run schema validation, plan size basis sync, finish sync, solve, and save |
| `vgh_lantern_solve` | Read-only geometry solve (skeleton, glaze bars, glazing panels `RU01`..`RU##`, setting-out checks, takeoff) |
| `vgh_lantern_export_sketchup` | Build and write `{ProjectCode}__{LanternTitle}__SketchUpBuild__.json` (v1.3.1 payload) |
| `vgh_lantern_sketchup_import` | Import the build JSON into open SketchUp 2027 via `Na__ValeLantern.na_import` (supports `whitecard_materials`, `reload_plugin`, and shared bay placements) |
| `vgh_lantern_sketchup_reload` | Hot-reload an existing `ValeLanternRoot` definition in place (root or nested) via `Na__ValeLantern.na_reload_lantern`, preserving all bay instances |
| `vgh_lantern_sketchup_audit` | Read-only audit of all Vale lanterns in SketchUp (whitecard glass hygiene vs window glazing, ridge-merge check, manifoldness, unpainted edges, stamps) |
| `vgh_lantern_sketchup_finish_reveal` | Hide reveal join seams and apply Vale Profile Path Tracer trims (`PRF90003` ceiling corner trim + `PRF90001`/`PRF90002` internal cornice) to all lantern openings |
| `vgh_lantern_devchecks` | Run all `60__Dev__WebBuildUtils/VghLantern__DevCheck__*.{cjs,mjs}` regression tests plus optional `lantern_geometry_probe.cjs` in one call |
| `vgh_lantern_test_start` / `_status` / `_stop` | Manage an isolated agent testing server (default port `8039`; refuses `8020`, `8030`, `8031`, `8032`) |
| `vgh_lantern_test_smoke` | Run the headless pre-ship smoke check (overlay, static/module/worker crawl, deploy check, all 4 sandbox logins, API health) |
| `vgh_lantern_test_open_admin` | Start (if needed) the isolated sandbox testing server and open it in the browser signed in as sandbox `AppAdmin` with a demo design and 3D viewport ready |
| `vgh_lantern_reload_tools` | Hot-reload tool modules without restarting the MCP server |

## Quick Verification and CLI Mode

```powershell
python "D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__LanternDesigner\96__Dev__McpServer__Python\Na__LanternDesignerMcp__Server__Main__.py" --check
```

Direct one-shot tool call from a terminal:

```powershell
python "D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__LanternDesigner\96__Dev__McpServer__Python\Na__LanternDesignerMcp__Server__Main__.py" --call vgh_lantern_status "{}"
```

## The Directors' Lantern Demonstration

Two files here are not MCP tools: they are the demonstration's fixed run, started only by the skill's launcher
(`vale_lantern_demo.py start <model>`, then `wait`, in the `vgh-lantern-designer-development-expert` skill, its note 21).

| File | What |
|---|---|
| `Na__LanternDesignerMcp__Demo__UpstandToLantern__.py` | The runner: measures the upstand in the open SketchUp model, designs the lantern in a real Lantern Designer window on an agent testing server's sandbox (port 8041 to 8047), then exports, imports and sets it down on the upstand in steps, and proves the fit. Calls this server's own tool handlers in-process |
| `Na__LanternDesignerMcp__Demo__SketchUpStage__.rb` | Its SketchUp half, loaded through the bridge: the caption Overlay, the upstand finder, the camera moves and the fit check. Adds one marked lantern, never saves |

## Registration in `~/.claude.json`

Add this entry under `"mcpServers"` (with Adam's approval):

```json
"lanterndesigner": {
  "type": "stdio",
  "command": "python",
  "args": [
    "D:\\10_CoreLib__ValeCodebase\\WebApps\\Vale__VirtualServer\\Vale__LanternDesigner\\96__Dev__McpServer__Python\\Na__LanternDesignerMcp__Server__Main__.py"
  ],
  "env": {}
}
```
