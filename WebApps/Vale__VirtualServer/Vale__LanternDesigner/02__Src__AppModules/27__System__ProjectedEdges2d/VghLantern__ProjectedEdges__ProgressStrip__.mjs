/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | PROGRESS STRIP
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__ProgressStrip__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - ProgressStrip
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Say, in a slim strip along the top of each 2D drawing, what the
                projection is doing and how far through it is
   CREATED    : 04-Dec-2026

   ---------------------------------------------------------------------------

   WHAT IT IS

   The progressive renderer (plan section 4.4, Build 4) draws in stages: the
   drawing follows the slider, then the exact lines arrive, then the cut lines.
   This strip is how the person at the screen knows which of those is happening.
   Adam approved the look on 04-Dec-2026 ("Approve as recommended"): Look A,
   hairline and caption. A 2 px bar runs along the top edge of the drawing, and
   the words sit in a small white pill under its left end.

   It replaces nothing. The dormant full-screen overlay (ProgressOverlay) stays
   loaded and working, and the pause chip keeps its busy sweep: the strip is the
   detail behind that sweep.

   ---------------------------------------------------------------------------

   WHERE IT GOES, AND WHY THERE

   One strip per drawing, as the FIRST CHILD of:
   - the Lantern Editor's 2D canvas element (both panes), mounted by
     LanternEditor__ViewportHost__2d;
   - a sheet frame's body (Env2d slots only), mounted by DrawingEditor__ViewPlacement.

   Both hosts are safe for an extra HTML child. Env2d's CreateFresh removes only
   its own root, and SetEmptyState only its own message, so the strip survives a
   remount. Env2d ToSvgMarkup serialises Instance.Root alone, so the strip can
   never reach a PDF, Preview, Send or a bake: it is a sibling of the drawing's
   SVG, never inside it.

   ---------------------------------------------------------------------------

   HOW IT LISTENS

   One window listener serves every strip, on the ProjectedEdges working event.
   The listener only stores the detail and asks for one animation frame; the
   frame applies the latest detail to every strip. In stage 3 the event can come
   every frame, so a burst costs one set of DOM writes a frame, and a strip writes
   only what differs from what it last wrote.

   A strip whose host has no size (its mode hidden, the lower pane switched off)
   skips its writes. One shared ResizeObserver catches it up when it is shown:
   Build 1's rule, hidden surfaces skip and catch up when shown.

   The panes and the sheet frames are rebuilt often (every editor entry, every
   sheet redraw). A registry sweep drops every strip whose host has left the
   document, on every mount and every frame, so a strip nobody unmounted cannot
   keep listening. The listener, the observer and the timers go when the last
   strip goes.

   ---------------------------------------------------------------------------

   PUBLIC API (published on window, because both hosts are classic scripts)

       window.VghLantern__ProjectedEdges__ProgressStrip = {
           VghLantern__ProjectedEdges__ProgressStrip__Mount(hostElement, options) -> handle or null
               options.Scope           'Editor' or 'Sheet'
               options.ViewKey         the pane's or frame's view, stored for a later
                                       per-view mode (unused: overall place shown)
               options.ReadPauseState  Editor only: function returning
                                       { IsPaused, HasWaitingEdit }; the 2D host owns the pause
           VghLantern__ProjectedEdges__ProgressStrip__Unmount(handle)
           VghLantern__ProjectedEdges__ProgressStrip__Refresh()   re-read every strip's pause
           VghLantern__ProjectedEdges__ProgressStrip__Stats()     mounted, listening, timers, writes
       }

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.9 - Created: Look A, one listener for every strip,
                                  hidden hosts skip, registry sweep (Build 4).
                                  Fitted to the shipped working event: each
                                  render's fills only move forward (render
                                  memory), the cut-line search fills the first
                                  Stage3SearchShare of the bar and the clips the
                                  rest, and a wait between stage-3 views keeps
                                  the stage-3 look.

   ============================================================================= */

import {
    VghLantern__ProjectedEdges__ConfigAccess__Ready,
    VghLantern__ProjectedEdges__ConfigAccess__Section
} from './VghLantern__ProjectedEdges__ConfigAccess__.mjs';

