// =============================================================================
// VALEVISION3D - ANNOTATIONS - THE DOOR
// =============================================================================
//
// FILE       : Na__Annotations__.js
// NAMESPACE  : Na__Annotations
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The one small file the app always loads for annotations: it waits for a
//              project's record and loads everything else only when there is something to do
// CREATED    : 11-Dec-2026
//
// DESCRIPTION:
// - ANNOTATIONS ARE NOTES AND VOLUMES ON THE MODEL (Adam, 11-Dec-2026: "Add a 3d annotations
//   system similar to the system used in Vale Detail library so Vale Feeling Notes etc that
//   employees, managers, devs can add, edit and delete with a simlaar user tracking system to the
//   entourage / vegetation systems", and "a system allowing you to draw volumes in the same
//   manner as my noble drawing tools sSketchuUp plugin and also a push pull tool").
// - A NOTE is words pinned to a point of the model, its card standing off it on a leader. A
//   VOLUME is a box square to the world, drawn with three clicks on the 5 mm world grid, with red,
//   dashed or dotted edges and see-through coloured faces: a structural nib, a zone, a clearance.
// - FURNISHINGS' WAY (Na__Furnishings__.js), file for file: this door, the data, the runtime, the
//   panel and the tools, saved item by item through the placed-assets routes so each note and
//   volume carries who added it and who changed it last.
// - A CLIENT WITH NOTHING TO SEE LOADS NOTHING: one test of the record. Staff on a computer or
//   tablet get the menu on every project, because they may add the first note.
//
// INTEGRATION:
// - Initialized from index.html, beside the furnishings door, with the scene and friends.
// - Dispatched to from Na__AppFlow__LoadingSequence.js, for every project.
// - @delegate: ./03__System__SceneLayer/Na__Annotations__Runtime__.js
// - @delegate: ./02__Core__Data/Na__Annotations__SceneData__.js
// - @delegate: ./10__Ui__Panels/Na__Annotations__MenuSection__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Version 0.0.3 (ValeVision3D v2.99.66)
// - Image export composition (Adam, 16-Dec-2026): Na__Annotations__CompositeExport draws the
//   visible 2D note cards, leaders and dots onto an exported 3D image canvas when annotations are
//   on show for the active presentation scene, and Na__Annotations__SetExportScale keeps 3D
//   volume edge widths WYSIWYG during high-resolution tiled exports. Cached the started runtime
//   so scene-change refreshes (including batch scene exports) run synchronously.
//
// 11-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.36)
// - Per scene (Adam, 11-Dec-2026: "per project per scene control would be ideal"): a saved scene
//   may be shown clean (PresentationMode__Scene__HideAnnotations, unticked in the scene's
//   Advanced section). The door hears a scene being applied and the scenes being saved, and
//   Na__Annotations__IsSceneHidden says whether the scene on show goes without them.
//
// 11-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.35)
// - Initial build, after Na__Furnishings__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Saved Scenes: Which One Is on Show, and Whether It Is Shown Clean
    // ------------------------------------------------------------
    // @delegate: ../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js
    import { Na__PresentationMode__ProjectJson__SceneHidesAnnotations } from '../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Saved Scenes' Events
    // ------------------------------------------------------------
    const Na__Annotations__SCENE_APPLIED_EVENT = 'na-pm-scene-activated';              // <-- Camera__SceneTransition: { sceneId, isDrawingApproach }
    const Na__Annotations__SCENES_EVENTS       = ['na-presentation-mode-scenes-loaded', 'na-presentation-mode-scenes-cleared', 'na-pm-scene-selected'];
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Loading Sequence's Event
    // ------------------------------------------------------------
    const Na__Annotations__LOADED_EVENT = 'na-annotations-scenedata-loaded';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Drawing Pages' Events: Unsaved Work Is Saved as They Open
    // ------------------------------------------------------------
    const Na__Annotations__PAGE_EVENT   = 'na-app-page-changed';               // <-- Na__AppPages__Navigation__: { page, previous }
    const Na__Annotations__MODEL_PAGE   = 'model';
    const Na__Annotations__LAYOUT_EVENT = 'na-layouteditor-mode-changed';      // <-- Na__LayoutEditor__ModeController__: { isActive, sheetId, view }
    // ------------------------------------------------------------

    // MODULE VARIABLES | Where the System Stands on This Page
    // ------------------------------------------------------------
    const Na__Annotations__State = {
        armed        : false,
        active       : false,                                                  // <-- The menu is up
        started      : false,                                                  // <-- The layers have been made and hold what is placed
        runtime      : null,                                                   // <-- Cached runtime module once started (sync scene refresh and export)
        startPromise : null,
        raw          : null,                                                   // <-- The record's own object
        context      : null,
        sceneHidden  : false,                                                  // <-- The scene on show is one shown clean
        stamp        : ''                                                      // <-- What the volumes on the page add up to, or nothing with none
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Door
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is Anything Placed in This Object?
    // ------------------------------------------------------------
    function Na__Annotations__HasSomething(sceneData) {
        if (!sceneData) return false;
        const notes   = sceneData.Annotations__SceneData__Notes;
        const volumes = sceneData.Annotations__SceneData__Volumes;
        return (Array.isArray(notes) && notes.length > 0) || (Array.isArray(volumes) && volumes.length > 0);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Load the Rest, Draw What Is Placed and Put the Menu Up
    // ------------------------------------------------------------
    async function Na__Annotations__StartFrom(raw) {
        const data = await import('./02__Core__Data/Na__Annotations__SceneData__.js');
        const sceneData = data.Na__AnnData__Current() || await data.Na__AnnData__Open(raw);
        const menu = await import('./10__Ui__Panels/Na__Annotations__MenuSection__.js');
        if (Na__Annotations__HasSomething(sceneData)) await Na__Annotations__EnsureStarted();
        Na__Annotations__State.active = true;
        menu.Na__AnnMenu__Show(Na__Annotations__State.context, menu.Na__AnnMenu__StartingState(sceneData));
        return sceneData;
    }
    // ------------------------------------------------------------


    // FUNCTION | Make the Layers and Draw What Is Placed, If That Has Not Been Done
    // ------------------------------------------------------------
    // Asked by the menu before it opens the panel. A panel needs the layers, even with nothing placed.
    // ------------------------------------------------------------
    function Na__Annotations__EnsureStarted() {
        const state = Na__Annotations__State;
        if (state.started) return Promise.resolve();
        if (!state.startPromise) {
            state.startPromise = (async () => {
                const data = await import('./02__Core__Data/Na__Annotations__SceneData__.js');
                const menu = await import('./10__Ui__Panels/Na__Annotations__MenuSection__.js');
                const runtime = await import('./03__System__SceneLayer/Na__Annotations__Runtime__.js');
                const sceneData = data.Na__AnnData__Current() || await data.Na__AnnData__Open(state.raw);
                state.sceneHidden = Na__PresentationMode__ProjectJson__SceneHidesAnnotations(null);
                await runtime.Na__AnnRun__Start(state.context, sceneData, menu.Na__AnnMenu__StartingState(sceneData));
                state.runtime = runtime;
                state.started = true;
            })().finally(() => { state.startPromise = null; });
        }
        return state.startPromise;
    }
    // ------------------------------------------------------------


    // HANDLER | The Loading Sequence Has Read the Record
    // ------------------------------------------------------------
    // Told for every project: raw is null with no key.
    // ------------------------------------------------------------
    async function Na__Annotations__OnDataLoaded(event) {
        const raw = event && event.detail ? event.detail.sceneData : null;
        Na__Annotations__State.raw = raw;
        if (raw && raw.Annotations__SceneData__Enabled === false) return;      // <-- An admin's switch in the record: as if it were not there

        try {
            const gate = await import('../03__AppUtils/Na__AppUtils__DevGate__.js');
            if (!Na__Annotations__HasSomething(raw) && !gate.Na__DevGate__IsStaff()) return;   // <-- Nothing to see, and no way of adding any
            if (gate.Na__DevGate__IsStaff()) {
                const data = await import('./02__Core__Data/Na__Annotations__SceneData__.js');
                const working = await data.Na__AnnData__Open(raw);
                if (!Na__Annotations__HasSomething(working) && !gate.Na__DevGate__CanCreateAssets()) return;   // <-- Staff on a phone only look
            }
            await Na__Annotations__StartFrom(raw);
        } catch (error) {
            console.warn('[ValeVision3D Annotations] Could not start, and the model is unaffected:', error && error.message);
        }
    }
    // ------------------------------------------------------------


    // HANDLER | A Saved Scene Is Being Applied, or the Scenes Were Saved
    // ------------------------------------------------------------
    // The scene on show may be one shown clean. A drawing's approach pose is nobody's saved scene.
    // ------------------------------------------------------------
    function Na__Annotations__OnSceneChanged(event) {
        const state  = Na__Annotations__State;
        const detail = (event && event.detail) || {};
        if (detail.isDrawingApproach === true) return;
        const rawApplied = event && event.type === Na__Annotations__SCENE_APPLIED_EVENT ? detail.sceneId : null;
        const applied    = rawApplied === '__BatchRestorePoint__' ? null : rawApplied;   // <-- Batch restore returns to the active scene's own setting
        const hidden     = Na__PresentationMode__ProjectJson__SceneHidesAnnotations(applied);
        if (hidden === state.sceneHidden) return;
        state.sceneHidden = hidden;
        if (!state.started) return;
        if (state.runtime) {
            state.runtime.Na__AnnRun__Refresh();
            return;
        }
        import('./03__System__SceneLayer/Na__Annotations__Runtime__.js')
            .then((runtime) => runtime.Na__AnnRun__Refresh())
            .catch((error) => console.warn('[ValeVision3D Annotations] The scene\'s own setting was not applied:', error && error.message));
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Scene on Show One That Goes Without the Annotations?
    // ------------------------------------------------------------
    function Na__Annotations__IsSceneHidden() {
        return Na__Annotations__State.sceneHidden;
    }
    // ------------------------------------------------------------


    // HANDLER | A Drawing Is Being Made: Save Unsaved Annotations First
    // ------------------------------------------------------------
    // As people, plants and furnishings (Adam, 11-Nov-2026: "to stop people losing their entorage
    // and vegetation when they make drawings"). Nothing unsaved costs one test.
    // ------------------------------------------------------------
    async function Na__Annotations__SaveForDrawing(event) {
        const detail = (event && event.detail) || {};
        const drawing = event.type === Na__Annotations__LAYOUT_EVENT ? detail.isActive === true : (detail.page && detail.page !== Na__Annotations__MODEL_PAGE);
        if (!drawing || !Na__Annotations__State.active) return;
        try {
            const data = await import('./02__Core__Data/Na__Annotations__SceneData__.js');
            if (!data.Na__AnnData__IsDirty()) return;
            const shell = await import('./10__Ui__Panels/Na__Annotations__PanelShell__.js');
            await shell.Na__AnnShell__Save();
        } catch (error) {
            console.warn('[ValeVision3D Annotations] Not saved before the drawing opened:', error && error.message);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Arm the Door
    // ------------------------------------------------------------
    // Called once from index.html, before any project event can fire.
    // ------------------------------------------------------------
    function Na__Annotations__Initialize(context) {
        if (Na__Annotations__State.armed) return;
        Na__Annotations__State.armed   = true;
        Na__Annotations__State.context = context || null;
        window.addEventListener(Na__Annotations__LOADED_EVENT, Na__Annotations__OnDataLoaded, { once : true });
        window.addEventListener(Na__Annotations__PAGE_EVENT, Na__Annotations__SaveForDrawing);
        window.addEventListener(Na__Annotations__LAYOUT_EVENT, Na__Annotations__SaveForDrawing);
        window.addEventListener(Na__Annotations__SCENE_APPLIED_EVENT, Na__Annotations__OnSceneChanged);
        Na__Annotations__SCENES_EVENTS.forEach((name) => window.addEventListener(name, Na__Annotations__OnSceneChanged));
    }
    // ------------------------------------------------------------


    // FUNCTION | What the Volumes on the Page Add Up To
    // ------------------------------------------------------------
    // A sheet keeps a picture of a 3D view until the model changes, and volumes are in that picture.
    // Empty with none, so a project without them has exactly the fingerprint it always had.
    // ------------------------------------------------------------
    function Na__Annotations__GetContentStamp() {
        return Na__Annotations__State.stamp;
    }
    function Na__Annotations__SetContentStamp(stamp) {
        Na__Annotations__State.stamp = stamp || '';
    }
    // ------------------------------------------------------------


    // FUNCTION | Scale Volume Edge Widths for High-Resolution Tiled Exports
    // ------------------------------------------------------------
    function Na__Annotations__SetExportScale(lineScale, outputHeightPx) {
        const state = Na__Annotations__State;
        if (!state.started || !state.runtime) return;
        state.runtime.Na__AnnRun__SetExportScale(lineScale, outputHeightPx);
    }
    // ------------------------------------------------------------


    // FUNCTION | Composite Visible 2D Note Cards Onto an Exported 3D Image Canvas
    // ------------------------------------------------------------
    // Zero-cost when annotations have not started or are hidden for the active presentation scene.
    // ------------------------------------------------------------
    async function Na__Annotations__CompositeExport(canvas, camera, options) {
        const state = Na__Annotations__State;
        if (!state.started || !state.runtime || !canvas || !camera) return 0;
        const snapshot = state.runtime.Na__AnnRun__GetExportSnapshot();
        if (!snapshot || !snapshot.notes || snapshot.notes.length === 0) return 0;
        const compositor = await import('./03__System__SceneLayer/Na__Annotations__ExportCompositor__.js');
        return compositor.Na__AnnExport__CompositeNotes({
            canvas           : canvas,
            camera           : camera,
            notes            : snapshot.notes,
            kindOf           : snapshot.kindOf,
            foldedUids       : snapshot.foldedUids,
            viewportHeightPx : (options && options.viewportHeightPx) || snapshot.viewportHeightPx
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Annotations System Running on This Page?
    // ------------------------------------------------------------
    function Na__Annotations__IsActive() {
        return Na__Annotations__State.active;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Door's API
    // ------------------------------------------------------------
    export {
        Na__Annotations__LOADED_EVENT,
        Na__Annotations__Initialize,
        Na__Annotations__IsActive,
        Na__Annotations__IsSceneHidden,
        Na__Annotations__EnsureStarted,
        Na__Annotations__SetExportScale,
        Na__Annotations__CompositeExport,
        Na__Annotations__GetContentStamp,
        Na__Annotations__SetContentStamp
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
