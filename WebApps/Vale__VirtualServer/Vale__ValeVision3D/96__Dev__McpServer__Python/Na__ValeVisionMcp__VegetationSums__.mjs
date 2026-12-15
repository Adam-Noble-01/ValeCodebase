// =============================================================================
// VALEVISION 3D MCP - THE APP'S OWN SUMS FOR A PROJECT'S PLANTS, IN NODE
// =============================================================================
//
// FILE       : Na__ValeVisionMcp__VegetationSums__.mjs
// PURPOSE    : Lay a project's Vegetation__SceneData over the app's defaults, work out
//              every plant of every path, summarise saved painted brush patches, and
//              optionally repopulate edited patches with the app's own PatchModel engine
// CREATED    : 04-Nov-2026
//
// DESCRIPTION:
// - NO COPY OF THE SUMS. It imports Na__Vegetation__SceneData__.js, PathModel, BrushModel,
//   PatchModel and Random from the app, none of which imports three.js or needs a page.
// - A project's own pinned copy of an asset first, else the library, as Na__VegLib__ResolveRecipe.
// - When repopulatePatchUids is passed, those patches are deterministically repopulated on
//   the surface plane of their marks using Na__VegPatch__BuildPatchSurface and Populate.
//
// INPUT, on stdin:  { "sceneData": {...}, "appDir": "...", "libraryFiles": { "<assetId>": "<path>" }, "repopulatePatchUids": [...] }
// OUTPUT, on stdout: { "normalised": {...}, "brush": {...}, "paths": [...], "patches": [...], "plops": [...] }
//
// FRAMES: integer mm in three.js axes, as saved.
//
// =============================================================================

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const input    = JSON.parse(readFileSync(0, 'utf8'));
const appDir   = input.appDir;
const vegDir   = join(appDir, '02__Src__AppModules', '24__System__Vegetation');
const dataUrl  = pathToFileURL(join(vegDir, '02__Core__Data', 'Na__Vegetation__SceneData__.js')).href;
const pathUrl  = pathToFileURL(join(vegDir, '01__Core__Engine', 'Na__Vegetation__PathModel__.js')).href;
const brushUrl = pathToFileURL(join(vegDir, '01__Core__Engine', 'Na__Vegetation__BrushModel__.js')).href;
const patchUrl = pathToFileURL(join(vegDir, '01__Core__Engine', 'Na__Vegetation__PatchModel__.js')).href;
const randUrl  = pathToFileURL(join(vegDir, '01__Core__Engine', 'Na__Vegetation__Random__.js')).href;

const { Na__VegData__Normalise, Na__VegData__PlopSizeMm, Na__VegData__NextUid } = await import(dataUrl);
const { Na__VegPath__PlantsFor, Na__VegPath__Line } = await import(pathUrl);
const {
    Na__VegBrush__ClampFalloff,
    Na__VegBrush__CoreRadiusMm,
    Na__VegBrush__CreateSpacing,
    Na__VegBrush__EffectiveAreaFactor,
    Na__VegBrush__ExpectedCountPerStamp
} = await import(brushUrl);
const {
    Na__VegPatch__DisplayName,
    Na__VegPatch__ShadeOf,
    Na__VegPatch__MarksBounds,
    Na__VegPatch__BuildPatchSurface,
    Na__VegPatch__Populate
} = await import(patchUrl);
const { Na__VegRand__Create } = await import(randUrl);

const config     = JSON.parse(readFileSync(join(vegDir, 'Na__Vegetation__AppConfig__.json'), 'utf8'));
const overlayCfg = config.Vegetation__BrushOverlay__Config || {};
const normalised = Na__VegData__Normalise(input.sceneData, config);