// =============================================================================
// REGION | Projected Edges Progress Strip Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Class Names and Attributes
    // ------------------------------------------------------------
    const CSS_ROOT        =  'VghLantern__ProjectedEdges__Strip';
    const CSS_SPLIT       =  'VghLantern__ProjectedEdges__Strip--split';
    const CSS_FADING      =  'VghLantern__ProjectedEdges__Strip--fading';
    const CSS_BAR         =  'VghLantern__ProjectedEdges__Strip__Bar';
    const CSS_SEG         =  'VghLantern__ProjectedEdges__Strip__Seg';
    const CSS_FILL        =  'VghLantern__ProjectedEdges__Strip__Fill';
    const CSS_CAP         =  'VghLantern__ProjectedEdges__Strip__Cap';
    const CSS_TICK        =  'VghLantern__ProjectedEdges__Strip__Tick';
    const CSS_LEAD        =  'VghLantern__ProjectedEdges__Strip__Lead';
    const CSS_WORDS       =  'VghLantern__ProjectedEdges__Strip__Words';
    const ATTR_KIND       =  'data-vgh-strip-kind';
    const VAR_FADE_MS     =  '--VghLantern_DrawingStrip_FadeMs';
    const SVG_NS          =  'http://www.w3.org/2000/svg';
    const PUBLIC_NAME     =  'VghLantern__ProjectedEdges__ProgressStrip';
    const HANDLE_NAME     =  'VghLantern__ProjectedEdges';
    const CFG_LABEL       =  'ProjectedEdges Config__Progress';
    const SCOPE_EDITOR    =  'Editor';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Kinds a Strip Can Show
    // ------------------------------------------------------------
    const KIND_HIDDEN     =  'hidden';
    const KIND_STAGE2     =  'stage2';
    const KIND_WAITING    =  'waiting';
    const KIND_STAGE3     =  'stage3';
    const KIND_EXPLICIT   =  'explicit';
    const KIND_DONE       =  'done';
    const KIND_PAUSED     =  'paused';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Event Detail Values (Build 3's Contract, Its M1 Section 7)
    // ------------------------------------------------------------
    const OUTCOME_COMPLETE  =  'Complete';
    // ------------------------------------------------------------


    // MODULE VARIABLES | Every Mounted Strip, and the One Set of Listeners
    // ------------------------------------------------------------
    let VghLantern__ProgressStrip__Registry      =  [];
    let VghLantern__ProgressStrip__Detail        =  null;      // <-- The latest working detail, from the event or WorkingDetail()
    let VghLantern__ProgressStrip__EventName     =  '';
    let VghLantern__ProgressStrip__IsListening   =  false;
    let VghLantern__ProgressStrip__Observer      =  null;
    let VghLantern__ProgressStrip__FrameId       =  0;
    let VghLantern__ProgressStrip__Words         =  null;      // <-- Read once from config, when it is ready
    let VghLantern__ProgressStrip__EndAt         =  0;         // <-- When the last Complete arrived, 0 when none is showing
    let VghLantern__ProgressStrip__HoldTimer     =  0;
    let VghLantern__ProgressStrip__FadeTimer     =  0;
    let VghLantern__ProgressStrip__WriteCount    =  0;         // <-- DOM writes, for the test page's burst check
    // ------------------------------------------------------------


    // MODULE VARIABLES | What This Render Has Shown So Far
    // ------------------------------------------------------------
    // The detail alone cannot keep the bar moving forward. Build 3 reports the
    // cut-line search under the first stage-3 view and clears PairsDone and
    // PairsTotal when it ends, and stage 3 waits for quiet input before each view.
    // So each stage's fill is held at its highest in this render, and once stage 3
    // has started its later waits read as stage 3, not as "cut lines to follow".
    let VghLantern__ProgressStrip__Render        =  { Stage2Fill : 0, Stage3Fill : 0, Stage3Started : false, SearchSeen : false };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Read the Strip's Words and Times Once
    // ------------------------------------------------------------
    // Read with Require*, so a missing key is an error in the console naming the
    // key, never a word quietly invented here. JSON trumps JS.
    function VghLantern__ProgressStrip__LoadWords() {
        const ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        const progress      =  VghLantern__ProjectedEdges__ConfigAccess__Section('Progress');
        if (!ConfigLoader) return null;

        return {
            ShowStrip           : ConfigLoader.VghLantern__ConfigLoader__RequireBoolean(progress, 'ShowStrip',           CFG_LABEL),
            Stage2Text          : ConfigLoader.VghLantern__ConfigLoader__RequireString(progress,  'Stage2Text',          CFG_LABEL),
            Stage2PreparingText : ConfigLoader.VghLantern__ConfigLoader__RequireString(progress,  'Stage2PreparingText', CFG_LABEL),
            Stage2DoneText      : ConfigLoader.VghLantern__ConfigLoader__RequireString(progress,  'Stage2DoneText',      CFG_LABEL),
            Stage3Text          : ConfigLoader.VghLantern__ConfigLoader__RequireString(progress,  'Stage3Text',          CFG_LABEL),
            Stage3PreparingText : ConfigLoader.VghLantern__ConfigLoader__RequireString(progress,  'Stage3PreparingText', CFG_LABEL),
            Stage3SearchShare   : ConfigLoader.VghLantern__ConfigLoader__RequireNumber(progress,  'Stage3SearchShare',   CFG_LABEL),
            UpToDateText        : ConfigLoader.VghLantern__ConfigLoader__RequireString(progress,  'UpToDateText',        CFG_LABEL),
            UpToDateHoldMs      : ConfigLoader.VghLantern__ConfigLoader__RequireNumber(progress,  'UpToDateHoldMs',      CFG_LABEL),
            FadeMs              : ConfigLoader.VghLantern__ConfigLoader__RequireNumber(progress,  'FadeMs',              CFG_LABEL),
            PausedText          : ConfigLoader.VghLantern__ConfigLoader__RequireString(progress,  'PausedText',          CFG_LABEL),
            PausedWaitingText   : ConfigLoader.VghLantern__ConfigLoader__RequireString(progress,  'PausedWaitingText',   CFG_LABEL),
            ExplicitDoneText    : ConfigLoader.VghLantern__ConfigLoader__RequireString(progress,  'ExplicitDoneText',    CFG_LABEL),
            ExplicitLead        : progress.ExplicitLead,
            LeadCache           : {}
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Words That Lead an Explicit Render
    // ------------------------------------------------------------
    // One lookup per Reason, cached, so an unknown Reason logs its error once rather
    // than every frame. A render with no Reason has no lead.
    function VghLantern__ProgressStrip__ExplicitLead(reason) {
        const words  =  VghLantern__ProgressStrip__Words;
        if (!words || !reason) return '';
        if (Object.prototype.hasOwnProperty.call(words.LeadCache, reason)) return words.LeadCache[reason];

        const ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        const lead          =  ConfigLoader.VghLantern__ConfigLoader__RequireString(
            words.ExplicitLead, reason, CFG_LABEL + '.ExplicitLead'
        );
        words.LeadCache[reason]  =  lead;
        return lead;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fill a Sentence's {Placeholders} From the Detail
    // ------------------------------------------------------------
    // The view goes into the sentence in lower case ("Drawing front elevation").
    function VghLantern__ProgressStrip__Fill(template, detail) {
        return String(template).replace(/\{(\w+)\}/g, function(whole, key) {
            const value  =  detail ? detail[key] : undefined;
            if (value === null || value === undefined) return '';
            return key === 'ViewLabel' ? String(value).toLowerCase() : String(value);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Lower the First Letter, for Words That Follow a Lead
    // ------------------------------------------------------------
    function VghLantern__ProgressStrip__LowerFirst(text) {
        return text ? text.charAt(0).toLowerCase() + text.slice(1) : '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The State Machine
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Fraction Clamped to 0 to 1, 0 When It Cannot Be Known
    // ------------------------------------------------------------
    function VghLantern__ProgressStrip__Fraction(done, total) {
        if (typeof done !== 'number' || typeof total !== 'number' || total <= 0) return 0;
        return Math.max(0, Math.min(1, done / total));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether the Detail Carries the Cut-Line Search's Count
    // ------------------------------------------------------------
    function VghLantern__ProgressStrip__HasPairs(detail) {
        return typeof detail.PairsTotal === 'number' && detail.PairsTotal > 0 && typeof detail.PairsDone === 'number';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Note One Detail Into This Render's Memory
    // ------------------------------------------------------------
    // A render starts when a working detail follows an idle one (a promote is the
    // same render, so it keeps its place). Stage 2's place is half way through the
    // view in hand, so the first view already shows movement.
    //
    // Stage 3 is weighted by where its time goes. Timed on the Kitchen Lantern in
    // v0.10.8 (04-Dec-2026): the cut-line search took about 2.6 s and the three
    // views' clips about 0.3 s between them. So the search fills the first
    // Stage3SearchShare of the bar (config, 0.85) pair by pair, and the clips share
    // the rest view by view. A render whose cut lines were already found (no search) spreads the
    // clips over the whole bar.
    function VghLantern__ProgressStrip__NoteDetail(detail, previous) {
        const words  =  VghLantern__ProgressStrip__Words;
        if (!detail || detail.IsWorking !== true || !words) return;

        const share   =  words.Stage3SearchShare;
        const render  =  (previous && previous.IsWorking === true)
            ? VghLantern__ProgressStrip__Render
            : { Stage2Fill : 0, Stage3Fill : 0, Stage3Started : false, SearchSeen : false };

        if (detail.Stage === 2 && detail.ViewLabel) {
            render.Stage2Fill  =  Math.max(render.Stage2Fill, VghLantern__ProgressStrip__Fraction(detail.Index - 0.5, detail.Total));
        }

        if (detail.Stage === 3 && detail.IsWaiting !== true) {
            let place  =  0;

            if (VghLantern__ProgressStrip__HasPairs(detail)) {
                render.SearchSeen  =  true;
                place  =  share * (detail.PairsDone / detail.PairsTotal);
            } else if (typeof detail.Index === 'number' && typeof detail.Total === 'number' && detail.Total > 0) {
                const clipPart  =  VghLantern__ProgressStrip__Fraction(detail.Index - 0.5, detail.Total);
                place  =  render.SearchSeen ? share + (1 - share) * clipPart : clipPart;
            }

            render.Stage2Fill     =  1;                                       // <-- Stage 2 is over once stage 3 works
            render.Stage3Started  =  true;
            render.Stage3Fill     =  Math.max(render.Stage3Fill, VghLantern__ProgressStrip__Fraction(place, 1));
        }

        VghLantern__ProgressStrip__Render  =  render;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Words and Bar for One Stage of a Render
    // ------------------------------------------------------------
    // Only the wait BEFORE any stage-3 work reads "Lines drawn, cut lines to follow"
    // with the bar resting full in grey. The waits between views keep the stage-3
    // look, so the bar never flips colour and back.
    function VghLantern__ProgressStrip__StageView(detail) {
        const words   =  VghLantern__ProgressStrip__Words;
        const render  =  VghLantern__ProgressStrip__Render;

        if (detail.Stage === 3 && detail.IsWaiting === true && !render.Stage3Started) {
            return { Kind : KIND_WAITING, Words : words.Stage2DoneText, Fill : 1 };
        }
        if (detail.Stage === 3) {
            const isSearching  =  detail.IsWaiting !== true && VghLantern__ProgressStrip__HasPairs(detail);
            return {
                Kind  : KIND_STAGE3,
                Words : isSearching ? VghLantern__ProgressStrip__Fill(words.Stage3Text, detail) : words.Stage3PreparingText,
                Fill  : render.Stage3Fill
            };
        }

        const hasView  =  !!detail.ViewLabel;
        return {
            Kind  : KIND_STAGE2,
            Words : hasView ? VghLantern__ProgressStrip__Fill(words.Stage2Text, detail) : words.Stage2PreparingText,
            Fill  : render.Stage2Fill
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve What One Strip Should Show
    // ------------------------------------------------------------
    // In order (M1 section 3):
    // 1. an explicit render at work: what the person has just asked for, so it
    //    outranks even the pause;
    // 2. paused (editor strips only): never fades while paused;
    // 3. an automatic render at work: stage 2, the wait, stage 3;
    // 4. a render just Complete: green with a tick, held, then faded;
    // 5. otherwise hidden. A Cancelled or Failed end fades with no green: a cancel
    //    is followed by the next render's start, and a failure is already in the
    //    console and on the chip.
    export function VghLantern__ProjectedEdges__ProgressStrip__Resolve(detail, pauseState, nowMs) {
        const words   =  VghLantern__ProgressStrip__Words;
        const view    =  { Kind : KIND_HIDDEN, IsSplit : false, Fill1 : 0, Fill2 : 0, Lead : '', Words : '', IsFading : false };
        const paused  =  pauseState && pauseState.IsPaused === true;
        if (!words) return view;

        const working   =  !!(detail && detail.IsWorking === true);
        const explicit  =  !!(detail && detail.IsAutomatic === false);

        if (working && explicit) {
            const stage  =  VghLantern__ProgressStrip__StageView(detail);
            view.Kind     =  KIND_EXPLICIT;
            view.IsSplit  =  true;
            view.Fill1    =  detail.Stage === 3 ? 1 : stage.Fill;
            view.Fill2    =  detail.Stage === 3 ? stage.Fill : 0;
            view.Lead     =  VghLantern__ProgressStrip__ExplicitLead(detail.Reason);
            view.Words    =  view.Lead ? VghLantern__ProgressStrip__LowerFirst(stage.Words) : stage.Words;
            return view;
        }

        if (paused) {
            view.Kind   =  KIND_PAUSED;
            view.Fill1  =  1;
            view.Lead   =  words.PausedText;
            view.Words  =  pauseState.HasWaitingEdit === true ? words.PausedWaitingText : '';
            return view;
        }

        if (working) {
            const stage  =  VghLantern__ProgressStrip__StageView(detail);
            view.Kind   =  stage.Kind;
            view.Fill1  =  stage.Fill;
            view.Words  =  stage.Words;
            return view;
        }

        const endAt  =  VghLantern__ProgressStrip__EndAt;
        if (detail && detail.Outcome === OUTCOME_COMPLETE && endAt > 0) {
            const elapsed  =  nowMs - endAt;
            if (elapsed < words.UpToDateHoldMs + words.FadeMs) {
                const lead  =  explicit ? VghLantern__ProgressStrip__ExplicitLead(detail.Reason) : '';
                view.Kind      =  KIND_DONE;
                view.IsSplit   =  explicit;
                view.Fill1     =  1;
                view.Fill2     =  explicit ? 1 : 0;
                view.Lead      =  lead;
                view.Words     =  lead ? words.ExplicitDoneText : words.UpToDateText;
                view.IsFading  =  elapsed >= words.UpToDateHoldMs;
                return view;
            }
        }

        return view;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | DOM
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Build One Strip's Elements
    // ------------------------------------------------------------
    // aria-hidden: in stage 3 the words change every frame, which a live region
    // would read out without end. The chip carries the state for assistive tech.
    function VghLantern__ProgressStrip__Build() {
        const root  =  document.createElement('div');
        root.className  =  CSS_ROOT;
        root.setAttribute(ATTR_KIND, KIND_HIDDEN);
        root.setAttribute('aria-hidden', 'true');

        const bar   =  document.createElement('div');
        bar.className  =  CSS_BAR;
        const fills  =  [];
        let i;
        for (i = 0; i < 2; i++) {
            const seg   =  document.createElement('div');
            const fill  =  document.createElement('div');
            seg.className   =  CSS_SEG;
            fill.className  =  CSS_FILL;
            seg.appendChild(fill);
            bar.appendChild(seg);
            fills.push(fill);
        }

        const cap   =  document.createElement('div');
        cap.className  =  CSS_CAP;

        const tick  =  document.createElementNS(SVG_NS, 'svg');
        tick.setAttribute('class', CSS_TICK);
        tick.setAttribute('viewBox', '0 0 10 10');
        const mark  =  document.createElementNS(SVG_NS, 'polyline');
        mark.setAttribute('points', '1.5,5.5 4,8 8.5,2');
        mark.setAttribute('fill', 'none');
        mark.setAttribute('stroke', 'currentColor');
        mark.setAttribute('stroke-width', '1.6');
        mark.setAttribute('stroke-linecap', 'round');
        mark.setAttribute('stroke-linejoin', 'round');
        tick.appendChild(mark);

        const lead   =  document.createElement('span');
        lead.className   =  CSS_LEAD;
        const words  =  document.createElement('span');
        words.className  =  CSS_WORDS;

        cap.appendChild(tick);
        cap.appendChild(lead);
        cap.appendChild(words);
        root.appendChild(bar);
        root.appendChild(cap);

        return { Root : root, Fills : fills, Lead : lead, Words : words };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Write What Differs, Nothing Else
    // ------------------------------------------------------------
    // The bar moves by transform: scaleX on its own fill, which never lays out the
    // drawing beneath it.
    function VghLantern__ProgressStrip__Write(handle, view) {
        const last  =  handle.Applied;

        if (last.Kind !== view.Kind) {
            handle.Root.setAttribute(ATTR_KIND, view.Kind);
            VghLantern__ProgressStrip__WriteCount++;
        }
        if (last.IsSplit !== view.IsSplit) {
            handle.Root.classList.toggle(CSS_SPLIT, view.IsSplit);
            VghLantern__ProgressStrip__WriteCount++;
        }
        if (last.IsFading !== view.IsFading) {
            handle.Root.classList.toggle(CSS_FADING, view.IsFading);
            VghLantern__ProgressStrip__WriteCount++;
        }
        if (last.Fill1 !== view.Fill1) {
            handle.Fills[0].style.transform  =  'scaleX(' + view.Fill1 + ')';
            VghLantern__ProgressStrip__WriteCount++;
        }
        if (last.Fill2 !== view.Fill2) {
            handle.Fills[1].style.transform  =  'scaleX(' + view.Fill2 + ')';
            VghLantern__ProgressStrip__WriteCount++;
        }
        if (last.Lead !== view.Lead) {
            handle.Lead.textContent  =  view.Lead;
            VghLantern__ProgressStrip__WriteCount++;
        }
        if (last.Words !== view.Words) {
            handle.Words.textContent  =  view.Words;
            VghLantern__ProgressStrip__WriteCount++;
        }

        handle.Applied  =  view;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Applying, Once a Frame
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Apply the Latest Detail to Every Strip on Screen
    // ------------------------------------------------------------
    function VghLantern__ProgressStrip__ApplyAll() {
        VghLantern__ProgressStrip__FrameId  =  0;
        VghLantern__ProgressStrip__Sweep();

        const now     =  performance.now();
        const detail  =  VghLantern__ProgressStrip__Detail;
        const list    =  VghLantern__ProgressStrip__Registry.slice();
        let i, handle, pauseState;

        for (i = 0; i < list.length; i++) {
            handle  =  list[i];
            if (!handle.IsSized) {
                handle.IsDirty  =  true;                                      // <-- Hidden: skip, the observer catches it up when shown
                continue;
            }

            pauseState  =  (handle.Scope === SCOPE_EDITOR && typeof handle.ReadPauseState === 'function')
                ? handle.ReadPauseState()
                : null;

            VghLantern__ProgressStrip__Write(
                handle, VghLantern__ProjectedEdges__ProgressStrip__Resolve(detail, pauseState, now)
            );
            handle.IsDirty  =  false;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ask for One Apply on the Next Frame
    // ------------------------------------------------------------
    function VghLantern__ProgressStrip__QueueApply() {
        if (VghLantern__ProgressStrip__FrameId || !VghLantern__ProgressStrip__Registry.length) return;
        VghLantern__ProgressStrip__FrameId  =  window.requestAnimationFrame(VghLantern__ProgressStrip__ApplyAll);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Hear the Working Event
    // ------------------------------------------------------------
    // Stores the detail and nothing else. A Complete end starts the green hold and
    // the fade, each ending in one more apply; any other event stops them.
    function VghLantern__ProgressStrip__OnWorking(ev) {
        const detail  =  (ev && ev.detail) ? ev.detail : null;
        VghLantern__ProgressStrip__NoteDetail(detail, VghLantern__ProgressStrip__Detail);
        VghLantern__ProgressStrip__Detail  =  detail;
        VghLantern__ProgressStrip__ClearEndTimers();

        if (detail && detail.IsWorking === false && detail.Outcome === OUTCOME_COMPLETE && VghLantern__ProgressStrip__Words) {
            const words  =  VghLantern__ProgressStrip__Words;
            VghLantern__ProgressStrip__EndAt      =  performance.now();
            VghLantern__ProgressStrip__HoldTimer  =  window.setTimeout(VghLantern__ProgressStrip__OnHoldEnded, words.UpToDateHoldMs);
            VghLantern__ProgressStrip__FadeTimer  =  window.setTimeout(VghLantern__ProgressStrip__OnFadeEnded, words.UpToDateHoldMs + words.FadeMs);
        } else {
            VghLantern__ProgressStrip__EndAt  =  0;
        }

        VghLantern__ProgressStrip__QueueApply();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Stop the Green Hold and Fade Timers
    // ------------------------------------------------------------
    function VghLantern__ProgressStrip__ClearEndTimers() {
        window.clearTimeout(VghLantern__ProgressStrip__HoldTimer);
        window.clearTimeout(VghLantern__ProgressStrip__FadeTimer);
        VghLantern__ProgressStrip__HoldTimer  =  0;
        VghLantern__ProgressStrip__FadeTimer  =  0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTIONS | The Green Hold and the Fade Have Ended
    // ------------------------------------------------------------
    // Each forgets its own timer first, so Stats counts only timers still to run.
    function VghLantern__ProgressStrip__OnHoldEnded() {
        VghLantern__ProgressStrip__HoldTimer  =  0;
        VghLantern__ProgressStrip__QueueApply();
    }

    function VghLantern__ProgressStrip__OnFadeEnded() {
        VghLantern__ProgressStrip__FadeTimer  =  0;
        VghLantern__ProgressStrip__QueueApply();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Hear a Host Change Size
    // ------------------------------------------------------------
    // The first call comes as soon as a host is observed, so a strip mounted on
    // screen draws at once; a hidden one waits here until it is shown.
    function VghLantern__ProgressStrip__OnResize(entries) {
        let i, j, handle;
        let wantsApply  =  false;

        for (i = 0; i < entries.length; i++) {
            for (j = 0; j < VghLantern__ProgressStrip__Registry.length; j++) {
                handle  =  VghLantern__ProgressStrip__Registry[j];
                if (handle.Host !== entries[i].target) continue;

                handle.IsSized  =  entries[i].contentRect.width > 0 && entries[i].contentRect.height > 0;
                if (handle.IsSized && handle.IsDirty) wantsApply  =  true;
            }
        }

        if (wantsApply) VghLantern__ProgressStrip__QueueApply();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mounting, Unmounting and the Sweep
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Start the One Listener and the One Observer
    // ------------------------------------------------------------
    // The event name comes from the public handle, so this module never imports the
    // Pipeline and its whole graph. The handle exists by the time a host mounts.
    function VghLantern__ProgressStrip__StartListening() {
        if (VghLantern__ProgressStrip__IsListening) return;

        const handle  =  window[HANDLE_NAME];
        VghLantern__ProgressStrip__EventName  =  (handle && handle.VghLantern__ProjectedEdges__WorkingEventName) || '';
        if (!VghLantern__ProgressStrip__EventName) {
            console.error('[VghLantern ProjectedEdges] Progress strip: the working event name is not published yet.');
            return;
        }

        window.addEventListener(VghLantern__ProgressStrip__EventName, VghLantern__ProgressStrip__OnWorking);
        if (typeof ResizeObserver === 'function') {
            VghLantern__ProgressStrip__Observer  =  new ResizeObserver(VghLantern__ProgressStrip__OnResize);
        }
        VghLantern__ProgressStrip__IsListening  =  true;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Stop Everything Once the Last Strip Has Gone
    // ------------------------------------------------------------
    function VghLantern__ProgressStrip__StopListening() {
        if (!VghLantern__ProgressStrip__IsListening) return;

        window.removeEventListener(VghLantern__ProgressStrip__EventName, VghLantern__ProgressStrip__OnWorking);
        if (VghLantern__ProgressStrip__Observer) VghLantern__ProgressStrip__Observer.disconnect();
        VghLantern__ProgressStrip__Observer     =  null;
        VghLantern__ProgressStrip__IsListening  =  false;

        VghLantern__ProgressStrip__ClearEndTimers();
        if (VghLantern__ProgressStrip__FrameId) window.cancelAnimationFrame(VghLantern__ProgressStrip__FrameId);
        VghLantern__ProgressStrip__FrameId  =  0;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Drop Every Strip Whose Host Has Left the Document
    // ------------------------------------------------------------
    // The editor rebuilds its panes on every entry and the sheet rebuilds its frames
    // on every redraw, by innerHTML: the old strip goes with them and nobody calls
    // Unmount. Without this sweep each one would stay in the registry for good.
    function VghLantern__ProgressStrip__Sweep() {
        const list  =  VghLantern__ProgressStrip__Registry.slice();
        let i;
        for (i = 0; i < list.length; i++) {
            if (!list[i].Host.isConnected || !list[i].Root.isConnected) {
                VghLantern__ProjectedEdges__ProgressStrip__Unmount(list[i]);
            }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Mount a Strip as the First Child of a Drawing's Host
    // ------------------------------------------------------------
    // Reads WorkingDetail() at once, so a strip mounted mid-render (the panes remount
    // on every editor entry) shows where the render has got to. A detail that has
    // already ended mounts hidden: no green flash on every remount.
    export function VghLantern__ProjectedEdges__ProgressStrip__Mount(hostElement, options) {
        if (!hostElement) return null;

        const words  =  VghLantern__ProgressStrip__Words;
        if (words && words.ShowStrip !== true) return null;

        VghLantern__ProgressStrip__Sweep();

        let i;
        for (i = 0; i < VghLantern__ProgressStrip__Registry.length; i++) {
            if (VghLantern__ProgressStrip__Registry[i].Host === hostElement) {
                VghLantern__ProjectedEdges__ProgressStrip__Unmount(VghLantern__ProgressStrip__Registry[i]);
                break;                                                        // <-- One strip per host, however often it is mounted
            }
        }

        VghLantern__ProgressStrip__StartListening();
        if (!VghLantern__ProgressStrip__IsListening) return null;

        const parts   =  VghLantern__ProgressStrip__Build();
        const opts    =  options || {};
        const handle  =  {
            Host           : hostElement,
            Root           : parts.Root,
            Fills          : parts.Fills,
            Lead           : parts.Lead,
            Words          : parts.Words,
            Scope          : opts.Scope || '',
            ViewKey        : opts.ViewKey || null,                            // <-- Kept for a per-view mode; the overall place is shown today
            ReadPauseState : opts.ReadPauseState || null,
            IsSized        : false,
            IsDirty        : true,
            Applied        : { Kind : KIND_HIDDEN, IsSplit : false, Fill1 : -1, Fill2 : -1, Lead : '', Words : '', IsFading : false }
        };

        if (words) parts.Root.style.setProperty(VAR_FADE_MS, words.FadeMs + 'ms');
        hostElement.insertBefore(parts.Root, hostElement.firstChild);

        const published  =  window[HANDLE_NAME];
        if (published && typeof published.VghLantern__ProjectedEdges__WorkingDetail === 'function') {
            const current  =  published.VghLantern__ProjectedEdges__WorkingDetail();
            if (current && current.IsWorking === true) {
                VghLantern__ProgressStrip__NoteDetail(current, VghLantern__ProgressStrip__Detail);
                VghLantern__ProgressStrip__Detail  =  current;
            }
        }

        VghLantern__ProgressStrip__Registry.push(handle);
        if (VghLantern__ProgressStrip__Observer) {
            VghLantern__ProgressStrip__Observer.observe(hostElement);
        } else {
            handle.IsSized  =  true;                                          // <-- No observer: always treated as shown
            VghLantern__ProgressStrip__QueueApply();
        }

        return handle;
    }
    // ------------------------------------------------------------


    // FUNCTION | Unmount a Strip and Let Go of Everything It Held
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__ProgressStrip__Unmount(handle) {
        if (!handle) return;

        const index  =  VghLantern__ProgressStrip__Registry.indexOf(handle);
        if (index !== -1) VghLantern__ProgressStrip__Registry.splice(index, 1);

        if (VghLantern__ProgressStrip__Observer) VghLantern__ProgressStrip__Observer.unobserve(handle.Host);
        if (handle.Root.parentNode) handle.Root.parentNode.removeChild(handle.Root);
        handle.ReadPauseState  =  null;

        if (!VghLantern__ProgressStrip__Registry.length) VghLantern__ProgressStrip__StopListening();
    }
    // ------------------------------------------------------------


    // FUNCTION | Re-read Every Strip's Pause State
    // ------------------------------------------------------------
    // The 2D host calls this when the pause starts or ends, and when the first edit
    // waits behind it. Neither reaches the Pipeline, which is held and sees nothing.
    export function VghLantern__ProjectedEdges__ProgressStrip__Refresh() {
        VghLantern__ProgressStrip__QueueApply();
    }
    // ------------------------------------------------------------


    // FUNCTION | What Is Mounted and Running, for the Checks
    // ------------------------------------------------------------
    export function VghLantern__ProjectedEdges__ProgressStrip__Stats() {
        return {
            Mounted   : VghLantern__ProgressStrip__Registry.length,
            Listening : VghLantern__ProgressStrip__IsListening,
            Observing : !!VghLantern__ProgressStrip__Observer,
            Timers    : (VghLantern__ProgressStrip__HoldTimer ? 1 : 0) + (VghLantern__ProgressStrip__FadeTimer ? 1 : 0),
            Frame     : VghLantern__ProgressStrip__FrameId ? 1 : 0,
            Writes    : VghLantern__ProgressStrip__WriteCount
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Initialisation
// -----------------------------------------------------------------------------

    // MODULE INITIALISATION | Publish, Then Read the Words When Config Is Ready
    // ------------------------------------------------------------
    // Published at once, so a host mounting before the config resolves still gets a
    // strip; it stays hidden until the words are read, then catches up.
    window[PUBLIC_NAME]  =  {
        VghLantern__ProjectedEdges__ProgressStrip__Mount   : VghLantern__ProjectedEdges__ProgressStrip__Mount,
        VghLantern__ProjectedEdges__ProgressStrip__Unmount : VghLantern__ProjectedEdges__ProgressStrip__Unmount,
        VghLantern__ProjectedEdges__ProgressStrip__Refresh : VghLantern__ProjectedEdges__ProgressStrip__Refresh,
        VghLantern__ProjectedEdges__ProgressStrip__Stats   : VghLantern__ProjectedEdges__ProgressStrip__Stats
    };

    void VghLantern__ProjectedEdges__ConfigAccess__Ready().then(function() {
        VghLantern__ProgressStrip__Words  =  VghLantern__ProgressStrip__LoadWords();

        const words  =  VghLantern__ProgressStrip__Words;
        const list   =  VghLantern__ProgressStrip__Registry.slice();
        let i;
        for (i = 0; i < list.length; i++) {
            if (!words || words.ShowStrip !== true) {
                VghLantern__ProjectedEdges__ProgressStrip__Unmount(list[i]);  // <-- Switched off in config: no strip at all
            } else {
                list[i].Root.style.setProperty(VAR_FADE_MS, words.FadeMs + 'ms');
                list[i].IsDirty  =  true;
            }
        }
        VghLantern__ProgressStrip__QueueApply();
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
