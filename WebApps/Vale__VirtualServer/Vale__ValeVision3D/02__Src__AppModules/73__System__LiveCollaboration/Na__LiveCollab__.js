// =============================================================================
// VALEVISION3D - LIVE COLLABORATION - THE DOOR
// =============================================================================
//
// FILE       : Na__LiveCollab__.js
// NAMESPACE  : Na__LiveCollab
// MODULE     : System - Live Collaboration
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Let agents and people work in a project at the same time: a save by one
//              appears in every other open window as it lands, a chip at the top says an
//              agent is working, and a window's save never puts back what someone else saved
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - ADAM, 15-Dec-2026: "Can you see the live agent / user interaction updates we made to
//   TrueVision 3D? allowing agents to also use the app, showing a chip and allowing live
//   drawings without the annouing refresh? I want to add the same feature to ValeVision 3d
//   but because its on a live server the agent needs to have access like a user to make
//   live server realtime file edits."
// - FOUR PARTS:
//     1. a feed of the project's events, asked of the server every two seconds (the feed),
//        naming who changed what (an agent names itself: agent:<session name>);
//     2. the change taken into the open window (the apply unit): the drawings, the scenes,
//        the sections and the drawing notes live, anything else named with Reload;
//     3. the chip at the top: the agents at work, the live dot, and the notices;
//     4. Follow: a window that watches an agent opens what the agent is working on.
// - SAVES NEVER REVERT. The record client's checked save writes only the keys this window
//   changed and keeps a key someone else changed since this window saw it. This door gives
//   it the merges (the drawings sheet by sheet, the scenes scene by scene; the live copy
//   wins a clash and this window's is set aside) and turns a set-aside into a notice with
//   Put mine back.
// - AN AGENT IS A USER. It signs in with a Vale account of its own at the drawings level and
//   works through the same routes as a person, on a page whose address names it
//   (?vvActor=agent:<name>): nothing here is special to agents but the chip.
// - WHO GETS IT. Anyone who may use the Layout Editor (the drawings gate: managers and app
//   admins, never a client link, a tablet or a phone). A reader never saves, so has nothing
//   to merge. On a server without the live routes the window works as it always did.
//
// INTEGRATION:
// - Loaded from index.html by a dynamic import, only behind the drawings gate, after the
//   Layout Editor's Loader has been initialised.
// - @delegate: ./Na__LiveCollab__Feed__.js
// - @delegate: ./Na__LiveCollab__Apply__.js
// - @delegate: ./Na__LiveCollab__Merge__.js
// - @delegate: ./Na__LiveCollab__Chip__.js
// - @delegate: ./Na__LiveCollab__Follow__.js
// - Server side: Server__Api/Api__ValeVision3D/ValeVision3D__Api__LiveEvents__.py.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/73__System__LiveCollaboration/Na__LiveCollab__.js
// - Source version: 1.0.0 (TrueVision3D v2.190.23, 14-Dec-2026; read at 051fb087)
// - Ported on     : 15-Dec-2026 for ValeVision3D v2.99.65
// - Parity        : adapted
// - Divergences   : the drawings gate, not the authoring gate; the record client's checked save
//                   and its events, not the R2 client's; the feed is asked for on every server
//                   and ends itself where the routes are missing (no health ask, and no announce
//                   from the page: the server announces every write itself); a scenes merge is
//                   registered beside the drawings merge; the Follow unit; the chip is mounted
//                   when the feed first goes live.
// - Back-port     : the scenes merge and Follow.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.65)
// - Initial port.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Gate, the Record Client, the Drawings and the Scenes
    // ------------------------------------------------------------
    import { Na__DevGate__IsDrawingsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';
    import { Na__LiveId__GetClientId, Na__LiveId__GetActor } from '../03__AppUtils/Na__AppUtils__LiveIdentity__.js';
    import {
        Na__LocalMirror__SAVED_EVENT,
        Na__LocalMirror__SET_ASIDE_EVENT,
        Na__LocalMirror__Canon,
        Na__LocalMirror__RegisterKeyMerge
    } from '../03__AppUtils/Na__AppUtils__LocalProjectMirror__.js';
    import {
        Na__DrawData__BLOCK_KEY,
        Na__DrawData__PRESENTATION_KEY,
        Na__DrawData__CHANGED_EVENT,
        Na__DrawData__IsLoaded,
        Na__DrawData__GetProjectCode
    } from '../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    import {
        Na__PresentationMode__ProjectJson__GetActiveConfig,
        Na__PresentationMode__ProjectJson__BroadcastScenesChanged
    } from '../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | This System's Units
    // ------------------------------------------------------------
    import { Na__LiveFeed__Start, Na__LiveFeed__Stop, Na__LiveFeed__Read } from './Na__LiveCollab__Feed__.js';
    import { Na__LiveMerge__MergeBlock } from './Na__LiveCollab__Merge__.js';
    import { Na__LiveChip__Mount, Na__LiveChip__SetStatus, Na__LiveChip__Read } from './Na__LiveCollab__Chip__.js';
    import {
        Na__LiveApply__Initialize,
        Na__LiveApply__Reset,
        Na__LiveApply__OnEvent,
        Na__LiveApply__OnSetAside,
        Na__LiveApply__OwnSave,
        Na__LiveApply__Schedule,
        Na__LiveApply__MergeOptions,
        Na__LiveApply__SceneMergeOptions,
        Na__LiveApply__AsHeld,
        Na__LiveApply__Refill,
        Na__LiveApply__Clone,
        Na__LiveApply__GetState
    } from './Na__LiveCollab__Apply__.js';
    import {
        Na__LiveFollow__Initialize,
        Na__LiveFollow__Reset,
        Na__LiveFollow__OnPresence,
        Na__LiveFollow__GetState
    } from './Na__LiveCollab__Follow__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    const Na__LiveCollab__State = {
        Ready   : false,
        Project : null                                                          // <-- The project the feed asks about
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Merge's Clashes as the Record Client's Set-Aside Entries
    // ------------------------------------------------------------
    function Na__LiveCollab__SetAside(key, clashes) {
        return clashes.map((clash) => ({
            key   : key,
            kind  : clash.kind,
            list  : clash.list,
            id    : clash.id,
            label : clash.label,
            mine  : clash.mine
        }));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Drawings Merge for a Save: Sheet by Sheet, the Live Copy Wins a Clash
    // ------------------------------------------------------------
    // The base and the server's copy are compared as this window would hold them (their
    // arrays and flags filled), so a block the record never had is the empty block, not a
    // clash with this window's defaults.
    // ------------------------------------------------------------
    function Na__LiveCollab__MergeForSave(args) {
        const result = Na__LiveMerge__MergeBlock(Na__LiveApply__AsHeld(args.base), args.mine, Na__LiveApply__AsHeld(args.theirs), Na__LiveApply__MergeOptions('theirs'));
        return { value : result.value, setAside : Na__LiveCollab__SetAside(Na__DrawData__BLOCK_KEY, result.clashes) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Scenes Merge for a Save: Scene by Scene, the Live Copy Wins a Clash
    // ------------------------------------------------------------
    function Na__LiveCollab__ScenesMergeForSave(args) {
        const result = Na__LiveMerge__MergeBlock(args.base, args.mine, args.theirs, Na__LiveApply__SceneMergeOptions('theirs'));
        return { value : result.value, setAside : Na__LiveCollab__SetAside(Na__DrawData__PRESENTATION_KEY, result.clashes) };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Save From This Window Landed
    // ------------------------------------------------------------
    // The drawings save shows its own merged block. The scenes it merged are shown here,
    // and a key the save left as the server has it is read again, so this window takes it in.
    // ------------------------------------------------------------
    function Na__LiveCollab__OnSaved(event) {
        const detail  = (event && event.detail) || {};
        const written = (detail.written && typeof detail.written === 'object') ? detail.written : {};
        const merged  = (detail.merged && typeof detail.merged === 'object') ? detail.merged : {};
        const keys    = Array.isArray(detail.keys) ? detail.keys : [];
        Na__LiveApply__OwnSave();
        if (merged[Na__DrawData__PRESENTATION_KEY] === true) {
            const live = Na__PresentationMode__ProjectJson__GetActiveConfig();
            const next = written[Na__DrawData__PRESENTATION_KEY];
            if (live && next && typeof next === 'object' && Na__LocalMirror__Canon(live) !== Na__LocalMirror__Canon(next)) {
                Na__LiveApply__Refill(live, Na__LiveApply__Clone(next));
                Na__PresentationMode__ProjectJson__BroadcastScenesChanged();
            }
        }
        if (Object.keys(written).some((key) => keys.indexOf(key) === -1)) Na__LiveApply__Schedule(null);   // <-- A key not written: the server's copy stood, and may be news to this window
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Event From the Feed: to the Apply Unit, and a Presence Note to Follow
    // ------------------------------------------------------------
    function Na__LiveCollab__OnEvent(type, envelope) {
        Na__LiveApply__OnEvent(type, envelope);
        if (type === 'Presence') Na__LiveFollow__OnPresence(envelope);
    }
    function Na__LiveCollab__OnStatus(status) {
        if (status === 'Live') Na__LiveChip__Mount();                           // <-- The bar appears only where the server has a live feed
        Na__LiveChip__SetStatus(status);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Start the Feed for the Project Now Loaded
    // ------------------------------------------------------------
    function Na__LiveCollab__Start() {
        const code = Na__DrawData__GetProjectCode();
        if (!code) return;
        Na__LiveApply__Reset();                                                 // <-- A project load: what this window saw starts again
        Na__LiveFollow__Reset();
        if (Na__LiveCollab__State.Project === code && Na__LiveFeed__Read().running) return;
        Na__LiveCollab__State.Project = code;
        const started = Na__LiveFeed__Start({
            clientId : Na__LiveId__GetClientId(),
            actor    : Na__LiveId__GetActor(),
            onEvent  : Na__LiveCollab__OnEvent,
            onStatus : Na__LiveCollab__OnStatus
        });
        if (started) console.log('[ValeVision3D] Live collaboration: asking about ' + code + ' as ' + Na__LiveId__GetActor() + ' (window ' + Na__LiveId__GetClientId() + ').');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Start Live Collaboration (the drawings gate; once)
    // ------------------------------------------------------------
    // options: { showToast }. Answers false for anyone who may not use the Layout Editor.
    // ------------------------------------------------------------
    function Na__LiveCollab__Initialize(options) {
        if (Na__LiveCollab__State.Ready) return true;
        if (!Na__DevGate__IsDrawingsAuthoringEnabled()) return false;           // <-- A reader never saves: nothing to merge, nothing to show
        Na__LiveCollab__State.Ready = true;
        const opts = options || {};
        Na__LocalMirror__RegisterKeyMerge(Na__DrawData__BLOCK_KEY, Na__LiveCollab__MergeForSave);
        Na__LocalMirror__RegisterKeyMerge(Na__DrawData__PRESENTATION_KEY, Na__LiveCollab__ScenesMergeForSave);
        Na__LiveApply__Initialize({ showToast : opts.showToast });
        Na__LiveFollow__Initialize();
        window.addEventListener(Na__LocalMirror__SAVED_EVENT, Na__LiveCollab__OnSaved);
        window.addEventListener(Na__LocalMirror__SET_ASIDE_EVENT, (event) => {
            const detail = (event && event.detail) || {};
            Na__LiveChip__Mount();
            Na__LiveApply__OnSetAside(detail.entries || [], null);
        });
        window.addEventListener(Na__DrawData__CHANGED_EVENT, (event) => {      // <-- A project load (never a live adopt) starts the feed for that project
            const detail = (event && event.detail) || {};
            if (detail.reason === 'loaded' && detail.remote !== true) Na__LiveCollab__Start();
        });
        if (Na__DrawData__IsLoaded()) Na__LiveCollab__Start();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Stop the Feed (the chip stays, with nothing live)
    // ------------------------------------------------------------
    function Na__LiveCollab__Stop() {
        Na__LiveFeed__Stop();
        Na__LiveCollab__State.Project = null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Everything This System Knows Now (for checks and the MCP)
    // ------------------------------------------------------------
    function Na__LiveCollab__GetState() {
        return {
            ready    : Na__LiveCollab__State.Ready,
            project  : Na__LiveCollab__State.Project,
            actor    : Na__LiveId__GetActor(),
            clientId : Na__LiveId__GetClientId(),
            feed     : Na__LiveFeed__Read(),
            chip     : Na__LiveChip__Read(),
            apply    : Na__LiveApply__GetState(),
            follow   : Na__LiveFollow__GetState()
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Live Collaboration
    // ------------------------------------------------------------
    export {
        Na__LiveCollab__Initialize,
        Na__LiveCollab__Stop,
        Na__LiveCollab__GetState
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
