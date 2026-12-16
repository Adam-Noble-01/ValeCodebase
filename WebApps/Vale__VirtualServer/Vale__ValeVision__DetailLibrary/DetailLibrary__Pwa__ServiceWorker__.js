/* =============================================================================
   VALEVISION DETAIL LIBRARY - PWA SERVICE WORKER (ITS OWN INSTALLED APP)
   =============================================================================
   FILE       : DetailLibrary__Pwa__ServiceWorker__.js
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Make the Detail Library its own installable app with its own
                cache on the shared Vale origin, never showing stale code or
                stale standards, and never touching another app's caches
   CREATED    : 01-Dec-2026

   DESCRIPTION:
   - Scope: this app's route only (/detail-library/, registered from index.html
     with scope './'). ValeVision 3D (/valevision/) and the ValeVision gallery
     (/project-gallery/) keep their own workers and caches.
   - Its own caches, all named valedetaillibrary-...:
       shell  (one per release) : this app's files, the shared Vale assets and
                                  the MaxEngine modules it loads from /valevision/
       vendor (kept)            : version-locked libraries (Three.js and the
                                  rest under 04__Lib__ThirdParty__VersionLocked:
                                  the version is in the path, so a copy never
                                  goes stale)
   - Pages (the gallery, the tab paths, client demo and share links): network
     first; offline, the app's own page from the shell cache.
   - App files, shared assets and engine modules: network first, the cached
     copy only when offline (the Vale rule: never a stale build after a push).
   - Vendor files: cache first.
   - Never cached: anything that is not a GET, partial (range) requests,
     other sites, every api/ path (sign-in, records, saves, share links, CAD
     downloads), ServerData__ folders (private CAD masters) and the deploy
     stamp the shared update script reads.
   - Activate deletes only this app's own older caches (the valedetaillibrary-
     prefix): never valevision3d-, the gallery's or any other Vale app's.
   - A page can ask for the worker's version and caches (tests):
       navigator.serviceWorker.controller.postMessage({ type: 'NA__DL_SW__Info' }, [port])

   DEVELOPMENT LOG:
   16-Dec-2026 - Detail Library v0.7.18
   - NA__DL_SW__VERSION stepped to v0.7.18 (44_2006 kerb cill weather bar mill
     finish aluminium and two-step notched end extensions in RoofVentBuilder).

   11-Dec-2026 - Detail Library v0.7.17
   - NA__DL_SW__VERSION stepped to v0.7.17 (the manifest's related_applications
     entry now carries the app's id, so the install card sees an installed copy).

   08-Dec-2026 - Detail Library v0.7.16
   - NA__DL_SW__VERSION stepped to v0.7.16 (the SSOT shared runtime: the new
     80__System__SsotSharedRuntime modules, and SceneBuilder and Kinematics
     now import them), so a warm client drops the v0.7.12 shell cache on
     activate. v0.7.13 to v0.7.15 did not step it.

   08-Dec-2026 - Detail Library v0.7.12
   - NA__DL_SW__VERSION stepped to v0.7.12 (the Assembly Outliner window: four
     new 26__System__AssemblyOutliner modules, the PopOutWindow engine seam and
     Styles__AssemblyOutliner.css), so a warm client drops the v0.7.6 shell
     cache on activate. v0.7.7 to v0.7.11 did not step it.

   02-Dec-2026 - Detail Library v0.7.6
   - NA__DL_SW__VERSION stepped to v0.7.6 (Main Catalogue immutability guards vs
     editable Client Configuration Models, quick-save/revert bar on DMO-* records,
     and expanded MCP bridge hooks).

   02-Dec-2026 - Detail Library v0.7.5
   - NA__DL_SW__VERSION stepped to v0.7.5 (updated 4:3 Gallery thumbnails across
     all 58 items, regular slightly-open casement poses with zero exploded views,
     4:3 frustum framing in EngineHost, and MCP batch thumbnail baking).

   02-Dec-2026 - Detail Library v0.7.4
   - NA__DL_SW__VERSION stepped to v0.7.4 (interactive annotations: the new
     42__Feature__InteractiveAnnotations modules and Styles__Annotations.css,
     cached as app files, network first), so a warm client drops the v0.7.3
     shell cache on activate.

   02-Dec-2026 - Detail Library v0.7.3
   - NA__DL_SW__VERSION stepped to v0.7.3 (key actions to the server's activity
     ledger: the new ActivityLog module, Main.js and index.html), so a warm client
     drops the v0.7.2 shell cache on activate.

   02-Dec-2026 - Detail Library v0.7.2
   - Its own app (Adam: "make this app a proper PWA though with its own cache and
     install"). The fetch handler was network-only: it now keeps the shell and
     vendor caches above, serves the app's page offline, and never caches the
     API or private CAD. Version and cache names in one place
     (NA__DL_SW__VERSION); precache of the page, manifest and icons.

   02-Dec-2026 - Detail Library v0.7.1
   - Cache name stepped to valedetaillibrary-shell-v0.7.1 (full-bleed canvas and
     translucent panel fade).

   02-Dec-2026 - Detail Library v0.7.0
   - Cache name stepped to valedetaillibrary-shell-v0.7.0 (ValeVision 3D View
     Thumbnail Carousel, 50% idle menu fade, +20% wider panels, larger headings
     and spacing, and 26 mm Vale Ovolo sole standard).

   02-Dec-2026 - Detail Library v0.6.2
   - Cache name stepped to valedetaillibrary-shell-v0.6.2 (the window head, cill,
     windowboard and low wall trimmed to 100 mm past the frame uprights).

   02-Dec-2026 - Detail Library v0.6.1
   - Cache name stepped to valedetaillibrary-shell-v0.6.1 (the tab paths: the new
     PathRoutes module). The fetch handler stays network-only, so a tab path
     (/detail-library/components) always gets the server's own page.

   02-Dec-2026 - Detail Library v0.5.1
   - Cache name stepped to valedetaillibrary-shell-v0.5.1 for the icon and tip
     modules (UiIcons, UiTip, ShellHeader), so a warm client drops the v0.5.0
     cache on activate.
   ============================================================================= */


