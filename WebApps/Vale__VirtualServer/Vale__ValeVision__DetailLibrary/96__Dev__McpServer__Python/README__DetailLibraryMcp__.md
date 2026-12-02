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
5. **Interactive Annotations (`Na__DetailLibraryMcp__Tools__Annotations__.py`, 02-Dec-2026):** an assembly's
   `DetailAssembly__Record__Callouts`, in SketchUp Z-up mm, numbered 1..n, ids `CAL-<n>`.
   - `vvdl_annotation_list` (read only), `vvdl_annotation_add`, `vvdl_annotation_edit` (words, anchor, offset, target
     part, client visibility, `number` to reorder) and `vvdl_annotation_delete` write the record file in house JSON,
     sandbox by default; `target: "real"` needs `confirm_real_data: true`.
   - `vvdl_annotation_live` presses the real editor in headless Edge with Playwright's mouse and keys, as a person would:
     `state`, `arm` (N), `add` (hover a part, click, type, Enter; `cancel: true` presses Esc), `select`, `deselect`,
     `drag_bubble` (`dx`, `dy`), `drag_anchor` (`to_part`), `edit` (double-click, type; `body` in the card),
     `toggle_visible`, `renumber`, `delete`, `undo`, `redo`, `save` (Save Annotations), `press` (`keys`),
     `restore_draft`, `discard_draft` and `reload`. It refuses to click a bubble something else covers. The page bridge
     `window.__Na__DetailLibrary__AnnotationsBridge` only reports state and where things are (`getState`, `parts`,
     `partPixel`, `partAt`, `emptyPixel`); it never does the action.
   - A session started before these tools were added cannot see them until it restarts: call them through the skill's
     `scripts/vvdl_mcp_run.py`.

## Annotation Tests

```powershell
node --test ..\81__Testing__NodeUnitTests\Na__DetailLibrary__AnnotationModel__Test__.mjs
```

The selftest also runs an annotation round trip on a temporary copy of 21_1001 (it must end byte-identical) and these
Node tests when `node` is on PATH.
