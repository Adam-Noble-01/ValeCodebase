// =============================================================================
// VALEVISION3D - DEV TOOLS - SCENE INSPECTOR CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__SceneInspector__Controls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : SceneInspector Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The Dev Tools door to the Scene Inspector: the menu row opens it
// CREATED    : 11-Mar-2026
//
// DESCRIPTION:
// - The Scene Inspector itself lives in 72__System__SceneInspector (its shell,
//   tree, Selection pane, 3D link and data views), TrueVision's own files kept
//   level here by the job tool SiTwinSync; only its AppSeams file is
//   ValeVision's. This file is only its door: on an authoring page (an
//   AppAdmin, not on a client link) it loads the inspector and turns the Dev
//   Tools row into its switch; on a reader's page it does nothing at all, so a
//   client never loads, sees or pays for any of it.
// - THE ROW: shut, it opens the inspector (docked on the right, or in its own
//   window when that is where it was last); open in its own window, it brings
//   that window forward; open docked, it closes it.
// - The inspector is loaded as the page starts on authoring pages, so the row's
//   first press can open a window straight away (a browser opens one only in
//   the press itself, never after waiting for a download).
// - Everything the old inspector did keeps a home: Scan is gone (it reads by
//   itself), Hide All is the eye in the tree's header, Restore All is Show all,
//   Isolate Pair is "Linework goes with its mesh" (on by default), the filter
//   is Search, the x N instance rows stay, Copy Tree is in Export beside the
//   .txt, CSV and JSON downloads.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 1.2.1 (ValeVision3D v2.99.26)
// - Became the door to the new Scene Inspector (72__System__SceneInspector),
//   TrueVision's twin: gated to authoring pages, loads the shell, the Dev Tools
//   row is its switch, and hands ValeVision's seams the model root. The old flyout panel, its markup and its styles (in
//   Na__UiFeature__Styles__DropdownAndToast__.css) are gone.
//
// 11-Mar-2026 - Version 1.2.0 - see ValeVision__DEVLOG__.md v2.0.3 and v2.0.4
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Authoring Gate
    // ------------------------------------------------------------
    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Row and the Inspector's Shell
    // ------------------------------------------------------------
    const Na__SceneInspector__ToggleId  = 'naSceneInspectorToggle';                // <-- The Dev Tools row
    const Na__SceneInspector__ShellPath = '../72__System__SceneInspector/Na__SceneInspector__Shell__.js';
    const Na__SceneInspector__SeamsPath = '../72__System__SceneInspector/Na__SceneInspector__AppSeams__.js';   // <-- ValeVision's own: it is handed the model root
    const Na__SceneInspector__Log       = '[ValeVision3D] Scene Inspector:';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Loaded Shell
    // ------------------------------------------------------------
    let Na__SceneInspector__Shell   = null;                                       // <-- The shell module once loaded
    let Na__SceneInspector__Loading = null;                                       // <-- Its promise while loading
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Make the Dev Tools Row the Inspector's Switch (authoring pages only)
    // ------------------------------------------------------------
    // options : { camera, controls, renderer, toast, modelRoot }: the app's own,
    // for the inspector's 3D link (frame, outline, pick); modelRoot is the
    // live model's root (ValeVision has no phase library running to name it).
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeSceneInspector(scene, options) {
        if (!Na__DevGate__IsAuthoringEnabled()) return;                          // <-- A reader loads nothing
        const toggle = document.getElementById(Na__SceneInspector__ToggleId);
        if (!toggle || !scene) return;
        const opts = options || {};

        Na__SceneInspector__Loading = Promise.all([import(Na__SceneInspector__ShellPath), import(Na__SceneInspector__SeamsPath)])
            .then(([shell, seams]) => {
                if (typeof seams.Na__SiSeam__SetModelRoot === 'function') seams.Na__SiSeam__SetModelRoot(opts.modelRoot || null);
                shell.Na__SiShell__Initialize({
                    scene,
                    camera       : opts.camera,
                    controls     : opts.controls,
                    renderer     : opts.renderer,
                    toast        : opts.toast,
                    toggleButton : toggle
                });
                Na__SceneInspector__Shell = shell;
                return shell;
            })
            .catch((error) => {
                console.error(Na__SceneInspector__Log, 'it could not be loaded:', error);
                return null;
            });

        toggle.setAttribute('aria-expanded', 'false');
        toggle.addEventListener('click', () => {
            if (Na__SceneInspector__Shell) { Na__SceneInspector__Shell.Na__SiShell__Toggle(); return; }   // <-- In the press itself: a window may open
            Na__SceneInspector__Loading.then((shell) => { if (shell) shell.Na__SiShell__Toggle(); });  // <-- Pressed before it loaded: it opens docked if a window is refused
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Scene Inspector Door
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeSceneInspector
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
