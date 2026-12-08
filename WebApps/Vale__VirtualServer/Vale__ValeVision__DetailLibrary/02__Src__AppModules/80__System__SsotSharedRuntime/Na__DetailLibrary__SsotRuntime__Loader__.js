// =============================================================================
// VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: LOADER
// =============================================================================
//
// FILE       : Na__DetailLibrary__SsotRuntime__Loader__.js
// NAMESPACE  : Na__DlSsot (exports), Na__DlSsotLoad (internal)
// MODULE     : SsotSharedRuntime - Manifest & Bundle Fetching for Any Host App
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Fetch the Detail Library's SSOT manifest and one detail's
//              hydrated bundle over the Detail Library API, for the Detail
//              Library itself or any consuming app (first: the Lantern
//              Designer), with one network fetch per key per session.
// CREATED    : 08-Dec-2026
//
// -----------------------------------------------------------------------------
//
// RULES:
// - No three.js and no browser-only API beyond fetch: Node 18+ can import this
//   module (the Lantern's headless SketchUp export resolves vents in Node).
// - Same-origin cookies only (credentials: 'same-origin'). The host page is
//   served from the same origin as /detail-library/, so the signed-in user's
//   own permission level decides what the bundle may hold.
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.16 (the SSOT shared runtime)
// - Created: FetchManifest, FetchBundle (?opener=, ?lean=1, Under Review
//   for Employee and above) and ReadVersionStamp.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module State (In-Memory Cache, One Fetch per Key per Session)
// -----------------------------------------------------------------------------

    const Na__DlSsotLoad__BundleCache   = new Map();                            // <-- key -> Promise<bundle>
    const Na__DlSsotLoad__ManifestCache = new Map();                            // <-- key -> Promise<manifest>

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Trim a Base URL to No Trailing Slash ('/detail-library')
    // ------------------------------------------------------------
    function Na__DlSsotLoad__CleanBase(baseUrl) {
        const raw = (typeof baseUrl === 'string' && baseUrl.trim()) ? baseUrl.trim() : '/detail-library';
        return raw.replace(/\/+$/, '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | GET JSON With Same-Origin Cookies, Throwing a Clear Error on Failure
    // ------------------------------------------------------------
    async function Na__DlSsotLoad__GetJson(url, signal) {
        const resp = await fetch(url, {
            method      : 'GET',
            credentials : 'same-origin',
            headers     : { 'Accept' : 'application/json' },
            signal      : signal || undefined
        });
        let body = null;
        try {
            body = await resp.json();
        } catch (err) {
            body = null;
        }
        if (!resp.ok || !body || body.ok === false) {
            const why = (body && body.error) ? body.error : ('HTTP ' + resp.status);
            const error = new Error('[DlSsot] ' + url + ' failed: ' + why);
            error.status = resp.status;
            throw error;
        }
        return body;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Loader API
// -----------------------------------------------------------------------------

    // FUNCTION | Fetch the SSOT Manifest (Approved Standards, Plus Under Review for Staff)
    // ------------------------------------------------------------
    // opts : { baseUrl = '/detail-library', includeUnderReview = true,
    //          tier, series, shelf, collection (strings or arrays), signal }
    // ------------------------------------------------------------
    async function Na__DlSsot__FetchManifest(opts) {
        const o       = opts || {};
        const base    = Na__DlSsotLoad__CleanBase(o.baseUrl);
        const query   = new URLSearchParams();
        const listArg = (v) => (Array.isArray(v) ? v.join(',') : (v ? String(v) : ''));

        query.set('include_under_review', o.includeUnderReview === false ? '0' : '1');
        ['tier', 'series', 'shelf', 'collection'].forEach((k) => {
            const val = listArg(o[k]);
            if (val) query.set(k, val);
        });

        const url = base + '/api/ssot/manifest?' + query.toString();
        if (!Na__DlSsotLoad__ManifestCache.has(url)) {
            const pending = Na__DlSsotLoad__GetJson(url, o.signal).catch((err) => {
                Na__DlSsotLoad__ManifestCache.delete(url);                      // <-- A failure is never cached
                throw err;
            });
            Na__DlSsotLoad__ManifestCache.set(url, pending);
        }
        return Na__DlSsotLoad__ManifestCache.get(url);
    }
    // ------------------------------------------------------------


    // FUNCTION | One Exclude Rule as the Bundle's ?exclude= List (Contract Section 10)
    // ------------------------------------------------------------
    // Takes the same object a host passes as params.Exclude
    // ({ RefPrefixes, ValeIds }; NodeUids stay a scene-build matter) or a
    // ready list or comma string, so one rule is written once and passed twice.
    // ------------------------------------------------------------
    function Na__DlSsot__ExcludeToList(exclude) {
        if (!exclude) return [];
        if (typeof exclude === 'string') return exclude.split(',').map((s) => s.trim()).filter(Boolean);
        if (Array.isArray(exclude)) return exclude.map((s) => String(s).trim()).filter(Boolean);
        const out = [];
        (Array.isArray(exclude.RefPrefixes) ? exclude.RefPrefixes : []).forEach((p) => { if (p) out.push(String(p)); });
        (Array.isArray(exclude.ValeIds) ? exclude.ValeIds : []).forEach((v) => { if (v) out.push(String(v)); });
        return Array.from(new Set(out));
    }
    // ------------------------------------------------------------


    // FUNCTION | Fetch One Detail's Hydrated Bundle
    // ------------------------------------------------------------
    // valeId : '44_3001'
    // opts   : { baseUrl = '/detail-library', opener ('etr' | 'manual'),
    //            lean = true, includeUnderReview = true, exclude (the
    //            params.Exclude object, or a list: ?exclude=), signal, force }
    // The bundle comes back as the API sends it, plus bundle.__DlSsotBaseUrl
    // (so the scene build can resolve relative GLB URLs). It is shared by
    // every caller with the same key: treat it as read-only (the scene build
    // and the configurator never mutate it).
    // ------------------------------------------------------------
    async function Na__DlSsot__FetchBundle(valeId, opts) {
        const o = opts || {};
        if (!valeId || typeof valeId !== 'string') {
            throw new Error('[DlSsot] FetchBundle needs a Vale ID such as 44_3001');
        }
        const base   = Na__DlSsotLoad__CleanBase(o.baseUrl);
        const opener = o.opener ? String(o.opener).toLowerCase() : '';
        const lean   = o.lean !== false;
        const incUr  = o.includeUnderReview !== false;

        const exList = Na__DlSsot__ExcludeToList(o.exclude);

        const query = new URLSearchParams();
        if (opener) query.set('opener', opener);
        if (lean) query.set('lean', '1');
        if (exList.length) query.set('exclude', exList.join(','));             // <-- Contract 10.1: assets left out; pass the same rule as params.Exclude
        if (!incUr) query.set('include_under_review', '0');                     // <-- Staff see Under Review by default; a consumer may ask for Approved only
        const qs  = query.toString();
        const url = base + '/api/library/bundle/' + encodeURIComponent(valeId) + (qs ? ('?' + qs) : '');

        if (o.force) Na__DlSsotLoad__BundleCache.delete(url);
        if (!Na__DlSsotLoad__BundleCache.has(url)) {
            const pending = Na__DlSsotLoad__GetJson(url, o.signal)
                .then((bundle) => {
                    Object.defineProperty(bundle, '__DlSsotBaseUrl', {
                        value        : base,
                        enumerable   : false,                                   // <-- Never sent anywhere or copied by JSON
                        writable     : true,
                        configurable : true
                    });
                    return bundle;
                })
                .catch((err) => {
                    Na__DlSsotLoad__BundleCache.delete(url);
                    throw err;
                });
            Na__DlSsotLoad__BundleCache.set(url, pending);
        }
        return Na__DlSsotLoad__BundleCache.get(url);
    }
    // ------------------------------------------------------------


    // FUNCTION | Drop Cached Bundles and Manifests (All, or One Vale ID)
    // ------------------------------------------------------------
    function Na__DlSsot__ClearLoaderCache(valeId) {
        if (!valeId) {
            Na__DlSsotLoad__BundleCache.clear();
            Na__DlSsotLoad__ManifestCache.clear();
            return;
        }
        const tag = '/api/library/bundle/' + encodeURIComponent(valeId);
        Array.from(Na__DlSsotLoad__BundleCache.keys()).forEach((k) => {
            if (k.indexOf(tag + '?') >= 0 || k.endsWith(tag)) Na__DlSsotLoad__BundleCache.delete(k);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Read a Bundle's Version Stamp (R16)
    // ------------------------------------------------------------
    // Returns { ValeId, ContentSha256, ApprovedOn, Status, SchemaVersion }.
    // The API fills bundle.versionStamp; until it does (or for a bundle read
    // from disk), the stamp is built from what the bundle holds, with
    // ContentSha256 null so a host never mistakes it for a real hash.
    // ------------------------------------------------------------
    function Na__DlSsot__ReadVersionStamp(bundle) {
        const b  = bundle || {};
        const vs = b.versionStamp || null;
        if (vs && typeof vs === 'object') {
            return {
                ValeId        : vs.ValeId || b.detailId || null,
                ContentSha256 : vs.ContentSha256 || null,
                ApprovedOn    : vs.ApprovedOn || null,
                Status        : vs.Status || null,
                SchemaVersion : vs.SchemaVersion || null
            };
        }
        const meta  = b.itemMeta || {};
        const rec   = b.record || {};
        const ident = rec.DetailAssembly__Record__Identity || rec.DetailAsset__Record__Identity || {};
        return {
            ValeId        : b.detailId || ident.Identity__ValeId || null,
            ContentSha256 : null,
            ApprovedOn    : meta.Item__ApprovedOn || ident.Identity__ApprovedOn || null,
            Status        : meta.Item__Status || ident.Identity__Status || null,
            SchemaVersion : rec.Schema__Version || rec.DetailAssembly__Schema__Version || null
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlSsot__FetchManifest,
        Na__DlSsot__FetchBundle,
        Na__DlSsot__ClearLoaderCache,
        Na__DlSsot__ExcludeToList,
        Na__DlSsot__ReadVersionStamp
    };

// endregion -------------------------------------------------------------------
