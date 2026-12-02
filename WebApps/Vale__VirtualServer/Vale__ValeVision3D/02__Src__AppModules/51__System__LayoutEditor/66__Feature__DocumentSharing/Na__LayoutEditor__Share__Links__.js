// =============================================================================
// VALEVISION3D - LAYOUT EDITOR - DOCUMENT SHARING - THE LINK
// =============================================================================
//
// FILE       : Na__LayoutEditor__Share__Links__.js
// NAMESPACE  : Na__LeShareLink
// MODULE     : Layout Editor - Document Sharing - Links
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The staff link to one drawing, and opening the drawing a link names when the app starts
// CREATED    : 26-Nov-2026
//
// DESCRIPTION:
// - WHAT A LINK IS. Adam, 26-Nov-2026: "generates a sharable link for sending
//   internally to Vale Colleagues for the current drawing open so Vale Users
//   can share their drawings with colleagues quickly". The link is the
//   project's staff link with the drawing's key on the end:
//     https://app.valegardenhouses.com/valevision/?project=<folder>&open=<sheet id>
//   It carries no token, so it opens nothing by itself: whoever follows it
//   signs in with their Vale account first, as for every staff link. A client
//   link is ?share=; since v2.99.25 it opens drawings too - their PUBLISHED
//   copies, read-only, once its project has published one (Adam, 02-Dec-2026,
//   "Clients too") - so a client link with the same open= key opens that
//   drawing. Whether a client link's project has a published drawing is the
//   loader's question (facade.whenOffered), answered before the key is judged.
// - ALWAYS THE LIVE SITE'S ADDRESS, never window.location: a link made on this
//   PC's localhost would send a colleague to a machine they cannot reach.
// - THE KEY IS THE SHEET ID (Sheet_004), never the drawing number. SK001 comes
//   from the register's order and can change when a drawing is moved, while
//   the id survives a rename, a renumber and a new revision. TrueVision's
//   links use the same open= key for the same reason, so links in the two
//   apps read alike. A key typed by hand as the drawing's code (SK001) is
//   tried as well.
// - ANSWERED ONCE, AFTER THE MODEL. The key is read as the app starts, and the
//   drawing is opened once the project's drawings are known AND the 3D model
//   is on screen, because every drawing's viewports are drawn from the model
//   (TrueVision's author waits for it too). One task later, so the loading
//   sequence's own post-load steps run first, just as they do before any
//   press of a drawing tab. The key is then taken off the address, as the
//   Drawing Editor takes its ?layout= off, so a reload, or Back from the
//   drawing, lands where the address says.
// - A LINK THAT CANNOT OPEN SAYS SO: a drawing since deleted, or a project
//   whose drawings are switched off, gives a toast and leaves the 3D model
//   up. A reader already on a drawing tab by then is left where they are.
// - NO IMPORTS, ON PURPOSE. The loader imports this at start-up, and a Layout
//   Editor module on the start-up path must import nothing (the v2.45.0
//   lazy-load rule, which vv3d_check graph proves). What it needs of the
//   editor comes in as the loader's own facade functions.
//
// INTEGRATION:
// - Na__LayoutEditor__Loader__ calls Na__LeShareLink__OpenOnStart(facade) at
//   the end of its Initialize.
// - Na__LayoutEditor__Share__Button__ (the Share box) builds the link with
//   Na__LeShareLink__DrawingUrl.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Authored in   : ValeVision3D (v2.99.9, 26-Nov-2026), after TrueVision3D's
//                   66__Feature__DocumentSharing (TrueVision3D v2.166.0, read at b2aa9151): the
//                   open= key, the sheet id as its value and opening once per load are
//                   TrueVision's. The address, the sign-in and the start-up answer are this
//                   app's. TrueVision's /s/ resolver on the Noble Architecture website, its share
//                   link record and its published documents have no place here.
// - Twin          : none (TrueVision's Na__LayoutEditor__Share__Links__ is a different file)
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.25)
// - A client link's open= is answered too, once the loader knows whether its project has a published
//   drawing (facade.whenOffered): clients read published drawings (Adam, 02-Dec-2026, "Clients too").
//
// 26-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.9)
// - Initial build: the drawing link, the open= key read at start-up, and the
//   answer once the drawings and the model are in.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Address, the Key and What a Key May Hold
    // ------------------------------------------------------------
    const Na__LeShareLink__APP_URL      = 'https://app.valegardenhouses.com/valevision/';   // <-- ValeVision 3D on the Vale app server: never relative, never window.location
    const Na__LeShareLink__PARAM        = 'open';                                // <-- ?project=<folder>&open=<sheet id>, TrueVision's key name
    const Na__LeShareLink__KEY_PATTERN  = /^[A-Za-z0-9_.-]{1,64}$/;               // <-- Sheet_004, or a code typed by hand (SK001); anything else is not a key
    // ------------------------------------------------------------

    // MODULE CONSTANTS | When the Model Is on Screen
    // ------------------------------------------------------------
    // The same test the Drawing Editor page makes before it renders from the
    // model (Na__DrawingPage__WhenModelReady): Na__UiFeature__ShowScene puts
    // canvas-visible on the canvas as it sends na-app-scene-ready.
    // ------------------------------------------------------------
    const Na__LeShareLink__CANVAS_ID    = 'renderCanvas';
    const Na__LeShareLink__CANVAS_SHOWN = 'canvas-visible';
    const Na__LeShareLink__SCENE_EVENT  = 'na-app-scene-ready';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | What a Link That Cannot Open Says
    // ------------------------------------------------------------
    // Said before the editor has loaded, so its config's labels are not there
    // to read: the words live here.
    // ------------------------------------------------------------
    const Na__LeShareLink__MSG_GONE     = 'That drawing is no longer in this project, so the link opened the 3D model.';
    const Na__LeShareLink__MSG_OFF      = 'Drawings are switched off for this project, so the link opened the 3D model.';
    // ------------------------------------------------------------

    // MODULE VARIABLES | Answered Once per Page Load
    // ------------------------------------------------------------
    let Na__LeShareLink__Armed = false;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Link
