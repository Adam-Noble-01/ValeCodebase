// =============================================================================
// VALEVISION3D - VEGETATION - GLOBAL PALETTES CLIENT
// =============================================================================
//
// FILE       : Na__Vegetation__GlobalPalettes__.js
// NAMESPACE  : Na__VegGlobalPal
// MODULE     : System - Vegetation
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Read, save, update and retire permanent global vegetation palettes
//              and palette categories through the ValeVision 3D API, falling back
//              gracefully to the static standard palettes file when offline
// CREATED    : 15-Dec-2026
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "Improve the way you make and save new palletes globally,
//   it seems that they arent saved globally? yo make a pallette and it stays
//   persitant to a project / session btu you cant save new palletts, managers and
//   admin users should be able to create and save periminant pallette types."
// - SERVER IS THE SOURCE OF TRUTH: GET /api/valevision/vegetation/palettes returns
//   every permanent global palette, the ordered list of palette categories, and
//   whether the signed-in user may save (Management and AppAdmin).
// - FALLBACK: If the API cannot be reached (for instance on a static preview or
//   before an API restart), reads 53__Vegetation__AssetLibrary's static standard
//   palettes file read-only so tools never break.
// - LIVE SYNC: After any save or delete, updates the in-memory cache and
//   dispatches na-vegetation-global-palettes-changed so every mounted Palette
//   Editor refreshes immediately.
//
// INTEGRATION:
// - Called by ../10__Ui__Panels/Na__Vegetation__PaletteEditor__.js.
// - Server blueprint: Server__Api/Api__ValeVision3D/ValeVision3D__Api__VegetationPalettes__.py.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.0.3 (ValeVision3D v2.99.57)
// - Aligned starter categories with Vegetation__Categories__Config so Trees sit
//   before Wall Vines at the bottom of the category list.
//
// 15-Dec-2026 - Version 1.0.2 (ValeVision3D v2.99.53)
// - Combined Small Shrubs and Medium Shrubs into a single Shrubs palette category.
//
// 15-Dec-2026 - Version 1.0.1 (ValeVision3D v2.99.51)
// - Ordered starter palette categories to put Bedding Plants, Small Shrubs and
//   Medium Shrubs first and Trees last, matching Vegetation__Categories__Config.
//
// 15-Dec-2026 - Version 1.0.0 (ValeVision3D v2.99.49)
// - Initial build: global palettes load, save/update, delete/retire, Management+
//   write gate and live change event.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | API URL, Dev Gate and Static Fallback Library
    // ------------------------------------------------------------
    import { Na__AppUtils__ApiUrl } from '../../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    import { Na__DevGate__IsClientLink } from '../../03__AppUtils/Na__AppUtils__DevGate__.js';
    import { Na__VegLib__LoadStandardPalettes } from './Na__Vegetation__Library__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Endpoints, Event and Default Categories
    // ------------------------------------------------------------
    const Na__VegGlobalPal__CHANGED_EVENT      = 'na-vegetation-global-palettes-changed';
    const Na__VegGlobalPal__WRITE_LEVEL        = 'Management';
    const Na__VegGlobalPal__DEFAULT_CATEGORY   = 'Mixed Borders';
    const Na__VegGlobalPal__STARTER_CATEGORIES = [
        'Bedding Plants',
        'Shrubs',
        'Mixed Borders',
        'Hedges',
        'Topiary & Accents',
        'Trees',
        'Wall Vines'
    ];
    // ------------------------------------------------------------

    // MODULE VARIABLES | Cached Global Store State
    // ------------------------------------------------------------
    const Na__VegGlobalPal__State = {
        loaded        : false,
        loading       : null,
        loadedFromApi : false,
        writable      : false,
        categories    : Na__VegGlobalPal__STARTER_CATEGORIES.slice(),
        palettes      : [],
        updatedIso    : ''
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Does the Signed-In Account Meet the Global Write Level?
    // ------------------------------------------------------------
    function Na__VegGlobalPal__UserHasLevel() {
        if (Na__DevGate__IsClientLink()) return false;
        const login = typeof window !== 'undefined' ? window.ValeUserLogin : null;
        if (!login || typeof login.HasLevel !== 'function') return false;
        try {
            return login.HasLevel(Na__VegGlobalPal__WRITE_LEVEL) === true;
        } catch (error) {
            return false;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Normalise Category List (Unique, Ordered)
    // ------------------------------------------------------------
    function Na__VegGlobalPal__MergeCategories(categories, palettes) {
        const seen = new Set();
        const out  = [];
        const add  = (raw) => {
            const clean = typeof raw === 'string' ? raw.trim() : '';
            if (!clean) return;
            const key = clean.toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            out.push(clean);
        };
        (categories || []).forEach(add);
        (palettes || []).forEach((row) => { if (row) add(row.Palette__Category); });
        Na__VegGlobalPal__STARTER_CATEGORIES.forEach(add);
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ensure Every Palette Carries a Category Label
    // ------------------------------------------------------------
    function Na__VegGlobalPal__NormalisePalettes(rows) {
        return (rows || []).filter(Boolean).map((row) => {
            const copy = Object.assign({}, row);
            if (!copy.Palette__Category || !String(copy.Palette__Category).trim()) {
                copy.Palette__Category = Na__VegGlobalPal__DEFAULT_CATEGORY;
            }
            return copy;
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Notify Mounted Palette Editors That Global Palettes Changed
    // ------------------------------------------------------------
    function Na__VegGlobalPal__Notify() {
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(Na__VegGlobalPal__CHANGED_EVENT));
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply One API Response Into the Cache
    // ------------------------------------------------------------
    function Na__VegGlobalPal__ApplyAnswer(answer, writableOverride) {
        const state = Na__VegGlobalPal__State;
        const palettes = Na__VegGlobalPal__NormalisePalettes(answer.palettes);
        state.loaded        = true;
        state.loadedFromApi = true;
        state.writable      = writableOverride !== undefined ? (writableOverride === true) : (answer.writable === true);
        state.palettes      = palettes;
        state.categories    = Na__VegGlobalPal__MergeCategories(answer.categories, palettes);
        state.updatedIso    = answer.updatedIso || '';
        return Na__VegGlobalPal__Snapshot();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Shallow Snapshot of Cached State
    // ------------------------------------------------------------
    function Na__VegGlobalPal__Snapshot() {
        const state = Na__VegGlobalPal__State;
        return {
            loaded        : state.loaded,
            loadedFromApi : state.loadedFromApi,
            writable      : state.writable && Na__VegGlobalPal__UserHasLevel(),
            categories    : state.categories.slice(),
            palettes      : state.palettes.slice(),
            updatedIso    : state.updatedIso
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Current Cached Global Palettes Snapshot (Synchronous)
    // ------------------------------------------------------------
    function Na__VegGlobalPal__Get() {
        return Na__VegGlobalPal__Snapshot();
    }
    // ------------------------------------------------------------


    // FUNCTION | May This Signed-In User Save and Manage Global Palettes?
    // ------------------------------------------------------------
    function Na__VegGlobalPal__CanWrite() {
        return Na__VegGlobalPal__State.writable === true && Na__VegGlobalPal__UserHasLevel();
    }
    // ------------------------------------------------------------


    // FUNCTION | Load Global Palettes From Server (With Static Fallback)
    // ------------------------------------------------------------
    async function Na__VegGlobalPal__Load(forceReload) {
        const state = Na__VegGlobalPal__State;
        if (state.loaded && !forceReload) return Na__VegGlobalPal__Snapshot();
        if (state.loading && !forceReload) return state.loading;

        const work = (async () => {
            const url = Na__AppUtils__ApiUrl('valevision/vegetation/palettes');
            try {
                const response = await fetch(url, { credentials : 'same-origin', cache : 'no-store' });
                const answer   = await response.json().catch(() => null);
                if (response.ok && answer && answer.status === 'ok' && Array.isArray(answer.palettes)) {
                    return Na__VegGlobalPal__ApplyAnswer(answer);
                }
            } catch (error) {
                /* Fall back to static standard palettes below */
            }

            // FALLBACK | Static standard palettes file (read-only)
            const fallback = await Na__VegLib__LoadStandardPalettes();
            state.loaded        = true;
            state.loadedFromApi = false;
            state.writable      = false;
            state.palettes      = Na__VegGlobalPal__NormalisePalettes(fallback);
            state.categories    = Na__VegGlobalPal__MergeCategories(Na__VegGlobalPal__STARTER_CATEGORIES, state.palettes);
            state.updatedIso    = '';
            return Na__VegGlobalPal__Snapshot();
        })().finally(() => {
            state.loading = null;
        });

        state.loading = work;
        return work;
    }
    // ------------------------------------------------------------


    // FUNCTION | Save a New Global Palette or Update an Existing One
    // ------------------------------------------------------------
    // Never rejects. Resolves to { ok, created, palette, error }.
    // ------------------------------------------------------------
    async function Na__VegGlobalPal__Save(palettePayload) {
        const url = Na__AppUtils__ApiUrl('valevision/vegetation/palettes/save');
        try {
            const response = await fetch(url, {
                method      : 'POST',
                credentials : 'same-origin',
                cache       : 'no-store',
                headers     : { 'Content-Type' : 'application/json' },
                body        : JSON.stringify({ palette : palettePayload })
            });
            const answer = await response.json().catch(() => null);
            if (response.ok && answer && answer.status === 'ok') {
                Na__VegGlobalPal__ApplyAnswer(answer, true);
                Na__VegGlobalPal__Notify();
                return {
                    ok      : true,
                    created : answer.created === true,
                    palette : answer.palette
                };
            }
            if (response.status === 401) {
                return { ok : false, error : 'Sign in again to save global palettes' };
            }
            if (response.status === 403) {
                return { ok : false, error : 'Only Managers and App Admins can save global palettes' };
            }
            if (response.status === 404) {
                return { ok : false, error : 'The server needs a restart to enable global palette saving' };
            }
            return { ok : false, error : (answer && answer.error) || ('Server refused (' + response.status + ')') };
        } catch (error) {
            return { ok : false, error : 'The server did not answer (' + ((error && error.message) || 'network error') + ')' };
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Retire (Remove) a Global Palette Permanently From the Global List
    // ------------------------------------------------------------
    // Never rejects. Resolves to { ok, removed, error }.
    // ------------------------------------------------------------
    async function Na__VegGlobalPal__Delete(paletteId) {
        const url = Na__AppUtils__ApiUrl('valevision/vegetation/palettes/delete');
        try {
            const response = await fetch(url, {
                method      : 'POST',
                credentials : 'same-origin',
                cache       : 'no-store',
                headers     : { 'Content-Type' : 'application/json' },
                body        : JSON.stringify({ id : paletteId })
            });
            const answer = await response.json().catch(() => null);
            if (response.ok && answer && answer.status === 'ok') {
                Na__VegGlobalPal__ApplyAnswer(answer, true);
                Na__VegGlobalPal__Notify();
                return { ok : true, removed : answer.removed };
            }
            if (response.status === 403) {
                return { ok : false, error : 'Only Managers and App Admins can remove global palettes' };
            }
            return { ok : false, error : (answer && answer.error) || ('Server refused (' + response.status + ')') };
        } catch (error) {
            return { ok : false, error : 'The server did not answer (' + ((error && error.message) || 'network error') + ')' };
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Global Vegetation Palettes API
    // ------------------------------------------------------------
    export {
        Na__VegGlobalPal__CHANGED_EVENT,
        Na__VegGlobalPal__DEFAULT_CATEGORY,
        Na__VegGlobalPal__STARTER_CATEGORIES,
        Na__VegGlobalPal__Get,
        Na__VegGlobalPal__CanWrite,
        Na__VegGlobalPal__Load,
        Na__VegGlobalPal__Save,
        Na__VegGlobalPal__Delete
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
