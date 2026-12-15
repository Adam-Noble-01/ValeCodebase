// =============================================================================
// VALEVISION3D - LIVE COLLABORATION - TAKING A LIVE CHANGE IN
// =============================================================================
//
// FILE       : Na__LiveCollab__Apply__.js
// NAMESPACE  : Na__LiveApply
// MODULE     : System - Live Collaboration - Apply
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : When the feed says the project changed, read the server's drawing keys and
//              take the change into this window: the drawings, the scenes, the sections and
//              the drawing notes live, everything else named on a notice with a Reload button
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - ADAM, 15-Dec-2026: "allowing agents to also use the app, showing a chip and allowing live
//   drawings without the annouing refresh". And of TrueVision, 14-Dec-2026: "If I say to do
//   something, update it in the live version, and the live version should always win."
// - READ, THEN COMPARE. An event is only a trigger: the server's drawing keys are read (a
//   quarter of a second after the last event, so a burst is one read) and each is compared
//   with the copy this window last saw (Na__LocalMirror__GetSeen). Nothing is taken from the
//   event itself.
// - THE DRAWINGS, LIVE. The server's drawings block is merged into this window's (the merge
//   unit, prefer 'mine') and loaded as a live adopt (Na__DrawData__Load with remote): sheets,
//   plans and elevations someone else changed appear at once; this window's unsaved edits
//   stay unsaved and in place; a sheet both changed waits for this window's save, where the
//   live copy wins and this window's is set aside. The zoom stays, the picked items stay
//   when the sheet on show was not changed, and the undo steps go only for the sheets that
//   were changed (an undo there would put back what was saved).
// - THE SCENES, LIVE (ValeVision's own). A drawing here is a plan or an elevation record AND
//   its scene, saved together, so the scenes block is merged scene by scene and group by
//   group the same way and the carousel is told. The scenes go in first and the carousel is
//   told last, so a new drawing's scene never arrives before its record.
// - THE SECTIONS, LIVE (ValeVision's own). The block of section cuts bound to scenes is taken
//   whole when this window has not changed its own. A window that has keeps its own on
//   screen: its save then keeps the live block and sets this window's aside.
// - NOT IN THE MIDDLE OF SOMETHING. A drag, a text field being typed in, a plan or elevation
//   row open in the Dev menu, or a save on its way: the change waits, checked again every
//   1.5 seconds and the moment the pointer lifts or the row closes.
// - THE DRAWING NOTES, LIVE. A changed ValeVision__DrawingNotes__.json is taken in by the
//   notes' own AdoptLive, reached through the Loader (the editor is loaded on demand, and
//   only a loaded editor holds notes); unsynced notes are set aside behind Put mine back.
// - EVERYTHING ELSE (the drawing register, plants, people, furnishings, annotations,
//   lighting) is named on a notice with Reload: other systems here still write their own
//   key whole, so the notice does not promise that a later save from this window leaves the
//   change alone.
// - A PERSON'S CHANGE has no chip (chips are for agents): a toast says whose it was.
//
// INTEGRATION:
// - Started by Na__LiveCollab__.js; events from Na__LiveCollab__Feed__.js.
// - @delegate: ./Na__LiveCollab__Merge__.js
// - @delegate: ./Na__LiveCollab__Chip__.js
// - The Layout Editor is never imported here: what is asked of it goes through its Loader
//   (Na__LeLoad__IsDirty, SheetNormaliser, AdoptLiveNotes, PutBackLiveNotes, SyncNotes).
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/73__System__LiveCollaboration/Na__LiveCollab__Apply__.js
// - Source version: 1.1.0 (TrueVision3D v2.190.28, 14-Dec-2026; read at 051fb087)
// - Ported on     : 15-Dec-2026 for ValeVision3D v2.99.65
// - Parity        : adapted
// - Divergences   : 1. The server's drawing keys through the record client
//                      (Na__LocalMirror__ReadDrawingKeys), not R2's whole document: the four keys a
//                      drawings save writes are compared; any other key is named from the event.
//                   2. The scenes and the sections are taken in live (TrueVision names them with
//                      Reload).
//                   3. The Layout Editor is reached through its Loader, never imported.
//                   4. Busy asks the draft guard whether ANY drawing is open
//                      (Na__DrawDraft__GetActive): TrueVision's call, IsActive with no arguments,
//                      is always false.
//                   5. A block the record never had is compared as the empty block this window
//                      builds for it (Na__DrawData__Normalise), or a first sheet from an agent
//                      would clash with this window's defaults.
//                   6. No Scene Sync strip (ValeVision has no Scene Sync). People are named from
//                      the envelope; a person's change is said on a toast.
//                   7. Applied tells the window (na-livecollab-applied) for the Follow unit.
// - Back-port     : 2 and 4.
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

    // MODULE IMPORTS | The Record Client, the Drawings, the Scenes, the Sections and the Loader
    // ------------------------------------------------------------
    import {
        Na__LocalMirror__Canon,
        Na__LocalMirror__GetSeen,
        Na__LocalMirror__AdoptKey,
        Na__LocalMirror__ReadDrawingKeys,
        Na__LocalMirror__CheckedMergeKeys
    } from '../03__AppUtils/Na__AppUtils__LocalProjectMirror__.js';
    import {
        Na__DrawData__BLOCK_KEY,
        Na__DrawData__SHEETS_KEY,
        Na__DrawData__FLOOR_PLANS_KEY,
        Na__DrawData__ELEVATIONS_KEY,
        Na__DrawData__PRESENTATION_KEY,
        Na__DrawData__CROSSSECTION_KEY,
        Na__DrawData__GetBlock,
        Na__DrawData__GetProjectCode,
        Na__DrawData__IsLoaded,
        Na__DrawData__IsSaving,
        Na__DrawData__Normalise,
        Na__DrawData__Load,
        Na__DrawData__Save
    } from '../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    import { Na__DrawDraft__GetActive, Na__DrawDraft__CHANGED_EVENT } from '../40__System__DrawingViewCore/Na__DrawView__DraftGuard__.js';
    import { Na__FpData__NormalisePlan } from '../42__System__FloorPlanViews/Na__FloorPlan__ProjectJson__Data__.js';
    import { Na__ElevData__Normalise } from '../45__System__ElevationViews/Na__Elevation__ProjectJson__Data__.js';
    import {
        Na__PresentationMode__ProjectJson__GetActiveConfig,
        Na__PresentationMode__ProjectJson__SetActiveConfig,
        Na__PresentationMode__ProjectJson__GetActiveProjectCode,
        Na__PresentationMode__ProjectJson__BroadcastScenesChanged
    } from '../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js';
    import { Na__SectSceneData__GetProjectBlock } from '../41__System__CrossSectionView/Na__CrossSectionView__SceneData.js';
    import {
        Na__LeLoad__IsDirty,
        Na__LeLoad__SheetNormaliser,
        Na__LeLoad__AdoptLiveNotes,
        Na__LeLoad__PutBackLiveNotes,
        Na__LeLoad__SyncNotes
    } from '../51__System__LayoutEditor/01__Core__Loader/Na__LayoutEditor__Loader__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | This System's Own Units
    // ------------------------------------------------------------
    import { Na__LiveMerge__MergeBlock, Na__LiveMerge__ID_FIELDS } from './Na__LiveCollab__Merge__.js';
    import { Na__LiveChip__Touch, Na__LiveChip__Notice, Na__LiveChip__Remove } from './Na__LiveCollab__Chip__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Timings, Files, Keys and Words
    // ------------------------------------------------------------
    const Na__LiveApply__DEBOUNCE_MS   = 250;                                   // <-- A burst of events is one read of the server
    const Na__LiveApply__WAIT_MS       = 1500;                                  // <-- A change waiting for the window to be free is tried again this often
    const Na__LiveApply__NOTES_FILE    = 'ValeVision__DrawingNotes__.json';
    const Na__LiveApply__E             = 'LiveEvent__Envelope__';
    const Na__LiveApply__ABSENT        = Na__LocalMirror__Canon(undefined);     // <-- How the record client writes "the record has no such key"
    const Na__LiveApply__REGISTER_KEY  = 'LayoutEditor__DrawingRegister';
    const Na__LiveApply__SCENES_LIST   = 'PresentationMode__SavedCameraScenes__Scenes';
    const Na__LiveApply__GROUPS_LIST   = 'PresentationMode__SavedCameraScenes__Groups';
    const Na__LiveApply__SECTION_EVENT = 'na-crosssection-scenedata-loaded';    // <-- The section data adopts the block this event carries (the loading sequence's own)
    const Na__LiveApply__APPLIED_EVENT = 'na-livecollab-applied';               // <-- Said after every read that took something in, for the Follow unit
    const Na__LiveApply__LIVE_KEYS     = [ Na__DrawData__BLOCK_KEY, Na__DrawData__PRESENTATION_KEY, Na__DrawData__CROSSSECTION_KEY ];
    const Na__LiveApply__KEY_WORDS     = [                                      // <-- A key's first words, for people
        [ 'LayoutEditor__DrawingRegister', 'the drawing register' ],
        [ 'LayoutEditor__DrawingsData', 'drawings' ],
        [ 'PresentationMode__', 'scenes' ],
        [ 'CrossSection__', 'sections' ],
        [ 'Vegetation__', 'plants' ],
        [ 'Entourage__', 'people' ],
        [ 'Annotations__', 'annotations' ],
        [ 'Furnishings__', 'furnishings' ],
        [ 'SceneLighting__', 'lighting' ],
        [ 'RenderEngine__', 'the render settings' ],
        [ 'FogPlane__', 'the fog plane' ],
        [ 'VideoStudio__', 'the video' ],
        [ 'GridLine__', 'the grid lines' ],
        [ 'Navmode__', 'navigation' ],
        [ 'Camera__', 'the opening view' ],
        [ 'valeVision_Camera__', 'the opening view' ],
        [ 'OrbitHelperCube__', 'the orbit point' ],
        [ 'valeVision_ModelUrl', 'the models' ],
        [ 'ValeVison3D__SketchUpCameraData', 'SketchUp scenes' ]
    ];
    const Na__LiveApply__OTHER_WORDS   = 'the project details';                 // <-- Any key not in the list above
    // ------------------------------------------------------------

    // MODULE STATE | One Read at a Time, and What Waits
    // ------------------------------------------------------------
    const Na__LiveApply__State = {
        ShowToast   : null,
        Timer       : 0,
        Running     : false,
        Again       : false,
        Actor       : null,                                                     // <-- Who the latest event named
        Names       : new Map(),                                                // <-- actor -> the name its envelopes carry
        LastDigest  : null,                                                     // <-- The server's drawing keys as last judged in full
        Waiting     : false,                                                    // <-- A change waits for the window to be free
        WaitTimer   : 0,
        PointerDown : false,
        Announced   : new Map(),                                                // <-- key -> the copy already named on a notice
        Log         : []                                                        // <-- The last few things done, for checks and the MCP
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Deep Copy of a JSON Value
    // ------------------------------------------------------------
    function Na__LiveApply__Clone(value) {
        return (value === undefined) ? undefined : JSON.parse(JSON.stringify(value));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Who Did It, in Words: an Agent's Name, a Person's, or "your other window"
    // ------------------------------------------------------------
    function Na__LiveApply__Who(actor) {
        const text = String(actor || '');
        if (text.indexOf('agent:') === 0) return text.slice(6);
        const user = (typeof window !== 'undefined' && window.ValeUserLogin && typeof window.ValeUserLogin.User === 'function') ? window.ValeUserLogin.User() : null;
        if (text && user && user.code && text === 'user:' + user.code) return 'your other window';
        return Na__LiveApply__State.Names.get(text) || 'someone else';
    }
    function Na__LiveApply__WhoSays(actor) {                                    // <-- The same, to start a sentence
        const words = Na__LiveApply__Who(actor);
        return words.charAt(0).toUpperCase() + words.slice(1);
    }
    function Na__LiveApply__IsAgent(actor) { return String(actor || '').indexOf('agent:') === 0; }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Remember What Was Done (the last 20)
    // ------------------------------------------------------------
    function Na__LiveApply__Note(entry) {
        Na__LiveApply__State.Log.push(Object.assign({ iso : new Date().toISOString() }, entry));
        while (Na__LiveApply__State.Log.length > 20) Na__LiveApply__State.Log.shift();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Record's Label: "D02 Front Elevation", a Plan's, an Elevation's or a Scene's Name
    // ------------------------------------------------------------
    function Na__LiveApply__LabelOf(listKey, record) {
        if (!record || typeof record !== 'object') return null;
        if (listKey === Na__DrawData__SHEETS_KEY) {
            const fields = (record.Sheet__Fields && typeof record.Sheet__Fields === 'object') ? record.Sheet__Fields : {};
            return [ fields.Sheet__Fields__DrawingNumber, record.Sheet__Name ].filter(Boolean).join(' ') || record.Sheet__Id || null;
        }
        if (listKey === Na__DrawData__FLOOR_PLANS_KEY) return record.FloorPlan__Name || record.FloorPlan__Id || null;
        if (listKey === Na__DrawData__ELEVATIONS_KEY)  return record.Elevation__Name || record.Elevation__Id || null;
        if (listKey === Na__LiveApply__SCENES_LIST)    return record.PresentationMode__Scene__Name || record.PresentationMode__Scene__Id || null;
        if (listKey === Na__LiveApply__GROUPS_LIST)    return record.PresentationMode__Group__Name || record.PresentationMode__Group__Id || null;
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Record's Short Label, for the Chip: "D02", or a Plan's, an Elevation's or a Scene's Name
    // ------------------------------------------------------------
    function Na__LiveApply__ShortOf(listKey, record) {
        if (!record || typeof record !== 'object') return null;
        if (listKey === Na__DrawData__SHEETS_KEY) {
            const fields = (record.Sheet__Fields && typeof record.Sheet__Fields === 'object') ? record.Sheet__Fields : {};
            return fields.Sheet__Fields__DrawingNumber || record.Sheet__Name || record.Sheet__Id || null;
        }
        return Na__LiveApply__LabelOf(listKey, record);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Merge's Options for the Drawings Block
    // ------------------------------------------------------------
    // The window fills defaults into plans and elevations when it reads them, and into
    // sheets once the Layout Editor has loaded, so every copy is compared normalised by the
    // same functions. Before the editor loads no sheet has been filled: sheets compare as
    // stored.
    // ------------------------------------------------------------
    function Na__LiveApply__MergeOptions(prefer) {
        const normalise = {
            [Na__DrawData__FLOOR_PLANS_KEY] : Na__FpData__NormalisePlan,
            [Na__DrawData__ELEVATIONS_KEY]  : Na__ElevData__Normalise
        };
        const sheets = Na__LeLoad__SheetNormaliser();
        if (typeof sheets === 'function') normalise[Na__DrawData__SHEETS_KEY] = sheets;
        return { prefer : prefer, normalise : normalise, labelOf : Na__LiveApply__LabelOf };
    }
    function Na__LiveApply__SceneMergeOptions(prefer) {                         // <-- Scenes and groups are compared as stored
        return { prefer : prefer, labelOf : Na__LiveApply__LabelOf };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Drawings Block as This Window Would Hold It (a copy, its arrays and flags filled)
    // ------------------------------------------------------------
    // A record that never had the block is compared as the empty block this window builds,
    // so Layout Mode switched on by someone else is a change of theirs, never a clash with
    // this window's default.
    // ------------------------------------------------------------
    function Na__LiveApply__AsHeld(block) {
        const copy = (block && typeof block === 'object' && !Array.isArray(block)) ? Na__LiveApply__Clone(block) : {};
        return Na__DrawData__Normalise(copy);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Window in the Middle of Something a Reload Would Spoil
    // ------------------------------------------------------------
    function Na__LiveApply__Busy() {
        if (Na__LiveApply__State.PointerDown) return 'a drag';
        if (Na__DrawData__IsSaving()) return 'a save';
        if (Na__DrawDraft__GetActive()) return 'a drawing open in the Dev menu';
        const active = (typeof document !== 'undefined') ? document.activeElement : null;
        if (active && active !== document.body && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))) {
            const type = String(active.type || '').toLowerCase();
            if (active.tagName !== 'INPUT' || [ 'checkbox', 'radio', 'button', 'range', 'color', 'submit' ].indexOf(type) === -1) return 'typing';
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keys in Words
    // ------------------------------------------------------------
    function Na__LiveApply__KeyWords(keys) {
        const words = [];
        keys.forEach((key) => {
            const hit  = Na__LiveApply__KEY_WORDS.find(([ prefix ]) => String(key).indexOf(prefix) === 0);
            const word = hit ? hit[1] : Na__LiveApply__OTHER_WORDS;
            if (words.indexOf(word) === -1) words.push(word);
        });
        return words.join(', ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Few Labels as Words: "D01, D02 and 3 more"
    // ------------------------------------------------------------
    function Na__LiveApply__Few(labels, fallback) {
        if (!labels.length) return fallback;
        return labels.slice(0, 3).join(', ') + (labels.length > 3 ? ' and ' + (labels.length - 3) + ' more' : '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fill One Object From Another in Place (its own arrays kept)
    // ------------------------------------------------------------
    // The scenes config is held by reference across the app (the carousel, the scene
    // manager, the drawing panels), so it is refilled, never replaced.
    // ------------------------------------------------------------
    function Na__LiveApply__Refill(target, source) {
        Object.keys(target).forEach((name) => { if (!Object.prototype.hasOwnProperty.call(source, name)) delete target[name]; });
        Object.keys(source).forEach((name) => {
            if (Array.isArray(target[name]) && Array.isArray(source[name])) {
                target[name].length = 0;
                source[name].forEach((item) => target[name].push(item));
            } else {
                target[name] = source[name];
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Change Waits for the Window to Be Free
    // ------------------------------------------------------------
    function Na__LiveApply__Wait(actor, busy) {
        if (!Na__LiveApply__State.Waiting) console.log('[ValeVision3D] Live: ' + Na__LiveApply__Who(actor) + ' changed this project; it comes in when ' + busy + ' ends.');
        Na__LiveApply__State.Waiting = true;
        Na__LiveChip__Touch(actor, 'changes waiting for you');
        window.clearTimeout(Na__LiveApply__State.WaitTimer);
        Na__LiveApply__State.WaitTimer = window.setTimeout(() => Na__LiveApply__Schedule(null), Na__LiveApply__WAIT_MS);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Drawings
// -----------------------------------------------------------------------------

    // FUNCTION | Take the Server's Drawings Into This Window
    // ------------------------------------------------------------
    // Answers { state, labels }: 'same', 'adopted' (loaded) or 'kept' (only clashes: nothing
    // to show), and the short labels of what changed.
    // ------------------------------------------------------------
    function Na__LiveApply__Drawings(theirsRaw, actor) {
        const none = { state : 'same', labels : [] };
        if (!Na__DrawData__IsLoaded() || !theirsRaw || typeof theirsRaw !== 'object') return none;
        const seenCanon = Na__LocalMirror__GetSeen(Na__DrawData__BLOCK_KEY);
        if (seenCanon === undefined || Na__LocalMirror__Canon(theirsRaw) === seenCanon) return none;   // <-- Never judged, or in step with the server's drawings

        const theirs = Na__LiveApply__AsHeld(theirsRaw);
        const base   = Na__LiveApply__AsHeld(seenCanon !== Na__LiveApply__ABSENT ? JSON.parse(seenCanon) : null);
        const mine   = Na__LiveApply__Clone(Na__DrawData__GetBlock());
        const dirty  = Na__LeLoad__IsDirty();
        const merge  = Na__LiveMerge__MergeBlock(base, mine, theirs, Na__LiveApply__MergeOptions('mine'));
        const sheets = merge.adopted[Na__DrawData__SHEETS_KEY] || [];
        const lists  = Object.keys(merge.adopted);
        const show   = Na__LocalMirror__Canon(merge.value) !== Na__LocalMirror__Canon(mine);
        if (show) {
            Na__DrawData__Load(Na__LiveApply__Clone(merge.value), Na__DrawData__GetProjectCode(), undefined, {
                remote    : true,
                actor     : actor || null,
                adopted   : sheets,
                keepDirty : dirty
            });
        }
        Na__LocalMirror__AdoptKey(Na__DrawData__BLOCK_KEY, merge.seen);         // <-- What this window now takes the server's drawings to be

        const names = [];
        const short = [];
        lists.forEach((listKey) => (merge.adopted[listKey] || []).forEach((id) => {
            const record = (theirs[listKey] || []).find((item) => item && String(item[Na__LiveMerge__ID_FIELDS[listKey]]) === id);
            names.push(Na__LiveApply__LabelOf(listKey, record) || id);
            short.push(Na__LiveApply__ShortOf(listKey, record) || id);
        }));
        merge.clashes.forEach((clash) => { if (clash.list) short.push(Na__LiveApply__ShortOf(clash.list, clash.theirs || clash.mine) || clash.id); });   // <-- A sheet kept as this window has it still names what was changed
        Na__LiveApply__Note({ what : 'drawings', actor, adopted : merge.adopted, clashes : merge.clashes.map((clash) => clash.label), kept : dirty, shown : show });
        console.log('[ValeVision3D] Live: took in ' + Na__LiveApply__Who(actor) + '\'s drawings' + (names.length ? ' (' + names.join(', ') + ')' : '') + (dirty ? '; this window\'s unsaved sheet edits are kept.' : '.'));

        if (merge.clashes.length) {
            const labels = merge.clashes.map((clash) => Na__LiveApply__ShortOf(clash.list, clash.theirs || clash.mine) || clash.label || clash.id);
            Na__LiveChip__Notice({
                id     : 'drawings-clash',
                tone   : 'warn',
                text   : Na__LiveApply__WhoSays(actor) + ' changed ' + labels.join(', ') + ', which you have unsaved edits on.',
                detail : 'Your edits stay on screen for now. When you save, the live version is kept and yours is set aside, with Put mine back to bring it back.'
            });
        }
        return { state : show ? 'adopted' : 'kept', labels : short };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Scenes (ValeVision's own)
// -----------------------------------------------------------------------------

    // FUNCTION | Take the Server's Scenes Into This Window (the carousel is told by the read)
    // ------------------------------------------------------------
    // Merged scene by scene and group by group, prefer 'mine': a scene this window changed
    // and has not saved is kept, and the save that follows lets the live copy win. Answers
    // { state, labels } as the drawings do.
    // ------------------------------------------------------------
    function Na__LiveApply__Scenes(theirs, actor) {
        const none = { state : 'same', labels : [] };
        const key  = Na__DrawData__PRESENTATION_KEY;
        const seen = Na__LocalMirror__GetSeen(key);
        if (seen === undefined || !theirs || typeof theirs !== 'object' || Na__LocalMirror__Canon(theirs) === seen) return none;

        const live  = Na__PresentationMode__ProjectJson__GetActiveConfig();
        const base  = (seen !== Na__LiveApply__ABSENT) ? JSON.parse(seen) : {};
        const mine  = live ? Na__LiveApply__Clone(live) : {};
        const merge = Na__LiveMerge__MergeBlock(base, mine, theirs, Na__LiveApply__SceneMergeOptions('mine'));
        const show  = Na__LocalMirror__Canon(merge.value) !== Na__LocalMirror__Canon(mine);
        if (show) {
            const next = Na__LiveApply__Clone(merge.value);
            if (live) Na__LiveApply__Refill(live, next);
            else Na__PresentationMode__ProjectJson__SetActiveConfig(next, Na__PresentationMode__ProjectJson__GetActiveProjectCode() || Na__DrawData__GetProjectCode());
        }
        Na__LocalMirror__AdoptKey(key, merge.seen);

        const short = [];
        Object.keys(merge.adopted).forEach((listKey) => (merge.adopted[listKey] || []).forEach((id) => {
            const record = (theirs[listKey] || []).find((item) => item && String(item[Na__LiveMerge__ID_FIELDS[listKey]]) === id);
            if (listKey === Na__LiveApply__SCENES_LIST) short.push(Na__LiveApply__LabelOf(listKey, record) || id);
        }));
        Na__LiveApply__Note({ what : 'scenes', actor, adopted : merge.adopted, clashes : merge.clashes.map((clash) => clash.label || clash.id), shown : show });
        console.log('[ValeVision3D] Live: took in ' + Na__LiveApply__Who(actor) + '\'s scenes' + (short.length ? ' (' + short.join(', ') + ')' : '') + '.');

        if (merge.clashes.length) {
            const labels = merge.clashes.map((clash) => clash.label || clash.id);
            Na__LiveChip__Notice({
                id     : 'scenes-clash',
                tone   : 'warn',
                text   : Na__LiveApply__WhoSays(actor) + ' changed ' + labels.join(', ') + ' in the scenes, which you have unsaved changes to.',
                detail : 'Yours stay on screen for now. When you save, the live version is kept and yours is set aside, with Put mine back to bring it back.'
            });
        }
        return { state : show ? 'adopted' : 'kept', labels : short };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Sections (ValeVision's own)
// -----------------------------------------------------------------------------

    // FUNCTION | Take the Server's Section Cuts Into This Window
    // ------------------------------------------------------------
    // The block is a map of cuts by scene name. It is taken whole when this window has not
    // changed its own; a window that has keeps its own on screen and is told once.
    // ------------------------------------------------------------
    function Na__LiveApply__Sections(theirs, actor) {
        const key  = Na__DrawData__CROSSSECTION_KEY;
        const seen = Na__LocalMirror__GetSeen(key);
        if (seen === undefined || !theirs || typeof theirs !== 'object') return 'same';
        const theirsCanon = Na__LocalMirror__Canon(theirs);
        if (theirsCanon === seen) { Na__LiveApply__State.Announced.delete(key); return 'same'; }

        const held      = Na__SectSceneData__GetProjectBlock();
        const heldCanon = held ? Na__LocalMirror__Canon(held) : null;
        if (heldCanon && heldCanon !== seen && heldCanon !== theirsCanon) {      // <-- This window changed its sections and has not saved them
            if (Na__LiveApply__State.Announced.get(key) !== theirsCanon) {
                Na__LiveApply__State.Announced.set(key, theirsCanon);
                Na__LiveChip__Notice({
                    id     : 'sections-clash',
                    tone   : 'warn',
                    text   : Na__LiveApply__WhoSays(actor) + ' changed the section cuts, which you have unsaved changes to.',
                    detail : 'Yours stay on screen for now. When you save, the live version is kept and yours are set aside, with Put mine back to bring them back.'
                });
                Na__LiveApply__Note({ what : 'sections', actor, kept : true });
            }
            return 'kept';
        }
        if (heldCanon !== theirsCanon) {
            window.dispatchEvent(new CustomEvent(Na__LiveApply__SECTION_EVENT, { detail : { sceneData : Na__LiveApply__Clone(theirs) } }));
        }
        Na__LocalMirror__AdoptKey(key, theirs);
        Na__LiveApply__State.Announced.delete(key);
        Na__LiveChip__Remove('sections-clash');
        Na__LiveApply__Note({ what : 'sections', actor, adopted : true });
        console.log('[ValeVision3D] Live: took in ' + Na__LiveApply__Who(actor) + '\'s section cuts.');
        return 'adopted';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Everything Else: Named With Reload
// -----------------------------------------------------------------------------

    // FUNCTION | Name the Keys Someone Changed That This Window Has Not Taken In
    // ------------------------------------------------------------
    // keys: from an event (any key that is not taken in live), or the drawing register when
    // the read finds it changed. A key is named again each time it is changed again.
    // ------------------------------------------------------------
    function Na__LiveApply__OtherKeys(keys, actor) {
        const changed = (keys || []).filter((key) => typeof key === 'string' && key && Na__LiveApply__LIVE_KEYS.indexOf(key) === -1);
        if (!changed.length) return [];
        changed.forEach((key) => { if (!Na__LiveApply__State.Announced.has(key)) Na__LiveApply__State.Announced.set(key, true); });
        const all = [ ...Na__LiveApply__State.Announced.keys() ].filter((key) => Na__LiveApply__LIVE_KEYS.indexOf(key) === -1);
        Na__LiveChip__Touch(actor, 'changed ' + Na__LiveApply__KeyWords(changed));
        Na__LiveChip__Notice({
            id      : 'other-keys',
            text    : Na__LiveApply__WhoSays(actor) + ' changed ' + Na__LiveApply__KeyWords(all) + ' on this project.',
            detail  : 'Reload to see it here. Until then this window still holds its older copy.',
            actions : [ { label : 'Reload', primary : true, run : () => { window.location.reload(); return true; } } ]
        });
        Na__LiveApply__Note({ what : 'other keys', actor, keys : changed });
        return changed;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Has the Drawing Register Changed on the Server Since It Was Last Named
    // ------------------------------------------------------------
    function Na__LiveApply__RegisterChanged(theirs) {
        const key  = Na__LiveApply__REGISTER_KEY;
        const seen = Na__LocalMirror__GetSeen(key);
        if (seen === undefined) return false;
        const canon = Na__LocalMirror__Canon(theirs);
        if (canon === seen) { Na__LiveApply__State.Announced.delete(key); return false; }
        if (Na__LiveApply__State.Announced.get(key) === canon) return false;     // <-- Named once per copy
        Na__LiveApply__State.Announced.set(key, canon);
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Drawing Notes
// -----------------------------------------------------------------------------

    // FUNCTION | Take the Server's Copy of the Drawing Notes In
    // ------------------------------------------------------------
    async function Na__LiveApply__Notes(actor) {
        if (Na__LiveApply__Busy() === 'typing') {                               // <-- A note being typed: try again shortly
            window.setTimeout(() => { void Na__LiveApply__Notes(actor); }, Na__LiveApply__WAIT_MS);
            return 'waiting';
        }
        const result = await Na__LeLoad__AdoptLiveNotes({ actor });
        if (!result || !result.adopted) return result && result.unchanged ? 'same' : 'skipped';
        Na__LiveChip__Touch(actor, 'changed the drawing notes');
        Na__LiveApply__Note({ what : 'notes', actor, setAside : !!result.setAside });
        if (result.setAside) {
            const mine = result.setAside;
            Na__LiveChip__Notice({
                id      : 'notes-set-aside',
                tone    : 'warn',
                text    : 'Kept ' + Na__LiveApply__Who(actor) + '\'s drawing notes. Your unsynced notes are set aside.',
                detail  : 'Put mine back makes yours the notes again and syncs them over the live copy.',
                actions : [ { label : 'Put mine back', primary : true, run : async () => {
                    if (!Na__LeLoad__PutBackLiveNotes(mine)) return false;
                    await Na__LeLoad__SyncNotes({ showToast : Na__LiveApply__State.ShowToast });
                    return true;
                } } ]
            });
        }
        return 'adopted';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Put Mine Back (a save that kept the live copy)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Put One Set-Aside Record or Value Back Into the Block That Holds It
    // ------------------------------------------------------------
    function Na__LiveApply__PutInto(holder, entry) {
        if (entry.kind === 'value') {
            if (entry.mine === undefined) delete holder[entry.id];
            else holder[entry.id] = Na__LiveApply__Clone(entry.mine);
            return true;
        }
        const field = Na__LiveMerge__ID_FIELDS[entry.list];
        if (!field) return false;
        if (!Array.isArray(holder[entry.list])) holder[entry.list] = [];
        const list  = holder[entry.list];
        const index = list.findIndex((record) => record && String(record[field]) === String(entry.id));
        if (entry.mine === undefined) { if (index >= 0) list.splice(index, 1); }
        else if (index >= 0) list[index] = Na__LiveApply__Clone(entry.mine);
        else list.push(Na__LiveApply__Clone(entry.mine));
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Put This Window's Set-Aside Copy Back, Over the Live One
    // ------------------------------------------------------------
    // entry: from the record client's set-aside event: { key, kind, list, id, label, mine }.
    // A drawings or scenes record or value goes back into its block, is saved (a checked
    // save that finds only this window changed it) and is shown. A whole key is written
    // over the server's as it was.
    // ------------------------------------------------------------
    async function Na__LiveApply__PutBack(entry) {
        const toast    = Na__LiveApply__State.ShowToast || (() => {});
        const part     = entry.kind === 'record' || entry.kind === 'value';
        const inBlock  = part && entry.key === Na__DrawData__BLOCK_KEY;
        const inScenes = part && entry.key === Na__DrawData__PRESENTATION_KEY;
        if (inBlock || inScenes) {
            const holder = inBlock ? Na__DrawData__GetBlock() : Na__PresentationMode__ProjectJson__GetActiveConfig();
            if (!holder || !Na__LiveApply__PutInto(holder, entry)) return false;
            const saved = await Na__DrawData__Save(toast);
            if (!saved) return false;
            if (inBlock) {
                Na__DrawData__Load(Na__LiveApply__Clone(Na__DrawData__GetBlock()), Na__DrawData__GetProjectCode(), undefined, {
                    remote  : true,
                    adopted : entry.list === Na__DrawData__SHEETS_KEY ? [ String(entry.id) ] : []
                });
            } else {
                Na__PresentationMode__ProjectJson__BroadcastScenesChanged();
            }
            toast((entry.label || entry.id) + ': your copy is back and saved.', false);
            return true;
        }
        const result = await Na__LocalMirror__CheckedMergeKeys({ [entry.key] : entry.mine }, { overwrite : true });
        if (!result.ok) { toast('Put mine back failed: ' + (result.error || 'the server did not take it'), true); return false; }
        toast(Na__LiveApply__KeyWords([ entry.key ]) + ': your copy is back on the server.', false);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Save Kept the Live Copy: Say So, With Put Mine Back
    // ------------------------------------------------------------
    function Na__LiveApply__OnSetAside(entries, liveActor) {
        const actor = liveActor || Na__LiveApply__State.Actor || null;           // <-- The record client's event names no one: the latest change heard is whose it was
        (entries || []).forEach((entry, index) => {
            const label = entry.label || entry.id || entry.key;
            const id    = 'set-aside-' + (entry.key || '') + '-' + (entry.list || '') + '-' + (entry.id || index);
            const whole = !((entry.key === Na__DrawData__BLOCK_KEY || entry.key === Na__DrawData__PRESENTATION_KEY) && (entry.kind === 'record' || entry.kind === 'value'));
            const short = entry.list ? (Na__LiveApply__ShortOf(entry.list, entry.mine) || label)              // <-- "D02": the set-aside copy's own title goes in the detail
                                     : (entry.kind === 'value' ? label : Na__LiveApply__KeyWords([ entry.key ]));
            const yours = (entry.list && label !== short) ? 'Yours: ' + label + '. ' : '';
            Na__LiveChip__Notice({
                id      : id,
                tone    : 'warn',
                text    : Na__LiveApply__WhoSays(actor) + ' changed ' + short + ' while you had it open. The live version stays; yours is set aside.',
                detail  : whole ? 'This window still shows yours; Reload shows the live version, Put mine back writes yours over it.' : yours + 'Put mine back puts yours back and saves it over the live version.',
                actions : [ { label : 'Put mine back', primary : true, run : () => Na__LiveApply__PutBack(entry) } ]
                    .concat(whole ? [ { label : 'Reload', run : () => { window.location.reload(); return true; } } ] : [])
            });
        });
        Na__LiveApply__Note({ what : 'set aside', actor, entries : (entries || []).map((entry) => entry.label || entry.id) });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Read
// -----------------------------------------------------------------------------

    // FUNCTION | Read the Server a Moment After the Last Event
    // ------------------------------------------------------------
    function Na__LiveApply__Schedule(actor) {
        if (actor) Na__LiveApply__State.Actor = actor;
        window.clearTimeout(Na__LiveApply__State.Timer);
        Na__LiveApply__State.Timer = window.setTimeout(() => { void Na__LiveApply__Run(); }, Na__LiveApply__DEBOUNCE_MS);
    }
    async function Na__LiveApply__Run() {
        const state = Na__LiveApply__State;
        if (state.Running) { state.Again = true; return; }
        state.Running = true;
        try {
            const read = await Na__LocalMirror__ReadDrawingKeys();
            if (!read.ok) {
                if (!read.unsupported) console.warn('[ValeVision3D] Live: the drawings could not be read (' + (read.error || 'no answer') + '); the next change tries again.');
                return;
            }
            if (read.keysDigest === state.LastDigest && !state.Waiting) return;  // <-- Nothing new since the last read
            const keys  = read.keys || {};
            const actor = state.Actor || null;
            const moved = Na__LiveApply__LIVE_KEYS.filter((key) => {
                const seen = Na__LocalMirror__GetSeen(key);
                return seen !== undefined && keys[key] !== undefined && Na__LocalMirror__Canon(keys[key]) !== seen;
            });
            if (moved.length) {
                const busy = Na__LiveApply__Busy();
                if (busy) { Na__LiveApply__Wait(actor, busy); return; }
            }
            window.clearTimeout(state.WaitTimer);
            state.Waiting = false;

            const scenes   = Na__LiveApply__Scenes(keys[Na__DrawData__PRESENTATION_KEY], actor);      // <-- First: a new drawing's scene is there before its record is drawn
            const sections = Na__LiveApply__Sections(keys[Na__DrawData__CROSSSECTION_KEY], actor);
            const drawn    = Na__LiveApply__Drawings(keys[Na__DrawData__BLOCK_KEY], actor);
            if (scenes.state === 'adopted') Na__PresentationMode__ProjectJson__BroadcastScenesChanged();   // <-- Last: the carousel finds the drawings its scenes belong to
            if (Na__LiveApply__RegisterChanged(keys[Na__LiveApply__REGISTER_KEY])) Na__LiveApply__OtherKeys([ Na__LiveApply__REGISTER_KEY ], actor);
            state.LastDigest = read.keysDigest || null;

            const took = [];
            if (drawn.state !== 'same')  took.push(Na__LiveApply__Few(drawn.labels, 'the drawings'));
            if (scenes.state !== 'same' && !drawn.labels.length) took.push(Na__LiveApply__Few(scenes.labels, 'the scenes'));
            if (sections !== 'same')     took.push('the section cuts');
            if (took.length) {
                Na__LiveChip__Touch(actor, 'changed ' + took.join(', '));
                const shown = drawn.state === 'adopted' || scenes.state === 'adopted' || sections === 'adopted';
                if (shown && !Na__LiveApply__IsAgent(actor) && typeof state.ShowToast === 'function') {
                    state.ShowToast(Na__LiveApply__WhoSays(actor) + ' changed ' + took.join(', ') + '. It is on screen now.', false);   // <-- A person has no chip
                }
                window.dispatchEvent(new CustomEvent(Na__LiveApply__APPLIED_EVENT, {
                    detail : { actor : actor, drawings : drawn.state, scenes : scenes.state, sections : sections }
                }));
            }
        } catch (error) {
            console.warn('[ValeVision3D] Live: a change could not be taken in.', error);
        } finally {
            state.Running = false;
            if (state.Again) { state.Again = false; Na__LiveApply__Schedule(null); }
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Listen for the Moments a Waiting Change Can Come In (once)
    // ------------------------------------------------------------
    let Na__LiveApply__Ready = false;
    function Na__LiveApply__Initialize(options) {
        Na__LiveApply__State.ShowToast = (options && typeof options.showToast === 'function') ? options.showToast : null;
        if (Na__LiveApply__Ready) return true;
        Na__LiveApply__Ready = true;
        const retry = () => { if (Na__LiveApply__State.Waiting) Na__LiveApply__Schedule(null); };
        window.addEventListener('pointerdown', () => { Na__LiveApply__State.PointerDown = true; }, true);
        window.addEventListener('pointerup', () => { Na__LiveApply__State.PointerDown = false; retry(); }, true);
        window.addEventListener('pointercancel', () => { Na__LiveApply__State.PointerDown = false; retry(); }, true);
        window.addEventListener('blur', () => { Na__LiveApply__State.PointerDown = false; });
        window.addEventListener('focusout', () => window.setTimeout(retry, 0), true);
        window.addEventListener(Na__DrawDraft__CHANGED_EVENT, retry);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Project Load: Nothing Named, Nothing Waiting
    // ------------------------------------------------------------
    function Na__LiveApply__Reset() {
        const state = Na__LiveApply__State;
        window.clearTimeout(state.Timer);
        window.clearTimeout(state.WaitTimer);
        Object.assign(state, { Actor : null, LastDigest : null, Waiting : false, Again : false });
        state.Names.clear();
        state.Announced.clear();
    }
    // ------------------------------------------------------------


    // FUNCTION | An Event From the Feed
    // ------------------------------------------------------------
    function Na__LiveApply__OnEvent(type, envelope) {
        const actor = envelope[Na__LiveApply__E + 'Actor'] || null;
        const name  = envelope[Na__LiveApply__E + 'Name'];
        if (actor && typeof name === 'string' && name) Na__LiveApply__State.Names.set(actor, name);
        if (type === 'Presence') {                                              // <-- Its note says what it is doing ("Setting up the A2 sheet")
            const note  = String(envelope[Na__LiveApply__E + 'Note'] || '').trim();
            const heard = Date.parse(envelope[Na__LiveApply__E + 'Iso'] || '');   // <-- A tab that has just opened hears who was at work, and when
            Na__LiveChip__Touch(actor, note || 'working', note, Number.isFinite(heard) ? heard : undefined);
            return;
        }
        if (type === 'ProjectChanged') {
            const keys = Array.isArray(envelope[Na__LiveApply__E + 'Keys']) ? envelope[Na__LiveApply__E + 'Keys'] : [];
            Na__LiveChip__Touch(actor, keys.length ? 'saved ' + Na__LiveApply__KeyWords(keys) : 'saved');
            Na__LiveApply__OtherKeys(keys.filter((key) => key !== Na__LiveApply__REGISTER_KEY), actor);   // <-- The register is judged by the read, against what this window saw
            Na__LiveApply__Schedule(actor);
            return;
        }
        if (type === 'FileChanged') {
            if (envelope[Na__LiveApply__E + 'File'] === Na__LiveApply__NOTES_FILE) void Na__LiveApply__Notes(actor);
            return;
        }
        if (type === 'Resync' || type === 'Hello') {                            // <-- Whatever was missed is read from the server
            Na__LiveApply__Schedule(null);
            if (type === 'Resync') void Na__LiveApply__Notes(null);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | This Window Saved: the Save Met Any Clash
    // ------------------------------------------------------------
    function Na__LiveApply__OwnSave() {
        Na__LiveApply__State.LastDigest = null;                                 // <-- The server's keys are this save's now: the next read judges afresh
        Na__LiveChip__Remove('drawings-clash');                                 // <-- The set-aside notice says the rest
        Na__LiveChip__Remove('scenes-clash');
        Na__LiveChip__Remove('sections-clash');
    }
    // ------------------------------------------------------------


    // FUNCTION | What This Unit Has Done and Holds (for checks and the MCP)
    // ------------------------------------------------------------
    function Na__LiveApply__GetState() {
        return {
            waiting    : Na__LiveApply__State.Waiting,
            busy       : Na__LiveApply__Busy(),
            actor      : Na__LiveApply__State.Actor,
            lastDigest : Na__LiveApply__State.LastDigest,
            named      : [ ...Na__LiveApply__State.Announced.keys() ],
            log        : Na__LiveApply__State.Log.slice()
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Taking a Live Change In
    // ------------------------------------------------------------
    export {
        Na__LiveApply__APPLIED_EVENT,
        Na__LiveApply__Initialize,
        Na__LiveApply__Reset,
        Na__LiveApply__OnEvent,
        Na__LiveApply__OnSetAside,
        Na__LiveApply__OwnSave,
        Na__LiveApply__Schedule,
        Na__LiveApply__PutBack,
        Na__LiveApply__MergeOptions,
        Na__LiveApply__SceneMergeOptions,
        Na__LiveApply__AsHeld,
        Na__LiveApply__Refill,
        Na__LiveApply__Clone,
        Na__LiveApply__Who,
        Na__LiveApply__GetState
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