// -----------------------------------------------------------------------------

    // FUNCTION | The Staff Link to One Drawing ('' when either part is missing)
    // ------------------------------------------------------------
    // projectId : the project's library folder ("64481__Telfer-Smith").
    // sheetId   : the drawing's Sheet__Id ("Sheet_001").
    // ------------------------------------------------------------
    function Na__LeShareLink__DrawingUrl(projectId, sheetId) {
        const project = String(projectId || '').trim();
        const sheet   = String(sheetId || '').trim();
        if (!project || !Na__LeShareLink__KEY_PATTERN.test(sheet)) return '';
        const url = new URL(Na__LeShareLink__APP_URL);
        const query = new URLSearchParams();
        query.set('project', project);
        query.set(Na__LeShareLink__PARAM, sheet);
        url.search = query.toString();
        return url.href;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Key This Page's Address Carries ('' when none)
    // ------------------------------------------------------------
    function Na__LeShareLink__ReadOpenKey() {
        try {
            const key = (new URLSearchParams(window.location.search).get(Na__LeShareLink__PARAM) || '').trim();
            return Na__LeShareLink__KEY_PATTERN.test(key) ? key : '';
        } catch (error) {
            return '';
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Take the Key Off the Address, Keeping Everything Else
    // ------------------------------------------------------------
    // history.state is handed back as it was: the app's pages keep their own
    // part of it (Na__AppPages__Navigation).
    // ------------------------------------------------------------
    function Na__LeShareLink__TakeOffAddress() {
        try {
            const url = new URL(window.location.href);
            if (!url.searchParams.has(Na__LeShareLink__PARAM)) return;
            url.searchParams.delete(Na__LeShareLink__PARAM);
            window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
        } catch (error) {
            /* the address keeps the key; it is answered once per load regardless */
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Sheet a Key Names (null when none)
    // ------------------------------------------------------------
    // The id as written first, then the id in any case, then the drawing's
    // short code (SK001), the form someone typing a link by hand would use.
    // ------------------------------------------------------------
    function Na__LeShareLink__FindSheet(key, sheets, codeOf) {
        const list  = Array.isArray(sheets) ? sheets.filter((sheet) => sheet && typeof sheet.Sheet__Id === 'string') : [];
        const lower = String(key).toLowerCase();
        const exact = list.find((sheet) => sheet.Sheet__Id === key);
        if (exact) return exact;
        const anyCase = list.find((sheet) => sheet.Sheet__Id.toLowerCase() === lower);
        if (anyCase) return anyCase;
        if (typeof codeOf !== 'function') return null;
        return list.find((sheet) => {
            let code = '';
            try { code = String(codeOf(sheet) || ''); } catch (error) { code = ''; }
            return code !== '' && code.toLowerCase() === lower;
        }) || null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Answering a Link When the App Starts
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Ask a Facade Function, Quietly (undefined when it is missing or throws)
    // ------------------------------------------------------------
    function Na__LeShareLink__Ask(fn, arg) {
        if (typeof fn !== 'function') return undefined;
        try { return fn(arg); } catch (error) { return undefined; }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Settles When the Project's Drawings Are Known
    // ------------------------------------------------------------
    function Na__LeShareLink__WhenDrawings(facade) {
        if (Na__LeShareLink__Ask(facade.isDrawingsLoaded) === true) return Promise.resolve(true);
        return new Promise((resolve) => {
            const onChange = () => {
                if (Na__LeShareLink__Ask(facade.isDrawingsLoaded) !== true) return;
                window.removeEventListener(facade.drawingsEvent, onChange);
                resolve(true);
            };
            window.addEventListener(facade.drawingsEvent, onChange);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Settles When the 3D Model Is on Screen
    // ------------------------------------------------------------
    // A load that fails never settles it, and then nothing is opened: the
    // load's own error screen is what the reader needs.
    // ------------------------------------------------------------
    function Na__LeShareLink__WhenScene() {
        const canvas = document.getElementById(Na__LeShareLink__CANVAS_ID);
        if (canvas && canvas.classList.contains(Na__LeShareLink__CANVAS_SHOWN)) return Promise.resolve(true);
        return new Promise((resolve) => {
            window.addEventListener(Na__LeShareLink__SCENE_EVENT, () => resolve(true), { once : true });
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Task Later
    // ------------------------------------------------------------
    function Na__LeShareLink__NextTask() {
        return new Promise((resolve) => { window.setTimeout(resolve, 0); });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open the Drawing the Key Names, or Say Why Not
    // ------------------------------------------------------------
    async function Na__LeShareLink__Answer(facade, key) {
        await Na__LeShareLink__WhenDrawings(facade);
        if (typeof facade.whenOffered === 'function') {
            try { await facade.whenOffered(); } catch (error) { /* judged on what isAvailable says */ }   // <-- A client link: its published drawings, known first
        }
        await Na__LeShareLink__WhenScene();
        await Na__LeShareLink__NextTask();                                       // <-- The loading sequence's post-load steps run first, as before any press
        Na__LeShareLink__TakeOffAddress();

        if (Na__LeShareLink__Ask(facade.isActive) === true) return false;       // <-- A drawing tab is open already: the reader has moved on, so they stay where they are
        const say = (text) => {
            if (typeof facade.toast !== 'function') return;
            try { facade.toast(text, true); } catch (error) { /* a toast that cannot show is no reason to stop */ }
        };
        if (Na__LeShareLink__Ask(facade.isAvailable) !== true) {
            say(Na__LeShareLink__Ask(facade.isLayoutModeOn) === true ? Na__LeShareLink__MSG_GONE : Na__LeShareLink__MSG_OFF);   // <-- Switched on with no sheet left: the drawing has gone
            return false;
        }
        const sheet = Na__LeShareLink__FindSheet(key, Na__LeShareLink__Ask(facade.getSheets), facade.codeOf);
        if (!sheet) {
            say(Na__LeShareLink__MSG_GONE);
            return false;
        }
        try {
            return (await facade.enter(sheet.Sheet__Id)) === true;
        } catch (error) {
            console.error('[ValeVision3D] A shared drawing link could not open its drawing:', error);
            return false;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Answer the Key This Page Was Opened With (once per load)
    // ------------------------------------------------------------
    // facade: the loader's own functions, so this file imports nothing -
    //   isClientLink()      true on a client link (its published drawings only)
    //   isDrawingsLoaded()  the project's drawings block has been adopted
    //   drawingsEvent       the window event a load or save of that block raises
    //   isLayoutModeOn()    the project's drawings are switched on
    //   isAvailable()       the editor is offered (Layout Mode on, a sheet; on a client link, a published drawing)
    //   whenOffered()       settles when isAvailable can be answered (a client link asks the server once)
    //   isActive()          a drawing or document tab is open
    //   getSheets()         the sheets in tab order
    //   codeOf(sheet)       the sheet's short code (SK001)
    //   enter(sheetId)      opens the drawing; resolves true when it opened
    //   toast(text, error)  a message in the corner
    // Returns true when the page carried a key and it will be answered.
    // ------------------------------------------------------------
    function Na__LeShareLink__OpenOnStart(facade) {
        if (Na__LeShareLink__Armed || !facade || typeof facade.enter !== 'function') return false;
        const key = Na__LeShareLink__ReadOpenKey();
        if (!key) return false;
        Na__LeShareLink__Armed = true;                                           // <-- A client link too (v2.99.25): it opens the drawing's published copy
        void Na__LeShareLink__Answer(facade, key);
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Document Sharing Link API
    // ------------------------------------------------------------
    export {
        Na__LeShareLink__PARAM,
        Na__LeShareLink__DrawingUrl,
        Na__LeShareLink__ReadOpenKey,
        Na__LeShareLink__FindSheet,
        Na__LeShareLink__OpenOnStart
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
