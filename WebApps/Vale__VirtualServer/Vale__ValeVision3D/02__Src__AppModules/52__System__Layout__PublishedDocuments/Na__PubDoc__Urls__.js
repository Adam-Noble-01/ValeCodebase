// =============================================================================
// VALEVISION3D - PUBLISHED DOCUMENTS - URLS AND FETCH
// =============================================================================
//
// FILE       : Na__PubDoc__Urls__.js
// NAMESPACE  : Na__PubDoc
// MODULE     : Published Documents - Urls and Fetch
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Turn a project-relative published path into the Vale server's read route for it and fetch it, once, with no retry a 404 could trigger
// SCHEMA REF : 02__Src__AppModules/53__Data__Layout__PublishedSchema
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - ONE ADDRESS PER FILE, AND IT IS THE VALE SERVER'S. A published document
//   lives in the project's ValeVision3D/UserData__UserGeneratedContent__Drawings/
//   06__Layout__PublishedDocuments folder on the Vale server, which nginx never
//   serves by URL (every UserData folder is denied), so every file is read
//   through the publishing API:
//     GET <api>/valevision/published/asset?project=<library id>&path=<path under the published root>
//   The route asks for a Vale sign-in, or a live client link for THAT project
//   (the client links guard, CLIENT_READ_ENDPOINTS), and nginx streams the file.
//   There is no CDN and no second copy to fall back on, so every path has one
//   address and the order question TrueVision's R2 and Pages pair raised does
//   not arise.
// - A CLIENT LINK'S TOKEN RIDES ON EVERY ADDRESS (&share=), as the client page's
//   own reads carry it: a picture the browser fetches by itself, from an
//   <image> in the sheet's markup, is let in whether or not the link's cookie
//   is sent with it.
// - A PATH OUTSIDE THE PUBLISHED ROOT is a TrueVision-style reference to a sheet
//   picture in 05__Layout__DrawingDocs__Images. It goes to the project's
//   userdata route, which only a Vale sign-in opens. This app's publisher copies
//   every sheet picture INTO the published folder (shared images, by hash), so a
//   document it publishes never names one, and a client never needs that route.
// - A 404 IS AN ANSWER, NOT A FAILURE TO RETRY. A network error or a 5xx is
//   retried once, a 404 never: the behaviour this whole system exists to
//   replace was an underlay scheduler that re-attempted an impossible render
//   forever, and repeating that shape here would be the same bug in a new folder.
// - EVERY FAILURE COMES BACK AS A VALUE, never as a throw. A caller gets
//   { Ok:false, Status, Reason } and puts the reason on the grey mask, so a
//   client looking at a blank drawing can read why.
//
// INTEGRATION:
// - Na__PubDoc__Document__ and Na__PubDoc__Measure__ are the callers; the web
//   viewer (51__System__LayoutEditor/80__Feature__WebViewer) calls FromPage once.
// - Imports Na__AppUtils__ProjectLoader (a leaf: it imports only its own
//   resilient fetch) and the published schema. Nothing else, ever - see
//   README__PublishedDocuments__.md.
// - The server's half: Server__Api/Api__ValeVision3D/ValeVision3D__Api__Published__.py
//   (published_asset).
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/52__System__Layout__PublishedDocuments/Na__PubDoc__Urls__.js
// - Source version: 1.0.0 (TrueVision3D v2.155.0; read at HEAD c25c01f3, 02-Dec-2026)
// - Ported on     : 02-Dec-2026 for ValeVision3D v2.99.25
// - Parity        : diverged - TrueVision's exports, its settings block, its one-retry rule and its
//                   failures-as-values; this app's transport
// - Divergences   :
//   - The address is the Vale server's published read route for this page's project (?project= the
//     library folder, &share= on a client link); TrueVision builds an R2 CDN address and a GitHub Pages
//     fallback through Na__AppUtils__ResolveAssetUrl and orders them by localhost.
//   - Use takes the project token verbatim (the library folder name, or whatever ?project= says: the
//     API resolves an id, a folderId or a job number alike); TrueVision takes a "<yy>/<folder>" id.
//   - A path outside the published root goes to the project's userdata route (staff only).
// - Back-port     : none.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 1.0.0 (ValeVision3D v2.99.25)
// - Created with the published reader, after TrueVision3D's 1.0.0.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    import {
        Na__AppUtils__ApiUrl,
        Na__AppUtils__GetProjectCodeFromUrl,
        Na__AppUtils__GetProjectFolderFromUrl
    } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    import { Na__PubSchema__Get } from '../53__Data__Layout__PublishedSchema/Na__PublishedSchema__Paths__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    const Na__PubDoc__ConfigUrl    = new URL('./Na__PubDoc__Config__.json', import.meta.url);
    const Na__PubDoc__ASSET_ROUTE  = 'valevision/published/asset';               // <-- ValeVision3D__Api__Published__.py (published_asset)
    const Na__PubDoc__ROOT_DEFAULT = '06__Layout__PublishedDocuments';          // <-- The schema's folders.root, when the schema has not loaded

    const Na__PubDoc__FetchF = {                                                  // <-- The built-in floor
        timeoutMs      : 20000,
        retries        : 1,
        retryDelayMs   : 700,
        dataCacheMode  : 'default',
        assetCacheMode : 'default'
    };

    let Na__PubDoc__Fetch__Setup = null;
    let Na__PubDoc__Project      = null;                                          // <-- "64481__Telfer-Smith": the token the API resolves
    let Na__PubDoc__Share        = null;                                          // <-- A client link's token, or null
    let Na__PubDoc__BaseOverride = null;                                          // <-- A test or a harness may name a base directly

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Configuration
// -----------------------------------------------------------------------------

    // FUNCTION | Read the Reader's Fetch Settings Once (never throws)
    // ------------------------------------------------------------
    async function Na__PubDoc__Urls__Ready() {
        if (Na__PubDoc__Fetch__Setup) return Na__PubDoc__Fetch__Setup;
        let block = null;
        try {
            const response = await fetch(Na__PubDoc__ConfigUrl, { cache : 'no-store' });
            if (response.ok) block = (await response.json())['PubDoc__Fetch__Config'];
        } catch (error) {
            console.warn('[ValeVision3D PubDoc] Reader config unreadable (' + error.message + '); using the built-in settings.');
        }
        Na__PubDoc__Fetch__Setup = {
            timeoutMs      : Number((block || {})['Fetch__TimeoutMs'])    || Na__PubDoc__FetchF.timeoutMs,
            retries        : Number.isInteger((block || {})['Fetch__Retries']) ? block['Fetch__Retries'] : Na__PubDoc__FetchF.retries,
            retryDelayMs   : Number((block || {})['Fetch__RetryDelayMs']) || Na__PubDoc__FetchF.retryDelayMs,
            dataCacheMode  : (block || {})['Fetch__DataCacheMode']  || Na__PubDoc__FetchF.dataCacheMode,
            assetCacheMode : (block || {})['Fetch__AssetCacheMode'] || Na__PubDoc__FetchF.assetCacheMode
        };
        return Na__PubDoc__Fetch__Setup;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Settings, Synchronously
    // ------------------------------------------------------------
    function Na__PubDoc__Urls__Setup() {
        return Na__PubDoc__Fetch__Setup || Object.assign({}, Na__PubDoc__FetchF);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Published Root's Folder Name (06__Layout__PublishedDocuments)
    // ------------------------------------------------------------
    function Na__PubDoc__Urls__Root() {
        let root = null;
        try { root = Na__PubSchema__Get().folders.root; } catch (error) { root = null; }
        return (typeof root === 'string' && root !== '') ? root : Na__PubDoc__ROOT_DEFAULT;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Which Project
// -----------------------------------------------------------------------------

    // FUNCTION | Tell This Module Which Project's Documents to Read
    // ------------------------------------------------------------
    // projectToken: the project as the API names it - the library folder
    // ("64481__Telfer-Smith"), or whatever ?project= says, which the API resolves
    // (an id, a "<year>/<folder>" folderId or a job number alike). Taken
    // verbatim. share: a client link's token, put on every address. A base,
    // when given, wins over both and is fetched directly - that is how a test
    // harness points the reader at a folder on disk.
    // ------------------------------------------------------------
    function Na__PubDoc__Urls__Use(projectToken, base, share) {
        const value = (typeof projectToken === 'string') ? projectToken.trim().replace(/^\/+|\/+$/g, '') : '';
        Na__PubDoc__Project      = value === '' ? null : value;
        Na__PubDoc__Share        = (typeof share === 'string' && share.trim() !== '') ? share.trim() : null;
        Na__PubDoc__BaseOverride = (typeof base === 'string' && base !== '') ? base.replace(/\/+$/, '') : null;
        return Na__PubDoc__Project;
    }
    // ------------------------------------------------------------


    // FUNCTION | Which Project the Reader Is Showing
    // ------------------------------------------------------------
    function Na__PubDoc__Urls__Project() {
        return Na__PubDoc__Project;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Project Off the Page
    // ------------------------------------------------------------
    // The library folder once the project loader has placed it (the API's own
    // answer), else ?project= as the address gives it; and a client link's
    // ?share= token, so the reader asks as the client page does.
    // ------------------------------------------------------------
    function Na__PubDoc__Urls__FromPage() {
        if (typeof window === 'undefined' || !window.location) return null;
        let share = null;
        try { share = new URLSearchParams(window.location.search).get('share'); } catch (error) { share = null; }
        const project = Na__AppUtils__GetProjectFolderFromUrl() || Na__AppUtils__GetProjectCodeFromUrl();
        return project ? Na__PubDoc__Urls__Use(project, null, share) : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Url Building
// -----------------------------------------------------------------------------

    // FUNCTION | Every Url a Published Path Could Be At (one here: there is no second copy)
    // ------------------------------------------------------------
    // projectRelativePath starts with the published root's folder name, as every
    // path the schema builds does ("06__Layout__PublishedDocuments/<document>/...").
    // Anything else is a TrueVision-style reference to the project's own files
    // (a sheet picture in 05__Layout__DrawingDocs__Images), read through the
    // project's userdata route, which only a Vale sign-in opens.
    // ------------------------------------------------------------
    function Na__PubDoc__Urls__For(projectRelativePath) {
        if (typeof projectRelativePath !== 'string' || projectRelativePath === '') return [];
        const path = projectRelativePath.replace(/\\/g, '/').replace(/^\/+/, '');

        if (Na__PubDoc__BaseOverride) {
            return [ Na__PubDoc__BaseOverride + '/' + path ];
        }
        if (!Na__PubDoc__Project) return [];

        const root = Na__PubDoc__Urls__Root();
        if (path.indexOf(root + '/') === 0) {
            const inside = path.slice(root.length + 1);
            let url = Na__AppUtils__ApiUrl(Na__PubDoc__ASSET_ROUTE) +
                      '?project=' + encodeURIComponent(Na__PubDoc__Project) +
                      '&path=' + encodeURIComponent(inside);
            if (Na__PubDoc__Share) url += '&share=' + encodeURIComponent(Na__PubDoc__Share);
            return [ url ];
        }
        const encoded = path.split('/').map((segment) => encodeURIComponent(segment)).join('/');   // <-- Each segment, as the project loader encodes a path
        return [ Na__AppUtils__ApiUrl('projects/' + encodeURIComponent(Na__PubDoc__Project) + '/userdata/' + encoded) ];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Fetch
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Sleep
    // ------------------------------------------------------------
    function Na__PubDoc__Wait(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Attempt at One Url, With a Timeout
    // ------------------------------------------------------------
    // Returns { Ok, Status, Response, Reason, Retryable }. Never throws. Sent
    // with the page's own cookies (same origin), so a sign-in or a client
    // link's cookie goes with it.
    // ------------------------------------------------------------
    async function Na__PubDoc__Attempt(url, cacheMode, timeoutMs) {
        const controller = (typeof AbortController === 'function') ? new AbortController() : null;
        const timer      = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
            const response = await fetch(url, {
                cache       : cacheMode,
                credentials : 'same-origin',
                signal      : controller ? controller.signal : undefined
            });
            if (timer) clearTimeout(timer);
            if (response.ok) return { Ok : true, Status : response.status, Response : response };
            return {
                Ok        : false,
                Status    : response.status,
                Reason    : response.status + ' ' + (response.statusText || 'error'),
                // A 404 IS AN ANSWER. Only a server fault is worth asking twice.
                Retryable : response.status >= 500
            };
        } catch (error) {
            if (timer) clearTimeout(timer);
            const aborted = error && error.name === 'AbortError';
            return {
                Ok        : false,
                Status    : 0,
                Reason    : aborted ? ('timed out after ' + timeoutMs + 'ms') : ('network error: ' + error.message),
                Retryable : !aborted
            };
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Fetch One Published File
    // ------------------------------------------------------------
    // as: 'json' | 'text' | 'blob' | 'response'. Returns
    // { Ok, Value, Url, Status, Reason } and NEVER throws, so a caller can put
    // the reason on the grey mask instead of dying in a promise.
    // ------------------------------------------------------------
    async function Na__PubDoc__Urls__Fetch(projectRelativePath, as, isAsset) {
        const setup = Na__PubDoc__Urls__Setup();
        const urls  = Na__PubDoc__Urls__For(projectRelativePath);
        if (urls.length === 0) {
            return { Ok : false, Status : 0, Reason : 'no project is selected, so ' + projectRelativePath + ' cannot be read' };
        }
        const cacheMode = isAsset ? setup.assetCacheMode : setup.dataCacheMode;
        let last = null;

        for (const url of urls) {
            for (let attempt = 0; attempt <= setup.retries; attempt++) {
                if (attempt > 0) await Na__PubDoc__Wait(setup.retryDelayMs);
                const got = await Na__PubDoc__Attempt(url, cacheMode, setup.timeoutMs);
                if (got.Ok) {
                    try {
                        let value = got.Response;
                        if (as === 'json') value = await got.Response.json();
                        else if (as === 'text') value = await got.Response.text();
                        else if (as === 'blob') value = await got.Response.blob();
                        return { Ok : true, Value : value, Url : url, Status : got.Status };
                    } catch (error) {
                        last = { Ok : false, Status : got.Status, Url : url,
                                 Reason : projectRelativePath + ' was downloaded but could not be read as ' + as + ' (' + error.message + ')' };
                        break;                                                    // <-- A corrupt file will not un-corrupt on a retry
                    }
                }
                last = { Ok : false, Status : got.Status, Url : url, Reason : projectRelativePath + ': ' + got.Reason };
                if (!got.Retryable) break;                                        // <-- Next url, not another go at this one
            }
        }
        return last || { Ok : false, Status : 0, Reason : 'could not read ' + projectRelativePath };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Url an <img> or <use> Should Point At
    // ------------------------------------------------------------
    // A raster goes into the document as an image element, so the browser does
    // the fetching, with the page's cookies. It gets ONE url, and its onerror is
    // where a missing tier is handled.
    // ------------------------------------------------------------
    function Na__PubDoc__Urls__Direct(projectRelativePath) {
        const urls = Na__PubDoc__Urls__For(projectRelativePath);
        return urls.length > 0 ? urls[0] : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Url for a Path, for a Caller That Wants to Fall Back Itself
    // ------------------------------------------------------------
    function Na__PubDoc__Urls__All(projectRelativePath) {
        return Na__PubDoc__Urls__For(projectRelativePath);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__PubDoc__Urls__Ready,
        Na__PubDoc__Urls__Use,
        Na__PubDoc__Urls__Project,
        Na__PubDoc__Urls__FromPage,
        Na__PubDoc__Urls__For,
        Na__PubDoc__Urls__Fetch,
        Na__PubDoc__Urls__Direct,
        Na__PubDoc__Urls__All
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
