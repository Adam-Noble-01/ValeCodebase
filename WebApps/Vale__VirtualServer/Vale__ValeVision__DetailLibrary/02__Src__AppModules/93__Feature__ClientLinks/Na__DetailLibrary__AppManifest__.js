// =============================================================================
// VALEVISION DETAIL LIBRARY - CLIENT LINKS - ONE INSTALLABLE APP PER DETAIL LINK
// =============================================================================
//
// FILE       : Na__DetailLibrary__AppManifest__.js
// NAMESPACE  : Na__DlAppManifest
// MODULE     : Feature - Client Links
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Inject the single web app manifest link before page paint: a
//              per-detail data: manifest on client share links (?detail=&share=
//              and optional &demo=) or DetailLibrary__Pwa__Manifest__.webmanifest
//              on the staff app
// CREATED    : 01-Dec-2026
//
// DESCRIPTION:
// - Avoids Safari WebKit bug 229059 (Safari caches the first <link rel="manifest">
//   for the lifetime of the page). index.html carries NO static manifest link.
// - Follows the exact pattern established in ValeVision 3D (v2.82.0) and TrueVision.
//
// =============================================================================

(function () {

    var STAFF_MANIFEST_FILE = 'DetailLibrary__Pwa__Manifest__.webmanifest';
    var ICON_192            = '/AppAssets__CommonApplicationAssets/AppIcons/Na__AppInstallability__Icon__192x192.png';
    var ICON_512            = '/AppAssets__CommonApplicationAssets/AppIcons/Na__AppInstallability__Icon__512x512.png';
    var THEME_COLOUR        = '#172b3a';
    var BG_COLOUR           = '#f5f7fa';
    var PRODUCT_NAME        = 'ValeVision Detail Library';

    function readClientParams() {
        try {
            var params = new URLSearchParams(window.location.search);
            var detail = (params.get('detail') || '').trim();
            var demo   = (params.get('demo') || '').trim();
            var share  = (params.get('share') || '').trim();
            return (detail && share) ? { detail: detail, demo: demo, share: share } : null;
        } catch (err) {
            return null;
        }
    }

    var clientLink = readClientParams();
    var linkEl     = document.createElement('link');
    linkEl.rel     = 'manifest';
    linkEl.id      = 'naDetailLibraryAppManifest';

    if (clientLink) {
        var origin   = window.location.origin;
        var startUrl = window.location.href;
        var label    = clientLink.demo ? ('Demo ' + clientLink.demo) : ('Detail ' + clientLink.detail);
        var manifest = {
            id               : startUrl,
            name             : label + ' - ' + PRODUCT_NAME,
            short_name       : label.slice(0, 12),
            description      : 'Construction detail demonstration from Vale Garden Houses.',
            start_url        : startUrl,
            scope            : origin + window.location.pathname,
            display          : 'standalone',
            background_color : BG_COLOUR,
            theme_color      : THEME_COLOUR,
            icons            : [
                { src: origin + ICON_192, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
                { src: origin + ICON_512, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
            ]
        };
        linkEl.href = 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(manifest));
    } else {
        linkEl.href = STAFF_MANIFEST_FILE;
    }

    document.head.appendChild(linkEl);

})();
