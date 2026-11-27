// =============================================================================
// VALEVISION3D - LAYOUT EDITOR - VIEWPORT CACHE
// =============================================================================
//
// FILE       : Na__LayoutEditor__ViewportCache__.js
// NAMESPACE  : Na__LeVpCache
// MODULE     : Layout Editor - Viewport Cache
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Load a sheet viewport's pictures and projected linework from the project's cache
//              folder on the server when another machine has already worked them out, and hold
//              what this machine works out so that it can be stored there
// CREATED    : 26-Nov-2026
//
// DESCRIPTION:
// - Adam, 26-Nov-2026: "Create a better Chaching system so when viewports in the drawing editor
//   are rendered by a machine there is a layout editor cache folder on the actual server they get
//   saved to so other users first loading dont have so much computation per page". Then: "Yes
//   build it out ... implement the robust caching strategy from your plan do step 1 first".
// - WHY. 64481 Telfer-Smith's SK001, measured on Adam's RTX 5080 and 32 cores: its four plan and
//   elevation viewports took about 23 s to work out on every machine that opened the sheet
//   (15 s of it the linework projection, 8 s the pictures), and the pictures again on every load.
//   From the cache they are about 1.5 MB to fetch and under 0.2 s to unpack.
// - THE ORDER A VIEWPORT LOOKS: what this page already holds; this device (the linework's own
//   IndexedDB copy); the drawing's baked linework asset; THIS CACHE; and only then works it out.
// - THE NAME IS THE KEY. A file is ViewportCache__<Kind>__<32 hex>.<png|json>, the hex being the
//   SHA-256 of KeyVersion, the kind, the key the frame already keeps for that layer (the drawing,
//   the model's content stamp, the window, the styles, the raster level) and the picture's pixel
//   size. So a file is never stale: when anything it depends on changes, a different name is asked
//   for. KeyVersion (the config) is the one manual lever, for a renderer change that alters a
//   picture without altering its key. A linework block is also checked as the drawing's baked
//   asset is (schema, build token, fingerprint: Na__PlStore__Deserialise) before it is used.
// - ONE LIST PER PAGE. The folder's names come down once (viewport-cache/list), so a viewport the
//   server does not have costs no request; a page whose server has no cache routes yet (the app
//   pushed before the API) turns the cache off for that page and works as it always did.
// - WHO STORES. This module holds each picture it renders (Na__LeVpCache__Held) and stores
//   nothing by itself. Na__LayoutEditor__ViewportCache__Bake__ stores what a sheet shows when an
//   admin saves (step 1), and gives this module the gate for storing straight after a render
//   (step 2, Na__LeVpCache__SetFillGate).
// - NOTHING HERE WRITES THE RECORD, and a client link never reaches the Layout Editor at all.
//
// INTEGRATION:
// - Na__LayoutEditor__Viewport2d__Frame__ (the underlay, depth fog and plants renders) and
//   Na__LayoutEditor__Viewport2d__ (Force Render) render through Na__LeVpCache__RenderPicture.
// - Na__LayoutEditor__Viewport2d__Linework__ (EnsureLinework) asks Na__LeVpCache__FetchLinework
//   before projecting, and hands every projection to Na__LeVpCache__FillLinework.
// - Na__LayoutEditor__ViewportCache__Bake__ reads Held and the known names and stores.
// - The server: Server__Api/Api__ValeVision3D/ValeVision3D__Api__ViewportCache__.py, the folder
//   <project>/ValeVision3D/ServerData__LayoutEditor__ViewportCache/.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 26-Nov-2026 - Version 0.0.2 (ValeVision3D v2.99.11)
// - Asks Na__DevGate__IsDrawingsAuthoringEnabled, not the AppAdmin gate: managers use every Layout
//   Editor tool (Adam, 26-Nov-2026).
//
// 26-Nov-2026 - Version 0.0.1
// - The names, the one list per page, fetching pictures and linework, holding renders, storing.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Project, Gate, Linework Blocks
    // ------------------------------------------------------------
    import { Na__AppUtils__ApiUrl, Na__AppUtils__InitProjectLocation } from '../../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    import { Na__DevGate__IsClientLink, Na__DevGate__IsDrawingsAuthoringEnabled } from '../../03__AppUtils/Na__AppUtils__DevGate__.js';
    import { Na__DrawData__GetProjectCode } from '../../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    import { Na__PlStore__Serialise, Na__PlStore__Deserialise } from '../../50__System__ProjectedLinework/Na__ProjectedLinework__Persistence__.js';
    import { Na__PlOwners__Has } from '../../50__System__ProjectedLinework/Na__ProjectedLinework__Owners__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Defaults (the config beside this file overrides them), Kinds, Names
    // ------------------------------------------------------------
    const Na__LeVpCache__Defaults = {
        Enabled          : true,
        KeyVersion       : '2026-11-26-a',
        FillOnRender     : false,                                               // <-- Step 2's switch: store a fresh render straight away
        MaxHeldPictures  : 48,
        RequestTimeoutMs : 20000
    };
    const Na__LeVpCache__KIND_EXTENSION = Object.freeze({ Underlay : 'png', Fog : 'png', Plants : 'png', Linework : 'json' });
    const Na__LeVpCache__NAME_PATTERN   = /^ViewportCache__(Underlay|Fog|Plants|Linework)__[0-9a-f]{32}\.(png|json)$/;
    const Na__LeVpCache__CONFIG_URL     = new URL('./Na__LayoutEditor__ViewportCache__Config__.json', import.meta.url);
    const Na__LeVpCache__LOG            = '[ValeVision3D LayoutEditor] Viewport cache:';
    // ------------------------------------------------------------

    // MODULE VARIABLES | What This Page Knows
    // ------------------------------------------------------------
    let   Na__LeVpCache__Settings      = Object.assign({}, Na__LeVpCache__Defaults);
    let   Na__LeVpCache__ConfigPromise = null;
    let   Na__LeVpCache__ListPromise   = null;
    let   Na__LeVpCache__Off           = false;                                 // <-- The server has no cache routes: this page works as before
    let   Na__LeVpCache__FillGate      = null;                                  // <-- Set by the bake module: may a fresh render be stored now?
    const Na__LeVpCache__Known         = new Set();                             // <-- Names the server has
    const Na__LeVpCache__Held          = new Map();                             // <-- name -> { kind, dataUrl, forced }: pictures rendered here
    const Na__LeVpCache__Fetching      = new Map();                             // <-- name -> Promise, so one file is fetched once
    const Na__LeVpCache__Storing       = new Map();                             // <-- name -> Promise, so one file is sent once
    const Na__LeVpCache__ForcedLines   = new Set();                             // <-- Linework cache keys a Force Render projected again
    const Na__LeVpCache__Stats         = { hits : 0, misses : 0, stored : 0, storeFailures : 0, bytesDown : 0, bytesUp : 0, lastError : null };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config, Gate and Names
