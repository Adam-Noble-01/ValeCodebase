# ValeVision | Detail Library MCP Server (`valedetaillibrary`)

Stdio JSON-RPC 2.0 Model Context Protocol server for **ValeVision | Detail Library**, following the exact architecture of `ValeVision3D` (`96__Dev__McpServer__Python/`).

## Quick Checks

```powershell
python Na__DetailLibraryMcp__Server__Main__.py --check
python Na__DetailLibraryMcp__Selftest__.py
```

## Registered Tools (`vvdl_*`)

1. **Status & Object Library 2.1:** `vvdl_status`, `vvdl_library_list`, `vvdl_library_get`, `vvdl_asset_upsert`, `vvdl_assembly_upsert`, `vvdl_validate`
2. **Two-Way SketchUp 2027 Bridge:** `vvdl_sketchup_audit`, `vvdl_sketchup_export_part`, `vvdl_sketchup_export_assembly`, `vvdl_sketchup_build_from_library`
3. **Headless Edge 3D Viewer & Thumbnails:** `vvdl_sandbox_start`, `vvdl_sandbox_stop`, `vvdl_open`, `vvdl_close`, `vvdl_animate`, `vvdl_section_cut`, `vvdl_screenshot`, `vvdl_thumbnail_bake`, `vvdl_ui_read`
4. **Vale Server Sync & Hot Reload:** `vvdl_server_compare`, `vvdl_server_push`, `vvdl_server_collect`, `vvdl_reload_tools`
