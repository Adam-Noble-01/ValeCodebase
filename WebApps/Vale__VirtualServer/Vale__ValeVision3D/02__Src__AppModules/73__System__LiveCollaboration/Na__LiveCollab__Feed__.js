// =============================================================================
// VALEVISION3D - LIVE COLLABORATION - THE PROJECT EVENT FEED
// =============================================================================
//
// FILE       : Na__LiveCollab__Feed__.js
// NAMESPACE  : Na__LiveFeed
// MODULE     : System - Live Collaboration - Feed
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Ask the server every couple of seconds what happened on the open project and
//              hand each event on: who changed which keys or which file, and which agents
//              are at work
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - ASKED, NOT STREAMED. GET /api/projects/<id>/live?since=<number> on the ValeVision 3D API
//   (ValeVision3D__Api__LiveEvents__.py), answered at once: the events after that number and
//   the presence note of every actor heard in the last two minutes. Each API on the server
//   runs two plain workers, so a stream held open (TrueVision's, on Adam's own PC) would
//   take one of them for as long as a tab is open.
// - HOW OFTEN. Every 2 seconds while the tab is on screen, every 15 while it is hidden, and
//   at once when it comes back. An ask that fails is tried again after 1, 2, 4, 8 and then
//   15 seconds. The status goes to Connecting, Live, Reconnecting or Off.
// - IT STOPS WHEN IT IS NOT WANTED. A server without the route (404, 405) ends the feed for
//   this page. A refusal (401: the session ended; 403: the account may not listen) stops the
//   asking, and it is tried again only when the tab is next shown or focused, at most once
//   a minute: a tab left open overnight never hammers the sign-in.
// - THIS WINDOW'S OWN WRITES ARE NOT HANDED ON: every write carries this window's client id
//   (Na__AppUtils__LiveIdentity__), and the event names it.
// - A NEW BOOT, OR A GAP, IS A RESYNC. The feed is kept in a small file on the server; when
//   that file is new (the server's temp folder was cleared) or the events this window missed
//   are no longer kept, the answer says resync, and it is handed on as Resync: whatever
//   happened in between is read from the record, not from events.
// - PRESENCE COMES WITH EVERY ANSWER, so a tab opened in the middle of a job shows who is at
//   work at once. Each actor's note is handed on once (by its time), not on every ask.
// - THE FEED IS A TRIGGER, NOT THE DATA. The apply unit reads the record's drawing keys
//   after each event and compares; an event lost or doubled changes nothing.
//
// INTEGRATION:
// - Started and stopped by Na__LiveCollab__.js, for a person or an agent who may use the
//   Layout Editor (the drawings gate), on any server that has the route.
// - onEvent(type, envelope) goes to Na__LiveCollab__Apply__.js; onStatus(status) to the chip.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/73__System__LiveCollaboration/Na__LiveCollab__Feed__.js
// - Source version: 1.0.0 (TrueVision3D v2.190.23, 14-Dec-2026; read at 051fb087)
// - Ported on     : 15-Dec-2026 for ValeVision3D v2.99.65
// - Parity        : diverged
// - Divergences   : REWRITTEN AS A POLL. The contract is TrueVision's (Start, Stop, GetStatus; the
//                   statuses; Hello, Resync, ProjectChanged, FileChanged and Presence handed on with
//                   the same envelope keys; this window's own writes left out). The transport is
//                   not: no EventSource, an ask through the record client
//                   (Na__LocalMirror__LiveEvents) on a timer, slower while hidden, stopped on a
//                   refusal, presence de-duplicated here because the server sends it with every answer.
// - Back-port     : none (TrueVision's local server can hold a stream open).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.65)
// - Initial implementation: the polled feed.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Record Client's Ask
    // ------------------------------------------------------------
    import { Na__LocalMirror__LiveEvents } from '../03__AppUtils/Na__AppUtils__LocalProjectMirror__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | How Often, and the Backoff
    // ------------------------------------------------------------
    const Na__LiveFeed__POLL_VISIBLE_MS = 2000;                                 // <-- The tab is on screen
    const Na__LiveFeed__POLL_HIDDEN_MS  = 15000;                                // <-- The tab is hidden: the chip is not being looked at
    const Na__LiveFeed__BACKOFF_MS      = [ 1000, 2000, 4000, 8000, 15000 ];    // <-- An ask that failed is tried again after these
    const Na__LiveFeed__REFUSED_WAIT_MS = 60000;                                // <-- After a refusal: asked again only when the tab is shown or focused, and no sooner than this
    const Na__LiveFeed__E               = 'LiveEvent__Envelope__';               // <-- The envelope's key prefix
    // ------------------------------------------------------------

    // MODULE STATE | One Feed at a Time
    // ------------------------------------------------------------
    const Na__LiveFeed__State = {
        Running   : false,
        Run       : 0,                                                          // <-- Counts Start calls: an answer to an older feed is dropped
        ClientId  : null,
        Actor     : null,                                                       // <-- This page's own actor, when an agent drives it: its own presence is not handed on
        OnEvent   : null,
        OnStatus  : null,
        Status    : 'Off',
        Boot      : null,                                                       // <-- The feed's id on the server, as last heard
        Since     : null,                                                       // <-- The last event number heard (null: nothing asked yet)
        Attempt   : 0,
        Timer     : 0,
        Asking    : false,
        Refused   : 0,                                                          // <-- When the server last refused this window (ms), 0 when it has not
        Ended     : false,                                                      // <-- The server has no live events: nothing is asked again on this page
        Heard     : new Map(),                                                  // <-- actor -> the time of its presence note already handed on
        Wired     : false
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Say the Status Once Each Time It Changes
    // ------------------------------------------------------------
    function Na__LiveFeed__SetStatus(status) {
        if (Na__LiveFeed__State.Status === status) return;
        Na__LiveFeed__State.Status = status;
        if (typeof Na__LiveFeed__State.OnStatus === 'function') {
            try { Na__LiveFeed__State.OnStatus(status); } catch (error) { console.warn('[ValeVision3D] Live feed: the status listener failed.', error); }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hand an Event On
    // ------------------------------------------------------------
    function Na__LiveFeed__Hand(type, envelope) {
        if (typeof Na__LiveFeed__State.OnEvent !== 'function') return;
        try { Na__LiveFeed__State.OnEvent(type, envelope || {}); } catch (error) { console.warn('[ValeVision3D] Live feed: the ' + type + ' listener failed.', error); }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Tab on Screen
    // ------------------------------------------------------------
    function Na__LiveFeed__IsVisible() {
        return typeof document === 'undefined' || document.visibilityState !== 'hidden';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ask Again After a While
    // ------------------------------------------------------------
    function Na__LiveFeed__Next(waitMs) {
        window.clearTimeout(Na__LiveFeed__State.Timer);
        if (!Na__LiveFeed__State.Running) return;
        Na__LiveFeed__State.Timer = window.setTimeout(() => { void Na__LiveFeed__Ask(); }, waitMs);
    }
    function Na__LiveFeed__Later() {
        Na__LiveFeed__SetStatus('Reconnecting');
        const wait = Na__LiveFeed__BACKOFF_MS[Math.min(Na__LiveFeed__State.Attempt, Na__LiveFeed__BACKOFF_MS.length - 1)];
        Na__LiveFeed__State.Attempt += 1;
        Na__LiveFeed__Next(wait);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Answer: Its Events, Then Who Is at Work
    // ------------------------------------------------------------
    function Na__LiveFeed__Take(answer) {
        const state    = Na__LiveFeed__State;
        const first    = state.Since === null;
        const newBoot  = !!(state.Boot && answer.boot && answer.boot !== state.Boot);
        const resync   = !first && (answer.resync === true || newBoot);
        state.Boot     = answer.boot || null;
        state.Attempt  = 0;
        Na__LiveFeed__SetStatus('Live');

        if (first) Na__LiveFeed__Hand('Hello', { [Na__LiveFeed__E + 'Boot'] : state.Boot, [Na__LiveFeed__E + 'Seq__Latest'] : answer.seq });
        if (resync) Na__LiveFeed__Hand('Resync', { [Na__LiveFeed__E + 'Boot'] : state.Boot });   // <-- What was missed is read from the record, not from events

        answer.events.forEach((envelope) => {
            if (!envelope || typeof envelope !== 'object') return;
            if (state.ClientId && envelope[Na__LiveFeed__E + 'ClientId'] === state.ClientId) return;   // <-- This window's own write
            const type = envelope[Na__LiveFeed__E + 'Type'];
            if (type === 'ProjectChanged' || type === 'FileChanged') Na__LiveFeed__Hand(type, envelope);
        });
        state.Since = answer.seq;

        answer.presence.forEach((envelope) => {
            if (!envelope || typeof envelope !== 'object') return;
            const actor = String(envelope[Na__LiveFeed__E + 'Actor'] || '');
            const iso   = String(envelope[Na__LiveFeed__E + 'Iso'] || '');
            if (!actor || state.Heard.get(actor) === iso) return;               // <-- The server sends each actor's latest note with every answer
            state.Heard.set(actor, iso);
            if (state.ClientId && envelope[Na__LiveFeed__E + 'ClientId'] === state.ClientId) return;
            if (state.Actor && actor === state.Actor) return;                   // <-- An agent's own page: its own note is not news to it
            Na__LiveFeed__Hand('Presence', envelope);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ask the Server Once
    // ------------------------------------------------------------
    async function Na__LiveFeed__Ask() {
        const state = Na__LiveFeed__State;
        if (!state.Running || state.Asking || state.Ended) return;
        state.Asking = true;
        const run    = state.Run;
        let   answer = null;
        try { answer = await Na__LocalMirror__LiveEvents(state.Since, state.Boot); }
        catch (error) { answer = { ok : false, error : (error && error.message) || 'no answer' }; }
        state.Asking = false;
        if (!state.Running || run !== state.Run) return;                        // <-- Stopped, or started for another project, while this was on its way

        if (answer.unsupported) {                                               // <-- No live events on this server: the window works as it always did
            state.Ended   = true;
            state.Running = false;
            Na__LiveFeed__SetStatus('Off');
            console.log('[ValeVision3D] Live feed: this server has no live events (' + (answer.error || 'not offered') + '). Nothing more is asked from this page.');
            return;
        }
        if (answer.denied) {                                                    // <-- Signed out, or not allowed: no timer, only a look when the tab is next shown
            state.Refused = Date.now();
            Na__LiveFeed__SetStatus('Off');
            console.log('[ValeVision3D] Live feed: paused, the server refused this window (' + (answer.error || answer.status) + '). It is asked again when the tab is next shown.');
            return;
        }
        if (!answer.ok) { Na__LiveFeed__Later(); return; }
        state.Refused = 0;
        Na__LiveFeed__Take(answer);
        Na__LiveFeed__Next(Na__LiveFeed__IsVisible() ? Na__LiveFeed__POLL_VISIBLE_MS : Na__LiveFeed__POLL_HIDDEN_MS);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Tab Came Back: Ask Now (a refused feed at most once a minute)
    // ------------------------------------------------------------
    function Na__LiveFeed__Wake() {
        const state = Na__LiveFeed__State;
        if (!state.Running || state.Ended || !Na__LiveFeed__IsVisible()) return;
        if (state.Refused) {
            if (Date.now() - state.Refused < Na__LiveFeed__REFUSED_WAIT_MS) return;
            state.Refused = Date.now();                                         // <-- One look now; a second refusal waits its minute again
        }
        window.clearTimeout(state.Timer);
        void Na__LiveFeed__Ask();
    }
    function Na__LiveFeed__Wire() {
        if (Na__LiveFeed__State.Wired) return;
        Na__LiveFeed__State.Wired = true;
        document.addEventListener('visibilitychange', Na__LiveFeed__Wake);
        window.addEventListener('focus', Na__LiveFeed__Wake);
        window.addEventListener('online', Na__LiveFeed__Wake);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Start Asking About the Project This Page Has Open
    // ------------------------------------------------------------
    // options: { clientId, actor, onEvent(type, envelope), onStatus(status) }. actor is this
    // page's own ('agent:<name>') when an agent drives it. A feed already running is stopped
    // first. Answers true when the asking began, false on a server already found to have
    // no live events.
    // ------------------------------------------------------------
    function Na__LiveFeed__Start(options) {
        const opts = options || {};
        Na__LiveFeed__Stop();
        if (Na__LiveFeed__State.Ended) return false;
        Na__LiveFeed__State.Run += 1;
        Object.assign(Na__LiveFeed__State, {
            Running  : true,
            ClientId : opts.clientId || null,
            Actor    : (typeof opts.actor === 'string' && opts.actor.indexOf('agent:') === 0) ? opts.actor : null,
            OnEvent  : opts.onEvent || null,
            OnStatus : opts.onStatus || null,
            Boot     : null,
            Since    : null,
            Attempt  : 0,
            Asking   : false,
            Refused  : 0
        });
        Na__LiveFeed__State.Heard.clear();
        Na__LiveFeed__Wire();
        Na__LiveFeed__SetStatus('Connecting');
        void Na__LiveFeed__Ask();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Stop Asking
    // ------------------------------------------------------------
    function Na__LiveFeed__Stop() {
        window.clearTimeout(Na__LiveFeed__State.Timer);
        Na__LiveFeed__State.Running = false;
        Na__LiveFeed__State.Asking  = false;
        Na__LiveFeed__SetStatus('Off');
    }
    // ------------------------------------------------------------


    // FUNCTION | The Feed's Status: Off, Connecting, Live or Reconnecting
    // ------------------------------------------------------------
    function Na__LiveFeed__GetStatus() { return Na__LiveFeed__State.Status; }
    // ------------------------------------------------------------


    // FUNCTION | What the Feed Holds Now (for checks and the MCP)
    // ------------------------------------------------------------
    function Na__LiveFeed__Read() {
        const state = Na__LiveFeed__State;
        return { status : state.Status, running : state.Running, ended : state.Ended, refused : state.Refused > 0, boot : state.Boot, since : state.Since };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Project Event Feed
    // ------------------------------------------------------------
    export {
        Na__LiveFeed__Start,
        Na__LiveFeed__Stop,
        Na__LiveFeed__GetStatus,
        Na__LiveFeed__Read
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
