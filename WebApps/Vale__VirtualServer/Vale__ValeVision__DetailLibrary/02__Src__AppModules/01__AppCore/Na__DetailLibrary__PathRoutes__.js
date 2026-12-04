// =============================================================================
// VALEVISION DETAIL LIBRARY - PATH ROUTES (A LINK STRAIGHT INTO A TAB)
// =============================================================================
//
// FILE       : Na__DetailLibrary__PathRoutes__.js
// NAMESPACE  : Na__DlRoute
// MODULE     : AppCore - The Gallery Tab in the Address
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Read and write the gallery tab as a path, so a link opens
//              straight into a tab: /detail-library/details, /components,
//              /products, /resources and /client-demo/<demo or search>
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - WHY. Adam, 02-Dec-2026: "add url support to take you to
//   detail-library/details, detail-library/components, detail-library/products,
//   detail-library/client-demo/thenthedemoquery, detail-library/resources / So
//   you can get straight into a tab".
// - THE NAMES. Each tab has one name in the address (NA__DLROUTE__TABS), and
//   client-demos is a second name for Client Demos. The name sits right after
//   the app's own folder, so the app reads it the same at /detail-library/ (the
//   server and the PC's 8030) and at / (a testing server serving it at the top).
// - ONE MORE SEGMENT. /client-demo/DMO-64135-A1B2 opens that demonstration in
//   3D, its base detail read from api/demos/<id> (signed-in staff). Any other
//   text after a tab's name goes into the search box: /client-demo/holt lists
//   Holt's demonstrations, /products/hinge the hinges. A demonstration that does
//   not open falls back to Client Demos, searched for its id.
// - THE PAGE. The server serves index.html at every tab path (the routes file's
//   AppPaths: nginx rewrites them; ValeDev__LocalServer__.py and the testing
//   server do the same). index.html's Na__Boot__PathRouteBase sets a <base> when
//   the path is deeper than the app's folder, before its first relative address,
//   so every file still loads from the app's folder.
// - WRITING. A tab click replaces the address with its tab's path (as ?view=demos
//   did before); opening a detail keeps that path and adds ?detail= as before;
//   going back to the gallery drops the extra segment. The old ?view=demos still
//   opens Client Demos.
// - CLIENT LINKS ARE UNCHANGED: ?detail=<id>&demo=<id>&share=<token> (lesson
//   L011). A client never sees the gallery, so nothing here runs for them.
//
// INTEGRATION:
// - Na__DetailLibrary__Main__.js: Na__DlRoute__Start for the gallery's first tab
//   at boot, Na__DlRoute__Read on popstate and in ShowGallery, Na__DlRoute__TabUrl
//   and Na__DlRoute__ReplaceTab when it writes the address.
// - Keep NA__DLROUTE__TABS equal to index.html's Na__Boot__PathRouteBase list and
//   to the detaillibrary route's AppPaths in
//   Vale__VirtualServerManager/01__AppData/VirtualServerManager__UrlRoutes__.json.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 0.0.1 (Detail Library v0.6.1)
// - Initial build: Read, TabUrl, ReplaceTab, Search and Start.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // CONSTANTS | The Tab Names in the Address (name : the gallery's tab key)
    // ------------------------------------------------------------
    const NA__DLROUTE__TABS = Object.freeze({
        'details'      : 'details',
        'components'   : 'component',
        'profiles'     : 'profile',
        'products'     : 'product',
        'resources'    : 'resource',
        'client-demo'  : 'demos',
        'client-demos' : 'demos'                                               // <-- A second name: the tab reads "Client Demos"
    });

    // CONSTANTS | The One Name Each Tab Writes (the gallery's tab key : name)
    // ------------------------------------------------------------
    const NA__DLROUTE__NAME_OF = Object.freeze({
        details   : 'details',
        component : 'components',
        profile   : 'profiles',
        product   : 'products',
        resource  : 'resources',
        demos     : 'client-demo'
    });

    // CONSTANTS | A Demonstration's Id (the API's DEMO_ID_PATTERN)
    // ------------------------------------------------------------
    const NA__DLROUTE__DEMO_ID = /^DMO-[A-Z0-9_-]{3,48}$/;

    // CONSTANTS | The Address Keys a Gallery Address Never Keeps
    // ------------------------------------------------------------
    const NA__DLROUTE__VIEWER_KEYS = ['view', 'detail', 'demo', 'configure'];  // <-- share= stays: never the gallery's anyway
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reading the Address
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is This a Tab Name?
    // ------------------------------------------------------------
    function Na__DlRoute__IsName(part) {
        return Object.prototype.hasOwnProperty.call(NA__DLROUTE__TABS, part);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Split a Path Into the App's Folder, a Tab Name and One More Segment
    // ------------------------------------------------------------
    // /detail-library/client-demo/DMO-X -> { base: '/detail-library/', name: 'client-demo', more: 'DMO-X' }
    // /detail-library/details/          -> { base: '/detail-library/', name: 'details', more: '' }
    // /detail-library/?detail=21_1001   -> { base: '/detail-library/', name: '', more: '' }
    function Na__DlRoute__Split(pathname) {
        const path  = String(pathname || '/');
        const parts = path.split('/');
        if (parts.length > 1 && parts[parts.length - 1] === '') parts.pop();        // <-- A trailing slash reads as none
        const last = parts.length - 1;
        let at = -1;
        if (last >= 2 && Na__DlRoute__IsName(parts[last - 1])) at = last - 1;          // <-- A name then one more first: /components/details searches "details"
        else if (last >= 1 && Na__DlRoute__IsName(parts[last])) at = last;
        if (at < 0) return { base : path.replace(/[^/]*$/, ''), name : '', more : '' };
        return {
            base : parts.slice(0, at).join('/') + '/',
            name : parts[at],
            more : at < last ? parts[last] : ''
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Address: { base, name, tab, demoId, search } (tab null at the app's own folder)
    // ------------------------------------------------------------
    function Na__DlRoute__Read(locationLike) {
        const where = locationLike || window.location;
        const split = Na__DlRoute__Split(where.pathname);
        let more = '';
        try {
            more = decodeURIComponent(split.more || '').trim();
        } catch (error) {
            more = String(split.more || '').trim();                            // <-- A stray % reads as typed
        }
        const tab    = split.name ? NA__DLROUTE__TABS[split.name] : null;
        const demoId = (tab === 'demos' && NA__DLROUTE__DEMO_ID.test(more.toUpperCase())) ? more.toUpperCase() : '';
        return {
            base   : split.base,
            name   : split.name,
            tab    : tab,
            demoId : demoId,
            search : demoId ? '' : more
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Writing the Address
// -----------------------------------------------------------------------------

    // FUNCTION | The Address of a Gallery Tab (its path; the viewer's keys and the old view= dropped)
    // ------------------------------------------------------------
    // No tab given: the tab already in the address, without its extra segment.
    function Na__DlRoute__TabUrl(tabKey, fromUrl) {
        const url   = new URL(fromUrl ? String(fromUrl) : window.location.href);
        const split = Na__DlRoute__Split(url.pathname);
        const name  = tabKey ? (NA__DLROUTE__NAME_OF[tabKey] || '') : split.name;
        url.pathname = split.base + name;
        NA__DLROUTE__VIEWER_KEYS.forEach((key) => url.searchParams.delete(key));
        return url;
    }
    // ------------------------------------------------------------


    // FUNCTION | Show a Tab's Path Without a New History Step (a tab click, as ?view=demos did)
    // ------------------------------------------------------------
    function Na__DlRoute__ReplaceTab(tabKey) {
        const url = Na__DlRoute__TabUrl(tabKey);
        if (url.href !== window.location.href) window.history.replaceState({}, '', url.toString());
    }
    // ------------------------------------------------------------


    // FUNCTION | Put Text in the Gallery's Search Box (its own input handler filters)
    // ------------------------------------------------------------
    function Na__DlRoute__Search(text) {
        const input = document.getElementById('naDlSearchInput');                  // <-- A hook the gallery keeps
        if (!input || !text) return false;
        input.value = String(text);
        input.dispatchEvent(new Event('input', { bubbles : true }));
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Boot
// -----------------------------------------------------------------------------

    // FUNCTION | Open What the Address Names (signed-in staff, no ?detail=)
    // ------------------------------------------------------------
    // hooks.viewParam   : the old ?view= (only read when the path names no tab)
    // hooks.showGallery : async (tabKey) => shows the gallery on that tab
    // hooks.getDemo     : async (demoId) => api/demos/<id> ({ ok, demo: { baseValeId, ... } })
    // hooks.openDemo    : async (baseValeId, demoId) => opens the demonstration in 3D
    async function Na__DlRoute__Start(hooks) {
        const h     = hooks || {};
        const route = Na__DlRoute__Read();
        if (route.demoId && typeof h.getDemo === 'function' && typeof h.openDemo === 'function') {
            try {
                const resp   = await h.getDemo(route.demoId);
                const baseId = resp && resp.demo && resp.demo.baseValeId;
                if (baseId) {
                    await h.openDemo(baseId, route.demoId);
                    return route;
                }
            } catch (error) {
                console.warn('[ValeVision Detail Library] ' + route.demoId + ' did not open; showing Client Demos:', error);
            }
            route.search = route.demoId;                                       // <-- Not found or archived: the list, searched for it
        }
        const tab = route.tab || (h.viewParam === 'demos' ? 'demos' : 'details');
        await h.showGallery(tab);
        if (route.search) Na__DlRoute__Search(route.search);
        return route;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Detail Library Path Routes API
    // ------------------------------------------------------------
    export {
        NA__DLROUTE__TABS,
        Na__DlRoute__Read,
        Na__DlRoute__TabUrl,
        Na__DlRoute__ReplaceTab,
        Na__DlRoute__Search,
        Na__DlRoute__Start
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
