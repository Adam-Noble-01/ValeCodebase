// =============================================================================
// VALEVISION3D - FURNISHINGS - THE ASSET LIBRARY
// =============================================================================
//
// FILE       : Na__Furnishings__Library__.js
// NAMESPACE  : Na__FurnLib
// MODULE     : System - Furnishings
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Read 55__Furnishings__AssetLibrary's index (categories and assets), the file
//              addresses of each version, and the pin a project keeps of each asset it uses
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - THE LIBRARY IS GLB PAIRS, converted from Adam's core component library by the converter
//   (vv3d_furnishings_import_skp and Na__Furnishings__BuildUtil__Library__.py). Nothing lists a
//   directory on the server, so the generated index is the only way in (plan section 4.4).
// - A PROJECT PINS THE VERSION IT USES (F06): the first time a piece of an asset is placed, that
//   asset's latest version row goes into the project's object, and every piece of it draws those
//   files from then on. A new version of the asset never changes a finished project; Update to
//   Latest moves the pin, and only an admin's save may change a pin that is already there.
// - THE INDEX IS DATA. It is read once and handed out as it is, so a caller must not write to it.
//   A pin is a real copy.
//
// FRAMES:
// - A pin's size and footprint centre are integer mm in the asset's own SketchUp axes (x across,
//   y front to back, z up), as AssetData keeps them. The scene layer converts once.
//
// INTEGRATION:
// - Used by ../03__System__SceneLayer/Na__Furnishings__Runtime__.js and the asset browser.
// - No static imports, so it runs in Node for checks.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__Entourage__Library__.js.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and Variables
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Where the Library and the App Are
    // ------------------------------------------------------------
    const Na__FurnLib__ROOT_URL  = new URL('../../../55__Furnishings__AssetLibrary/', import.meta.url);
    const Na__FurnLib__INDEX_URL = new URL('FurnishingsLibrary__Index__.json', Na__FurnLib__ROOT_URL);
    const Na__FurnLib__APP_URL   = new URL('../../../', import.meta.url);       // <-- A category's icon is named from the app's root
    // ------------------------------------------------------------

    // MODULE VARIABLES | What Has Been Read
    // ------------------------------------------------------------
    const Na__FurnLib__State = {
        indexPromise : null
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pure Functions (no page needed)
// -----------------------------------------------------------------------------

    // FUNCTION | Which Version Is Newer? Positive When a Is
    // ------------------------------------------------------------
    function Na__FurnLib__CompareVersions(a, b) {
        const pa = String(a || '0.0.0').split('.').map((part) => parseInt(part, 10) || 0);
        const pb = String(b || '0.0.0').split('.').map((part) => parseInt(part, 10) || 0);
        for (let k = 0; k < Math.max(pa.length, pb.length); k++) {
            const d = (pa[k] || 0) - (pb[k] || 0);
            if (d !== 0) return d;
        }
        return 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Version's Pin, Made from Its Index Row
    // ------------------------------------------------------------
    // Null if the row has no such version, or no mesh for it.
    // ------------------------------------------------------------
    function Na__FurnLib__PinFromRow(row, version) {
        if (!row) return null;
        const wanted = version || row.Asset__LatestVersion;
        const files = row.Asset__Versions && row.Asset__Versions[wanted];
        if (!files || !files.Version__MeshFile) return null;
        return {
            Furnishings__Pin__Version           : wanted,
            Furnishings__Pin__Name              : row.Asset__Name || row.Asset__Id,
            Furnishings__Pin__MeshFile          : files.Version__MeshFile,
            Furnishings__Pin__LineworkFile      : files.Version__LineworkFile || null,       // <-- Null when every edge is soft: the mesh alone, with profile lines (plan 4.3)
            Furnishings__Pin__ThumbnailFile     : files.Version__ThumbnailFile || '',
            Furnishings__Pin__SizeMm            : [row.Asset__WidthMm || 0, row.Asset__DepthMm || 0, row.Asset__HeightMm || 0],
            Furnishings__Pin__FootprintCentreMm : Array.isArray(row.Asset__FootprintCentreMm) ? row.Asset__FootprintCentreMm.slice(0, 2) : [0, 0]
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | A File's Address from the Library's Root
    // ------------------------------------------------------------
    function Na__FurnLib__FileUrl(relativePath) {
        return relativePath ? new URL(relativePath, Na__FurnLib__ROOT_URL).href : '';
    }
    // ------------------------------------------------------------


    // FUNCTION | An Icon's Address from the App's Root
    // ------------------------------------------------------------
    function Na__FurnLib__IconUrl(relativePath) {
        return relativePath ? new URL(relativePath, Na__FurnLib__APP_URL).href : '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Reading
// -----------------------------------------------------------------------------

    // FUNCTION | The Index: { categories, assets }, Read Once, Then Held
    // ------------------------------------------------------------
    // assets in the index's order; categories in the register's. An index with no assets yet is a
    // library waiting for its first port, not an error.
    // ------------------------------------------------------------
    function Na__FurnLib__LoadIndex() {
        if (!Na__FurnLib__State.indexPromise) {
            Na__FurnLib__State.indexPromise = fetch(Na__FurnLib__INDEX_URL)
                .then((response) => {
                    if (!response.ok) throw new Error('the furnishings library index answered ' + response.status);
                    return response.json();
                })
                .then((index) => ({
                    categories : Array.isArray(index.FurnishingsLibrary__Index__Categories) ? index.FurnishingsLibrary__Index__Categories : [],
                    assets     : Array.isArray(index.FurnishingsLibrary__Index__Assets) ? index.FurnishingsLibrary__Index__Assets : []
                }))
                .catch((error) => {
                    Na__FurnLib__State.indexPromise = null;                    // <-- A later call may retry
                    throw error;
                });
        }
        return Na__FurnLib__State.indexPromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | One Asset's Index Row, or Null
    // ------------------------------------------------------------
    async function Na__FurnLib__FindAsset(assetId) {
        const index = await Na__FurnLib__LoadIndex();
        return index.assets.find((row) => row.Asset__Id === assetId) || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Assets That Can Be Placed: Active Ones With a Mesh
    // ------------------------------------------------------------
    async function Na__FurnLib__Placeable() {
        const index = await Na__FurnLib__LoadIndex();
        return index.assets.filter((row) => (row.Asset__Status || 'Active') === 'Active' && !!Na__FurnLib__PinFromRow(row));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | A Project's Own Pins
// -----------------------------------------------------------------------------

    // FUNCTION | Pin an Asset's Latest Version in a Project's Object (Once)
    // ------------------------------------------------------------
    // Resolves true if a pin was made, false if the project already had one. Rejects if the library
    // has no placeable version of it.
    // ------------------------------------------------------------
    async function Na__FurnLib__PinAsset(sceneData, assetId) {
        const pinned = sceneData.Furnishings__SceneData__Assets;
        if (pinned[assetId]) return false;
        const pin = Na__FurnLib__PinFromRow(await Na__FurnLib__FindAsset(assetId));
        if (!pin) throw new Error('the furnishings library has no placeable ' + assetId);
        pinned[assetId] = pin;
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Pin a Project Should Draw From
    // ------------------------------------------------------------
    // Its own pin first. A saved piece with no pin falls back to the library's latest version; with
    // neither, it rejects, and the caller leaves that piece out and says so.
    // ------------------------------------------------------------
    async function Na__FurnLib__ResolvePin(sceneData, assetId) {
        const pinned = sceneData.Furnishings__SceneData__Assets[assetId];
        if (pinned && pinned.Furnishings__Pin__MeshFile) return pinned;
        const pin = Na__FurnLib__PinFromRow(await Na__FurnLib__FindAsset(assetId));
        if (!pin) throw new Error('the furnishings library has no ' + assetId);
        return pin;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is There a Newer Version Than This Project's Pin? The Newer Version, or Null
    // ------------------------------------------------------------
    async function Na__FurnLib__NewerVersion(sceneData, assetId) {
        const pinned = sceneData.Furnishings__SceneData__Assets[assetId];
        const row = await Na__FurnLib__FindAsset(assetId);
        if (!pinned || !row || !Na__FurnLib__PinFromRow(row)) return null;
        return Na__FurnLib__CompareVersions(row.Asset__LatestVersion, pinned.Furnishings__Pin__Version) > 0 ? row.Asset__LatestVersion : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Update to Latest: Move a Project's Pin to the Library's Newest Version
    // ------------------------------------------------------------
    // Resolves true if the pin moved. Only an admin's save keeps a changed pin (the server's rule).
    // ------------------------------------------------------------
    async function Na__FurnLib__UpdatePin(sceneData, assetId) {
        const newer = await Na__FurnLib__NewerVersion(sceneData, assetId);
        if (!newer) return false;
        sceneData.Furnishings__SceneData__Assets[assetId] = Na__FurnLib__PinFromRow(await Na__FurnLib__FindAsset(assetId), newer);
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Library API
    // ------------------------------------------------------------
    export {
        Na__FurnLib__CompareVersions,
        Na__FurnLib__PinFromRow,
        Na__FurnLib__FileUrl,
        Na__FurnLib__IconUrl,
        Na__FurnLib__LoadIndex,
        Na__FurnLib__FindAsset,
        Na__FurnLib__Placeable,
        Na__FurnLib__PinAsset,
        Na__FurnLib__ResolvePin,
        Na__FurnLib__NewerVersion,
        Na__FurnLib__UpdatePin
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
