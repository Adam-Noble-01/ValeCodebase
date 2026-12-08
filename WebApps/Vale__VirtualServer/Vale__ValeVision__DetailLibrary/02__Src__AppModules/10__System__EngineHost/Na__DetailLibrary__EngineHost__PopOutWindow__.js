// =============================================================================
// VALEVISION DETAIL LIBRARY - ENGINE HOST: SHARED VALEVISION 3D POP-OUT WINDOW
// =============================================================================
//
// FILE       : Na__DetailLibrary__EngineHost__PopOutWindow__.js
// NAMESPACE  : Na__DlPopOutHost
// MODULE     : EngineHost - Seam to ValeVision 3D's Pop-Out Window and the
//              Scene Inspector's Line Icons
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Hand the Detail Library ValeVision 3D's own pop-out window (the
//              one its dev menu opens on another screen) and the Scene
//              Inspector's line icons, loaded and never copied
// CREATED    : 08-Dec-2026
//
// DESCRIPTION:
// - Adam, 08-Dec-2026: "In Vale Detail viewer the tree view is too small /
//   Instead make it a pop out window like Vale Vision has with its dev menu /
//   then work on creating a better tree menu and features , reference the
//   TrueVision 3d scene inspector window".
// - ONE CODEBASE RULE (Adam, 01-Dec-2026): the window comes from
//   /valevision/02__Src__AppModules/70__System__DevTools/ and the icons from
//   /valevision/02__Src__AppModules/72__System__SceneInspector/ over the vv3d/
//   import map. Nothing here re-implements them.
// - Lives in 10__System__EngineHost (the folder is the seam vvdl_check.py
//   enforces), so the Assembly Outliner imports only this file.
// - THE WINDOW. Opened blank and same-origin, given a standards-mode document
//   with the page's stylesheets, placed on the screen beside this one the
//   first time and where it was left after that. The outliner's element is
//   MOVED into it, so every listener stays in this page. A browser opens a
//   window only for a click; Open returns null when it refused.
// - Remembered under ValeVision3D__DevWindow__<key>__Bounds and __PoppedOut
//   in this origin's storage; the key the outliner uses is its own
//   (DetailLibrary__AssemblyOutliner), so it never meets ValeVision's.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Version 0.0.1 (Detail Library v0.7.12)
// - First version: the pop-out window API and the Scene Inspector's icons.
//
// =============================================================================

// SHARED VALEVISION 3D POP-OUT WINDOW (SINGLE CODEBASE - NEVER COPY)
// @delegate: /valevision/02__Src__AppModules/70__System__DevTools/Na__DevTools__PopOutWindow__.js
import {
    Na__DevWin__Open,
    Na__DevWin__Close,
    Na__DevWin__IsOpen,
    Na__DevWin__GetWindow,
    Na__DevWin__Focus,
    Na__DevWin__GetPreference,
    Na__DevWin__SetPreference
} from 'vv3d/70__System__DevTools/Na__DevTools__PopOutWindow__.js';

// SHARED VALEVISION 3D SCENE INSPECTOR ICONS (SINGLE CODEBASE - NEVER COPY)
// @delegate: /valevision/02__Src__AppModules/72__System__SceneInspector/Na__SceneInspector__Icons__.js
import { Na__SiIcon__Get } from 'vv3d/72__System__SceneInspector/Na__SceneInspector__Icons__.js';


// -----------------------------------------------------------------------------
// REGION | The Window
// -----------------------------------------------------------------------------

    // FUNCTION | Open the Window (or Bring Forward the One Already Open)
    // ------------------------------------------------------------
    // options: { key, title, width, height, onReady(win, doc), onClosed() }.
    // Call from a click. Returns the window, or null when the browser refused.
    // ------------------------------------------------------------
    function Na__DlPopOutHost__Open(options) {
        return Na__DevWin__Open(options);
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Window (its onClosed runs first)
    // ------------------------------------------------------------
    function Na__DlPopOutHost__Close(key) {
        Na__DevWin__Close(key);
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Window Open?
    // ------------------------------------------------------------
    function Na__DlPopOutHost__IsOpen(key) {
        return Na__DevWin__IsOpen(key);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Window Itself, or Null
    // ------------------------------------------------------------
    function Na__DlPopOutHost__GetWindow(key) {
        return Na__DevWin__GetWindow(key);
    }
    // ------------------------------------------------------------


    // FUNCTION | Bring the Window Forward
    // ------------------------------------------------------------
    function Na__DlPopOutHost__Focus(key) {
        return Na__DevWin__Focus(key);
    }
    // ------------------------------------------------------------


    // FUNCTION | Did the Person Last Leave This Panel in Its Own Window?
    // ------------------------------------------------------------
    function Na__DlPopOutHost__GetPreference(key) {
        return Na__DevWin__GetPreference(key);
    }
    // ------------------------------------------------------------


    // FUNCTION | Remember Whether This Panel Lives in Its Own Window
    // ------------------------------------------------------------
    function Na__DlPopOutHost__SetPreference(key, poppedOut) {
        Na__DevWin__SetPreference(key, poppedOut);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Scene Inspector's Icons
// -----------------------------------------------------------------------------

    // FUNCTION | A Line Icon as an SVG String (stroked in currentColor)
    // ------------------------------------------------------------
    // Names: PopOut, Dock, Close, Refresh, Filter, Isolate, ShowAll, Restore,
    // Frame, Visible, Hidden, Chevron, Columns, SelectParent, CopyPath, Search,
    // Density, Export, Info and the Type glyphs. An unknown name draws a dot.
    // ------------------------------------------------------------
    function Na__DlPopOutHost__Icon(name, sizePx) {
        return Na__SiIcon__Get(name, sizePx);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Pop-Out Window and Icons Seam
    // ------------------------------------------------------------
    export {
        Na__DlPopOutHost__Open,
        Na__DlPopOutHost__Close,
        Na__DlPopOutHost__IsOpen,
        Na__DlPopOutHost__GetWindow,
        Na__DlPopOutHost__Focus,
        Na__DlPopOutHost__GetPreference,
        Na__DlPopOutHost__SetPreference,
        Na__DlPopOutHost__Icon
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
