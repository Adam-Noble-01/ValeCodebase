// =============================================================================
// VALEVISION3D - LAYOUT EDITOR - VIEWPORT CACHE - BAKE
// =============================================================================
//
// FILE       : Na__LayoutEditor__ViewportCache__Bake__.js
// NAMESPACE  : Na__LeVpCacheBake
// MODULE     : Layout Editor - Viewport Cache - Bake
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Store on the server what a sheet's plan and elevation viewports show when an
//              admin saves (step 1), and decide when a fresh render may be stored straight
//              away (step 2)
// CREATED    : 26-Nov-2026
//
// DESCRIPTION:
// - Adam, 26-Nov-2026: "when a user saves sheet, it saves the files like now but some kind of
//   cache", then "do step 1 first".
// - STEP 1, SAVING A SHEET STORES ITS VIEWPORTS. The sheet model announces 'saved' after every
//   save, the auto save's too; a moment later every 2D viewport this page has drawn is walked,
//   and each layer that is up to date (its rendered key is the key it wants) and was rendered on
//   this machine is sent: the base picture, the depth fog, the plants, and the drawing's projected
//   linework. Almost free, because the admin's screen has already drawn them all; nothing is
//   rendered for the bake. A file the server already has is not sent again.
// - A RENDER STILL UNDER WAY AT THE SAVE is caught by looking again a few seconds later, up to
//   BAKE_RETRIES times, while any viewport still wants a picture it has not got.
// - 3D VIEWPORTS ARE NOT HERE: their snapshot already uploads as an admin renders it
//   (Na__LayoutEditor__Viewport3d__, LayoutEditor/Snapshots/).
// - STEP 2, THE FILL GATE. Na__LeVpCacheBake__CanFill says whether a render may be stored the
//   moment it lands (the cache module asks it when its config's FillOnRender is on): when this
//   person may store (a drawings author, or an Employee: the server's CACHE_WRITE_LEVEL) and the sheets
//   have no unsaved changes, so the picture is the one every viewer will ask for. An admin in the
//   middle of an edit stores at the save instead, so a drag through ten windows sends nothing.
// - ADMINS ONLY FOR THE BAKE: the server refuses a store from anyone below CACHE_WRITE_LEVEL, and
//   only a drawings author (a manager or an app admin) saves a sheet.
//
// INTEGRATION:
// - Installed by Na__LayoutEditor__Viewport2d__.js as it loads (Na__LeVpCacheBake__Install).
// - Reads the frames' state (Na__LeVp2d__States) and each layer's cacheName, which the frames set
//   from what Na__LeVpCache__RenderPicture hands back.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 26-Nov-2026 - Version 0.0.2 (ValeVision3D v2.99.11)
// - Asks Na__DevGate__IsDrawingsAuthoringEnabled, not the AppAdmin gate: managers use every Layout
//   Editor tool (Adam, 26-Nov-2026).
//
// 26-Nov-2026 - Version 0.0.1
// - Store on save (step 1), with a look again for renders still under way; the step 2 fill gate.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Who May Store, the Sheets, the Frames, the Projection
    // ------------------------------------------------------------
    import { Na__DevGate__IsDrawingsAuthoringEnabled, Na__DevGate__IsStaff } from '../../03__AppUtils/Na__AppUtils__DevGate__.js';
    import { Na__LeModel__CHANGED_EVENT, Na__LeModel__IsDirty } from '../07__Core__SheetData/Na__LayoutEditor__SheetModel__.js';
    import { Na__LeVp2d__States } from '../20__System__Viewports/Na__LayoutEditor__Viewport2d__Frame__.js';
    import { Na__LeVp2d__Describe } from '../20__System__Viewports/Na__LayoutEditor__Viewport2d__Window__.js';
    import { Na__LeSnap__GetPipelineFingerprint } from '../25__System__RenderStyles/Na__LayoutEditor__SnapshotRenderer__.js';
    import { Na__PlView__CacheKey, Na__PlView__Fingerprint } from '../../50__System__ProjectedLinework/Na__ProjectedLinework__ViewDefinition__.js';
    import { Na__PlPipe__GetCached } from '../../50__System__ProjectedLinework/Na__ProjectedLinework__Pipeline__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Cache
    // ------------------------------------------------------------
    import {
        Na__LeVpCache__IsOn,
        Na__LeVpCache__Listing,
        Na__LeVpCache__Held,
        Na__LeVpCache__StoreHeld,
        Na__LeVpCache__StoreLinework,
        Na__LeVpCache__SetFillGate,
        Na__LeVpCache__GetStats
    } from './Na__LayoutEditor__ViewportCache__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Timing and the Three Picture Layers of a Frame
    // ------------------------------------------------------------
    const Na__LeVpCacheBake__SETTLE_MS     = 400;                               // <-- After 'saved': the save's own refreshes land first
    const Na__LeVpCacheBake__RETRY_MS      = 3000;
    const Na__LeVpCacheBake__RETRIES       = 20;                                // <-- A minute of looking again for renders still under way
    const Na__LeVpCacheBake__LAYERS        = Object.freeze([
        Object.freeze({ rendered : 'renderedKey',       wanted : 'wantedKey',       name : 'underlayCacheName' }),
        Object.freeze({ rendered : 'fogRenderedKey',    wanted : 'fogWantedKey',    name : 'fogCacheName' }),
        Object.freeze({ rendered : 'plantsRenderedKey', wanted : 'plantsWantedKey', name : 'plantsCacheName' })
    ]);
    const Na__LeVpCacheBake__LOG           = '[ValeVision3D LayoutEditor] Viewport cache:';
    // ------------------------------------------------------------

    // MODULE VARIABLES | One Run at a Time
    // ------------------------------------------------------------
    let Na__LeVpCacheBake__Installed = false;
    let Na__LeVpCacheBake__Timer     = null;
    let Na__LeVpCacheBake__Running   = null;
    let Na__LeVpCacheBake__Tries     = 0;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Bake
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is Any Viewport Still Waiting for a Picture It Wants?
    // ------------------------------------------------------------
    function Na__LeVpCacheBake__AnyWaiting() {
        for (const state of Na__LeVp2d__States.values()) {
            if (!state || !state.lastArgs || state.parked) continue;
            for (const layer of Na__LeVpCacheBake__LAYERS) {
                if (state[layer.wanted] && state[layer.wanted] !== state[layer.rendered]) return true;
            }
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Frame's Drawing: Its Definition, Model Fingerprint and Cache Key
    // ------------------------------------------------------------
    function Na__LeVpCacheBake__DrawingOf(viewport) {
        if (!viewport || !viewport.Viewport__Styles || viewport.Viewport__Styles.projectedLinework === false) return null;
        const described  = Na__LeVp2d__Describe(viewport);
        const definition = described ? described.definition : null;
        if (!definition) return null;
        const phaseId = described.modelSource ? described.modelSource.renderId : null;
        const modelFp = Na__LeSnap__GetPipelineFingerprint(phaseId);
        if (!modelFp) return null;
        return { definition : definition, phaseId : phaseId, modelFp : modelFp, cacheKey : Na__PlView__CacheKey(definition, modelFp) };
    }
    // ------------------------------------------------------------


    // FUNCTION | Store Every Up-to-Date Layer This Page Rendered (resolves what was sent)
    // ------------------------------------------------------------
    // reason: 'save' from the sheet model's event, or a caller's own word (the MCP server).
    // ------------------------------------------------------------
    function Na__LeVpCacheBake__Run(reason) {
        if (Na__LeVpCacheBake__Running) return Na__LeVpCacheBake__Running;
        Na__LeVpCacheBake__Running = (async () => {
            const before = Na__LeVpCache__GetStats();
            const report = { reason : reason || 'save', pictures : 0, linework : 0, failures : 0, waiting : false };
            try {
                if (!Na__DevGate__IsDrawingsAuthoringEnabled() || !(await Na__LeVpCache__IsOn())) return report;
                await Na__LeVpCache__Listing();
                const done = new Set();
                for (const state of Na__LeVp2d__States.values()) {
                    if (!state || !state.lastArgs) continue;
                    // PICTURES | each layer whose picture is the one it wants, held from a render here
                    for (const layer of Na__LeVpCacheBake__LAYERS) {
                        const name = state[layer.name];
                        if (!name || done.has(name) || !state[layer.rendered] || state[layer.rendered] !== state[layer.wanted]) continue;
                        done.add(name);
                        if (Na__LeVpCache__Held.has(name)) await Na__LeVpCache__StoreHeld(name);
                    }
                    // LINEWORK | the drawing's projection, once per drawing, when this page holds it
                    const drawing = Na__LeVpCacheBake__DrawingOf(state.lastArgs.viewport);
                    if (drawing && !done.has(drawing.cacheKey)) {
                        done.add(drawing.cacheKey);
                        const classes = Na__PlPipe__GetCached(drawing.definition, drawing.phaseId ? drawing.modelFp : undefined);
                        if (classes) await Na__LeVpCache__StoreLinework(drawing.definition, classes, Na__PlView__Fingerprint(drawing.definition, drawing.modelFp), drawing.cacheKey);
                    }
                }
                const after = Na__LeVpCache__GetStats();
                report.failures = after.storeFailures - before.storeFailures;
                const sent      = after.stored - before.stored;
                report.pictures = sent;                                          // <-- Pictures and linework together; the console says the bytes
                report.waiting  = Na__LeVpCacheBake__AnyWaiting();
                if (sent > 0 || report.failures > 0) {
                    console.info(Na__LeVpCacheBake__LOG, 'stored ' + sent + ' file(s), ' + Math.round((after.bytesUp - before.bytesUp) / 1024) + ' KB'
                                 + (report.failures ? ', ' + report.failures + ' refused (' + after.lastError + ')' : '') + ' (' + report.reason + ')');
                }
            } catch (error) {
                console.warn(Na__LeVpCacheBake__LOG, 'bake stopped:', error);
            } finally {
                Na__LeVpCacheBake__Running = null;
            }
            // RENDERS STILL UNDER WAY | look again shortly, a bounded number of times
            if (report.waiting && Na__LeVpCacheBake__Tries < Na__LeVpCacheBake__RETRIES) {
                Na__LeVpCacheBake__Tries++;
                Na__LeVpCacheBake__Schedule(Na__LeVpCacheBake__RETRY_MS, report.reason);
            } else {
                Na__LeVpCacheBake__Tries = 0;
            }
            return report;
        })();
        return Na__LeVpCacheBake__Running;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Book a Run
    // ------------------------------------------------------------
    function Na__LeVpCacheBake__Schedule(delayMs, reason) {
        if (Na__LeVpCacheBake__Timer) window.clearTimeout(Na__LeVpCacheBake__Timer);
        Na__LeVpCacheBake__Timer = window.setTimeout(() => {
            Na__LeVpCacheBake__Timer = null;
            void Na__LeVpCacheBake__Run(reason);
        }, delayMs);
    }
    // ------------------------------------------------------------


    // FUNCTION | May a Render Be Stored the Moment It Lands? (step 2's gate)
    // ------------------------------------------------------------
    function Na__LeVpCacheBake__CanFill() {
        if (Na__LeModel__IsDirty()) return false;                               // <-- Mid-edit: the save stores what the sheet ends up as
        return Na__DevGate__IsDrawingsAuthoringEnabled() || Na__DevGate__IsStaff();
    }
    // ------------------------------------------------------------


    // FUNCTION | Listen for Saves and Hand the Cache Its Fill Gate (once)
    // ------------------------------------------------------------
    function Na__LeVpCacheBake__Install() {
        if (Na__LeVpCacheBake__Installed) return true;
        Na__LeVpCacheBake__Installed = true;
        Na__LeVpCache__SetFillGate(Na__LeVpCacheBake__CanFill);
        window.addEventListener(Na__LeModel__CHANGED_EVENT, (event) => {
            const reason = event && event.detail ? event.detail.reason : null;
            if (reason !== 'saved' || !Na__DevGate__IsDrawingsAuthoringEnabled()) return;
            Na__LeVpCacheBake__Tries = 0;
            Na__LeVpCacheBake__Schedule(Na__LeVpCacheBake__SETTLE_MS, 'save');
        });
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Layout Editor Viewport Cache Bake API
    // ------------------------------------------------------------
    export {
        Na__LeVpCacheBake__Install,
        Na__LeVpCacheBake__Run,
        Na__LeVpCacheBake__CanFill
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
