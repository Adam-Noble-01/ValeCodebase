// =============================================================================
// VALEVISION3D - LIVE COLLABORATION - FOLLOWING AN AGENT
// =============================================================================
//
// FILE       : Na__LiveCollab__Follow__.js
// NAMESPACE  : Na__LiveFollow
// MODULE     : System - Live Collaboration - Follow
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Let a window watch an agent work: it opens the sheet or the scene the agent
//              says it is on, and a caption says which step of the job the agent has reached
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - ADAM, 15-Dec-2026: "a demo to Wow the directors showing them the agent starting from the
//   model and visually setting up the drawings ... working through all the steps. i.e. model
//   setup, drawing setup, dimensions, annotations, titleblock filling out."
// - OFF UNTIL ASKED FOR. A press on an agent's chip follows that agent (a second press
//   stops), and the address parameter vvFollow follows from the moment the page opens:
//   vvFollow=1 follows any agent, vvFollow=<name> one agent. The choice lasts for the tab.
// - WHAT IS FOLLOWED is the focus an agent sends with its presence note:
//     sheet   a sheet's id, name or drawing number: this window opens it in the Layout Editor
//     scene   a scene's id or name, with view '3d': this window leaves the editor and goes
//             to the scene (a plan or an elevation scene opens its drawing view)
//     view    '3d' alone: back to the 3D model
//     title, step, steps   the caption: "Step 3 of 9", and what the step is
// - IT WAITS FOR THE DATA. A sheet the agent has only just made is not in this window until
//   its save has been taken in: the focus is kept, and tried again after every live change.
// - NEVER IN THE MIDDLE OF SOMETHING. A drag, typing or a save: tried again shortly.
// - ONE MOVE PER FOCUS. A window that has gone to what the agent is on is left alone until
//   the agent moves on, so a person may look elsewhere without being pulled back.
//
// INTEGRATION:
// - Started by Na__LiveCollab__.js, which hands it every presence note.
// - The chip (Na__LiveCollab__Chip__.js) calls Toggle on a press and shows Following.
// - The Layout Editor is reached through its Loader only (Na__LeLoad__Enter, Leave).
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : nothing: ValeVision's own.
// - Back-port     : a candidate for TrueVision once Adam has used it here.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.65)
// - Initial implementation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Loader, the Carousel and This System's Units
    // ------------------------------------------------------------
    import {
        Na__LeLoad__IsActive,
        Na__LeLoad__GetSheets,
        Na__LeLoad__GetActiveSheet,
        Na__LeLoad__GetDrawingNumber,
        Na__LeLoad__Enter,
        Na__LeLoad__Leave
    } from '../51__System__LayoutEditor/01__Core__Loader/Na__LayoutEditor__Loader__.js';
    import { Na__PresentationMode__ProjectJson__GetActiveConfig } from '../21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js';
    import { Na__PresentationMode__UI__GoToSceneById } from '../21__System__PresentationMode/Na__PresentationMode__UI__SceneCarousel.js';
    import { Na__LiveChip__SetFollowHandler, Na__LiveChip__SetFollowed } from './Na__LiveCollab__Chip__.js';
    import { Na__LiveApply__APPLIED_EVENT, Na__LiveApply__GetState } from './Na__LiveCollab__Apply__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Address Parameter, the Tab's Memory and Timings
    // ------------------------------------------------------------
    const Na__LiveFollow__PARAM       = 'vvFollow';                              // <-- ?vvFollow=1 (any agent) or ?vvFollow=<name>
    const Na__LiveFollow__STORE_KEY   = 'Na__LiveFollow__Agent';                 // <-- sessionStorage: the choice lasts for the tab
    const Na__LiveFollow__ANY         = '*';
    const Na__LiveFollow__RETRY_MS    = 1500;                                    // <-- A move that met a busy window is tried again this often
    const Na__LiveFollow__CAPTION_MS  = 120000;                                  // <-- The caption goes this long after the agent was last heard
    const Na__LiveFollow__SEEK_MS     = 30000;                                   // <-- A sheet or scene this window does not hold yet is looked for this long after the agent was last heard
    const Na__LiveFollow__E           = 'LiveEvent__Envelope__';
    const Na__LiveFollow__SCENES_LIST = 'PresentationMode__SavedCameraScenes__Scenes';
    // ------------------------------------------------------------

    // MODULE STATE | Who Is Followed, and What It Is On
    // ------------------------------------------------------------
    const Na__LiveFollow__State = {
        Ready   : false,
        Agent   : null,                                                         // <-- A name, '*' (any agent) or null (not following)
        Leader  : null,                                                         // <-- The agent last heard while following: the name on the caption
        Focus   : null,                                                         // <-- Its latest focus
        Heard   : 0,                                                            // <-- When it was last heard (ms)
        Done    : null,                                                         // <-- The move already made: 'sheet:<id>' or 'scene:<id>' or 'view:3d'
        Timer   : 0,
        Caption : null,
        Tick    : 0,
        Log     : []
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Remember What Was Done (the last 20)
    // ------------------------------------------------------------
    function Na__LiveFollow__Note(entry) {
        Na__LiveFollow__State.Log.push(Object.assign({ iso : new Date().toISOString() }, entry));
        while (Na__LiveFollow__State.Log.length > 20) Na__LiveFollow__State.Log.shift();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Tab's Memory of Who It Follows
    // ------------------------------------------------------------
    function Na__LiveFollow__Remember(agent) {
        try {
            if (agent) window.sessionStorage.setItem(Na__LiveFollow__STORE_KEY, agent);
            else window.sessionStorage.removeItem(Na__LiveFollow__STORE_KEY);
        } catch (error) { /* a tab without storage follows until it is closed */ }
    }
    function Na__LiveFollow__Recall() {
        try {
            const asked = new URLSearchParams(window.location.search).get(Na__LiveFollow__PARAM);
            if (asked !== null) {
                const text = String(asked).trim();
                if (/^(0|false|off|no)$/i.test(text)) return null;
                return (!text || /^(1|true|on|yes|any)$/i.test(text)) ? Na__LiveFollow__ANY : text.replace(/^agent:/, '');
            }
            return window.sessionStorage.getItem(Na__LiveFollow__STORE_KEY) || null;
        } catch (error) {
            return null;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find a Sheet or a Scene by Its Id, Its Name or (a Sheet) Its Drawing Number
    // ------------------------------------------------------------
    function Na__LiveFollow__FindSheet(wanted) {
        const text   = String(wanted || '').trim();
        const sheets = Na__LeLoad__GetSheets() || [];
        if (!text) return null;
        return sheets.find((sheet) => sheet.Sheet__Id === text)
            || sheets.find((sheet) => sheet.Sheet__Name === text)
            || sheets.find((sheet) => Na__LeLoad__GetDrawingNumber(sheet) === text)
            || null;
    }
    function Na__LiveFollow__FindScene(wanted) {
        const text   = String(wanted || '').trim();
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        const scenes = (config && Array.isArray(config[Na__LiveFollow__SCENES_LIST])) ? config[Na__LiveFollow__SCENES_LIST] : [];
        if (!text) return null;
        return scenes.find((scene) => scene && scene.PresentationMode__Scene__Id === text)
            || scenes.find((scene) => scene && scene.PresentationMode__Scene__Name === text)
            || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Caption: Who, Which Step, and What the Step Is
    // ------------------------------------------------------------
    function Na__LiveFollow__DrawCaption() {
        const state = Na__LiveFollow__State;
        const focus = state.Focus || {};
        const fresh = state.Agent && state.Leader && (Date.now() - state.Heard) <= Na__LiveFollow__CAPTION_MS;
        const title = String(focus.title || '').trim();
        if (!fresh || !title) {
            if (state.Caption) state.Caption.hidden = true;
            return;
        }
        if (!state.Caption) {
            if (typeof document === 'undefined' || !document.body) return;
            const box = document.createElement('div');
            box.className = 'na-livecollab__caption';
            box.id = 'naLiveCollabCaption';
            box.setAttribute('aria-live', 'polite');
            [ 'who', 'step', 'title' ].forEach((part) => {
                const span = document.createElement('span');
                span.className = 'na-livecollab__caption-' + part;
                box.appendChild(span);
            });
            const bar  = document.createElement('span');
            bar.className = 'na-livecollab__caption-bar';
            const fill = document.createElement('span');
            fill.className = 'na-livecollab__caption-fill';
            bar.appendChild(fill);
            box.appendChild(bar);
            document.body.appendChild(box);
            state.Caption = box;
        }
        const step  = Number(focus.step);
        const steps = Number(focus.steps);
        const known = Number.isFinite(step) && Number.isFinite(steps) && steps > 0 && step > 0;
        const box   = state.Caption;
        box.querySelector('.na-livecollab__caption-who').textContent   = state.Leader;
        box.querySelector('.na-livecollab__caption-step').textContent  = known ? 'Step ' + Math.min(step, steps) + ' of ' + steps : '';
        box.querySelector('.na-livecollab__caption-step').hidden       = !known;
        box.querySelector('.na-livecollab__caption-title').textContent = title;
        box.querySelector('.na-livecollab__caption-bar').hidden        = !known;
        box.querySelector('.na-livecollab__caption-fill').style.width  = known ? Math.round(Math.min(1, step / steps) * 100) + '%' : '0%';
        box.hidden = false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Try Again Shortly
    // ------------------------------------------------------------
    function Na__LiveFollow__Later() {
        window.clearTimeout(Na__LiveFollow__State.Timer);
        Na__LiveFollow__State.Timer = window.setTimeout(() => { void Na__LiveFollow__Go(); }, Na__LiveFollow__RETRY_MS);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Not Here Yet: Look Again While the News Is Fresh
    // ------------------------------------------------------------
    // A window that has just opened hears where the agent is before its own
    // drawings have arrived, and no later change may come to prompt another look.
    // ------------------------------------------------------------
    function Na__LiveFollow__Seek() {
        if ((Date.now() - Na__LiveFollow__State.Heard) <= Na__LiveFollow__SEEK_MS) Na__LiveFollow__Later();
        return 'waiting';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Go to What the Followed Agent Is On
    // ------------------------------------------------------------
    // Answers what it did: 'none', 'waiting' (busy, or the sheet or scene is not here yet),
    // 'there' (already on it), 'sheet', 'scene' or 'view'.
    // ------------------------------------------------------------
    async function Na__LiveFollow__Go() {
        const state = Na__LiveFollow__State;
        const focus = state.Focus;
        if (!state.Agent || !focus) return 'none';
        if (Na__LiveApply__GetState().busy) { Na__LiveFollow__Later(); return 'waiting'; }
        const view = String(focus.view || '').trim().toLowerCase();
        const in3d = view === '3d' || view === 'model';

        if (focus.sheet && !in3d) {
            const sheet = Na__LiveFollow__FindSheet(focus.sheet);
            if (!sheet) return Na__LiveFollow__Seek();                          // <-- Not in this window yet: looked for again shortly, and on the next live change
            const mark = 'sheet:' + sheet.Sheet__Id;
            if (state.Done === mark) return 'there';
            const active = Na__LeLoad__GetActiveSheet();
            state.Done = mark;                                                  // <-- Marked first: opening takes a moment, and one move is enough
            if (!(Na__LeLoad__IsActive() && active && active.Sheet__Id === sheet.Sheet__Id)) {
                const entered = await Na__LeLoad__Enter(sheet.Sheet__Id);
                if (entered !== true) { state.Done = null; Na__LiveFollow__Later(); return 'waiting'; }   // <-- Layout Mode not on here yet, or the editor would not open
            }
            Na__LiveFollow__Note({ what : 'sheet', id : sheet.Sheet__Id, agent : state.Leader });
            return 'sheet';
        }

        if (focus.scene) {
            const scene = Na__LiveFollow__FindScene(focus.scene);
            if (!scene) return Na__LiveFollow__Seek();
            const mark = 'scene:' + scene.PresentationMode__Scene__Id;
            if (state.Done === mark) return 'there';
            state.Done = mark;
            if (Na__LeLoad__IsActive()) Na__LeLoad__Leave();
            const went = Na__PresentationMode__UI__GoToSceneById(scene.PresentationMode__Scene__Id);
            if (!went) { state.Done = null; return 'waiting'; }
            Na__LiveFollow__Note({ what : 'scene', id : scene.PresentationMode__Scene__Id, agent : state.Leader });
            return 'scene';
        }

        if (in3d) {
            if (state.Done === 'view:3d') return 'there';
            state.Done = 'view:3d';
            if (Na__LeLoad__IsActive()) Na__LeLoad__Leave();
            Na__LiveFollow__Note({ what : 'view', id : '3d', agent : state.Leader });
            return 'view';
        }
        return 'none';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Follow an Agent, or Stop (name: a display name, '*' for any agent, null to stop)
    // ------------------------------------------------------------
    function Na__LiveFollow__Set(name) {
        const state = Na__LiveFollow__State;
        const agent = name ? String(name).replace(/^agent:/, '') : null;
        Object.assign(state, { Agent : agent, Done : null });
        if (!agent) Object.assign(state, { Leader : null, Focus : null });
        if (agent && agent !== Na__LiveFollow__ANY) state.Leader = agent;
        Na__LiveFollow__Remember(agent);
        Na__LiveChip__SetFollowed(agent ? (agent === Na__LiveFollow__ANY ? state.Leader : agent) : null);
        Na__LiveFollow__DrawCaption();
        Na__LiveFollow__Note({ what : agent ? 'following' : 'stopped', agent : agent });
        if (agent) void Na__LiveFollow__Go();
        return agent;
    }
    function Na__LiveFollow__Toggle(name) {                                     // <-- A press on an agent's chip
        const state = Na__LiveFollow__State;
        const on    = state.Agent && (state.Agent === name || (state.Agent === Na__LiveFollow__ANY && state.Leader === name));
        return Na__LiveFollow__Set(on ? null : name);
    }
    // ------------------------------------------------------------


    // FUNCTION | A Presence Note From the Feed
    // ------------------------------------------------------------
    function Na__LiveFollow__OnPresence(envelope) {
        const state = Na__LiveFollow__State;
        const actor = String((envelope && envelope[Na__LiveFollow__E + 'Actor']) || '');
        if (!state.Agent || actor.indexOf('agent:') !== 0) return;
        const name = actor.slice(6);
        if (state.Agent !== Na__LiveFollow__ANY && state.Agent !== name) return;
        const heard = Date.parse(envelope[Na__LiveFollow__E + 'Iso'] || '');
        const when  = Number.isFinite(heard) ? heard : Date.now();
        if (when < state.Heard && state.Leader === name) return;                // <-- Something newer was already heard from it
        const focus = envelope[Na__LiveFollow__E + 'Focus'];
        state.Leader = name;
        state.Heard  = when;
        state.Focus  = (focus && typeof focus === 'object') ? focus : {};
        Na__LiveChip__SetFollowed(name);
        Na__LiveFollow__DrawCaption();
        void Na__LiveFollow__Go();
    }
    // ------------------------------------------------------------


    // FUNCTION | Start (once): the Chip's Press, the Address Parameter and the Tab's Memory
    // ------------------------------------------------------------
    function Na__LiveFollow__Initialize() {
        const state = Na__LiveFollow__State;
        if (state.Ready) return true;
        state.Ready = true;
        Na__LiveChip__SetFollowHandler(Na__LiveFollow__Toggle);
        window.addEventListener(Na__LiveApply__APPLIED_EVENT, () => { void Na__LiveFollow__Go(); });   // <-- A live change came in: the sheet waited for may be here now
        state.Tick = window.setInterval(Na__LiveFollow__DrawCaption, 15000);    // <-- The caption goes when the agent has gone quiet
        const asked = Na__LiveFollow__Recall();
        if (asked) Na__LiveFollow__Set(asked);
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Project Load: the Followed Agent Is Kept, What It Was On Is Not
    // ------------------------------------------------------------
    function Na__LiveFollow__Reset() {
        Object.assign(Na__LiveFollow__State, { Focus : null, Done : null, Heard : 0 });
        window.clearTimeout(Na__LiveFollow__State.Timer);
        Na__LiveFollow__DrawCaption();
    }
    // ------------------------------------------------------------


    // FUNCTION | What This Unit Holds Now (for checks and the MCP)
    // ------------------------------------------------------------
    function Na__LiveFollow__GetState() {
        const state = Na__LiveFollow__State;
        return {
            agent   : state.Agent,
            leader  : state.Leader,
            focus   : state.Focus,
            done    : state.Done,
            caption : !!(state.Caption && !state.Caption.hidden),
            log     : state.Log.slice()
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Following an Agent
    // ------------------------------------------------------------
    export {
        Na__LiveFollow__Initialize,
        Na__LiveFollow__Reset,
        Na__LiveFollow__Set,
        Na__LiveFollow__Toggle,
        Na__LiveFollow__OnPresence,
        Na__LiveFollow__GetState
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