function recipeOf(assetId) {
    const pinned = normalised.Vegetation__SceneData__Assets[assetId];
    if (pinned) return pinned;
    const file = (input.libraryFiles || {})[assetId];
    return file ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

function ownSize(recipe) {
    return [recipe.Asset__Size.Size__WidthMm, recipe.Asset__Size.Size__DepthMm, recipe.Asset__Size.Size__HeightMm];
}

function paletteItemsOf(paletteUid) {
    const palette = (normalised.Vegetation__SceneData__Palettes || []).find((row) => row.Vegetation__Palette__Uid === paletteUid);
    if (!palette) return [];
    return (palette.Vegetation__Palette__Items || []).map((item) => ({
        assetId : item.Vegetation__PaletteItem__AssetId,
        weight  : item.Vegetation__PaletteItem__Weight,
        scale   : item.Vegetation__PaletteItem__PlantScale,
        recipe  : recipeOf(item.Vegetation__PaletteItem__AssetId)
    }));
}

function describe(plop) {
    const recipe = recipeOf(plop.Vegetation__Plop__AssetId);
    const out = {
        uid        : plop.Vegetation__Plop__Uid,
        assetId    : plop.Vegetation__Plop__AssetId,
        assetName  : recipe ? recipe.Asset__Name : null,
        positionMm : plop.Vegetation__Plop__PositionMm,
        yawDeg     : plop.Vegetation__Plop__YawDeg,
        scale      : plop.Vegetation__Plop__Scale || 1,
        measuresMm : recipe ? Na__VegData__PlopSizeMm(plop, ownSize(recipe)) : null
    };
    if (plop.Vegetation__Plop__StrokeUid) out.strokeUid = plop.Vegetation__Plop__StrokeUid;
    return out;
}

// OPTIONAL NODE REPOPULATION FOR EDITED / NEW PAINTED PATCHES
// Uses each patch's positive mark elevations as a clean headless surface sampler.
const repopUids = Array.isArray(input.repopulatePatchUids) ? input.repopulatePatchUids : [];
if (repopUids.length > 0) {
    const pathPlants = [];
    (normalised.Vegetation__SceneData__Paths || []).forEach((path) => {
        const items = paletteItemsOf(path.Vegetation__Path__PaletteUid);
        pathPlants.push(...Na__VegPath__PlantsFor(path, items, recipeOf));
    });

    for (const uid of repopUids) {
        const patch = (normalised.Vegetation__SceneData__Patches || []).find((p) => p.Vegetation__Patch__Uid === uid);
        if (!patch) continue;
        const marks = patch.Vegetation__Patch__Marks || [];
        const posMarks = marks.filter((m) => Array.isArray(m) && m[3] > 0);
        const kept = (normalised.Vegetation__SceneData__Plops || []).filter((p) => p.Vegetation__Plop__StrokeUid !== uid);

        const sampleSurface = (xMm, refYMm, zMm) => {
            if (posMarks.length === 0) return { yMm : refYMm || 0, normalY : 1 };
            let bestY = posMarks[0][1];
            let bestD = Infinity;
            for (let i = 0; i < posMarks.length; i++) {
                const dx = xMm - posMarks[i][0];
                const dz = zMm - posMarks[i][2];
                const d  = dx * dx + dz * dz;
                if (d < bestD) { bestD = d; bestY = posMarks[i][1]; }
            }
            return { yMm : bestY, normalY : 1 };
        };

        const surface = Na__VegPatch__BuildPatchSurface(marks, {
            gridCellMm     : overlayCfg.Vegetation__BrushOverlay__GridCellMm || 180,
            maxCells       : overlayCfg.Vegetation__BrushOverlay__MaxCellsPerPatch || 4500,
            surfaceLiftMm  : overlayCfg.Vegetation__BrushOverlay__SurfaceLiftMm || 18,
            maxSlopeDeg    : Number.isFinite(patch.Vegetation__Patch__MaxSlopeDeg) ? patch.Vegetation__Patch__MaxSlopeDeg : 35,
            sameHeightOnly : patch.Vegetation__Patch__SameHeightOnly === true,
            sameHeightMm   : patch.Vegetation__Patch__SameHeightMm > 0 ? patch.Vegetation__Patch__SameHeightMm : 200
        }, sampleSurface);

        const items = paletteItemsOf(patch.Vegetation__Patch__PaletteUid).filter((item) => item.recipe && item.weight > 0);
        const spacing = Na__VegBrush__CreateSpacing(patch.Vegetation__Patch__MinSpacingMm || 650);
        kept.forEach((p) => { const pos = p.Vegetation__Plop__PositionMm; spacing.add(pos[0], pos[1], pos[2]); });
        pathPlants.forEach((p) => { const pos = p.Vegetation__Plop__PositionMm; spacing.add(pos[0], pos[1], pos[2]); });

        const generated = [];
        let fresh = [];
        if (items.length > 0 && surface && surface.cells.length > 0) {
            const rng = Na__VegRand__Create(patch.Vegetation__Patch__Seed || 1);
            fresh = Na__VegPatch__Populate(
                patch,
                items,
                surface,
                spacing,
                rng,
                () => {
                    const next = Na__VegData__NextUid('A', kept.concat(generated), 'Vegetation__Plop__Uid');
                    generated.push({ Vegetation__Plop__Uid : next });
                    return next;
                },
                sampleSurface,
                { maxPlants : overlayCfg.Vegetation__BrushOverlay__MaxPlantsPerPatch || 600, reachYMm : 1500 }
            );
        }
        normalised.Vegetation__SceneData__Plops = kept.concat(fresh);
    }
}

const paths = normalised.Vegetation__SceneData__Paths.map((path) => {
    const items = paletteItemsOf(path.Vegetation__Path__PaletteUid);
    const line  = Na__VegPath__Line(path.Vegetation__Path__PointsMm, path.Vegetation__Path__Curved === true);
    return {
        uid        : path.Vegetation__Path__Uid,
        name       : path.Vegetation__Path__Name,
        lengthMm   : Math.round(line.total),
        spacingMm  : path.Vegetation__Path__SpacingMm,
        plantScale : path.Vegetation__Path__PlantScale > 0 ? path.Vegetation__Path__PlantScale : 1,
        plants     : Na__VegPath__PlantsFor(path, items, recipeOf).map(describe)
    };
});

const allPlops = normalised.Vegetation__SceneData__Plops || [];
const savedPatchUids = new Set();
const patches = (normalised.Vegetation__SceneData__Patches || []).map((patch) => {
    const uid    = patch.Vegetation__Patch__Uid;
    savedPatchUids.add(uid);
    const shade  = Na__VegPatch__ShadeOf(patch, overlayCfg);
    const marks  = patch.Vegetation__Patch__Marks || [];
    const bounds = Na__VegPatch__MarksBounds(marks);
    const plants = allPlops.filter((p) => p.Vegetation__Plop__StrokeUid === uid).map(describe);
    return {
        uid                   : uid,
        name                  : Na__VegPatch__DisplayName(patch, uid),
        shadeIndex            : patch.Vegetation__Patch__ShadeIndex,
        shadeName             : shade.Shade__Name,
        shadeFill             : shade.Shade__Fill,
        shadeBorder           : shade.Shade__Border,
        seed                  : patch.Vegetation__Patch__Seed,
        paletteUid            : patch.Vegetation__Patch__PaletteUid || '',
        plantScale            : patch.Vegetation__Patch__PlantScale > 0 ? patch.Vegetation__Patch__PlantScale : 1,
        densityPerSquareM     : patch.Vegetation__Patch__DensityPerSquareM,
        minSpacingMm          : patch.Vegetation__Patch__MinSpacingMm,
        falloffPercent        : Na__VegBrush__ClampFalloff(patch.Vegetation__Patch__FalloffPercent),
        rotationVariationDeg  : patch.Vegetation__Patch__RotationVariationDeg,
        scaleVariationPercent : patch.Vegetation__Patch__ScaleVariationPercent,
        maxSlopeDeg           : patch.Vegetation__Patch__MaxSlopeDeg,
        sameHeightOnly        : patch.Vegetation__Patch__SameHeightOnly === true,
        sameHeightMm          : patch.Vegetation__Patch__SameHeightMm > 0 ? patch.Vegetation__Patch__SameHeightMm : 200,
        marksCount            : marks.length,
        marksMm               : marks,
        boundsMm              : bounds,
        plants
    };
});

const rawBrush = (normalised.Vegetation__SceneData__Tools && normalised.Vegetation__SceneData__Tools.Vegetation__Tools__Brush) || {};
const falloff  = Na__VegBrush__ClampFalloff(rawBrush.Vegetation__Brush__FalloffPercent);
const radiusMm = Math.round(rawBrush.Vegetation__Brush__RadiusMm || 0);
const density  = Number(rawBrush.Vegetation__Brush__DensityPerSquareM || 0);
const brush    = {
    paletteUid             : rawBrush.Vegetation__Brush__PaletteUid || '',
    plantScale             : rawBrush.Vegetation__Brush__PlantScale > 0 ? rawBrush.Vegetation__Brush__PlantScale : 1,
    radiusMm               : radiusMm,
    diameterMm             : radiusMm * 2,
    falloffPercent         : falloff,
    coreRadiusMm           : Math.round(Na__VegBrush__CoreRadiusMm(radiusMm, falloff)),
    effectiveAreaFactor    : Math.round(Na__VegBrush__EffectiveAreaFactor(falloff) * 1000) / 1000,
    densityPerSquareM      : density,
    expectedPlantsPerStamp : Math.round(Na__VegBrush__ExpectedCountPerStamp(radiusMm, density, falloff) * 100) / 100,
    minSpacingMm           : Math.round(rawBrush.Vegetation__Brush__MinSpacingMm || 0),
    rotationVariationDeg   : Math.round(rawBrush.Vegetation__Brush__RotationVariationDeg || 0),
    scaleVariationPercent  : Math.round(rawBrush.Vegetation__Brush__ScaleVariationPercent || 0),
    maxSlopeDeg            : Math.round(rawBrush.Vegetation__Brush__MaxSlopeDeg || 0),
    sameHeightOnly         : rawBrush.Vegetation__Brush__SameHeightOnly === true,
    sameHeightMm           : Math.round(rawBrush.Vegetation__Brush__SameHeightMm || 0)
};

process.stdout.write(JSON.stringify({
    normalised,
    brush,
    paths,
    patches,
    plops : allPlops.map(describe)
}));