// -----------------------------------------------------------------------------
// REGION | Names (the version steps with every Detail Library release)
// -----------------------------------------------------------------------------

var NA__DL_SW__VERSION   = 'v0.7.18';
var NA__DL_SW__PREFIX    = 'valedetaillibrary-';                               // <-- Only caches with this prefix are ever deleted here
var NA__DL_SW__SHELL     = NA__DL_SW__PREFIX + 'shell-' + NA__DL_SW__VERSION;
var NA__DL_SW__VENDOR    = NA__DL_SW__PREFIX + 'vendor-v1';                    // <-- Kept across releases: vendor paths carry their version
var NA__DL_SW__SCOPE     = new URL(self.registration.scope).pathname;          // <-- '/detail-library/' live and on the testing servers
var NA__DL_SW__KEEP      = [NA__DL_SW__SHELL, NA__DL_SW__VENDOR];
var NA__DL_SW__PRECACHE  = [
    NA__DL_SW__SCOPE,                                                           // <-- The app's page (index.html), the offline answer for every page
    NA__DL_SW__SCOPE + 'DetailLibrary__Pwa__Manifest__.webmanifest',
    '/AppAssets__CommonApplicationAssets/AppIcons/Na__AppInstallability__Icon__192x192.png',
    '/AppAssets__CommonApplicationAssets/AppIcons/Na__AppInstallability__Icon__512x512.png',
    '/AppAssets__CommonApplicationAssets/AppIcons/Icon__MainValeIcon__.svg'
];

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Which Requests Are Whose
// -----------------------------------------------------------------------------

// HELPER FUNCTION | Never Cached Here (the network decides every time)
// ------------------------------------------------------------
function Na__DlSw__IsNeverCached(url, request) {
    var path = url.pathname;
    if (request.method !== 'GET') return true;                                  // <-- Saves, sign-in, uploads
    if (url.origin !== self.location.origin) return true;                       // <-- Fonts and other sites: the browser's own cache
    if (request.headers.has('range')) return true;                              // <-- Partial requests
    if (path.indexOf('/api/') >= 0) return true;                                // <-- Records, sign-in, saves, share links, CAD downloads
    if (path.indexOf('ServerData__') >= 0) return true;                         // <-- Private CAD masters: never in a browser cache
    if (path === '/ValeApps__DeployStamp__.json') return true;                  // <-- The shared update script's stamp: always the server's
    return false;
}

// HELPER FUNCTION | A Version-Locked Library (its version is in its path)
// ------------------------------------------------------------
function Na__DlSw__IsVendor(path) {
    return path.indexOf('/04__Lib__ThirdParty__VersionLocked/') >= 0;
}

// HELPER FUNCTION | A File This App Loads and Keeps Its Own Copy Of
// ------------------------------------------------------------
function Na__DlSw__IsAppFile(path) {
    return path.indexOf(NA__DL_SW__SCOPE) === 0 ||                              // <-- This app: code, styles, icons, Object Library records and thumbnails
           path.indexOf('/AppAssets__CommonApplicationAssets/') === 0 ||       // <-- Shared sign-in, install, update, activity, logos
           path.indexOf('/valevision/') === 0;                                  // <-- The one MaxEngine and its materials (loaded, never copied)
}

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Strategies
// -----------------------------------------------------------------------------

