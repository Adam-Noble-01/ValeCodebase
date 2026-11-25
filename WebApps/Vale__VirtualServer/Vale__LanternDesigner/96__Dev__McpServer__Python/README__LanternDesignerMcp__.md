# Vale Lantern Designer MCP Server

Local PC-only Model Context Protocol (MCP) server for the **VghLantern Roof Lantern Designer**. It creates and configures Lantern Designer projects in `Vale__Projects__MasterLibrary` (or an isolated agent sandbox), runs the real shipped JavaScript geometry brain and SketchUp payload exporter in Node, and imports exported v1.2.0 build JSON files directly into an open SketchUp 2027 model through `Na__ValeLantern.na_import`.

## Architecture

- **Zero pip dependencies:** Python 3 standard library for stdio JSON-RPC 2.0 MCP transport and `ValeShared__Library__` atomic file locking.
- **One geometry brain:** `Na__LanternDesignerMcp__NodeRunner__Engine__.cjs` loads the real classic scripts from `02__Src__AppModules/` (`03__AppUtils`, `04__MathUtils__LanternGeometry`, `02__AppData`, `80__System__SketchUpExport`) with filesystem-backed `fetch()`, producing byte-identical geometry and SketchUp v1.2.0 payloads to the browser app.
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
| `vgh_lantern_export_sketchup` | Build and write `{ProjectCode}__{LanternTitle}__SketchUpBuild__.json` (v1.2.0 payload) |
| `vgh_lantern_sketchup_import` | Import the build JSON into open SketchUp 2027 via `Na__ValeLantern.na_import`, optionally placing shared copies |
| `vgh_lantern_sketchup_reload` | Hot-reload an existing `ValeLanternRoot` definition in place via `Na__ValeLantern.na_reload_lantern`, preserving all bay instances |
| `vgh_lantern_test_start` / `_status` / `_stop` | Manage an isolated agent testing server (default port `8039`; refuses `8020`, `8030`, `8031`, `8032`) |
| `vgh_lantern_reload_tools` | Hot-reload tool modules without restarting the MCP server |

## Quick Verification and CLI Mode

```powershell
python "D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__LanternDesigner\96__Dev__McpServer__Python\Na__LanternDesignerMcp__Server__Main__.py" --check
```

Direct one-shot tool call from a terminal:

```powershell
python "D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__LanternDesigner\96__Dev__McpServer__Python\Na__LanternDesignerMcp__Server__Main__.py" --call vgh_lantern_status "{}"
```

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
