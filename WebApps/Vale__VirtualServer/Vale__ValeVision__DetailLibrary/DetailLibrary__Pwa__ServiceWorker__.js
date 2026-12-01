/* =============================================================================
   VALEVISION DETAIL LIBRARY - PWA SERVICE WORKER
   =============================================================================
   FILE       : DetailLibrary__Pwa__ServiceWorker__.js
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Scoped PWA service worker for /detail-library/ (deletes only its
                own valedetaillibrary- cache prefix on the shared Vale origin)
   CREATED    : 01-Dec-2026
   ============================================================================= */

var NA__DL_SW__PREFIX = 'valedetaillibrary-';
var NA__DL_SW__CACHE  = 'valedetaillibrary-shell-v0.3.0';

self.addEventListener('install', function (event) {
    self.skipWaiting();
    event.waitUntil(caches.open(NA__DL_SW__CACHE));
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(
                keys.filter(function (k) {
                    return k.indexOf(NA__DL_SW__PREFIX) === 0 && k !== NA__DL_SW__CACHE;
                }).map(function (k) {
                    return caches.delete(k);
                })
            );
        }).then(function () {
            return self.clients.claim();
        })
    );
});

self.addEventListener('fetch', function (event) {
    if (event.request.method !== 'GET') return;
    event.respondWith(fetch(event.request));
});