// HELPER FUNCTION | Keep a Copy (whole, same-origin, successful responses only)
// ------------------------------------------------------------
function Na__DlSw__Keep(cacheName, key, response) {
    if (!response || !response.ok || response.type !== 'basic' || response.status !== 200) return;
    var copy = response.clone();
    caches.open(cacheName).then(function (cache) { return cache.put(key, copy); }).catch(function () { /* quota or private mode: carry on */ });
}

// HELPER FUNCTION | Look Up in This App's Own Cache Only (caches.match would search every Vale app's caches)
// ------------------------------------------------------------
function Na__DlSw__Match(cacheName, key, options) {
    return caches.open(cacheName).then(function (cache) { return cache.match(key, options); });
}

// FUNCTION | Pages: Network First, the App's Own Page Offline
// ------------------------------------------------------------
function Na__DlSw__Page(request) {
    return fetch(request).then(function (response) {
        var type = response.headers.get('content-type') || '';
        if (!response.redirected && type.indexOf('text/html') === 0) {
            Na__DlSw__Keep(NA__DL_SW__SHELL, NA__DL_SW__SCOPE, response);       // <-- Every route serves the same page: one copy, keyed by the scope
        }
        return response;
    }).catch(function () {
        return Na__DlSw__Match(NA__DL_SW__SHELL, NA__DL_SW__SCOPE, { ignoreSearch: true }).then(function (hit) {
            return hit || new Response('<!DOCTYPE html><meta charset="utf-8"><title>Detail Library</title>' +
                '<p style="font-family:Open Sans,Arial,sans-serif;color:#172b3a;padding:40px">' +
                'The Detail Library needs a connection to open for the first time.</p>',
                { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        });
    });
}

// FUNCTION | App Files: Network First, the Cached Copy Offline
// ------------------------------------------------------------
function Na__DlSw__NetworkFirst(request, cacheName) {
    return fetch(request).then(function (response) {
        Na__DlSw__Keep(cacheName, request, response);
        return response;
    }).catch(function () {
        return Na__DlSw__Match(cacheName, request).then(function (hit) { return hit || Response.error(); });
    });
}

// FUNCTION | Vendor Files: Cache First (they never change at the same path)
// ------------------------------------------------------------
function Na__DlSw__CacheFirst(request, cacheName) {
    return caches.open(cacheName).then(function (cache) {
        return cache.match(request).then(function (hit) {
            if (hit) return hit;
            return fetch(request).then(function (response) {
                Na__DlSw__Keep(cacheName, request, response);
                return response;
            });
        });
    });
}

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Lifecycle
// -----------------------------------------------------------------------------

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(NA__DL_SW__SHELL).then(function (cache) {
            return Promise.all(NA__DL_SW__PRECACHE.map(function (path) {     // <-- One by one: a missing file never fails the install
                return fetch(new Request(path, { cache: 'reload', credentials: 'same-origin' })).then(function (response) {
                    if (response.ok && response.type === 'basic') return cache.put(path, response);
                }).catch(function () { /* offline at install: filled on first use */ });
            }));
        }).then(function () {
            return self.skipWaiting();
        })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.filter(function (key) {
                return key.indexOf(NA__DL_SW__PREFIX) === 0 && NA__DL_SW__KEEP.indexOf(key) < 0;
            }).map(function (key) {
                return caches.delete(key);
            }));
        }).then(function () {
            return self.clients.claim();
        })
    );
});

self.addEventListener('fetch', function (event) {
    var request = event.request;
    var url     = new URL(request.url);
    if (Na__DlSw__IsNeverCached(url, request)) return;
    if (request.mode === 'navigate') {
        if (url.pathname.indexOf(NA__DL_SW__SCOPE) === 0) event.respondWith(Na__DlSw__Page(request));
        return;
    }
    if (Na__DlSw__IsVendor(url.pathname)) { event.respondWith(Na__DlSw__CacheFirst(request, NA__DL_SW__VENDOR)); return; }
    if (Na__DlSw__IsAppFile(url.pathname)) { event.respondWith(Na__DlSw__NetworkFirst(request, NA__DL_SW__SHELL)); return; }
});

self.addEventListener('message', function (event) {
    var data = event.data || {};
    if (data.type !== 'NA__DL_SW__Info' || !event.ports || !event.ports[0]) return;
    var port = event.ports[0];
    caches.keys().then(function (keys) {
        port.postMessage({ version: NA__DL_SW__VERSION, scope: NA__DL_SW__SCOPE, keep: NA__DL_SW__KEEP, caches: keys });
    });
});

// endregion -------------------------------------------------------------------
