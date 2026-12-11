# Common Email Graphics

Shared symbols for Vale internal emails and presentations, rendered from the app SVG library to PNG (144 px on
white, shown at 56 px), so Outlook can show them. Started 27-Nov-2026 for the AI Tooling Development Update.

The hosted copy, the one emails load, is in
`WebApps\Vale__VirtualServer\AppAssets__CommonApplicationAssets\TEMP__EmailAssets\Common__EmailGraphics\`, online at
`https://app.valegardenhouses.com/AppAssets__CommonApplicationAssets/TEMP__EmailAssets/Common__EmailGraphics/<file>`.
Keep the two folders the same. Never change or delete a file an email has already used: add a new name instead.

| File | Shows | Use it for | SVG source |
|---|---|---|---|
| `Icon__LayoutEditor__Drawings__144px__.png` | A set square (the Drawings tab) | A drawing or sheet in the ValeVision Drawing Editor | `Vale__VirtualServer\Vale__ValeVision3D\01__AppAssets__ValeVision\UiIcons__MenuIcons__LayoutEditor\Icon__LayoutEditor__Drawings__.svg` |
| `Icon__AvailableApps__ValeVision3d__144px__.png` | The small orangery (the gallery's 3D symbol) | A project's model in ValeVision 3D | `Vale__VirtualServer\AppAssets__CommonApplicationAssets\Icons__ProjectGallery__ContentIndicatorIcons\Icon__AvailableApps__ValeVision3d__.svg` |
| `Icon__LayoutEditor__Image__144px__.png` | A picture frame | ValeVision Gallery, or pictures in general | `Vale__VirtualServer\Vale__ValeVision3D\01__AppAssets__ValeVision\UiIcons__MenuIcons__LayoutEditor\Icon__LayoutEditor__Image__.svg` |

Made with the vgh-internal-emails skill: `python scripts\email_images.py icon <svg> --out <this folder>\<name>__144px__.png`.

| `Icon__ToolsMenu__Annotations__144px__.png` | `Vale__ValeVision3D/01__AppAssets__ValeVision/UiIcons__MenuIcons__ToolsMenu/Icon__ToolsMenu__Annotations__.svg` |
| `Icon__ToolsMenu__ShareLink__144px__.png` | `Vale__ValeVision3D/01__AppAssets__ValeVision/UiIcons__MenuIcons__ToolsMenu/Icon__ToolsMenu__ShareLink__.svg` |
