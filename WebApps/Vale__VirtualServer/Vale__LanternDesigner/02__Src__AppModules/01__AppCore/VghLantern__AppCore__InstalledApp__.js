/* =============================================================================
   VGHLANTERN - APP CORE | INSTALLED APP
   =============================================================================

   FILE       : VghLantern__AppCore__InstalledApp__.js
   NAMESPACE  : VghLantern
   MODULE     : AppCore - InstalledApp
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Lantern Designer as its own installed app: launches into the
                open window, and the Install App item of the avatar menu
   CREATED    : 11-Dec-2026

   DESCRIPTION:
   - The manifest (VghLantern__Pwa__Manifest__.webmanifest) makes Lantern
     Designer an app of its own: id, start_url and scope are all
     /lantern-designer/, so Chrome and Edge install it as Vale Lantern
     Designer, never as a page of ValeVision.
   - Launching the app again (Start menu, taskbar, dock, a link) brings the
     open window to the front instead of reloading it (manifest
     launch_handler focus-existing). The browser hands each launch to this
     module through window.launchQueue:
       * a plain launch only focuses: the design on screen is untouched;
       * a launch that carries a link into the app (a query or a hash, such
         as a terms QR link) is followed. While a design is open the user is
         asked first, so a link can never take the design away unasked.
   - IsAppWindow() says whether the page is running as the installed app.
   - OfferInstall() is the avatar menu's Install App. It asks the shared Vale
     install script (window.ValeAppInstall) for the card this browser needs,
     says so when the app is already installed, and opens the illustrated
     guide in a new tab where no card can help. It resolves to one of the
     RESULT_ codes below, which the menu turns into a toast.

   -----------------------------------------------------------------------------

   WHY focus-existing AND NOT navigate-existing:
   navigate-existing (the manifest's setting until v0.10.24) reloads the open
   window at the launch URL every time the app is launched, even from the
   taskbar. focus-existing only focuses; this module follows a launch itself
   when, and only when, it carries a link.

   WHY NOT ValeAppInstall.Show() FOR EVERY BROWSER:
   Show() sends the page itself to the guide where the browser cannot install
   (Firefox on a PC) or when the page is already the installed app. Here that
   would navigate away from an open design, so those cases open the guide in
   a new tab instead.

   THE LAUNCH THAT OPENED THIS WINDOW:
   The browser also queues the launch that opened the window. It is told
   apart by its URL: the address the document was loaded at (the navigation
   timing entry), which history.replaceState cannot change.

   -----------------------------------------------------------------------------

   DEVELOPMENT LOG:
   11-Dec-2026 - Version 0.0.1 (Lantern Designer v0.10.24)
   - First version. Adam, 11-Dec-2026: "Make the lantern designer install as
     its own proper PWA App, it keeps trying to open the main vale app".

   ============================================================================= */

// =============================================================================
// REGION | Installed App Module
// =============================================================================

