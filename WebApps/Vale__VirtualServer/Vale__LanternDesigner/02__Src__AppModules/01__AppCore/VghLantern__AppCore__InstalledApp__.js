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
   - While an installed ValeVision covers this page, Install App reads
     ValeVision's live manifest. When ValeVision covers the whole site by
     design, it says that the browser will not install Lantern Designer on its
     own (WHY READ VALEVISION'S LIVE MANIFEST, below). When only an
     out-of-date copy covers it, Install App first offers to open ValeVision,
     watches until the browser has brought it up to date, then offers to
     reload this page. When ValeVision was brought up to date after this page
     loaded, Install App offers the reload straight away (WHY UPDATE
     VALEVISION FIRST, below).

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

   WHY UPDATE VALEVISION FIRST:
   Chrome and Edge never offer to install an app whose pages lie inside an
   installed app's scope: they offer "Open ValeVision app" instead.
   ValeVision's scope is the whole site: it was /project-gallery/ for a few
   hours on 11-Dec-2026, then went back to the whole site because ValeVision 3D
   opened from ValeVision showed the browser's address bar. Each computer's
   installed copy keeps the scope it last saw until one of ValeVision's own
   pages loads there and stays a few seconds; a Lantern Designer page never
   triggers that. The manifest names ValeVision in
   related_applications with its id, so getInstalledRelatedApps lists it here
   exactly while its installed copy still covers this page, and stops listing
   it once the browser has brought that copy up to date. The browser decides
   whether this page can be installed when the page loads, so the list at load
   is kept as well: covered then and not now means only a reload is needed.
   The shared install card is told the app's own manifest
   (data-app-manifest), so it never takes ValeVision's entry for Lantern
   Designer installed, nor offers to open this page in ValeVision.

   WHY READ VALEVISION'S LIVE MANIFEST:
   The list says only that ValeVision covers this page, not whether opening
   ValeVision would change that. ValeVision's live manifest does: when its
   scope covers this page, the browser will never install Lantern Designer on
   its own beside it, so Install App says so instead of sending the user to
   ValeVision for nothing. If the manifest cannot be read (offline), the same
   is said: it is the safe answer.

   -----------------------------------------------------------------------------

   DEVELOPMENT LOG:
   11-Dec-2026 - Version 0.0.3 (Lantern Designer v0.10.26)
   - ValeVision covers the whole site again, so Install App reads
     ValeVision's live manifest first: when it covers this page, an info toast
     says the browser will not install Lantern Designer on its own (new
     RESULT_COVERED). The update errand is kept for an out-of-date copy only.
     Adam, 11-Dec-2026, on the address bar over ValeVision 3D: "i want this bar
     gone".
   11-Dec-2026 - Version 0.0.2 (Lantern Designer v0.10.25)
   - Install App spots an out-of-date ValeVision that still covers this page,
     offers to open it, watches until it is up to date, then offers a reload;
     it offers the reload at once when ValeVision was brought up to date after
     this page loaded. Adam, 11-Dec-2026, after Edge kept offering "Open
     ValeVision app" on the Lantern: "Your updates did not work", then "Yes,
     build it".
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
    const RESULT_SHOWN         =  'shown';                                    // <-- The install card is on screen
    const RESULT_GUIDE         =  'guide';                                    // <-- No card for this browser: the guide opened in a new tab
    const RESULT_INSTALLED     =  'installed';                                // <-- Already installed (this window, or in this browser)
    const RESULT_UPDATE_FIRST  =  'update-first';                             // <-- An out-of-date ValeVision covers this page: asked to update it first
    const RESULT_RELOAD_FIRST  =  'reload-first';                             // <-- ValeVision was updated after this page loaded: asked to reload first
    const RESULT_COVERED       =  'covered';                                  // <-- ValeVision covers this page by design: said so, nothing to install
    const RESULT_UNAVAILABLE   =  'unavailable';                              // <-- The shared install script is not loaded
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


    // HELPER FUNCTION | This Module's Config Block
    // ------------------------------------------------------------
    function VghLantern__InstalledApp__ConfigSection() {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        var appConfig     =  StateManager ? StateManager.VghLantern__StateManager__GetAppConfig() : null;
        return (appConfig && appConfig[CONFIG_KEY]) || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read One String or Number From This Module's Config Block
    // ------------------------------------------------------------
    // key is the last stage only: 'LinkLaunchTitle' reads
    // VghLantern__InstalledApp__Config__LinkLaunchTitle.
    function VghLantern__InstalledApp__ConfigString(key) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        return ConfigLoader.VghLantern__ConfigLoader__RequireString(
            VghLantern__InstalledApp__ConfigSection(), CONFIG_KEY + '__' + key, CONFIG_LABEL);
    }

    function VghLantern__InstalledApp__ConfigNumber(key) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        return ConfigLoader.VghLantern__ConfigLoader__RequireNumber(
            VghLantern__InstalledApp__ConfigSection(), CONFIG_KEY + '__' + key, CONFIG_LABEL);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Toast in This Module's Words
    // ------------------------------------------------------------
    function VghLantern__InstalledApp__ShowToast(key, variant, lifetimeMs) {
        var Toast  =  window.VghLantern__AppNotifications__Toast;
        if (Toast) Toast.VghLantern__Toast__Show(VghLantern__InstalledApp__ConfigString(key), variant, lifetimeMs);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Installed Apps This Page Can See (Chrome and Edge)
    // ------------------------------------------------------------
    // Chrome and Edge answer only for related_applications entries that carry
    // the app's manifest id, and only for an app whose installed scope covers
    // this page. The manifest names two: Lantern Designer itself, and
    // ValeVision (WHY UPDATE VALEVISION FIRST). Elsewhere the list is empty.
    function VghLantern__InstalledApp__ReadRelatedApps() {
        if (!navigator.getInstalledRelatedApps) return Promise.resolve([]);
        return navigator.getInstalledRelatedApps().then(function(list) {
            return list || [];
        }, function() { return []; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is Lantern Designer Itself in the List?
    // ------------------------------------------------------------
    function VghLantern__InstalledApp__ListHasOwnApp(list) {
        return list.some(function(app) {
            return String(app.url || '').indexOf(OWN_MANIFEST_FILE) >= 0;
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does an Installed ValeVision Cover This Page?
    // ------------------------------------------------------------
    // Matched by its manifest id: the url in the answer is the manifest the
    // copy was installed from, which an older copy may hold under another path.
    function VghLantern__InstalledApp__ListHasCoveringApp(list) {
        if (!list.length) return false;
        var coveringId  =  VghLantern__InstalledApp__ConfigString('CoveringAppId');
        if (!coveringId) return false;
        return list.some(function(app) { return String(app.id || '') === coveringId; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does ValeVision's Live Manifest Cover This Page?
    // ------------------------------------------------------------
    // Resolves true when it does, or when it cannot be read (WHY READ
    // VALEVISION'S LIVE MANIFEST). A manifest without a scope covers its
    // start_url's folder, as the manifest standard says.
    function VghLantern__InstalledApp__LiveScopeCoversPage() {
        var manifestPath  =  VghLantern__InstalledApp__ConfigString('CoveringAppManifestUrl');
        if (!manifestPath || typeof window.fetch !== 'function') return Promise.resolve(true);

        var manifestUrl;
        try { manifestUrl = new URL(manifestPath, window.location.href).href; } catch (e) { return Promise.resolve(true); }

        return window.fetch(manifestUrl, { cache: 'no-store', credentials: 'same-origin' }).then(function(response) {
            if (!response.ok) return true;
            return response.json().then(function(manifest) {
                var scopePath  =  manifest && manifest.scope
                    ? new URL(manifest.scope, manifestUrl).pathname
                    : new URL('.', new URL((manifest && manifest.start_url) || '.', manifestUrl)).pathname;
                return new URL(window.location.href).pathname.indexOf(scopePath) === 0;
            });
        }).then(null, function() { return true; });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Load Address, the List at Load, and the Watch on ValeVision
    // ------------------------------------------------------------
    var VghLantern__InstalledApp__LoadedHref  =  VghLantern__InstalledApp__ReadLoadedHref();
    var VghLantern__InstalledApp__ListAtLoad  =  VghLantern__InstalledApp__IsAppWindow()
        ? Promise.resolve([]) : VghLantern__InstalledApp__ReadRelatedApps();  // <-- What the browser saw when it decided installability
    var VghLantern__InstalledApp__WatchTimer  =  0;                           // <-- The next check while ValeVision is brought up to date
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
// REGION | Bring an Out-of-Date ValeVision Up to Date (WHY UPDATE VALEVISION FIRST)
// -----------------------------------------------------------------------------

    // FUNCTION | Offer to Open ValeVision So the Browser Brings It Up to Date
    // ------------------------------------------------------------
    // Returns false when there is no dialog to ask with: the install card
    // then takes over as before.
    function VghLantern__InstalledApp__AskToUpdateCoveringApp() {
        var ConfirmModal  =  window.VghLantern__AppCore__ConfirmModal;
        if (!ConfirmModal) return false;

        ConfirmModal.VghLantern__ConfirmModal__Show({
            Title        : VghLantern__InstalledApp__ConfigString('UpdateFirstTitle'),
            Message      : VghLantern__InstalledApp__ConfigString('UpdateFirstMessage'),
            ConfirmLabel : VghLantern__InstalledApp__ConfigString('UpdateFirstConfirmLabel'),
            CancelLabel  : VghLantern__InstalledApp__ConfigString('UpdateFirstCancelLabel'),
            OnConfirm    : function() {                                       // <-- Runs inside the click, so the browser allows the new tab
                window.open(VghLantern__InstalledApp__ConfigString('CoveringAppUrl'), '_blank', 'noopener');
                VghLantern__InstalledApp__ShowToast('UpdateWaitingMessage', 'info');
                VghLantern__InstalledApp__WatchCoveringApp();
            }
        });
        return true;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Watch Until ValeVision No Longer Covers This Page
    // ------------------------------------------------------------
    // The browser rewrites the installed copy while one of ValeVision's pages
    // is open, in a few seconds. From then on the list comes back without it.
    // Asking again restarts the watch rather than running two.
    function VghLantern__InstalledApp__WatchCoveringApp() {
        var everyMs   =  VghLantern__InstalledApp__ConfigNumber('UpdateCheckEveryMs');
        var giveUpAt  =  Date.now() + VghLantern__InstalledApp__ConfigNumber('UpdateGiveUpAfterMs');
        if (VghLantern__InstalledApp__WatchTimer) window.clearTimeout(VghLantern__InstalledApp__WatchTimer);
        VghLantern__InstalledApp__WatchTimer  =  0;
        if (!(everyMs > 0)) return;                                           // <-- RequireNumber has already named the missing key

        function check() {
            VghLantern__InstalledApp__ReadRelatedApps().then(function(list) {
                VghLantern__InstalledApp__WatchTimer  =  0;
                if (!VghLantern__InstalledApp__ListHasCoveringApp(list)) {
                    VghLantern__InstalledApp__ShowCoveringAppUpdated();
                    return;
                }
                if (Date.now() >= giveUpAt) {
                    VghLantern__InstalledApp__ShowToast('UpdateTimeoutMessage', 'warning');
                    return;
                }
                VghLantern__InstalledApp__WatchTimer  =  window.setTimeout(check, everyMs);
            });
        }
        VghLantern__InstalledApp__WatchTimer  =  window.setTimeout(check, everyMs);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | ValeVision Is Up to Date: Offer the Reload
    // ------------------------------------------------------------
    // The browser decided at load that this page could not be installed, so
    // only a reload lets it offer Lantern Designer's own install. A dialog
    // the user is answering is never replaced: a longer toast says it instead.
    // Reload or Later is the user's choice, as with the app's update bar.
    function VghLantern__InstalledApp__ShowCoveringAppUpdated() {
        var ConfirmModal  =  window.VghLantern__AppCore__ConfirmModal;
        if (!ConfirmModal || ConfirmModal.VghLantern__ConfirmModal__IsOpen()) {
            VghLantern__InstalledApp__ShowToast('UpdatedToastMessage', 'success',
                VghLantern__InstalledApp__ConfigNumber('UpdatedToastMs'));
            return true;
        }

        ConfirmModal.VghLantern__ConfirmModal__Show({
            Title        : VghLantern__InstalledApp__ConfigString('UpdatedTitle'),
            Message      : VghLantern__InstalledApp__ConfigString('UpdatedMessage'),
            ConfirmLabel : VghLantern__InstalledApp__ConfigString('UpdatedConfirmLabel'),
            CancelLabel  : VghLantern__InstalledApp__ConfigString('UpdatedCancelLabel'),
            OnConfirm    : function() { window.location.reload(); }
        });
        return true;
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
    // Resolves to one of the RESULT_ codes. Called from a menu click, so the
    // browser allows the guide's new tab.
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

        return Promise.all([VghLantern__InstalledApp__ListAtLoad, VghLantern__InstalledApp__ReadRelatedApps()]).then(function(lists) {
            var atLoad  =  lists[0];
            var now     =  lists[1];
            if (VghLantern__InstalledApp__ListHasOwnApp(now)) return RESULT_INSTALLED;              // <-- Chrome and Edge make no install offer for an app already here
            if (VghLantern__InstalledApp__ListHasCoveringApp(now)) {                                  // <-- No install offer either while ValeVision covers this page
                return VghLantern__InstalledApp__LiveScopeCoversPage().then(function(byDesign) {
                    if (byDesign) {                                                                   // <-- Opening ValeVision would change nothing: say so
                        VghLantern__InstalledApp__ShowToast('CoveredMessage', 'info',
                            VghLantern__InstalledApp__ConfigNumber('CoveredToastMs'));
                        return RESULT_COVERED;
                    }
                    if (VghLantern__InstalledApp__AskToUpdateCoveringApp()) return RESULT_UPDATE_FIRST;
                    return Install.Show() ? RESULT_SHOWN : RESULT_UNAVAILABLE;
                });
            } else if (VghLantern__InstalledApp__ListHasCoveringApp(atLoad)) {
                if (VghLantern__InstalledApp__ShowCoveringAppUpdated()) return RESULT_RELOAD_FIRST;  // <-- Up to date since this page loaded: the browser decides at load
            }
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
        RESULT_UPDATE_FIRST                         : RESULT_UPDATE_FIRST,
        RESULT_RELOAD_FIRST                         : RESULT_RELOAD_FIRST,
        RESULT_COVERED                              : RESULT_COVERED,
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
