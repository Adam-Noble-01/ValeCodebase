// =============================================================================
// VALEVISION3D - MATERIALS SYSTEM - PROCEDURAL PBR TEXTURES
// =============================================================================
//
// FILE       : Na__MaterialsSystem__ProceduralPbr__.js
// NAMESPACE  : Na__MaterialsPbr
// MODULE     : ProceduralPbr
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Deterministic seeded procedural PBR maps and built-in SSOT
//              detail presets shared by ValeVision 3D MaxEngine and ValeVision
//              Detail Library
// CREATED    : 01-Dec-2026
//
// DESCRIPTION:
// - SINGLE CORE ENGINE & MASTER MATERIAL LIBRARY (Adam, 01-Dec-2026):
//   ValeVision 3D MaxEngine and ValeVision Detail Library share this single
//   PBR materials system. Never clone or fork a second render or material
//   engine inside Detail Library; Vale Lantern Designer is also slated to
//   consolidate onto this master library in a future pass so Vale maintains
//   only one master material library across all apps.
// - Generates seamless, deterministic 256x256 DataTextures (seeded Mulberry32,
//   never Math.random, so two renders of the same model or detail maquette are
//   pixel-identical).
// - Supports four close-up architectural recipes tuned for orangery joinery
//   and metalwork:
//     * timber_hardwood   - Sapele, Accoya, Oak, Douglas Fir, Tulipwood pores
//     * weathered_lead    - Code 4/5 oiled lead flashing patina and cloth pass
//     * brushed_aluminium - Extruded glaze bar / capping die-line micro-grain
//     * painted_joinery   - Vale Paint Card micropore satin spray/brush sheen
// - Caches generated texture sets by recipe key for the whole session and
//   marks them shared so scene teardown never disposes them.
// - Carries built-in fallback entries matching DataLib SSOT v1.15.0 so newly
//   authored joinery, lead, aluminium, paint, and EPDM seal materials render
//   at full PBR fidelity even before the SketchUp Plugins repo is pushed.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 01-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.21)
// - Initial shared procedural PBR generator and SSOT v1.15.0 fallback presets
//   for MaxEngine and ValeVision Detail Library.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js Core
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and Cache
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Texture Dimensions and Default Presets
    // ------------------------------------------------------------
    const Na__MaterialsPbr__MAP_SIZE_PX      = 256;                             // <-- Compact 256px seamless tile keeps GPU memory tiny
    const Na__MaterialsPbr__TEXTURE_CACHE    = new Map();                       // <-- Keyed by recipe signature for session reuse

    const Na__MaterialsPbr__SSOT_FALLBACKS   = Object.freeze({
        'MAT180__Seal__EpdmGasket__Black': {
            SketchUpName          : 'MAT180__Seal__EpdmGasket__Black',
            BaseColor             : 'rgb(34, 36, 38)',
            PbrRoughness          : 0.78,
            PbrMetallic           : 0.0,
            EnvMapIntensity       : 0.15
        },
        'MAT310__Paint__ValeCard__ValeWhite': {
            SketchUpName          : 'MAT310__Paint__ValeCard__ValeWhite',
            BaseColor             : 'rgb(244, 242, 236)',
            RenderAlbedoHex       : '#f2efe8',
            PbrRoughness          : 0.42,
            PbrMetallic           : 0.0,
            PbrClearCoat          : 0.18,
            PbrClearCoatRoughness : 0.38,
            EnvMapIntensity       : 0.35,
            ProceduralRecipe      : { Type : 'painted_joinery', RepeatPerMetre : 6.0, GrainStrength : 0.06, BumpScale : 0.04 }
        },
        'MAT311__Paint__ValeCard__Lichen': {
            SketchUpName          : 'MAT311__Paint__ValeCard__Lichen',
            BaseColor             : 'rgb(184, 188, 174)',
            RenderAlbedoHex       : '#b6baa9',
            PbrRoughness          : 0.44,
            PbrMetallic           : 0.0,
            PbrClearCoat          : 0.16,
            PbrClearCoatRoughness : 0.40,
            EnvMapIntensity       : 0.32,
            ProceduralRecipe      : { Type : 'painted_joinery', RepeatPerMetre : 6.0, GrainStrength : 0.06, BumpScale : 0.04 }
        },
        'MAT312__Paint__ValeCard__Anthracite': {
            SketchUpName          : 'MAT312__Paint__ValeCard__Anthracite',
            BaseColor             : 'rgb(56, 62, 66)',
            RenderAlbedoHex       : '#424850',
            PbrRoughness          : 0.40,
            PbrMetallic           : 0.05,
            PbrClearCoat          : 0.14,
            PbrClearCoatRoughness : 0.42,
            EnvMapIntensity       : 0.45,
            ProceduralRecipe      : { Type : 'painted_joinery', RepeatPerMetre : 6.0, GrainStrength : 0.05, BumpScale : 0.03 }
        },
        'MAT541__Timber__Sapele': {
            SketchUpName          : 'MAT541__Timber__Sapele',
            BaseColor             : 'rgb(148, 96, 68)',
            RenderAlbedoHex       : '#966246',
            PbrRoughness          : 0.56,
            PbrMetallic           : 0.0,
            PbrClearCoat          : 0.22,
            PbrClearCoatRoughness : 0.45,
            EnvMapIntensity       : 0.35,
            ProceduralRecipe      : { Type : 'timber_hardwood', RepeatPerMetre : 4.0, GrainStrength : 0.18, BumpScale : 0.12 }
        },
        'MAT542__Timber__Accoya': {
            SketchUpName          : 'MAT542__Timber__Accoya',
            BaseColor             : 'rgb(214, 192, 158)',
            RenderAlbedoHex       : '#d6c09e',
            PbrRoughness          : 0.62,
            PbrMetallic           : 0.0,
            PbrClearCoat          : 0.12,
            PbrClearCoatRoughness : 0.52,
            EnvMapIntensity       : 0.25,
            ProceduralRecipe      : { Type : 'timber_hardwood', RepeatPerMetre : 4.5, GrainStrength : 0.14, BumpScale : 0.09 }
        },
        'MAT543__Timber__EuropeanOak': {
            SketchUpName          : 'MAT543__Timber__EuropeanOak',
            BaseColor             : 'rgb(186, 154, 114)',
            RenderAlbedoHex       : '#ba9a72',
            PbrRoughness          : 0.58,
            PbrMetallic           : 0.0,
            PbrClearCoat          : 0.16,
            PbrClearCoatRoughness : 0.48,
            EnvMapIntensity       : 0.30,
            ProceduralRecipe      : { Type : 'timber_hardwood', RepeatPerMetre : 3.8, GrainStrength : 0.20, BumpScale : 0.14 }
        },
        'MAT621__Metal__Sheet__WeatheredLead': {
            SketchUpName          : 'MAT621__Metal__Sheet__WeatheredLead',
            BaseColor             : 'rgb(112, 117, 122)',
            RenderAlbedoHex       : '#73787e',
            PbrRoughness          : 0.52,
            PbrMetallic           : 0.72,
            EnvMapIntensity       : 0.55,
            ProceduralRecipe      : { Type : 'weathered_lead', RepeatPerMetre : 2.5, GrainStrength : 0.12, BumpScale : 0.08 }
        },
        'MAT622__Metal__Extrusion__MillAluminium': {
            SketchUpName          : 'MAT622__Metal__Extrusion__MillAluminium',
            BaseColor             : 'rgb(206, 211, 216)',
            RenderAlbedoHex       : '#ced3d8',
            PbrRoughness          : 0.28,
            PbrMetallic           : 0.92,
            EnvMapIntensity       : 0.85,
            ProceduralRecipe      : { Type : 'brushed_aluminium', RepeatPerMetre : 8.0, GrainStrength : 0.14, BumpScale : 0.06 }
        }
    });
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Deterministic Noise Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Hash String to Unsigned 32-Bit Seed
    // ------------------------------------------------------------
    function Na__MaterialsPbr__HashSeed(text) {
        let hash = 2166136261;
        const str = String(text || 'vale-pbr');
        for (let i = 0; i < str.length; i++) {
            hash ^= str.charCodeAt(i);
            hash = Math.imul(hash, 16777619);
        }
        return hash >>> 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Deterministic 2D Periodic Value Noise (Seamless Tile)
    // ------------------------------------------------------------
    function Na__MaterialsPbr__MakeTileNoise(seed, periodX, periodY) {
        const grid = new Float32Array(periodX * periodY);
        let state  = seed >>> 0;
        for (let i = 0; i < grid.length; i++) {
            state = (state + 0x6D2B79F5) >>> 0;
            let t = Math.imul(state ^ (state >>> 15), 1 | state);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            grid[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296.0;
        }

        return function sample(u, v) {
            const gx = ((u % 1) + 1) % 1 * periodX;
            const gy = ((v % 1) + 1) % 1 * periodY;
            const x0 = Math.floor(gx) % periodX;
            const y0 = Math.floor(gy) % periodY;
            const x1 = (x0 + 1) % periodX;
            const y1 = (y0 + 1) % periodY;
            const fx = gx - Math.floor(gx);
            const fy = gy - Math.floor(gy);
            const sx = fx * fx * (3.0 - 2.0 * fx);
            const sy = fy * fy * (3.0 - 2.0 * fy);

            const n00 = grid[y0 * periodX + x0];
            const n10 = grid[y0 * periodX + x1];
            const n01 = grid[y1 * periodX + x0];
            const n11 = grid[y1 * periodX + x1];

            const nx0 = n00 + (n10 - n00) * sx;
            const nx1 = n01 + (n11 - n01) * sx;
            return nx0 + (nx1 - nx0) * sy;
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Procedural Map Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build Seamless Roughness and Bump Maps for a Recipe
    // ------------------------------------------------------------
    function Na__MaterialsPbr__GetOrBuildMaps(recipe, baseRoughness) {
        const type          = (recipe && recipe.Type) ? String(recipe.Type) : 'painted_joinery';
        const repeat        = (recipe && Number.isFinite(recipe.RepeatPerMetre)) ? recipe.RepeatPerMetre : 4.0;
        const strength      = (recipe && Number.isFinite(recipe.GrainStrength)) ? recipe.GrainStrength : 0.12;
        const cacheKey      = type + '|' + repeat.toFixed(2) + '|' + strength.toFixed(3) + '|' + baseRoughness.toFixed(3);

        if (Na__MaterialsPbr__TEXTURE_CACHE.has(cacheKey)) {
            return Na__MaterialsPbr__TEXTURE_CACHE.get(cacheKey);
        }

        const size          = Na__MaterialsPbr__MAP_SIZE_PX;
        const seed          = Na__MaterialsPbr__HashSeed(cacheKey);
        const roughBytes    = new Uint8Array(size * size * 4);
        const bumpBytes     = new Uint8Array(size * size * 4);

        const coarseNoise   = Na__MaterialsPbr__MakeTileNoise(seed ^ 0x101, 8, 8);
        const mediumNoise   = Na__MaterialsPbr__MakeTileNoise(seed ^ 0x202, 24, 12);
        const fineStreak    = Na__MaterialsPbr__MakeTileNoise(seed ^ 0x303, 64, 8);

        for (let y = 0; y < size; y++) {
            const v = y / size;
            for (let x = 0; x < size; x++) {
                const u   = x / size;
                let signal = 0.5;

                if (type === 'timber_hardwood') {
                    const warp   = (coarseNoise(u, v) - 0.5) * 0.12;
                    const rings  = 0.5 + 0.5 * Math.sin((u * 6.0 + warp) * Math.PI * 2.0);
                    const pores  = fineStreak(u * 2.0, v);
                    signal       = rings * 0.55 + pores * 0.45;
                } else if (type === 'brushed_aluminium') {
                    const dieLine = fineStreak(u * 3.0, v * 0.25);
                    const band    = mediumNoise(u * 2.0, v * 0.5);
                    signal        = dieLine * 0.72 + band * 0.28;
                } else if (type === 'weathered_lead') {
                    const cloth   = coarseNoise(u, v) * 0.6 + mediumNoise(u, v) * 0.4;
                    signal        = cloth;
                } else {
                    signal        = mediumNoise(u, v) * 0.5 + fineStreak(u, v) * 0.5;
                }

                const delta      = (signal - 0.5) * 2.0 * strength;
                const roughVal   = Math.max(0.04, Math.min(1.0, baseRoughness + delta));
                const roughByte  = Math.round(roughVal * 255);
                const bumpByte   = Math.max(0, Math.min(255, Math.round((0.5 + (signal - 0.5) * 0.85) * 255)));
                const idx        = (y * size + x) * 4;

                roughBytes[idx]     = roughByte;
                roughBytes[idx + 1] = roughByte;
                roughBytes[idx + 2] = roughByte;
                roughBytes[idx + 3] = 255;

                bumpBytes[idx]      = bumpByte;
                bumpBytes[idx + 1]  = bumpByte;
                bumpBytes[idx + 2]  = bumpByte;
                bumpBytes[idx + 3]  = 255;
            }
        }

        const roughnessMap           = new THREE.DataTexture(roughBytes, size, size, THREE.RGBAFormat);
        roughnessMap.wrapS           = THREE.RepeatWrapping;
        roughnessMap.wrapT           = THREE.RepeatWrapping;
        roughnessMap.repeat.set(repeat, repeat);
        roughnessMap.colorSpace      = THREE.NoColorSpace;
        roughnessMap.magFilter       = THREE.LinearFilter;
        roughnessMap.minFilter       = THREE.LinearMipmapLinearFilter;
        roughnessMap.generateMipmaps = true;
        roughnessMap.needsUpdate     = true;
        roughnessMap.userData        = { na_sharedProcedural : true };

        const bumpMap                = new THREE.DataTexture(bumpBytes, size, size, THREE.RGBAFormat);
        bumpMap.wrapS                = THREE.RepeatWrapping;
        bumpMap.wrapT                = THREE.RepeatWrapping;
        bumpMap.repeat.set(repeat, repeat);
        bumpMap.colorSpace           = THREE.NoColorSpace;
        bumpMap.magFilter            = THREE.LinearFilter;
        bumpMap.minFilter            = THREE.LinearMipmapLinearFilter;
        bumpMap.generateMipmaps      = true;
        bumpMap.needsUpdate          = true;
        bumpMap.userData             = { na_sharedProcedural : true };

        const bundle = { roughnessMap : roughnessMap, bumpMap : bumpMap };
        Na__MaterialsPbr__TEXTURE_CACHE.set(cacheKey, bundle);
        return bundle;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Apply Procedural Roughness and Micro-Bump Maps When Configured
    // ------------------------------------------------------------
    function Na__MaterialsPbr__ApplyProceduralMaps(material, config) {
        if (!material || !config || !config.ProceduralRecipe) return;
        const recipe        = config.ProceduralRecipe;
        const baseRoughness = (typeof config.PbrRoughness === 'number') ? config.PbrRoughness : 0.6;
        const maps          = Na__MaterialsPbr__GetOrBuildMaps(recipe, baseRoughness);

        material.roughness    = 1.0;                                            // <-- Roughness map encodes full modulated roughness directly
        material.roughnessMap = maps.roughnessMap;
        material.bumpMap      = maps.bumpMap;
        material.bumpScale    = (typeof recipe.BumpScale === 'number') ? recipe.BumpScale : 0.05;
        material.needsUpdate  = true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Merge Built-In SSOT v1.15.0 Presets Into Lookup Map
    // ------------------------------------------------------------
    // Ensures Detail Library and MaxEngine resolve newly authored timber,
    // lead, aluminium, Vale Paint Card, and EPDM seal materials immediately
    // even before the SketchUp Plugins DataLib is pushed to GitHub.
    // ------------------------------------------------------------
    function Na__MaterialsPbr__SeedFallbackLookup(lookupMap) {
        if (!lookupMap) return lookupMap;
        const keys = Object.keys(Na__MaterialsPbr__SSOT_FALLBACKS);
        for (let i = 0; i < keys.length; i++) {
            const name   = keys[i];
            const preset = Na__MaterialsPbr__SSOT_FALLBACKS[name];
            if (!lookupMap.has(name)) {
                lookupMap.set(name, preset);
            } else {
                const existing = lookupMap.get(name);
                if (preset.ProceduralRecipe && !existing.ProceduralRecipe) {
                    lookupMap.set(name, Object.assign({}, preset, existing, { ProceduralRecipe : preset.ProceduralRecipe }));
                }
            }
        }
        return lookupMap;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Shared Procedural PBR API
    // ------------------------------------------------------------
    export {
        Na__MaterialsPbr__SSOT_FALLBACKS,
        Na__MaterialsPbr__ApplyProceduralMaps,
        Na__MaterialsPbr__SeedFallbackLookup
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