// -----------------------------------------------------------------------------

    // FUNCTION | Read the Config Once (started as this module loads)
    // ------------------------------------------------------------
    function Na__LeVpCache__LoadConfig() {
        if (Na__LeVpCache__ConfigPromise) return Na__LeVpCache__ConfigPromise;
        Na__LeVpCache__ConfigPromise = fetch(Na__LeVpCache__CONFIG_URL)
            .then((response) => (response.ok ? response.json() : null))
            .then((json) => {
                if (!json) return Na__LeVpCache__Settings;
                Object.keys(json).forEach((key) => {
                    if (!key.startsWith('ViewportCache__') || key.endsWith('Description') || key.endsWith('Note')) return;
                    Na__LeVpCache__Settings[key.slice('ViewportCache__'.length)] = json[key];   // <-- ViewportCache__KeyVersion -> KeyVersion
                });
                return Na__LeVpCache__Settings;
            })
            .catch((error) => {
                console.warn(Na__LeVpCache__LOG, 'config not read, using the built-in values:', error);
                return Na__LeVpCache__Settings;
            });
        return Na__LeVpCache__ConfigPromise;
    }
    Na__LeVpCache__LoadConfig();
    // ------------------------------------------------------------


    // FUNCTION | Is the Cache On for This Page?
    // ------------------------------------------------------------
    // Off for a client link (which never opens the editor anyway), for a page with no project, when
    // the config says so, and once the server has shown it has no cache routes.
    // ------------------------------------------------------------
    async function Na__LeVpCache__IsOn() {
        await Na__LeVpCache__LoadConfig();
        if (Na__LeVpCache__Off || Na__LeVpCache__Settings.Enabled === false) return false;
        if (Na__DevGate__IsClientLink() || !Na__DrawData__GetProjectCode()) return false;
        return !!(window.crypto && window.crypto.subtle && window.TextEncoder);  // <-- SHA-256 needs a secure page: https, or localhost
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Project Folder the API Knows This Page By
    // ------------------------------------------------------------
    async function Na__LeVpCache__ProjectId() {
        const location = await Na__AppUtils__InitProjectLocation();
        const code = Na__DrawData__GetProjectCode();
        return (location && location.folder) || (typeof code === 'string' ? code.split('/').pop() : '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Route's URL (the last segment fixed, the file named in the query)
    // ------------------------------------------------------------
    async function Na__LeVpCache__Url(route, name, replace) {
        const id = await Na__LeVpCache__ProjectId();
        if (!id) return null;
        let url = Na__AppUtils__ApiUrl('projects/' + encodeURIComponent(id) + '/viewport-cache/' + route);
        if (name) url += '?name=' + encodeURIComponent(name) + (replace ? '&replace=1' : '');
        return url;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Fetch That Gives Up
    // ------------------------------------------------------------
    async function Na__LeVpCache__Fetch(url, init) {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), Na__LeVpCache__Settings.RequestTimeoutMs || 20000);
        try {
            return await fetch(url, Object.assign({ credentials : 'same-origin', signal : controller.signal }, init || {}));
        } finally {
            window.clearTimeout(timer);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | The File Name for One Layer of One Viewport
    // ------------------------------------------------------------
    // kind: Underlay, Fog, Plants or Linework. keyText: the frame's own key for that layer (for
    // linework, the projection's cache key). px: { w, h, samples } for a picture, null for linework.
    // Resolves null when the cache is off.
    // ------------------------------------------------------------
    async function Na__LeVpCache__NameFor(kind, keyText, px) {
        if (!Na__LeVpCache__KIND_EXTENSION[kind] || typeof keyText !== 'string' || !keyText) return null;
        if (!(await Na__LeVpCache__IsOn())) return null;
        const size = px ? (px.w + 'x' + px.h + 'x' + (px.samples || 0)) : '';
        const text = [ Na__LeVpCache__Settings.KeyVersion, kind, keyText, size ].join('|');
        const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
        return 'ViewportCache__' + kind + '__' + hex + '.' + Na__LeVpCache__KIND_EXTENSION[kind];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | What the Server Has
// -----------------------------------------------------------------------------

    // FUNCTION | The Folder's Names, Fetched Once per Page (again after a store run)
    // ------------------------------------------------------------
    function Na__LeVpCache__Listing(refresh) {
        if (Na__LeVpCache__ListPromise && refresh !== true) return Na__LeVpCache__ListPromise;
        Na__LeVpCache__ListPromise = (async () => {
            if (!(await Na__LeVpCache__IsOn())) return Na__LeVpCache__Known;
            const url = await Na__LeVpCache__Url('list');
            if (!url) return Na__LeVpCache__Known;
            try {
                const response = await Na__LeVpCache__Fetch(url, { cache : 'no-store' });
                const json = response.ok ? await response.json() : null;
                if (!json || !Array.isArray(json.names)) {
                    if (response.status === 404 || response.status === 405) {   // <-- A server without the routes: off for this page
                        Na__LeVpCache__Off = true;
                        console.info(Na__LeVpCache__LOG, 'this server has no viewport cache yet; every viewport is worked out here.');
                    }
                    return Na__LeVpCache__Known;
                }
                json.names.forEach((name) => { if (Na__LeVpCache__NAME_PATTERN.test(name)) Na__LeVpCache__Known.add(name); });
            } catch (error) {
                Na__LeVpCache__Stats.lastError = String(error && error.message || error);
            }
            return Na__LeVpCache__Known;
        })();
        return Na__LeVpCache__ListPromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does the Server Have This File (as far as this page knows)?
    // ------------------------------------------------------------
    async function Na__LeVpCache__Has(name) {
        if (!name) return false;
        return (await Na__LeVpCache__Listing()).has(name);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fetch One File: a Blob, or Null (a file gone since the list forgets itself)
    // ------------------------------------------------------------
    function Na__LeVpCache__FetchBlob(name) {
        if (Na__LeVpCache__Fetching.has(name)) return Na__LeVpCache__Fetching.get(name);
        const promise = (async () => {
            try {
                const url = await Na__LeVpCache__Url('file', name);
                if (!url) return null;
                const response = await Na__LeVpCache__Fetch(url);
                if (!response.ok) {
                    if (response.status === 404) Na__LeVpCache__Known.delete(name);
                    return null;
                }
                const blob = await response.blob();
                Na__LeVpCache__Stats.bytesDown += blob.size;
                return blob;
            } catch (error) {
                Na__LeVpCache__Stats.lastError = String(error && error.message || error);
                return null;
            } finally {
                Na__LeVpCache__Fetching.delete(name);
            }
        })();
        Na__LeVpCache__Fetching.set(name, promise);
        return promise;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Blob as a Data URL (what the frames and the PDF take)
    // ------------------------------------------------------------
    function Na__LeVpCache__BlobToDataUrl(blob) {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload  = () => resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Data URL as a Blob, Without fetch (a page's CSP may refuse data: there)
    // ------------------------------------------------------------
    function Na__LeVpCache__DataUrlToBlob(dataUrl) {
        const comma = typeof dataUrl === 'string' ? dataUrl.indexOf(',') : -1;
        if (comma < 0 || dataUrl.slice(0, comma).indexOf(';base64') < 0) return null;
        const binary = atob(dataUrl.slice(comma + 1));
        const bytes  = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return new Blob([ bytes ], { type : dataUrl.slice(5, dataUrl.indexOf(';')) || 'application/octet-stream' });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Storing
// -----------------------------------------------------------------------------

    // FUNCTION | Store One File on the Server (true when it is there now)
    // ------------------------------------------------------------
    // replace: a drawings author's forced render putting a wrong picture right; the server refuses it
    // from anyone else, and keeps a file it already has otherwise.
    // ------------------------------------------------------------
    function Na__LeVpCache__Store(name, body, replace) {
        if (!name || !body) return Promise.resolve(false);
        if (Na__LeVpCache__Storing.has(name)) return Na__LeVpCache__Storing.get(name);
        const promise = (async () => {
            try {
                if (!(await Na__LeVpCache__IsOn())) return false;
                const url = await Na__LeVpCache__Url('file', name, replace === true && Na__DevGate__IsDrawingsAuthoringEnabled());
                if (!url) return false;
                const type = name.endsWith('.json') ? 'application/json' : 'image/png';
                const response = await Na__LeVpCache__Fetch(url, { method : 'POST', headers : { 'Content-Type' : type }, body : body });
                const json = await response.json().catch(() => null);
                if (!response.ok || !json || json.success !== true) {
                    Na__LeVpCache__Stats.storeFailures++;
                    Na__LeVpCache__Stats.lastError = (json && json.error) || ('HTTP ' + response.status);
                    return false;
                }
                Na__LeVpCache__Known.add(name);
                if (!json.exists) {
                    Na__LeVpCache__Stats.stored++;
                    Na__LeVpCache__Stats.bytesUp += (body.size || body.length || 0);
                }
                return true;
            } catch (error) {
                Na__LeVpCache__Stats.storeFailures++;
                Na__LeVpCache__Stats.lastError = String(error && error.message || error);
                return false;
            } finally {
                Na__LeVpCache__Storing.delete(name);
            }
        })();
        Na__LeVpCache__Storing.set(name, promise);
        return promise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Store a Picture This Page Holds (the bake's and the fill's one door)
    // ------------------------------------------------------------
    async function Na__LeVpCache__StoreHeld(name) {
        const held = Na__LeVpCache__Held.get(name);
        if (!held) return false;
        if (!held.forced && (await Na__LeVpCache__Has(name))) return true;    // <-- Already there: nothing sent
        const blob = Na__LeVpCache__DataUrlToBlob(held.dataUrl);
        const done = blob ? await Na__LeVpCache__Store(name, blob, held.forced) : false;
        if (done) held.forced = false;                                          // <-- Put right once is enough
        return done;
    }
    // ------------------------------------------------------------


    // FUNCTION | Store One Drawing's Linework (serialised as the drawing's baked asset is)
    // ------------------------------------------------------------
    async function Na__LeVpCache__StoreLinework(definition, classes, fingerprint, cacheKey) {
        if (!definition || !classes || !Na__PlOwners__Has(classes) || !fingerprint || !cacheKey) return false;
        const name = await Na__LeVpCache__NameFor('Linework', cacheKey, null);
        if (!name) return false;
        const forced = Na__LeVpCache__ForcedLines.has(cacheKey);
        if (!forced && (await Na__LeVpCache__Has(name))) return true;
        const block = Na__PlStore__Serialise(definition, classes, { Fingerprint : fingerprint, Backend : 'cpu' });
        if (!block) return false;                                               // <-- Over the storage ceiling: never stored, as never baked
        const done = await Na__LeVpCache__Store(name, JSON.stringify(block), forced);
        if (done) Na__LeVpCache__ForcedLines.delete(cacheKey);
        return done;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Gate for Storing Straight After a Render (step 2; the bake module sets it)
    // ------------------------------------------------------------
    function Na__LeVpCache__SetFillGate(gate) {
        Na__LeVpCache__FillGate = (typeof gate === 'function') ? gate : null;
    }
    function Na__LeVpCache__MayFill() {
        if (Na__LeVpCache__Settings.FillOnRender !== true || !Na__LeVpCache__FillGate) return false;
        try { return Na__LeVpCache__FillGate() === true; } catch (error) { return false; }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pictures and Linework, Through the Cache
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Hold a Picture Rendered Here, Newest Last, Within MaxHeldPictures
    // ------------------------------------------------------------
    function Na__LeVpCache__Hold(name, kind, dataUrl, forced) {
        Na__LeVpCache__Held.delete(name);
        Na__LeVpCache__Held.set(name, { kind : kind, dataUrl : dataUrl, forced : forced === true });
        const most = Math.max(8, Number(Na__LeVpCache__Settings.MaxHeldPictures) || 48);
        while (Na__LeVpCache__Held.size > most) Na__LeVpCache__Held.delete(Na__LeVpCache__Held.keys().next().value);
    }
    // ------------------------------------------------------------


    // FUNCTION | One Picture Layer: From the Cache When It Is There, Else Rendered
    // ------------------------------------------------------------
    // render() is the caller's own Na__LeSnap__Render2d call, made only on a miss, and its result
    // comes back as it was, with cacheName and fromCache added. options.force: a Force Render,
    // which never reads the cache and marks what it renders for replacing.
    // ------------------------------------------------------------
    async function Na__LeVpCache__RenderPicture(kind, keyText, px, render, options) {
        const force = !!(options && options.force === true);
        let name = null;
        try { name = await Na__LeVpCache__NameFor(kind, keyText, px); } catch (error) { name = null; }
        if (name && !force && (await Na__LeVpCache__Has(name))) {
            const blob = await Na__LeVpCache__FetchBlob(name);
            const dataUrl = blob ? await Na__LeVpCache__BlobToDataUrl(blob) : null;
            if (dataUrl) {
                Na__LeVpCache__Stats.hits++;
                return { dataUrl : dataUrl, widthPx : px ? px.w : null, heightPx : px ? px.h : null, cacheName : name, fromCache : true };
            }
        }
        const result = await render();
        if (result && result.dataUrl && name) {
            if (!force) Na__LeVpCache__Stats.misses++;
            Na__LeVpCache__Hold(name, kind, result.dataUrl, force);
            result.cacheName = name;
            result.fromCache = false;
            if (Na__LeVpCache__MayFill()) void Na__LeVpCache__StoreHeld(name);  // <-- Step 2: the next person loads it
        }
        return result;
    }
    // ------------------------------------------------------------


    // FUNCTION | One Drawing's Linework From the Cache (null when it is not there or not right)
    // ------------------------------------------------------------
    async function Na__LeVpCache__FetchLinework(definition, fingerprint, cacheKey) {
        if (!definition || !fingerprint || !cacheKey) return null;
        let name = null;
        try { name = await Na__LeVpCache__NameFor('Linework', cacheKey, null); } catch (error) { name = null; }
        if (!name || !(await Na__LeVpCache__Has(name))) return null;
        const blob = await Na__LeVpCache__FetchBlob(name);
        if (!blob) return null;
        let classes = null;
        try { classes = Na__PlStore__Deserialise(JSON.parse(await blob.text()), fingerprint); } catch (error) { classes = null; }
        if (!classes || !Na__PlOwners__Has(classes)) return null;               // <-- Refused as a stale baked asset is: worked out afresh
        Na__LeVpCache__Stats.hits++;
        return classes;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Projection Made Here: Remember a Forced One, Store It Now When Step 2 Allows
    // ------------------------------------------------------------
    function Na__LeVpCache__FillLinework(definition, classes, fingerprint, cacheKey, forced) {
        if (!cacheKey) return;
        if (forced === true) Na__LeVpCache__ForcedLines.add(cacheKey);
        else Na__LeVpCache__Stats.misses++;
        if (Na__LeVpCache__MayFill()) void Na__LeVpCache__StoreLinework(definition, classes, fingerprint, cacheKey);
    }
    // ------------------------------------------------------------


    // FUNCTION | What This Page Has Done (the Dev menu, the MCP server)
    // ------------------------------------------------------------
    function Na__LeVpCache__GetStats() {
        return Object.assign({ on : !Na__LeVpCache__Off && Na__LeVpCache__Settings.Enabled !== false, known : Na__LeVpCache__Known.size,
                               held : Na__LeVpCache__Held.size, fillOnRender : Na__LeVpCache__Settings.FillOnRender === true,
                               keyVersion : Na__LeVpCache__Settings.KeyVersion }, Na__LeVpCache__Stats);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Layout Editor Viewport Cache API
    // ------------------------------------------------------------
    export {
        Na__LeVpCache__LoadConfig,
        Na__LeVpCache__IsOn,
        Na__LeVpCache__NameFor,
        Na__LeVpCache__Listing,
        Na__LeVpCache__Has,
        Na__LeVpCache__Held,
        Na__LeVpCache__Store,
        Na__LeVpCache__StoreHeld,
        Na__LeVpCache__StoreLinework,
        Na__LeVpCache__SetFillGate,
        Na__LeVpCache__RenderPicture,
        Na__LeVpCache__FetchLinework,
        Na__LeVpCache__FillLinework,
        Na__LeVpCache__GetStats
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
