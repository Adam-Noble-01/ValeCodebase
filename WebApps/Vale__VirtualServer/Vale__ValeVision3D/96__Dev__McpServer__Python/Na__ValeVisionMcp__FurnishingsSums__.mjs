// =============================================================================
// VALEVISION 3D MCP - THE APP'S OWN SUMS FOR A PROJECT'S FURNISHINGS, IN NODE
// =============================================================================
//
// FILE       : Na__ValeVisionMcp__FurnishingsSums__.mjs
// PURPOSE    : Lay a project's Furnishings__SceneData over the app's defaults, make any changes
//              asked for with the app's own functions, and say where each piece stands
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - NO COPY OF THE SUMS. It imports the app's Na__Furnishings__SceneData__.js (lay over the
//   defaults, next uid, the turn rule), Na__Furnishings__Library__.js (pins, versions, Update to
//   Latest) and Na__Furnishings__SceneLayer__.js (the footprint and the insertion point that puts a
//   footprint's centre on a spot). So a piece placed here stands exactly where the page puts it.
// - TWO THINGS THE PAGE HAS AND NODE DOES NOT, given here and nowhere else:
//   1. 'three', from the app's import map: resolved to the app's vendored copy by a loader hook;
//   2. fetch of a file: address, which the library module uses to read its index: answered from disk.
// - A CHANGE NAMES A SPOT EITHER WAY: position_mm is the insertion point as saved, centre_mm is where
//   the footprint's centre goes (what a person sees). Replace keeps the centre and the turn, as the
//   page's right-click Replace does.
//
// INPUT, on stdin:  { "sceneData": {...} | null, "appDir": "...", "ops": {...} | null }
// OUTPUT, on stdout: { "normalised": {...}, "items": [...], "pins": [...], "pinned": [...], "updated": [...] }
// A REFUSAL, on stderr as one JSON line { "error", "hint" }, exit code 2.
//
// FRAMES:
// - Positions are integer mm in three.js axes, Y up, as saved. RotationDeg turns about +Y,
//   counter-clockwise seen from above. Pin sizes are SketchUp axes: width, depth, height.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.67)
// - Reads and writes per-piece freeze-off state (Furnishings__Item__Hidden / hidden).
//
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
// - Initial build, after Na__ValeVisionMcp__EntourageSums__.mjs.
//
// =============================================================================

import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';


// -----------------------------------------------------------------------------
// REGION | What the Page Has and Node Does Not
// -----------------------------------------------------------------------------

const input    = JSON.parse(readFileSync(0, 'utf8'));
const appDir   = input.appDir;
const furnDir  = join(appDir, '02__Src__AppModules', '19__System__Furnishings');
const libDir   = join(appDir, '55__Furnishings__AssetLibrary');
const threeUrl = pathToFileURL(join(appDir, '04__Lib__ThirdParty__VersionLocked', '01__Vendor__ThreeJs__v0.184.0', 'build', 'three.module.js')).href;

const hook = 'export async function resolve(specifier, context, next) {'
           + ' if (specifier === "three") return { url : ' + JSON.stringify(threeUrl) + ', shortCircuit : true };'
           + ' return next(specifier, context); }';
register('data:text/javascript,' + encodeURIComponent(hook));

const networkFetch = globalThis.fetch;
globalThis.fetch = async (address, options) => {
    const url = new URL(String(address));
    if (url.protocol !== 'file:') return networkFetch(address, options);
    const path = fileURLToPath(url);
    if (!existsSync(path)) return new Response('not found', { status : 404 });
    return new Response(readFileSync(path), { status : 200, headers : { 'content-type' : 'application/json' } });
};

function Na__FurnSums__Refuse(error, hint) {
    process.stderr.write(JSON.stringify({ error, hint : hint || null }) + '\n');
    process.exit(2);
}

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The App's Own Modules
// -----------------------------------------------------------------------------

const url = (...parts) => pathToFileURL(join(furnDir, ...parts)).href;

const Data  = await import(url('02__Core__Data', 'Na__Furnishings__SceneData__.js'));
const Lib   = await import(url('02__Core__Data', 'Na__Furnishings__Library__.js'));
const Layer = await import(url('03__System__SceneLayer', 'Na__Furnishings__SceneLayer__.js'));

const config     = JSON.parse(readFileSync(join(furnDir, 'Na__Furnishings__AppConfig__.json'), 'utf8'));
const maxPercent = config.Furnishings__Transparency__Config.Furnishings__Transparency__MaxPercent;
const scene      = Data.Na__FurnData__Normalise(input.sceneData || {}, config);
const ops        = input.ops || null;
const pinned     = [];
const updated    = [];

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Changing
// -----------------------------------------------------------------------------

