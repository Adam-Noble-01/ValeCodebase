// =============================================================================
// VALEVISION3D - FURNISHINGS - RUNTIME
// =============================================================================
//
// FILE       : Na__Furnishings__Runtime__.js
// NAMESPACE  : Na__FurnRun
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Join the scene layer to the app, and keep its pieces the same as the project's
//              object
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - PEOPLE'S RUNTIME'S JOB (Na__Entourage__Runtime__.js): make the layer once, hand it the app's
//   hooks, and redraw it from the object whenever a tool, an undo or a save changes that.
// - THE MODEL COMES FIRST. No piece loads until the app has shown the model (the door's
//   na-app-scene-ready), so a client never waits on furniture for the building.
// - THE ENGINE DRESSES EACH PIECE through the loading sequence's na-render-engine-dress-placed,
//   exactly as it dresses the model, and again on every switch: on na-render-engine-changed the
//   layer takes the new materials for its clips and transparency.
// - A PIECE THAT WILL NOT LOAD is left out and said once, and the rest draw.
//
// FRAMES:
// - The object's values are integer mm in three.js axes; the layer converts once.
//
// INTEGRATION:
// - Started by ../Na__Furnishings__.js, the first time there is something to draw or a panel opens.
// - Its context is the door's: { scene, camera, renderer, controls, modelRoot, models,
//   lineResolution, resilience, getPipeline, showToast }.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.67)
// - Carries per-piece hidden state into the scene layer, excludes hidden pieces from
//   the Layout Editor content stamp, and exports Na__FurnRun__SetEditing so opening
//   the Furnishings panel shows frozen ghosts and closing it hides them completely.
//
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__Runtime__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The App
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    import { Na__SceneHooks__Add } from '../../05__RenderPipeline/Na__RenderLoop__SceneRenderHooks__.js';
    import { Na__SectionClipping__GetClipList } from '../../05__RenderPipeline/Na__RenderEffect__SectionClipping__State.js';
    import { Na__LineworkSettings__SetLineworkFactor, Na__LineworkSettings__GetLineworkFactor } from '../../05__RenderPipeline/Na__RenderEffect__LineworkSettings__State.js';
    import { Na__ModelLoader__LoadPlacedPair } from '../../15__ModelLoader/Na__ModelLoader__MultiModel.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | This System
    // ------------------------------------------------------------
    import { Na__FurnLayer__Create } from './Na__Furnishings__SceneLayer__.js';
    import { Na__FurnData__ItemToBuild, Na__FurnData__LoadConfig } from '../02__Core__Data/Na__Furnishings__SceneData__.js';
    import { Na__FurnLib__ResolvePin, Na__FurnLib__FileUrl } from '../02__Core__Data/Na__Furnishings__Library__.js';
    import { Na__Furnishings__SetContentStamp, Na__Furnishings__WhenSceneReady } from '../Na__Furnishings__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Engine's Events
    // ------------------------------------------------------------
    const Na__FurnRun__DRESS_EVENT   = 'na-render-engine-dress-placed';        // <-- Na__AppFlow__LoadingSequence.js (v2.99.1)
    const Na__FurnRun__ENGINE_EVENT  = 'na-render-engine-changed';
    const Na__FurnRun__DRESS_WAIT_MS = 8000;                                   // <-- No answer in this long: show the piece as the loader made it
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Layer and What It Draws
    // ------------------------------------------------------------
    const Na__FurnRun__State = {
        context   : null,
        sceneData : null,
        layer     : null,
        syncing   : null,
        warned    : new Set()
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Host: What the Layer Asks of the App
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Ask the Engine to Dress a Pair, and Wait for It (or Not for Ever)
    // ------------------------------------------------------------
    function Na__FurnRun__Dress(group) {
        return new Promise((resolve) => {
            let settled = false;
            const finish = () => { if (!settled) { settled = true; resolve(); } };
            setTimeout(finish, Na__FurnRun__DRESS_WAIT_MS);
            window.dispatchEvent(new CustomEvent(Na__FurnRun__DRESS_EVENT, { detail : { group, done : finish } }));
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Placed Pair Is Gone: the Engine Need Not Dress It Again
    // ------------------------------------------------------------
    function Na__FurnRun__Release(group) {
        window.dispatchEvent(new CustomEvent(Na__FurnRun__DRESS_EVENT, { detail : { group, remove : true } }));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | After Pieces Arrive: the User's Line Weight, and the Profile Pass's List
    // ------------------------------------------------------------
    function Na__FurnRun__AfterChange() {
        const context = Na__FurnRun__State.context;
        Na__LineworkSettings__SetLineworkFactor(Na__LineworkSettings__GetLineworkFactor());
        const pipeline = context && context.getPipeline ? context.getPipeline() : null;
        if (pipeline && pipeline.invalidateProfileLinesCache) pipeline.invalidateProfileLinesCache();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Start: Make the Layer, Then Draw What the Object Holds
    // ------------------------------------------------------------
    // starting: { shown, transparencyPercent } from the menu, or null for the object's own.
    // ------------------------------------------------------------
    async function Na__FurnRun__Start(context, sceneData, starting) {
        const state = Na__FurnRun__State;
        state.context   = context;
        state.sceneData = sceneData;

        if (!state.layer) {
            state.layer = Na__FurnLayer__Create({
                scene : context.scene,
                host  : {
                    loadPair      : (pin) => Na__ModelLoader__LoadPlacedPair(
                        Na__FurnLib__FileUrl(pin.Furnishings__Pin__MeshFile),
                        Na__FurnLib__FileUrl(pin.Furnishings__Pin__LineworkFile),
                        context.models, context.lineResolution, context.resilience),
                    dress         : Na__FurnRun__Dress,
                    release       : Na__FurnRun__Release,
                    addRenderHook : (hook) => Na__SceneHooks__Add(context.scene, hook),
                    getClipList   : Na__SectionClipping__GetClipList,
                    requestFrame  : Na__RenderLoop__RequestRender,
                    afterChange   : Na__FurnRun__AfterChange
                }
            });
            state.layer.installRenderHook();
            window.addEventListener(Na__FurnRun__ENGINE_EVENT, () => { if (state.layer) state.layer.afterRedress(); });
        }

        const config       = await Na__FurnData__LoadConfig().catch(() => null);
        const ghostPercent = config && config.Furnishings__Transparency__Config
            ? config.Furnishings__Transparency__Config.Furnishings__Transparency__FrozenGhostPercent
            : undefined;
        if (Number.isFinite(ghostPercent)) state.layer.setFrozenGhostPercent(ghostPercent);

        const shown        = starting ? starting.shown !== false : sceneData.Furnishings__SceneData__ShowByDefault !== false;
        const transparency = starting ? starting.transparencyPercent : sceneData.Furnishings__SceneData__DefaultTransparencyPercent;
        Na__FurnRun__SetShown(shown);
        Na__FurnRun__SetTransparency(transparency);
        await Na__FurnRun__SyncItems();
    }
    // ------------------------------------------------------------


    // FUNCTION | Redraw from the Object: After a Tool, an Undo, or a Save
    // ------------------------------------------------------------
    // Resolves to the pieces that could not be drawn: [{ uid, assetId, error }].
    // ------------------------------------------------------------
    async function Na__FurnRun__SyncItems() {
        const state = Na__FurnRun__State;
        if (!state.layer || !state.sceneData) return [];
        await Na__Furnishings__WhenSceneReady();                               // <-- The model first

        const items = state.sceneData.Furnishings__SceneData__Items || [];
        const rows = [];
        const failures = [];
        for (const item of items) {
            const built = Na__FurnData__ItemToBuild(item);
            try {
                const pin = await Na__FurnLib__ResolvePin(state.sceneData, built.assetId);
                rows.push({ uid : built.uid, assetId : built.assetId, pin, positionMm : built.positionMm, rotationDeg : built.rotationDeg, hidden : built.hidden });
            } catch (error) {
                failures.push({ uid : built.uid, assetId : built.assetId, error : (error && error.message) || String(error) });
            }
        }
        const visibleRows = rows.filter((row) => !row.hidden);
        Na__Furnishings__SetContentStamp(visibleRows.length ? visibleRows.map((row) => row.uid + ':' + row.assetId + '@' + row.pin.Furnishings__Pin__Version + ':' + row.positionMm + ':' + row.rotationDeg).join(';') : '');
        const loadFailures = await state.layer.sync(rows);
        const all = failures.concat(loadFailures);
        all.forEach((failure) => {
            if (state.warned.has(failure.assetId)) return;
            state.warned.add(failure.assetId);
            console.warn('[ValeVision3D Furnishings] ' + failure.assetId + ' could not be drawn, so it is left out:', failure.error);
        });
        return all;
    }
    // ------------------------------------------------------------


    // FUNCTION | Show or Hide Every Piece
    // ------------------------------------------------------------
    function Na__FurnRun__SetShown(shown) {
        if (Na__FurnRun__State.layer) Na__FurnRun__State.layer.setShown(shown);
    }
    // ------------------------------------------------------------


    // FUNCTION | Fade Every Piece, 0 to 100
    // ------------------------------------------------------------
    function Na__FurnRun__SetTransparency(percent) {
        if (Na__FurnRun__State.layer) Na__FurnRun__State.layer.setTransparency(percent);
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Editing State (Furnishings Panel Open Shows Frozen Ghosts; Closed Hides Them)
    // ------------------------------------------------------------
    function Na__FurnRun__SetEditing(editing) {
        if (Na__FurnRun__State.layer) Na__FurnRun__State.layer.setEditing(editing);
    }
    // ------------------------------------------------------------


    // FUNCTION | Take the Pieces Away (Switched Off)
    // ------------------------------------------------------------
    function Na__FurnRun__Stop() {
        const state = Na__FurnRun__State;
        if (state.layer) state.layer.sync([]);
        Na__Furnishings__SetContentStamp('');
    }
    // ------------------------------------------------------------


    // FUNCTION | The Layer, the Context and the Object, for the Tools, the Panels and Checks
    // ------------------------------------------------------------
    function Na__FurnRun__GetLayer() {
        return Na__FurnRun__State.layer;
    }
    function Na__FurnRun__GetContext() {
        return Na__FurnRun__State.context;
    }
    function Na__FurnRun__GetSceneData() {
        return Na__FurnRun__State.sceneData;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Runtime API
    // ------------------------------------------------------------
    export {
        Na__FurnRun__Start,
        Na__FurnRun__SyncItems,
        Na__FurnRun__SetShown,
        Na__FurnRun__SetTransparency,
        Na__FurnRun__SetEditing,
        Na__FurnRun__Stop,
        Na__FurnRun__GetLayer,
        Na__FurnRun__GetContext,
        Na__FurnRun__GetSceneData
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
