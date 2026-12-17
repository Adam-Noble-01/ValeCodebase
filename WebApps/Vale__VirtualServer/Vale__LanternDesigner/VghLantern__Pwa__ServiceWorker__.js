/* =============================================================================
   VGHLANTERN - SERVICE WORKER (INSTALLABLE APP)
   =============================================================================

   FILE       : VghLantern__Pwa__ServiceWorker__.js
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Make Lantern Designer installable and quick to reopen, without
                ever showing a stale design
   CREATED    : 15-Oct-2026

   DESCRIPTION:
   - Scope: this app's route only (/lantern-designer/).
   - App files (and the shared /AppAssets__CommonApplicationAssets/): network
     first, the cached copy when offline.
   - Never cached: api/ (designs, sign-in, settings) and anything that is not a GET.
   - Only this worker's own caches (vghlantern-*) are ever read or deleted: the
     site is one origin for every Vale app, so it must never touch theirs.
   - The app page, the manifest and the icons are kept from the moment the
     worker installs, so the installed app always opens, even offline. It then
     shows its own "server not answering" banner instead of the browser's error.
   - Replaces the pre-server worker (Na__ServiceWorker__VghLantern.js, whose
     version token the localhost server rewrote at every start) and the 12-file
     install stack in 62__Feature__AppInstallability. Updates after a push come
     from the shared ValeShared__AppUpdate__.js and the Server Manager's deploy stamp.

   -----------------------------------------------------------------------------

   WHY cache.match ON OUR OWN CACHE, AND NEVER caches.match:
   caches.match searches EVERY cache on the origin, and app.valegardenhouses.com
   is one origin for every Vale app. A miss here was answered from ValeVision's,
   ValeVision 3D's or the Detail Library's caches: their copy of a shared asset,
   or a page of theirs. Reading only VGHLANTERN_SW_SHELL keeps this app's offline
   copy its own (the same rule as the delete in activate).

   WHY THE LAUNCH FILES ARE FETCHED WITH cache: 'reload':
   A plain fetch may be answered by the browser's HTTP cache, so the kept app
   page could be an old one. 'reload' goes to the server. A failed fetch never
   fails the install: the worker must always install, or the app stops being
   installable; the page is then kept on the next online visit instead.

   -----------------------------------------------------------------------------

   DEVELOPMENT LOG:
   17-Dec-2026 - Lantern Designer v0.10.31
   - Version token only: added Profile end-section column (with species-specific
     timber colours, light end-grain growth rings and medullary rays), live Profile
     preview inside location-map bubble popovers, upward-angled 3D mini-isometric
     Cut & Mitre diagrams with uniform 0.22 mm / 0.11 mm screen-spaced linework,
     +13% Specification Mode typography, container and SVG diagram scaling, and
     updated bespoke Factory Specification department card SVGs.
   16-Dec-2026 - Lantern Designer v0.10.30
   - Version token only: removed trailing footer arrows on Specification splash
     cards and rebuilt Wood Machine Shop, Aluminium Metalwork and Leadwork
     location plans with TrueVision-style dashed cubic S-curve spline leaders
     coding every single member instance (1:1 schedule Qty parity).
   16-Dec-2026 - Lantern Designer v0.10.29
   - Version token only: upgraded shared Vale Live Update modal (30 s polling,
     push details, pre-reload save flush, Check for Updates menu) and confirmed
     Vale Timber Shop yard stock lengths (16-Dec-2026).
   16-Dec-2026 - Lantern Designer v0.10.28
   - Version token only: factory department Specification tab overhaul (Timber Shop,
     Glass Shop, Metal Shop, Paint Shop, Pre-Assembly, Shipping), bespoke SVG icons,
     and new cutting sheet renderers.
   16-Dec-2026 - Lantern Designer v0.10.27
   - Version token only: rafter-to-ridge plumb cut, vent sash hidden in Aluminium
     Structure view, and mill-aluminium notched kerb cill weather bar extensions.
   11-Dec-2026 - Lantern Designer v0.10.26
   - Version token only: Install App says when ValeVision covers this page by design.
   11-Dec-2026 - Lantern Designer v0.10.25
   - Version token only: Install App's out-of-date ValeVision check.
   11-Dec-2026 - Lantern Designer v0.10.24
   - Reads only its own cache when offline (was caches.match: every app's caches).
   - Keeps the app page, the manifest and both icons from install; an offline
     launch, or a link with a query, opens the kept app page.

   ============================================================================= */

var VGHLANTERN_SW_VERSION = '2026-12-17-5';
var VGHLANTERN_SW_SHELL   = 'vghlantern-shell-' + VGHLANTERN_SW_VERSION;
var VGHLANTERN_SW_LAUNCH  = [                                                  // <-- Kept from install: the installed app always opens
    './',
    'VghLantern__Pwa__Manifest__.webmanifest',
    '01__AppAssets__VghLantern/Na__VghLanternApp__Icon__192x192.png',
    '01__AppAssets__VghLantern/Na__VghLanternApp__Icon__512x512.png'
];

self.addEventListener('install', function(event) {
    event.waitUntil(caches.open(VGHLANTERN_SW_SHELL).then(function(cache) {
        return Promise.all(VGHLANTERN_SW_LAUNCH.map(function(path) {
            return fetch(new Request(path, { cache: 'reload' })).then(function(res) {   // <-- Past the HTTP cache: never an old page
                if (res.ok) return cache.put(path, res);
            }).catch(function() { /* Offline at install: kept on the next online visit */ });
        }));
    }).then(function() { return self.skipWaiting(); }));
});

self.addEventListener('activate', function(event) {
    event.waitUntil(caches.keys().then(function(keys) {
        return Promise.all(keys.filter(function(k) {
            return k.indexOf('vghlantern-') === 0 && k !== VGHLANTERN_SW_SHELL;      // <-- Own caches only
        }).map(function(k) { return caches.delete(k); }));
    }).then(function() { return self.clients.claim(); }));
});

self.addEventListener('fetch', function(event) {
    var req = event.request;
    if (req.method !== 'GET') return;
    var url = new URL(req.url);
    if (url.origin !== self.location.origin) return;                          // <-- Fonts and other sites: the browser's cache
    if (url.pathname.indexOf('/api/') >= 0) return;                            // <-- Never cache the API

    var scope = new URL(self.registration.scope);
    if (url.pathname.indexOf(scope.pathname) !== 0 && url.pathname.indexOf('/AppAssets__CommonApplicationAssets/') !== 0) return;

    event.respondWith(fetch(req).then(function(res) {                          // <-- App files: network first
        if (res.ok) { var copy = res.clone(); caches.open(VGHLANTERN_SW_SHELL).then(function(c) { c.put(req, copy); }); }
        return res;
    }).catch(function() {
        return caches.open(VGHLANTERN_SW_SHELL).then(function(cache) {         // <-- This app's own copies only (see WHY above)
            return cache.match(req).then(function(hit) {
                if (hit) return hit;
                if (req.mode !== 'navigate') return Response.error();
                return cache.match(scope.href, { ignoreSearch: true }).then(function(page) {   // <-- Offline launch, or a link with a query: the app page
                    return page || Response.error();
                });
            });
        });
    }));
});