function Na__FurnSums__Item(uid) {
    const item = Data.Na__FurnData__FindItem(scene, uid);
    if (!item) {
        Na__FurnSums__Refuse('There is no piece ' + uid + '.',
            'It has: ' + (scene.Furnishings__SceneData__Items.map((row) => row.Furnishings__Item__Uid).join(', ') || 'none') + '.');
    }
    return item;
}

function Na__FurnSums__Mm(values, what) {
    if (!Array.isArray(values) || values.length !== 3 || !values.every(Number.isFinite)) {
        Na__FurnSums__Refuse(what + ' must be three numbers, integer mm in three.js axes.');
    }
    return values.map((value) => Math.round(value));
}

async function Na__FurnSums__Pin(assetId) {
    try {
        if (await Lib.Na__FurnLib__PinAsset(scene, assetId)) pinned.push(assetId);
    } catch (error) {
        Na__FurnSums__Refuse('The library has no placeable ' + assetId + '.', 'vv3d_furnishings_library lists what can be placed.');
    }
    return scene.Furnishings__SceneData__Assets[assetId];
}

// A spot as saved: position_mm as given, or the insertion point that puts the footprint's centre at centre_mm.
function Na__FurnSums__Spot(pin, spec, turn) {
    if (spec.centre_mm !== undefined) {
        const centre = Na__FurnSums__Mm(spec.centre_mm, 'centre_mm').map((value) => value / 1000);
        return Layer.Na__FurnLayer__InsertionForCentre(pin, { x : centre[0], y : centre[1], z : centre[2] }, turn);
    }
    return Na__FurnSums__Mm(spec.position_mm, 'position_mm');
}

async function Na__FurnSums__Apply() {
    if (ops.enabled !== undefined) scene.Furnishings__SceneData__Enabled = ops.enabled === true;
    if (ops.show_by_default !== undefined) scene.Furnishings__SceneData__ShowByDefault = ops.show_by_default === true;
    if (ops.transparency_percent !== undefined) {
        const percent = Number(ops.transparency_percent);
        if (!Number.isFinite(percent) || percent < 0 || percent > maxPercent) Na__FurnSums__Refuse('Transparency runs from 0 to ' + maxPercent + '.');
        scene.Furnishings__SceneData__DefaultTransparencyPercent = Math.round(percent);
    }

    const items = scene.Furnishings__SceneData__Items;
    (ops.remove || []).forEach((uid) => items.splice(items.indexOf(Na__FurnSums__Item(uid)), 1));

    for (const spec of ops.change || []) {
        const item   = Na__FurnSums__Item(spec.uid);
        const before = Data.Na__FurnData__TidyTurn(item.Furnishings__Item__RotationDeg);
        const turn   = spec.rotation_deg !== undefined ? Data.Na__FurnData__TidyTurn(Number(spec.rotation_deg)) : before;
        const oldPin = await Lib.Na__FurnLib__ResolvePin(scene, item.Furnishings__Item__AssetId).catch(() => null);
        const moved  = spec.position_mm !== undefined || spec.centre_mm !== undefined;
        if (spec.asset_id !== undefined && spec.asset_id !== item.Furnishings__Item__AssetId) {
            const newPin = await Na__FurnSums__Pin(spec.asset_id);
            if (!moved) {
                if (!oldPin) Na__FurnSums__Refuse('Piece ' + spec.uid + ' draws nothing now, so its centre is unknown.', 'Give centre_mm or position_mm with the new asset_id.');
                const centre = Layer.Na__FurnLayer__CentreWorld(oldPin, item.Furnishings__Item__PositionMm, before);
                item.Furnishings__Item__PositionMm = Layer.Na__FurnLayer__InsertionForCentre(newPin, centre, turn);   // <-- Replace keeps the centre (and the turn, unless one is given)
            }
            item.Furnishings__Item__AssetId = spec.asset_id;
        } else if (spec.rotation_deg !== undefined && !moved && oldPin) {
            const centre = Layer.Na__FurnLayer__CentreWorld(oldPin, item.Furnishings__Item__PositionMm, before);
            item.Furnishings__Item__PositionMm = Layer.Na__FurnLayer__InsertionForCentre(oldPin, centre, turn);       // <-- A turn alone is about the footprint's centre, as the handle's
        }
        if (spec.position_mm !== undefined || spec.centre_mm !== undefined) {
            const pin = await Lib.Na__FurnLib__ResolvePin(scene, item.Furnishings__Item__AssetId).catch(() => null);
            if (!pin && spec.centre_mm !== undefined) Na__FurnSums__Refuse('Piece ' + spec.uid + ' has no pin and is not in the library, so centre_mm cannot be placed.', 'Use position_mm.');
            item.Furnishings__Item__PositionMm = Na__FurnSums__Spot(pin, spec, turn);
        }
        Data.Na__FurnData__SetTurn(item, turn);
        if (spec.hidden !== undefined) Data.Na__FurnData__SetHidden(item, spec.hidden === true);
    }

    for (const spec of ops.add || []) {
        if (!spec.asset_id) Na__FurnSums__Refuse('A new piece needs asset_id.');
        if (spec.position_mm === undefined && spec.centre_mm === undefined) Na__FurnSums__Refuse('A new piece needs centre_mm or position_mm.', 'vv3d_probe_surface finds the level of a floor or terrace.');
        const pin  = await Na__FurnSums__Pin(spec.asset_id);
        const turn = Data.Na__FurnData__TidyTurn(Number(spec.rotation_deg || 0));
        const item = {
            Furnishings__Item__Uid        : Data.Na__FurnData__NextUid(items),
            Furnishings__Item__AssetId    : spec.asset_id,
            Furnishings__Item__PositionMm : Na__FurnSums__Spot(pin, spec, turn)
        };
        Data.Na__FurnData__SetTurn(item, turn);
        if (spec.hidden === true) Data.Na__FurnData__SetHidden(item, true);
        items.push(item);
    }

    for (const assetId of ops.update_to_latest || []) {
        if (!scene.Furnishings__SceneData__Assets[assetId]) Na__FurnSums__Refuse('This project has no pin for ' + assetId + '.');
        if (await Lib.Na__FurnLib__UpdatePin(scene, assetId)) updated.push(assetId);
    }
}