const VghLantern__AppCore__InstalledApp = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Display Modes of an Installed App Window
    // ------------------------------------------------------------
    const APP_DISPLAY_MODES  =  ['standalone', 'minimal-ui', 'fullscreen', 'window-controls-overlay'];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | What OfferInstall() Did
    // ------------------------------------------------------------
    const RESULT_SHOWN        =  'shown';                                     // <-- The install card is on screen
    const RESULT_GUIDE        =  'guide';                                     // <-- No card for this browser: the guide opened in a new tab
    const RESULT_INSTALLED    =  'installed';                                 // <-- Already installed (this window, or in this browser)
    const RESULT_UNAVAILABLE  =  'unavailable';                               // <-- The shared install script is not loaded
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Config Section
    // ------------------------------------------------------------
    const CONFIG_KEY    =  'VghLantern__InstalledApp__Config';
    const CONFIG_LABEL  =  'VghLantern__AppConfig__Main__.json -> VghLantern__InstalledApp__Config';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | This App's Manifest, as related_applications Names It
    // ------------------------------------------------------------
    const OWN_MANIFEST_FILE  =  'VghLantern__Pwa__Manifest__.webmanifest';     // <-- getInstalledRelatedApps answers with this url
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Address This Document Was Loaded At
    // ------------------------------------------------------------
    // The navigation timing entry keeps the loaded URL even after the page
    // rewrites its address bar (the testing server's overlay strips its own
    // parameters with history.replaceState).
    function VghLantern__InstalledApp__ReadLoadedHref() {
        try {
            var entries  =  window.performance && window.performance.getEntriesByType
                ? window.performance.getEntriesByType('navigation') : [];
            if (entries && entries.length && entries[0].name) return String(entries[0].name);
        } catch (e) { /* no navigation timing: the address at load is the next best */ }
        return window.location.href;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read One String From This Module's Config Block
    // ------------------------------------------------------------
    // key is the last stage only: 'LinkLaunchTitle' reads
    // VghLantern__InstalledApp__Config__LinkLaunchTitle.
    function VghLantern__InstalledApp__ConfigString(key) {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        var appConfig     =  StateManager ? StateManager.VghLantern__StateManager__GetAppConfig() : null;
        return ConfigLoader.VghLantern__ConfigLoader__RequireString(
            (appConfig && appConfig[CONFIG_KEY]) || {}, CONFIG_KEY + '__' + key, CONFIG_LABEL);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is This App Installed in This Browser? (a tab asking)
    // ------------------------------------------------------------
    // Chrome and Edge answer only for related_applications entries that carry
    // the app's manifest id, and only for a page inside the app's scope: the
    // manifest names itself with its id for exactly this. Elsewhere the answer
    // is simply false, and the install card takes over.
    function VghLantern__InstalledApp__IsInstalledHere() {
        if (!navigator.getInstalledRelatedApps) return Promise.resolve(false);
        return navigator.getInstalledRelatedApps().then(function(list) {
            return (list || []).some(function(app) {
                return String(app.url || '').indexOf(OWN_MANIFEST_FILE) >= 0;
            });
        }, function() { return false; });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Load Address
    // ------------------------------------------------------------
    var VghLantern__InstalledApp__LoadedHref  =  VghLantern__InstalledApp__ReadLoadedHref();
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Launches Into the Open Window
// -----------------------------------------------------------------------------

    // FUNCTION | Handle One Launch the Browser Hands Over
    // ------------------------------------------------------------
    // The browser has already focused this window before this runs, so a plain
    // launch needs nothing more.
    function VghLantern__InstalledApp__OnLaunch(launchParams) {
        var target  =  launchParams && launchParams.targetURL ? String(launchParams.targetURL) : '';
        if (!target) return;

        var targetUrl;
        try { targetUrl = new URL(target); } catch (e) { return; }
        if (targetUrl.origin !== window.location.origin) return;

        if (!targetUrl.search && !targetUrl.hash) return;                     // <-- A plain launch: focusing was all it asked for
        if (target === VghLantern__InstalledApp__LoadedHref || target === window.location.href) return;   // <-- The launch that opened this window

        var StateManager  =  window.VghLantern__AppCore__StateManager;
        var ConfirmModal  =  window.VghLantern__AppCore__ConfirmModal;
        var hasDesign     =  !!(StateManager && StateManager.VghLantern__StateManager__GetCurrentProject());
        if (!hasDesign || !ConfirmModal) {
            window.location.assign(target);
            return;
        }

        ConfirmModal.VghLantern__ConfirmModal__Show({                         // <-- Never leave an open design unasked
            Title        : VghLantern__InstalledApp__ConfigString('LinkLaunchTitle'),
            Message      : VghLantern__InstalledApp__ConfigString('LinkLaunchMessage'),
            ConfirmLabel : VghLantern__InstalledApp__ConfigString('LinkLaunchConfirmLabel'),
            CancelLabel  : VghLantern__InstalledApp__ConfigString('LinkLaunchCancelLabel'),
            OnConfirm    : function() { window.location.assign(target); }
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Take Launches From the Browser
    // ------------------------------------------------------------
    // Set at once: launches queued before the app has booted are delivered
    // the moment the consumer is set. A link launch that arrives before the
    // config has loaded is followed without the question: no design can be
    // open yet.
    function VghLantern__InstalledApp__ListenForLaunches() {
        if (!window.launchQueue || typeof window.launchQueue.setConsumer !== 'function') return;
        window.launchQueue.setConsumer(VghLantern__InstalledApp__OnLaunch);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Is This Page Running as the Installed App?
    // ------------------------------------------------------------
    function VghLantern__InstalledApp__IsAppWindow() {
        for (var i = 0; i < APP_DISPLAY_MODES.length; i++) {
            if (window.matchMedia && window.matchMedia('(display-mode: ' + APP_DISPLAY_MODES[i] + ')').matches) return true;
        }
        return window.navigator.standalone === true;                          // <-- iPhone and iPad home-screen app
    }
    // ------------------------------------------------------------


    // FUNCTION | Offer to Install the App (the avatar menu's Install App)
    // ------------------------------------------------------------
    // Resolves to RESULT_SHOWN, RESULT_GUIDE, RESULT_INSTALLED or
    // RESULT_UNAVAILABLE. Called from a menu click, so the browser allows the
    // guide's new tab.
    function VghLantern__InstalledApp__OfferInstall() {
        if (VghLantern__InstalledApp__IsAppWindow()) return Promise.resolve(RESULT_INSTALLED);

        var Install  =  window.ValeAppInstall;
        if (!Install || typeof Install.Show !== 'function') return Promise.resolve(RESULT_UNAVAILABLE);

        var kind  =  Install.Detect().kind;
        if (kind === 'none' || kind === 'installed') {
            window.open(Install.HelpUrl(), '_blank', 'noopener');             // <-- Show() would send this page to the guide, away from the design
            return Promise.resolve(RESULT_GUIDE);
        }

        if (kind !== 'native') return Promise.resolve(Install.Show() ? RESULT_SHOWN : RESULT_UNAVAILABLE);

        return VghLantern__InstalledApp__IsInstalledHere().then(function(installed) {
            if (installed) return RESULT_INSTALLED;                           // <-- Chrome and Edge make no install offer for an app already here
            return Install.Show() ? RESULT_SHOWN : RESULT_UNAVAILABLE;
        });
    }
    // ------------------------------------------------------------


    // PUBLIC API
    // ------------------------------------------------------------
    return {
        RESULT_SHOWN                                : RESULT_SHOWN,
        RESULT_GUIDE                                : RESULT_GUIDE,
        RESULT_INSTALLED                            : RESULT_INSTALLED,
        RESULT_UNAVAILABLE                          : RESULT_UNAVAILABLE,
        VghLantern__InstalledApp__IsAppWindow       : VghLantern__InstalledApp__IsAppWindow,
        VghLantern__InstalledApp__OfferInstall      : VghLantern__InstalledApp__OfferInstall,
        VghLantern__InstalledApp__ListenForLaunches : VghLantern__InstalledApp__ListenForLaunches
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__AppCore__InstalledApp  =  VghLantern__AppCore__InstalledApp;
VghLantern__AppCore__InstalledApp.VghLantern__InstalledApp__ListenForLaunches();   // <-- At load: launches queued before boot arrive now
