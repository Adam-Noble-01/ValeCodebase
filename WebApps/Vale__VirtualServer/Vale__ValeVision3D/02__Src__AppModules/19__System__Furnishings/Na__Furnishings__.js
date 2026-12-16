// =============================================================================
// VALEVISION3D - FURNISHINGS - THE ONE DOOR IN
// =============================================================================
//
// FILE       : Na__Furnishings__.js
// NAMESPACE  : Na__Furnishings
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The only furnishings module on the start-up path: find out whether this project
//              has pieces placed, and load the rest of the system only if so, or for staff
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - PEOPLE'S ROUTE (Na__Entourage__.js). Adam, 25-Nov-2026: "It should feature a drag and drop
//   system similar to the entourage system".
// - ON FOR EVERY PROJECT FROM THE FIRST PUSH (Adam's answer 8, 25-Nov-2026), and the admin's switch
//   stays: only a saved Enabled false turns a project off. No key is on, and absent Enabled is on.
// - WHO GETS WHAT. Staff, on a computer or a tablet, get the menu on any project, to place pieces.
//   Everyone else gets it only when something is placed: a client on a project with nothing placed
//   costs this file and one test, and imports nothing.
// - NOTHING IS BUILT UNTIL IT IS NEEDED. With nothing placed the menu shows and no layer is made.
//   Na__Furnishings__EnsureStarted does that the first time a panel opens.
// - THE MODEL FIRST. The door hears na-app-scene-ready, and no piece loads before it.
// - IT LISTENS, IT DOES NOT FETCH. The loading sequence holds the record and tells this door, with
//   or without a key.
// - A FAILURE HERE NEVER REACHES THE MODEL. Furnishings are an extra.
// - A DRAWING SAVES THEM FIRST, as people and plants: unsaved pieces are saved as the Drawing
//   Editor or the Layout Editor opens.
//
// INTEGRATION:
// - Initialized from index.html, beside the entourage door, with the scene and friends.
// - Dispatched to from Na__AppFlow__LoadingSequence.js, for every project.
// - @delegate: ./03__System__SceneLayer/Na__Furnishings__Runtime__.js
// - @delegate: ./02__Core__Data/Na__Furnishings__SceneData__.js
// - @delegate: ./10__Ui__Panels/Na__Furnishings__DevControls__.js
// - @delegate: ./10__Ui__Panels/Na__Furnishings__MenuSection__.js
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.67)
// - A project whose every placed piece is frozen off (Furnishings__Item__Hidden true)
//   stays off the start-up path for non-staff viewers, while staff still get the menu
//   to open the panel and unfreeze pieces.
//
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Loading Sequence's Events
    // ------------------------------------------------------------
    const Na__Furnishings__LOADED_EVENT = 'na-furnishings-scenedata-loaded';
    const Na__Furnishings__READY_EVENT  = 'na-app-scene-ready';                 // <-- The model is loaded and shown
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Drawing Pages' Events: Unsaved Work Is Saved as They Open
    // ------------------------------------------------------------
    const Na__Furnishings__PAGE_EVENT   = 'na-app-page-changed';               // <-- Na__AppPages__Navigation__: { page, previous }
    const Na__Furnishings__MODEL_PAGE   = 'model';
    const Na__Furnishings__LAYOUT_EVENT = 'na-layouteditor-mode-changed';      // <-- Na__LayoutEditor__ModeController__: { isActive, sheetId, view }
    // ------------------------------------------------------------

    // MODULE VARIABLES | Where the System Stands on This Page
    // ------------------------------------------------------------
    let Na__Furnishings__ReadyResolve = null;
    const Na__Furnishings__State = {
        armed        : false,
        active       : false,                                                  // <-- The menu is up
        started      : false,                                                  // <-- The layer has been made and has the pieces
        startPromise : null,
        raw          : null,                                                   // <-- The record's own object, kept even while switched off
        context      : null,
        stamp        : '',                                                     // <-- What the pieces on the page add up to, or nothing with none
        sceneReady   : new Promise((resolve) => { Na__Furnishings__ReadyResolve = resolve; })
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Door
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Load the Rest and Put the Pieces in the Scene
    // ------------------------------------------------------------
    async function Na__Furnishings__StartFrom(raw) {
        const data = await import('./02__Core__Data/Na__Furnishings__SceneData__.js');
        const sceneData = data.Na__FurnData__Current() || await data.Na__FurnData__Open(raw);
        const menu = await import('./10__Ui__Panels/Na__Furnishings__MenuSection__.js');
        if (sceneData.Furnishings__SceneData__Items.length > 0) await Na__Furnishings__EnsureStarted();
        Na__Furnishings__State.active = true;
        menu.Na__FurnMenu__Show(Na__Furnishings__State.context, menu.Na__FurnMenu__StartingState(sceneData));
        return sceneData;
    }
    // ------------------------------------------------------------


    // FUNCTION | Make the Layer and Draw the Pieces, If That Has Not Been Done
    // ------------------------------------------------------------
    // Asked by a menu row before it opens a panel. A panel needs the layer, even with nothing placed.
    // ------------------------------------------------------------
    function Na__Furnishings__EnsureStarted() {
        const state = Na__Furnishings__State;
        if (state.started) return Promise.resolve();
        if (!state.startPromise) {
            state.startPromise = (async () => {
                const data = await import('./02__Core__Data/Na__Furnishings__SceneData__.js');
                const menu = await import('./10__Ui__Panels/Na__Furnishings__MenuSection__.js');
                const runtime = await import('./03__System__SceneLayer/Na__Furnishings__Runtime__.js');
                const sceneData = data.Na__FurnData__Current() || await data.Na__FurnData__Open(state.raw);
                await runtime.Na__FurnRun__Start(state.context, sceneData, menu.Na__FurnMenu__StartingState(sceneData));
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
    async function Na__Furnishings__OnDataLoaded(event) {
        const raw = event && event.detail ? event.detail.sceneData : null;
        Na__Furnishings__State.raw = raw;
        if (raw && raw.Furnishings__SceneData__Enabled === false) return;      // <-- The admin's switch: as if it were not there

        try {
            const gate = await import('../03__AppUtils/Na__AppUtils__DevGate__.js');
            const something = !!(raw && Array.isArray(raw.Furnishings__SceneData__Items) && raw.Furnishings__SceneData__Items.some((item) => item && item.Furnishings__Item__Hidden !== true));
            if (!something && !gate.Na__DevGate__IsStaff()) return;           // <-- Nothing visible to see, and no way of adding or unfreezing any
            if (gate.Na__DevGate__IsStaff()) {
                const data = await import('./02__Core__Data/Na__Furnishings__SceneData__.js');
                const working = await data.Na__FurnData__Open(raw);
                if (working.Furnishings__SceneData__Items.length === 0 && !gate.Na__DevGate__CanCreateAssets()) return;   // <-- Staff on a phone only look
            }
            await Na__Furnishings__StartFrom(raw);
        } catch (error) {
            console.warn('[ValeVision3D Furnishings] Could not start, and the model is unaffected:', error && error.message);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Offer the Dev Section to an Author, and Nobody Else
    // ------------------------------------------------------------
    async function Na__Furnishings__OfferDevSection() {
        try {
            const gate = await import('../03__AppUtils/Na__AppUtils__DevGate__.js');
            if (!gate.Na__DevGate__IsAuthoringEnabled()) return;
            const section = await import('./10__Ui__Panels/Na__Furnishings__DevControls__.js');
            await section.Na__FurnDev__Initialize(Na__Furnishings__State.context);
        } catch (error) {
            console.warn('[ValeVision3D Furnishings] The Dev section could not start:', error && error.message);
        }
    }
    // ------------------------------------------------------------


    // HANDLER | A Drawing Is Being Made: Save Unsaved Pieces First
    // ------------------------------------------------------------
    // As people and plants (Adam, 11-Nov-2026: "to stop people losing their entorage and vegetation
    // when they make drawings"). Nothing unsaved, or nobody who can save, costs one test.
    // ------------------------------------------------------------
    async function Na__Furnishings__SaveForDrawing(event) {
        const detail = (event && event.detail) || {};
        const drawing = event.type === Na__Furnishings__LAYOUT_EVENT ? detail.isActive === true : (detail.page && detail.page !== Na__Furnishings__MODEL_PAGE);
        if (!drawing || !Na__Furnishings__State.active) return;
        try {
            const data = await import('./02__Core__Data/Na__Furnishings__SceneData__.js');
            if (!data.Na__FurnData__IsDirty()) return;
            const shell = await import('./10__Ui__Panels/Na__Furnishings__PanelShell__.js');
            await shell.Na__FurnShell__Save();
        } catch (error) {
            console.warn('[ValeVision3D Furnishings] Not saved before the drawing opened:', error && error.message);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Arm the Door
    // ------------------------------------------------------------
    // Called once from index.html, before any project event can fire.
    // ------------------------------------------------------------
    function Na__Furnishings__Initialize(context) {
        if (Na__Furnishings__State.armed) return;
        Na__Furnishings__State.armed   = true;
        Na__Furnishings__State.context = context || null;
        window.addEventListener(Na__Furnishings__LOADED_EVENT, Na__Furnishings__OnDataLoaded, { once : true });
        window.addEventListener(Na__Furnishings__READY_EVENT, () => Na__Furnishings__ReadyResolve(), { once : true });
        window.addEventListener(Na__Furnishings__PAGE_EVENT, Na__Furnishings__SaveForDrawing);
        window.addEventListener(Na__Furnishings__LAYOUT_EVENT, Na__Furnishings__SaveForDrawing);
        if (Na__Furnishings__State.context) Na__Furnishings__OfferDevSection();
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolves Once the Model Is Shown
    // ------------------------------------------------------------
    function Na__Furnishings__WhenSceneReady() {
        return Na__Furnishings__State.sceneReady;
    }
    // ------------------------------------------------------------


    // FUNCTION | What the Pieces on the Page Add Up To
    // ------------------------------------------------------------
    // A sheet keeps a picture of a 3D view until the model changes, and pieces are in that picture.
    // Empty with no pieces, so a project without them has exactly the fingerprint it always had.
    // ------------------------------------------------------------
    function Na__Furnishings__GetContentStamp() {
        return Na__Furnishings__State.stamp;
    }
    function Na__Furnishings__SetContentStamp(stamp) {
        Na__Furnishings__State.stamp = stamp || '';
    }
    // ------------------------------------------------------------


    // FUNCTION | Is Furnishings Running on This Page?
    // ------------------------------------------------------------
    function Na__Furnishings__IsActive() {
        return Na__Furnishings__State.active;
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch This Project On or Off, and Save That
    // ------------------------------------------------------------
    // The Dev section's one switch. Off keeps everything in the project's object and takes the
    // pieces off the screen; on brings them straight back. Resolves as Na__FurnData__Save does.
    // ------------------------------------------------------------
    async function Na__Furnishings__SetEnabled(enabled) {
        const data = await import('./02__Core__Data/Na__Furnishings__SceneData__.js');
        const sceneData = data.Na__FurnData__Current() || await data.Na__FurnData__Open(Na__Furnishings__State.raw);
        sceneData.Furnishings__SceneData__Enabled = (enabled === true);

        if (enabled === true) {
            await Na__Furnishings__StartFrom(sceneData);
        } else if (Na__Furnishings__State.active) {
            await Na__Furnishings__TakeDown();
        }
        data.Na__FurnData__SetDirty(true);
        return data.Na__FurnData__Save();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Take the Pieces, the Menu and Any Open Panel Away
    // ------------------------------------------------------------
    async function Na__Furnishings__TakeDown() {
        const menu = await import('./10__Ui__Panels/Na__Furnishings__MenuSection__.js');
        menu.Na__FurnMenu__Hide();
        const runtime = await import('./03__System__SceneLayer/Na__Furnishings__Runtime__.js');
        runtime.Na__FurnRun__Stop();
        Na__Furnishings__State.active  = false;
        Na__Furnishings__State.started = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Delete Everything This Project Holds for Furnishings: Final
    // ------------------------------------------------------------
    // The pieces stay until the file has really lost them, so a failed save leaves things as they
    // were. Then the project is as one with no key: on, with nothing placed.
    // ------------------------------------------------------------
    async function Na__Furnishings__RemoveAll() {
        const data = await import('./02__Core__Data/Na__Furnishings__SceneData__.js');
        const result = await data.Na__FurnData__RemoveAll();
        if (!result || !result.ok) return result;

        const runtime = await import('./03__System__SceneLayer/Na__Furnishings__Runtime__.js');
        const sceneData = runtime.Na__FurnRun__GetSceneData();
        if (sceneData) {
            sceneData.Furnishings__SceneData__Items = [];
            await runtime.Na__FurnRun__SyncItems();
        }
        if (Na__Furnishings__State.active) await Na__Furnishings__TakeDown();
        Na__Furnishings__State.raw = null;
        await Na__Furnishings__StartFrom(null);
        return result;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Door's API
    // ------------------------------------------------------------
    export {
        Na__Furnishings__LOADED_EVENT,
        Na__Furnishings__Initialize,
        Na__Furnishings__IsActive,
        Na__Furnishings__EnsureStarted,
        Na__Furnishings__WhenSceneReady,
        Na__Furnishings__SetEnabled,
        Na__Furnishings__RemoveAll,
        Na__Furnishings__GetContentStamp,
        Na__Furnishings__SetContentStamp
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