if (ops) await Na__FurnSums__Apply();

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Where Each Piece Stands
// -----------------------------------------------------------------------------

const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places;
const mm    = (metres) => Math.round(metres * 1000);
const onDisk = (relative) => !!relative && existsSync(join(libDir, ...relative.split('/')));

const index   = await Lib.Na__FurnLib__LoadIndex().catch(() => ({ assets : [] }));
const rowOf   = (assetId) => index.assets.find((row) => row.Asset__Id === assetId) || null;

const items = [];
for (const item of scene.Furnishings__SceneData__Items) {
    const build = Data.Na__FurnData__ItemToBuild(item);
    const own   = scene.Furnishings__SceneData__Assets[build.assetId] || null;
    const pin   = await Lib.Na__FurnLib__ResolvePin(scene, build.assetId).catch(() => null);
    if (!pin) {
        items.push({ uid : build.uid, assetId : build.assetId, positionMm : build.positionMm, rotationDeg : build.rotationDeg, hidden : build.hidden, drawn : false,
                     problem : 'no pin and not in the library: the page leaves this piece out' });
        continue;
    }
    const foot = Layer.Na__FurnLayer__FootprintFor(pin, build.positionMm, build.rotationDeg, 0);
    items.push({
        uid          : build.uid,
        assetId      : build.assetId,
        name         : pin.Furnishings__Pin__Name,
        version      : pin.Furnishings__Pin__Version,
        pinned       : !!own,
        hidden       : build.hidden,
        positionMm   : build.positionMm,
        rotationDeg  : build.rotationDeg,
        sizeMm       : pin.Furnishings__Pin__SizeMm,
        centreMm     : [mm(foot.centre.x), mm(foot.centre.y), mm(foot.centre.z)],
        cornersXzMm  : foot.corners.map((corner) => [mm(corner.x), mm(corner.z)]),
        frontXz      : [round(foot.front.x, 3), round(foot.front.z, 3)],
        topMm        : build.positionMm[1] + Math.round(foot.height * 1000),
        linework     : !!pin.Furnishings__Pin__LineworkFile,
        filesOnDisk  : onDisk(pin.Furnishings__Pin__MeshFile) && (!pin.Furnishings__Pin__LineworkFile || onDisk(pin.Furnishings__Pin__LineworkFile)),
        drawn        : true
    });
}

const pins = [];
for (const assetId of Object.keys(scene.Furnishings__SceneData__Assets).sort()) {
    const pin   = scene.Furnishings__SceneData__Assets[assetId];
    const row   = rowOf(assetId);
    const newer = await Lib.Na__FurnLib__NewerVersion(scene, assetId).catch(() => null);
    pins.push({
        assetId,
        name          : pin.Furnishings__Pin__Name,
        version       : pin.Furnishings__Pin__Version,
        latestVersion : row ? row.Asset__LatestVersion : null,
        newerVersion  : newer,
        inLibrary     : !!row,
        linework      : !!pin.Furnishings__Pin__LineworkFile,
        pieces        : scene.Furnishings__SceneData__Items.filter((item) => item.Furnishings__Item__AssetId === assetId).length
    });
}

process.stdout.write(JSON.stringify({ normalised : scene, items, pins, pinned, updated }));

// endregion -------------------------------------------------------------------

// =============================================================================
// END OF FILE
// =============================================================================
