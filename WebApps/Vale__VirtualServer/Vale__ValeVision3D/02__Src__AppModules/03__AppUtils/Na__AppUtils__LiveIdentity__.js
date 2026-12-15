// =============================================================================
// VALEVISION3D - APP UTILS - LIVE IDENTITY
// =============================================================================
//
// FILE       : Na__AppUtils__LiveIdentity__.js
// NAMESPACE  : Na__LiveId
// MODULE     : App Utils - Live Identity
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Say which window is writing, and whether an agent is driving it, on every save
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - WHO. The server knows who is signed in, and names them on every event. A
//   page an agent drives says so as well: its address carries
//   ?vvActor=agent:<name> (the MCP's pages do, IdeaSpace's ivActor
//   convention), and every write then carries X-ValeVision-Actor. The name is
//   1 to 60 letters, digits, dots, dashes or underscores; anything else reads
//   as a person's page. The header is only a label on a signed-in account's
//   own writes: it grants nothing.
// - WHICH WINDOW. Every page load mints its own client id, sent as
//   X-ValeVision-Client, so a tab can tell its own saves from everyone
//   else's when the live events come back.
//
// INTEGRATION:
// - Read by the project record's client (Na__AppUtils__LocalProjectMirror__)
//   for its writes, and by the live collaboration system (73) to ignore its
//   own echo.
// - Server side: Server__Api/Api__ValeVision3D/ValeVision3D__Api__LiveEvents__.py.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/03__AppUtils/Na__AppUtils__LiveIdentity__.js
// - Source version: 0.0.1 (TrueVision3D v2.190.23, 14-Dec-2026; read at 051fb087)
// - Ported on     : 15-Dec-2026 for ValeVision3D v2.99.65
// - Parity        : adapted
// - Divergences   : the address parameter is vvActor, the headers X-ValeVision-Actor and
//                   X-ValeVision-Client, the client id starts vv-; a person's page sends no actor header
//                   (the server names the signed-in account itself).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.65)
// - Initial port: actor from ?vvActor=, a client id per page load, the two
//   header names and the headers to send.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Header Names (the server's live events read these)
    // ------------------------------------------------------------
    const Na__LiveId__ACTOR_HEADER  = 'X-ValeVision-Actor';
    const Na__LiveId__CLIENT_HEADER = 'X-ValeVision-Client';
    const Na__LiveId__HUMAN         = 'human';
    const Na__LiveId__PARAM         = 'vvActor';                               // <-- ?vvActor=agent:<name> on an agent's page
    const Na__LiveId__ACTOR_RULE    = /^agent:[A-Za-z0-9_.-]{1,60}$/;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    let Na__LiveId__Actor    = null;                                           // <-- Read once from the address
    let Na__LiveId__ClientId = null;                                           // <-- Minted once per page load

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Identity
// -----------------------------------------------------------------------------

    // FUNCTION | Who Is Driving This Page: 'human', or 'agent:<name>'
    // ------------------------------------------------------------
    function Na__LiveId__GetActor() {
        if (Na__LiveId__Actor) return Na__LiveId__Actor;
        let actor = Na__LiveId__HUMAN;
        try {
            const raw = new URLSearchParams(window.location.search).get(Na__LiveId__PARAM);
            if (raw && Na__LiveId__ACTOR_RULE.test(raw.trim())) actor = raw.trim();
        } catch (error) {
            actor = Na__LiveId__HUMAN;                                         // <-- No address to read: a person's page
        }
        Na__LiveId__Actor = actor;
        return actor;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This an Agent's Page
    // ------------------------------------------------------------
    function Na__LiveId__IsAgent() { return Na__LiveId__GetActor() !== Na__LiveId__HUMAN; }
    // ------------------------------------------------------------


    // FUNCTION | An Agent's Name Alone ('' for a person's page, or 'human' given)
    // ------------------------------------------------------------
    function Na__LiveId__NameOf(actor) {
        const text = String(actor || '');
        return text.indexOf('agent:') === 0 ? text.slice(6) : '';
    }
    // ------------------------------------------------------------


    // FUNCTION | This Window's Own Id
    // ------------------------------------------------------------
    function Na__LiveId__GetClientId() {
        if (Na__LiveId__ClientId) return Na__LiveId__ClientId;
        let random = '';
        try { random = (window.crypto && window.crypto.randomUUID) ? window.crypto.randomUUID().replace(/-/g, '').slice(0, 12) : ''; }
        catch (error) { random = ''; }
        if (!random) random = Math.random().toString(36).slice(2, 14);
        Na__LiveId__ClientId = 'vv-' + random;
        return Na__LiveId__ClientId;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Headers Every Write to the Server Carries
    // ------------------------------------------------------------
    function Na__LiveId__Headers() {
        const headers = { [Na__LiveId__CLIENT_HEADER] : Na__LiveId__GetClientId() };
        if (Na__LiveId__IsAgent()) headers[Na__LiveId__ACTOR_HEADER] = Na__LiveId__GetActor();   // <-- A person's page leaves it out: the server names the account
        return headers;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Live Identity
    // ------------------------------------------------------------
    export {
        Na__LiveId__ACTOR_HEADER,
        Na__LiveId__CLIENT_HEADER,
        Na__LiveId__GetActor,
        Na__LiveId__IsAgent,
        Na__LiveId__NameOf,
        Na__LiveId__GetClientId,
        Na__LiveId__Headers
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
