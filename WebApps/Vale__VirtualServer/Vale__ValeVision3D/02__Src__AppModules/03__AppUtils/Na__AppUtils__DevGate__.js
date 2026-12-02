// =============================================================================
// VALEVISION3D - APP UTILS - AUTHORING GATE
// =============================================================================
//
// FILE       : Na__AppUtils__DevGate__.js
// NAMESPACE  : Na__DevGate
// MODULE     : App Utils - Authoring Gate
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Decide whether this session may AUTHOR: the Dev Tools menu and every save
//              button ask this; the Layout Editor's editing surface asks whether it may
//              author drawings, which managers do too
// CREATED    : 12-Sep-2026
//
// DESCRIPTION:
// - AUTHORING BELONGS TO APP ADMINS. Since 06-Oct-2026 the answer comes from
//   who is signed in (the shared Vale sign-in, window.ValeUserLogin): a user at
//   permission level AppAdmin - Adam and Shane - authors; everyone else, and a
//   client opening a project link without an account, sees the read-only
//   viewer. It used to be "am I on localhost", which stopped meaning anything
//   once the app and its API moved onto one server.
// - This decides what the UI OFFERS. It is not the security: the server API
//   checks the signed-in user's level again on every write.
// - AN ADMIN CAN STILL PREVIEW THE CLIENT VIEW. ?authoring=off (or
//   Na__DevGate__Lock() in the console) locks authoring on this device, so the
//   read-only build - the Layout Editor's document viewer included - is seen
//   exactly as a client sees it; ?authoring=on (or Na__DevGate__Unlock())
//   lifts that lock again. Neither can unlock authoring for a non-admin.
// - Resolved ONCE per page load, after the sign-in has settled (index.html
//   awaits it before any module asks). Signing in or out later reloads the
//   page, so every panel is built for the right person.
// - A CLIENT LINK NEVER AUTHORS (28-Oct-2026). A page opened from a client link
//   (?project=<id>&share=<token>, 93__Feature__ClientLinks) answers "no" whoever
//   is signed in on the device, as Theia shows staff a client link's own view.
//   Na__DevGate__IsClientLink() is the one rule for "is this a client link",
//   read from the address; the Layout Editor's loader asks it too.
//
// - MANAGERS DRAW (26-Nov-2026). Adam: "Ensure James ..., Jamie ... have access to all
//   tools within the layout editor, they currently only ghet the viewer, all managers and developers
//   should have access, employees coming soon so keep them on the voewer for now".
//   Na__DevGate__IsDrawingsAuthoringEnabled() is true for anyone at DRAWINGS_LEVEL (Management) or
//   above, so managers get every Layout Editor tool while the Dev Tools menu and every other save
//   stay with app admins. A client link never draws; an admin previewing the client view does not
//   either. The server's DRAWINGS_LEVEL checks again, and holds a manager's record merge to the
//   drawing keys.
// - NAMED PEOPLE DRAW TOO (27-Nov-2026). Adam: "Ensure Martin, Nick, Tom can use the layout editor
//   full tools too", then chose a per-person grant. An Employee or above named in the server's
//   Layout Editor grants file (beside the users register) draws as a manager does. The page learns
//   it once at sign-in (Na__UserSession__Start asks the API, then Na__DevGate__SetDrawingsGrant),
//   before anything asks this gate.
//
// - STAFF AND CREATING (05-Nov-2026). Adam: "Employees should be able to create entourage and
//   foliage". Na__DevGate__IsStaff() is an Employee or above, and it is what shows them work still
//   waiting for an admin. Na__DevGate__CanCreateAssets() is that on a computer or a tablet: on a
//   phone they only look. An admin previewing the client view is neither. Again this only decides
//   what the page offers, and the server checks on every write.
//
// INTEGRATION:
// - Lock / unlock: ?authoring=off|on, or Na__DevGate__Lock() / Na__DevGate__Unlock() on window.
// - Every dev panel and save button calls Na__DevGate__IsAuthoringEnabled(); the Layout Editor,
//   the drawings save and its files call Na__DevGate__IsDrawingsAuthoringEnabled().
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 03__AppUtils/Na__AppUtils__DevGate__.js 1.1.0
// - Parity        : diverged (the same names; ValeVision's answer is the signed-in user's level)
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 2.2.3 (ValeVision3D v2.99.25)
// - A TABLET OR A PHONE NEVER AUTHORS DRAWINGS. Na__DevGate__IsDrawingsAuthoringEnabled answers false
//   on <html data-na-device="tablet|phone">, whoever is signed in, so the Drawings tab there is always
//   the read-only viewer: navigation-only 2D, no editing tools, panels or menus. Adam, 02-Dec-2026:
//   "remove tablets loading the drawing editor tools, its too cumbersome always load the viewer on
//   touchscreen and navigation only 2d mode no drawing editing tools or menus." The device kind is the
//   head script's, decided once by what the device is, so a touch laptop is a computer and keeps the
//   editor. The 3D authoring gate (IsAuthoringEnabled) is unchanged.
//
// 27-Nov-2026 - Version 2.2.2 (ValeVision3D v2.99.14)
// - Na__DevGate__SetDrawingsGrant(): a named Employee granted the Layout Editor on the server draws.
//
// 26-Nov-2026 - Version 2.2.1 (ValeVision3D v2.99.11)
// - Na__DevGate__IsDrawingsAuthoringEnabled(): managers (Management) and app admins use every
//   Layout Editor tool. Employees keep the viewer for now.
//
// 05-Nov-2026 - Version 2.2.0 (ValeVision3D v2.89.0)
// - Na__DevGate__IsStaff() and Na__DevGate__CanCreateAssets(): Employees place people and plants.
//
// 28-Oct-2026 - Version 2.1.0 (ValeVision3D v2.77.0, client links)
// - Na__DevGate__IsClientLink(): a page opened from a client link. Authoring is
//   off on one, whoever is signed in.
//
// 06-Oct-2026 - Version 2.0.0 (the move to app.valegardenhouses.com)
// - Authoring is the signed-in user's AppAdmin level, not the hostname. The
//   device switch can only lock (preview the client view), never unlock.
//
// 18-Sep-2026 - Version 1.1.0
// - Tri-state stored flag: an explicit lock closes authoring on localhost too.
//
// 12-Sep-2026 - Version 1.0.0
// - Ported from TrueVision, where it was written for plan decision TD01.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Storage Key, URL Parameter and the Authoring Level
    // ------------------------------------------------------------
    const Na__DevGate__STORAGE_KEY  = 'ValeVision3D__AuthoringLocked';           // <-- 'true' = an admin chose the client view on this device
    const Na__DevGate__URL_PARAM    = 'authoring';
    const Na__DevGate__AUTHOR_LEVEL = 'AppAdmin';                                // <-- The server's AUTHOR_LEVEL (VALEVISION3D_AUTHOR_LEVEL)
    const Na__DevGate__SHARE_PARAM  = 'share';                                   // <-- A client link's token (93__Feature__ClientLinks)
    const Na__DevGate__STAFF_LEVEL  = 'Employee';                                // <-- Who may place people and plants, the server's @Na__Auth__Require('Employee')
    const Na__DevGate__DRAWINGS_LEVEL = 'Management';                            // <-- Who may use every Layout Editor tool, the server's DRAWINGS_LEVEL (VALEVISION3D_DRAWINGS_LEVEL)
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Resolved Answer
    // ------------------------------------------------------------
    // Resolved ONCE, on first ask: a gate that changed its answer mid-session
    // would leave half the dev panels built and half not.
    // ------------------------------------------------------------
    let Na__DevGate__Resolved = null;
    let Na__DevGate__ResolvedStaff = null;
    let Na__DevGate__ResolvedDrawings = null;
    let Na__DevGate__DrawingsGrant = false;                                      // <-- The server's answer for this person (Na__DevGate__SetDrawingsGrant), set at sign-in
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Private
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is the Signed-In User an Author?
    // ------------------------------------------------------------
    function Na__DevGate__UserIsAuthor() {
        const login = window.ValeUserLogin;
        if (!login || typeof login.HasLevel !== 'function') return false;       // <-- No sign-in module: nobody authors
        try { return login.HasLevel(Na__DevGate__AUTHOR_LEVEL) === true; }
        catch (error) { return false; }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read / Write the Device Lock (wrapped: storage can throw)
    // ------------------------------------------------------------
    function Na__DevGate__IsLockedHere() {
        try { return window.localStorage.getItem(Na__DevGate__STORAGE_KEY) === 'true'; }
        catch (error) { return false; }
    }
    function Na__DevGate__WriteLock(locked) {
        try {
            if (locked) window.localStorage.setItem(Na__DevGate__STORAGE_KEY, 'true');
            else window.localStorage.removeItem(Na__DevGate__STORAGE_KEY);
            return true;
        } catch (error) { return false; }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply an ?authoring= Parameter, If Present
    // ------------------------------------------------------------
    function Na__DevGate__ApplyUrlParam() {
        try {
            const value = new URLSearchParams(window.location.search).get(Na__DevGate__URL_PARAM);
            if (value === null) return;
            const on = (value === 'on' || value === '1' || value === 'true');
            Na__DevGate__WriteLock(!on);
            console.log(`[ValeVision3D] Authoring ${on ? 'lock lifted' : 'locked (client view)'} by URL parameter on this device.`);
        } catch (error) { /* a URL that cannot be read changes nothing */ }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Was This Page Opened From a Client Link? (?project=<id>&share=<token>)
    // ------------------------------------------------------------
    // The same test as the head script that marks <html class="na-client-mode">
    // in index.html, so the styles and every module agree.
    // ------------------------------------------------------------
    function Na__DevGate__IsClientLink() {
        try {
            const params = new URLSearchParams(window.location.search);
            return !!(params.get(Na__DevGate__SHARE_PARAM) || '').trim()
                && !!(params.get('project') || params.get('project-folder') || '').trim();
        } catch (error) { return false; }
    }
    // ------------------------------------------------------------


    // FUNCTION | May This Session Author?
    // ------------------------------------------------------------
    function Na__DevGate__IsAuthoringEnabled() {
        if (Na__DevGate__Resolved !== null) return Na__DevGate__Resolved;
        if (Na__DevGate__IsClientLink()) {
            Na__DevGate__Resolved = false;                                       // <-- A client link: the client's view, whoever is signed in
            return Na__DevGate__Resolved;
        }
        Na__DevGate__ApplyUrlParam();
        const author = Na__DevGate__UserIsAuthor();
        Na__DevGate__Resolved = author && !Na__DevGate__IsLockedHere();
        if (author && !Na__DevGate__Resolved) {
            console.log('[ValeVision3D] Authoring is locked on this device: this is the client view. Run Na__DevGate__Unlock() (or ?authoring=on) and reload to author again.');
        }
        return Na__DevGate__Resolved;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is This a Tablet or a Phone? (<html data-na-device>, set in index.html's head)
    // ------------------------------------------------------------
    // Decided once, by what the device is, never by touch or size: a touch
    // laptop at high scaling is a computer (the app's one device rule).
    // ------------------------------------------------------------
    function Na__DevGate__IsHandheld() {
        const kind = document.documentElement ? document.documentElement.getAttribute('data-na-device') : null;
        return kind === 'tablet' || kind === 'phone';
    }
    // ------------------------------------------------------------


    // FUNCTION | May This Session Author Drawings? (every Layout Editor tool)
    // ------------------------------------------------------------
    // An app admin who may author, or a manager (DRAWINGS_LEVEL), not on a client
    // link, not previewing the client view on this device, and on a computer:
    // a tablet or a phone always gets the read-only viewer (Adam, 02-Dec-2026).
    // Resolved once, like the authoring answer: the editor is built for one
    // person per page load.
    // ------------------------------------------------------------
    function Na__DevGate__IsDrawingsAuthoringEnabled() {
        if (Na__DevGate__ResolvedDrawings !== null) return Na__DevGate__ResolvedDrawings;
        let drawings = false;
        if (!Na__DevGate__IsClientLink() && !Na__DevGate__IsHandheld()) {        // <-- A tablet or a phone reads, whoever is signed in
            if (Na__DevGate__IsAuthoringEnabled()) drawings = true;                 // <-- Also gives an ?authoring= parameter its say first
            else {
                const login = window.ValeUserLogin;
                try {
                    const level = !!login && typeof login.HasLevel === 'function'
                        && (login.HasLevel(Na__DevGate__DRAWINGS_LEVEL) === true || (Na__DevGate__DrawingsGrant && login.HasLevel(Na__DevGate__STAFF_LEVEL) === true));
                    drawings = level && !Na__DevGate__IsLockedHere();
                } catch (error) { drawings = false; }
            }
        }
        Na__DevGate__ResolvedDrawings = drawings;
        return drawings;
    }
    // ------------------------------------------------------------


    // FUNCTION | Hand Over the Server's Layout Editor Grant (at sign-in, before the gate is asked)
    // ------------------------------------------------------------
    function Na__DevGate__SetDrawingsGrant(granted) {
        if (Na__DevGate__ResolvedDrawings !== null) return false;                // <-- Too late: the page is already built for the first answer
        Na__DevGate__DrawingsGrant = granted === true;
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Member of Staff, Working as Themselves?
    // ------------------------------------------------------------
    // An Employee or above, not on a client link, and not an admin previewing the client view.
    // ------------------------------------------------------------
    function Na__DevGate__IsStaff() {
        if (Na__DevGate__ResolvedStaff !== null) return Na__DevGate__ResolvedStaff;
        let staff = false;
        if (!Na__DevGate__IsClientLink()) {
            Na__DevGate__IsAuthoringEnabled();                                   // <-- So an ?authoring= parameter has had its say
            const login = window.ValeUserLogin;
            try {
                staff = !!login && typeof login.HasLevel === 'function' && login.HasLevel(Na__DevGate__STAFF_LEVEL) === true && !Na__DevGate__IsLockedHere();
            } catch (error) { staff = false; }
        }
        Na__DevGate__ResolvedStaff = staff;
        return staff;
    }
    // ------------------------------------------------------------


    // FUNCTION | May This Session Place People and Plants?
    // ------------------------------------------------------------
    // Staff, on anything but a phone (<html data-na-device>, set in index.html).
    // ------------------------------------------------------------
    function Na__DevGate__CanCreateAssets() {
        return Na__DevGate__IsStaff() && document.documentElement.getAttribute('data-na-device') !== 'phone';
    }
    // ------------------------------------------------------------


    // FUNCTION | Lift / Set the Device Lock (takes effect on the next load)
    // ------------------------------------------------------------
    function Na__DevGate__Unlock() {
        const ok = Na__DevGate__WriteLock(false);
        console.log(Na__DevGate__UserIsAuthor()
            ? '[ValeVision3D] Authoring lock lifted. Reload to build the dev surfaces.'
            : '[ValeVision3D] Lock lifted, but authoring needs an app admin to be signed in.');
        return ok;
    }

    function Na__DevGate__Lock() {
        const ok = Na__DevGate__WriteLock(true);
        console.log('[ValeVision3D] Authoring locked on this device (client view). Reload to hide the dev surfaces.');
        return ok;
    }
    // ------------------------------------------------------------


    // FUNCTION | Expose the Two Switches on window for the Console
    // ------------------------------------------------------------
    function Na__DevGate__Initialize() {
        window.Na__DevGate__Unlock = Na__DevGate__Unlock;
        window.Na__DevGate__Lock   = Na__DevGate__Lock;
        Na__DevGate__IsAuthoringEnabled();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Authoring Gate API
    // ------------------------------------------------------------
    export {
        Na__DevGate__IsAuthoringEnabled,
        Na__DevGate__IsDrawingsAuthoringEnabled,
        Na__DevGate__SetDrawingsGrant,
        Na__DevGate__IsClientLink,
        Na__DevGate__IsStaff,
        Na__DevGate__CanCreateAssets,
        Na__DevGate__Unlock,
        Na__DevGate__Lock,
        Na__DevGate__Initialize
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
