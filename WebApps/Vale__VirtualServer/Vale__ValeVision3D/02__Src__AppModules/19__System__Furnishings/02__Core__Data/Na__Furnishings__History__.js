// =============================================================================
// VALEVISION3D - FURNISHINGS - UNDO AND REDO
// =============================================================================
//
// FILE       : Na__Furnishings__History__.js
// NAMESPACE  : Na__FurnHist
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Take a step back, or forward again, through what the tools change
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - WHOLE PICTURES OF THE EDITABLE PARTS, as people's undo is (Na__Entourage__History__.js): far
//   simpler than a command for each kind of edit, and it cannot drift.
// - THE PINS ARE IN THE PICTURE, unlike people's: a furnishings pin is one small row of the
//   library index, and Update to Latest changes what a piece draws, so it must undo.
// - TAKEN BEFORE THE CHANGE. Push, then change. A drag is one step: pushes with the same label
//   close together are one.
// - RESTORING ONLY CHANGES THE DATA. The caller then asks the runtime to bring the picture into line.
//
// INTEGRATION:
// - Used by ../10__Ui__Panels/Na__Furnishings__PanelShell__.js and what it opens.
// - No static imports, so it runs in Node for checks.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__History__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | What Is Kept, and for How Long a Label Runs On
    // ------------------------------------------------------------
    const Na__FurnHist__EVENT    = 'na-furnishings-history-changed';
    const Na__FurnHist__MERGE_MS = 900;
    const Na__FurnHist__KEYS     = [
        'Furnishings__SceneData__Items',
        'Furnishings__SceneData__Assets'
    ];
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Two Stacks
    // ------------------------------------------------------------
    const Na__FurnHist__State = {
        sceneData : null,
        undo      : [],
        redo      : [],
        depth     : 60,
        lastLabel : '',
        lastAt    : 0
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Editable Parts as Text
    // ------------------------------------------------------------
    function Na__FurnHist__Picture(sceneData) {
        const parts = {};
        Na__FurnHist__KEYS.forEach((key) => { parts[key] = sceneData[key]; });
        return JSON.stringify(parts);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put a Picture Back
    // ------------------------------------------------------------
    function Na__FurnHist__PutBack(sceneData, picture) {
        const parts = JSON.parse(picture);
        Na__FurnHist__KEYS.forEach((key) => {
            if (parts[key] !== undefined) sceneData[key] = parts[key];
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell the Panels
    // ------------------------------------------------------------
    function Na__FurnHist__Say() {
        if (typeof window === 'undefined') return;
        window.dispatchEvent(new CustomEvent(Na__FurnHist__EVENT, {
            detail : { canUndo : Na__FurnHist__State.undo.length > 0, canRedo : Na__FurnHist__State.redo.length > 0 }
        }));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Start Again on a Project's Object
    // ------------------------------------------------------------
    function Na__FurnHist__Reset(sceneData, depth) {
        Na__FurnHist__State.sceneData = sceneData;
        Na__FurnHist__State.undo      = [];
        Na__FurnHist__State.redo      = [];
        Na__FurnHist__State.lastLabel = '';
        if (Number.isFinite(depth) && depth > 0) Na__FurnHist__State.depth = depth;
        Na__FurnHist__Say();
    }
    // ------------------------------------------------------------


    // FUNCTION | Remember How Things Stand, Just Before Changing Them
    // ------------------------------------------------------------
    function Na__FurnHist__Push(label, nowMs) {
        const state = Na__FurnHist__State;
        if (!state.sceneData) return;
        const now = Number.isFinite(nowMs) ? nowMs : Date.now();
        const sameDrag = label && label === state.lastLabel && (now - state.lastAt) < Na__FurnHist__MERGE_MS;
        state.lastLabel = label || '';
        state.lastAt    = now;
        if (sameDrag) return;
        state.undo.push(Na__FurnHist__Picture(state.sceneData));
        if (state.undo.length > state.depth) state.undo.shift();
        state.redo = [];
        Na__FurnHist__Say();
    }
    // ------------------------------------------------------------


    // FUNCTION | Take One Step Back. True If There Was One
    // ------------------------------------------------------------
    function Na__FurnHist__Undo() {
        const state = Na__FurnHist__State;
        if (!state.sceneData || state.undo.length === 0) return false;
        state.redo.push(Na__FurnHist__Picture(state.sceneData));
        Na__FurnHist__PutBack(state.sceneData, state.undo.pop());
        state.lastLabel = '';
        Na__FurnHist__Say();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Take One Step Forward Again. True If There Was One
    // ------------------------------------------------------------
    function Na__FurnHist__Redo() {
        const state = Na__FurnHist__State;
        if (!state.sceneData || state.redo.length === 0) return false;
        state.undo.push(Na__FurnHist__Picture(state.sceneData));
        Na__FurnHist__PutBack(state.sceneData, state.redo.pop());
        state.lastLabel = '';
        Na__FurnHist__Say();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is There Anything to Take Back, or to Bring Forward?
    // ------------------------------------------------------------
    function Na__FurnHist__CanUndo() {
        return Na__FurnHist__State.undo.length > 0;
    }
    function Na__FurnHist__CanRedo() {
        return Na__FurnHist__State.redo.length > 0;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | History API
    // ------------------------------------------------------------
    export {
        Na__FurnHist__EVENT,
        Na__FurnHist__Reset,
        Na__FurnHist__Push,
        Na__FurnHist__Undo,
        Na__FurnHist__Redo,
        Na__FurnHist__CanUndo,
        Na__FurnHist__CanRedo
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
