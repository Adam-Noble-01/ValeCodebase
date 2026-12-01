// =============================================================================
// VALEVISION3D - MATERIALS SYSTEM - MATERIAL SWAP
// =============================================================================
//
// FILE       : Na__MaterialsSystem__MaterialSwap.js
// NAMESPACE  : Na__MaterialsSystem
// MODULE     : MaterialSwap
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Traverse loaded models and swap materials based on the library
// CREATED    : 23-Feb-2026
//
// DESCRIPTION:
// - Traverses a THREE.Group scene graph after model loading.
// - Checks each mesh node's material.name against the materials lookup map.
// - If a match is found, creates a new THREE.MeshStandardMaterial with PBR
//   properties from the library config and applies it to the mesh.
// - If no match is found, the existing material (whitecard) is preserved.
// - Supports optional texture URL hot-swapping from TextureMaps config.
// - Handles IsDoubleSided, Transparent, DepthWrite, and EnvMapIntensity.
// - Handles multi-material meshes (node.material arrays).
// - AoExclude: true in the library config (or a name-token match against the
//   DataLib pipeline exclusions) assigns a mesh to THREE.js layer 1 and tags
//   node.userData.na_aoExclude = true. The MaxEngine render pipeline disables
//   layer 1 on the camera during depth pre-passes so the SSAO shader never
//   receives depth data for these meshes (foliage, plants, etc.).
// - Captures each node's original material on first swap so the engine
//   switcher can restore the whitecard appearance when returning to PureEngine.
// - PureEngine: ApplyExemptTextureBrightness lifts MAT000E__ embedded textures
//   toward whitecard luminance via config-driven emissive intensity, skipping
//   transparent MAT000E__ glazing so glass stays see-through instead of glowing.
// - FAT LINES ARE NOT FACES. A LineSegments2 (and Line2) is a THREE.Mesh, so
//   every node.isMesh walk here reaches the model's linework too. No pass
//   here ever changes a line's material (a LineMaterial has no MAT###__ name),
//   but capturing one did harm: the ornament fade puts a whole-ornament line on
//   its own blending clone AFTER the first dressing, and the next engine switch
//   "restored" the opaque material captured before it, so the fade was lost and
//   a Pure-Max-Pure round trip never came back. Fat lines are left out of the
//   capture, the swaps and the restore; the AO layer rule still reaches them.
// - SINGLE MASTER MATERIAL SYSTEM (CRITICAL - Adam, 01-Dec-2026):
//   Shared directly by ValeVision 3D MaxEngine and ValeVision Detail Library
//   (and designated as the target master library for Vale Lantern Designer in
//   a future consolidation pass). Supports RenderAlbedoHex, ClearCoat promotion
//   to MeshPhysicalMaterial, and deterministic procedural close-up textures via
//   Na__MaterialsSystem__ProceduralPbr__.js without altering PureEngine or
//   existing standard materials.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 01-Dec-2026 - Version 1.3.0 (ValeVision3D v2.99.21)
// - Added optional RenderAlbedoHex, PbrClearCoat / PbrClearCoatRoughness
//   (MeshPhysicalMaterial promotion), and deterministic ProceduralRecipe maps
//   (Na__MaterialsSystem__ProceduralPbr__.js), plus exported
//   Na__MaterialsSystem__CreatePbrMaterial for ValeVision Detail Library's
//   EngineHost seam.
//
// 25-Nov-2026 - Version 1.2.2
// - Fat lines (isLineSegments2, which Line2 shares) are skipped by the material
//   capture, ApplyMaterials' swap, the PureEngine whitecard and MAT000E__ passes
//   and RestoreOriginalMaterials (Na__MaterialsSystem__IsFatLine). Their AO
//   layer-1 exclusion is unchanged. Fixes the ornament fade lost on an engine
//   switch, and a round trip that did not restore the scene (lesson L299).
//
// 21-Aug-2026 - Version 1.2.1
// - ApplyExemptTextureBrightness now skips transparent MAT000E__ slots. These
//   carry the SketchUp Opacity slider through the GLB (alphaMode BLEND) and are
//   glazing, not fake-detail textures — the emissive lift would make them glow.
//
// 16-Jul-2026 - Version 1.2.0
// - Added Na__MaterialsSystem__ApplyExemptTextureBrightness for PureEngine
//   MAT000E__ one-off textures (clone + white base + emissiveMap lift).
//
// 10-Jun-2026 - Version 1.1.0
// - Upgraded to TrueVision3D parity: multi-material arrays, AO layer
//   exclusion (material AoExclude flag + DataLib name tokens), and the
//   mirror/glass environment override functions.
// - Added original-material capture + Na__MaterialsSystem__RestoreOriginalMaterials
//   so the render engine can switch back to PureEngine at runtime.
// - TrueVision's hardcoded MAT140 mirror debug counters deliberately NOT
//   ported (production debug cruft).
//
// =============================================================================

import * as THREE from 'three';
import {
        Na__MaterialsSystem__IsIndexedName,
        Na__MaterialsSystem__IsExemptName
    } from './Na__MaterialsSystem__LibraryLoader.js';
import { Na__DataLib__GetPipelineExclusions } from '../01__AppCore/AppCore__DataLib__Loader.js';
import {
        Na__MaterialsPbr__ApplyProceduralMaps,
        Na__MaterialsPbr__SeedFallbackLookup
    } from './Na__MaterialsSystem__ProceduralPbr__.js';


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Shared Texture Loader Instance
    // ------------------------------------------------------------
    const Na__MaterialsSystem__TextureLoader = new THREE.TextureLoader();     // <-- Reused for all texture loads
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Colour Parsing Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Parse RGB String to THREE.Color
    // ------------------------------------------------------------
    // Accepts "rgb(R, G, B)" format and returns a THREE.Color.
    // Returns white if parsing fails.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ParseRgbString(rgbString) {
        if (!rgbString || typeof rgbString !== 'string') {
            return new THREE.Color(1, 1, 1);                                  // <-- Fallback white
        }

        const match = rgbString.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
        if (!match) {
            return new THREE.Color(1, 1, 1);                                  // <-- Fallback white
        }

        return new THREE.Color(
            parseInt(match[1], 10) / 255.0,                                   // <-- R normalised to 0-1
            parseInt(match[2], 10) / 255.0,                                   // <-- G normalised to 0-1
            parseInt(match[3], 10) / 255.0                                    // <-- B normalised to 0-1
        );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Texture Loading Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Load Texture from URL (Async, Nullable)
    // ------------------------------------------------------------
    // Returns a Promise that resolves to a THREE.Texture or null.
    // Silently returns null if the URL is null/undefined.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__LoadTexture(textureUrl) {
        if (!textureUrl) return Promise.resolve(null);                        // <-- No URL, no texture

        return new Promise((resolve) => {
            Na__MaterialsSystem__TextureLoader.load(
                textureUrl,
                (texture) => {
                    texture.colorSpace = THREE.SRGBColorSpace;                // <-- Ensure correct colour space
                    resolve(texture);
                },
                undefined,
                (error) => {
                    console.warn(`[MaterialsSystem] Texture load failed: ${textureUrl}`, error);
                    resolve(null);                                            // <-- Graceful fallback
                }
            );
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Material Creation
// -----------------------------------------------------------------------------

    // FUNCTION | Create PBR Material from Library Config
    // ------------------------------------------------------------
    // Builds a THREE.MeshStandardMaterial using the full set of PBR
    // properties from a material library config entry. Handles
    // transparency, double-sided rendering, depth write, and
    // environment map intensity.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__CreatePbrMaterial(config, polygonOffsetConfig) {
        const polyCfg   = polygonOffsetConfig || { factor : 2, units : 2 };
        const baseColor = (typeof config.RenderAlbedoHex === 'string' && config.RenderAlbedoHex.length > 0)
            ? new THREE.Color(config.RenderAlbedoHex)
            : Na__MaterialsSystem__ParseRgbString(config.BaseColor);
        const emissive  = Na__MaterialsSystem__ParseRgbString(config.EmissiveFactor || 'rgb(0,0,0)');

        const isTransparent  = (config.Transparent === true);                 // <-- Explicit opt-in, defaults false
        const isDoubleSided  = (config.IsDoubleSided === true);              // <-- Explicit opt-in, defaults false (single-sided is more performant)
        const depthWrite     = (config.DepthWrite !== false);                 // <-- Defaults true, only false when explicitly set
        const opacity        = (typeof config.Opacity === 'number') ? config.Opacity : 1.0;
        const clearCoat      = (typeof config.PbrClearCoat === 'number') ? config.PbrClearCoat : 0.0;

        const materialParams = {
            color               : baseColor,
            roughness           : (typeof config.PbrRoughness === 'number') ? config.PbrRoughness : 1.0,
            metalness           : (typeof config.PbrMetallic  === 'number') ? config.PbrMetallic  : 0.0,
            transparent         : isTransparent,
            opacity             : opacity,
            side                : isDoubleSided ? THREE.DoubleSide : THREE.FrontSide,
            depthWrite          : depthWrite,
            emissive            : emissive,
            emissiveIntensity   : (typeof config.EmissiveIntensity === 'number') ? config.EmissiveIntensity : 0.0,
            envMapIntensity     : (typeof config.EnvMapIntensity === 'number') ? config.EnvMapIntensity : 0.0,
            polygonOffset       : true,
            polygonOffsetFactor : polyCfg.factor,
            polygonOffsetUnits  : polyCfg.units
        };

        if (typeof config.AlphaTest === 'number' && config.AlphaTest > 0) {
            materialParams.alphaTest = config.AlphaTest;                      // <-- Alpha testing threshold
        }

        let material;
        if (clearCoat > 0) {
            materialParams.clearcoat          = clearCoat;                    // <-- Promotes joinery paint / sealed hardwood to physical clearcoat
            materialParams.clearcoatRoughness = (typeof config.PbrClearCoatRoughness === 'number')
                ? config.PbrClearCoatRoughness
                : 0.4;
            material = new THREE.MeshPhysicalMaterial(materialParams);
        } else {
            material = new THREE.MeshStandardMaterial(materialParams);
        }

        if (config.ProceduralRecipe) {
            Na__MaterialsPbr__ApplyProceduralMaps(material, config);          // <-- Deterministic close-up grain / patina maps
        }

        material.name = config.SketchUpName || '';                            // <-- Preserve material name for debugging

        return material;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Texture Application
// -----------------------------------------------------------------------------

    // FUNCTION | Apply Texture Maps to Material (Async)
    // ------------------------------------------------------------
    // Reads the TextureMaps section of a config and loads any
    // non-null URLs, assigning them to the correct material slots.
    // Returns a Promise that resolves when all textures are loaded.
    // ------------------------------------------------------------
    async function Na__MaterialsSystem__ApplyTextureMaps(material, config) {
        const textureMaps = config.TextureMaps;
        if (!textureMaps) return;                                             // <-- No texture maps section

        const loadPromises = [];                                              // <-- Parallel texture loads

        if (textureMaps.BaseColorUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.BaseColorUrl).then((tex) => {
                    if (tex) material.map = tex;                              // <-- Base colour / diffuse map
                })
            );
        }

        if (textureMaps.NormalUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.NormalUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- Normal maps are linear
                        material.normalMap = tex;
                        if (typeof config.NormalScale === 'number') {
                            material.normalScale = new THREE.Vector2(config.NormalScale, config.NormalScale);
                        }
                    }
                })
            );
        }

        if (textureMaps.RoughnessUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.RoughnessUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- Roughness is linear
                        material.roughnessMap = tex;
                    }
                })
            );
        }

        if (textureMaps.MetallicUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.MetallicUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- Metallic is linear
                        material.metalnessMap = tex;
                    }
                })
            );
        }

        if (textureMaps.EmissiveUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.EmissiveUrl).then((tex) => {
                    if (tex) material.emissiveMap = tex;                      // <-- Emissive map
                })
            );
        }

        if (textureMaps.OcclusionUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.OcclusionUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- AO is linear
                        material.aoMap = tex;
                        if (typeof config.OcclusionStrength === 'number') {
                            material.aoMapIntensity = config.OcclusionStrength;
                        }
                    }
                })
            );
        }

        if (textureMaps.AlphaUrl) {
            loadPromises.push(
                Na__MaterialsSystem__LoadTexture(textureMaps.AlphaUrl).then((tex) => {
                    if (tex) {
                        tex.colorSpace = THREE.LinearSRGBColorSpace;          // <-- Alpha is linear
                        material.alphaMap   = tex;
                        material.transparent = true;                          // <-- Force transparency when alpha map present
                    }
                })
            );
        }

        await Promise.all(loadPromises);                                      // <-- Wait for all textures
        material.needsUpdate = true;                                          // <-- Flag material for GPU upload
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pipeline Exclusion Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read Ambient-Occlusion Exclusion Tokens from DataLib
    // ------------------------------------------------------------
    // Returns { tokens: [...], matchMode: 'contains'|'prefix' } sourced from
    // the Components DataLib Na__DataLib__PipelineExclusions section, or an
    // empty token list when unavailable (PureEngine never loads the DataLib).
    // ------------------------------------------------------------
    function Na__MaterialsSystem__GetAoExclusionTokens() {
        const exclusions = Na__DataLib__GetPipelineExclusions();
        if (!exclusions) return { tokens: [], matchMode: 'contains' };

        const aoSection = exclusions.Na__DataLib__PipelineExclusions__AmbientOcclusion;
        const tokens    = (aoSection && Array.isArray(aoSection.Names)) ? aoSection.Names : [];
        const matchMode = (typeof exclusions.MatchMode === 'string') ? exclusions.MatchMode : 'contains';
        return { tokens, matchMode };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Test a Name Against Exclusion Tokens
    // ------------------------------------------------------------
    function Na__MaterialsSystem__NameMatchesExclusion(name, tokens, matchMode) {
        if (!name || !tokens || tokens.length === 0) return false;
        for (const token of tokens) {
            if (!token) continue;
            if (matchMode === 'contains') {
                if (name.includes(token)) return true;
            } else if (name.startsWith(token) || token.startsWith(name)) {
                return true;
            }
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Test a Node or Any Ancestor Against Exclusion Tokens
    // ------------------------------------------------------------
    function Na__MaterialsSystem__NodeOrAncestorExcluded(node, tokens, matchMode) {
        if (!tokens || tokens.length === 0) return false;
        let current = node;
        while (current) {
            if (Na__MaterialsSystem__NameMatchesExclusion(current.name, tokens, matchMode)) {
                return true;
            }
            current = current.parent;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is This Mesh Node a Fat Line (Model Linework)?
    // ------------------------------------------------------------
    // LineSegments2 and Line2 extend THREE.Mesh, so isMesh is true for them.
    // Their materials belong to the linework systems (the loader, the linework
    // settings, the ornament fade), never to this module.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__IsFatLine(node) {
        return !!(node && (node.isLineSegments2 === true || node.isLine2 === true));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Main Material Swap Function
// -----------------------------------------------------------------------------

    // FUNCTION | Apply Materials from Library to Model Group
    // ------------------------------------------------------------
    // Traverses all meshes in a THREE.Group. For each mesh whose
    // material.name matches the lookup map, creates a new PBR
    // material from the library config and replaces the existing
    // material. Meshes with no match retain their current material
    // (whitecard fallback preserved). Each node's pre-swap material
    // is captured once in userData so the render engine switcher can
    // restore the original appearance later.
    //
    // Parameters:
    //   modelGroup        - THREE.Group containing loaded model meshes
    //   lookupMap         - Map<SketchUpName, MaterialConfig> from LibraryLoader
    //   materialsConfig   - MaterialsSystem__Config section from app config
    // ------------------------------------------------------------
    async function Na__MaterialsSystem__ApplyMaterials(modelGroup, lookupMap, materialsConfig) {
        if (!modelGroup || !lookupMap) return;                                 // <-- Guard against invalid input
        Na__MaterialsPbr__SeedFallbackLookup(lookupMap);                       // <-- Ensure SSOT v1.15.0 presets exist before GitHub push
        if (lookupMap.size === 0) return;

        const polygonOffsetConfig = {
            factor : (typeof materialsConfig.MaterialsSystem__Config__PolygonOffsetFactor === 'number')
                ? materialsConfig.MaterialsSystem__Config__PolygonOffsetFactor
                : 2,
            units  : (typeof materialsConfig.MaterialsSystem__Config__PolygonOffsetUnits === 'number')
                ? materialsConfig.MaterialsSystem__Config__PolygonOffsetUnits
                : 2
        };

        const materialCache   = new Map();                                    // <-- Cache created materials by SketchUpName
        const texturePromises = [];                                           // <-- Collect async texture loads
        let   swapCount       = 0;                                            // <-- Counter for logging
        let   aoExcludedCount = 0;                                            // <-- Meshes assigned to AO-excluded layer 1

        const { tokens: aoExclusionTokens, matchMode: aoExclusionMatchMode }  // <-- Name-based AO exclusion list from Components DataLib
            = Na__MaterialsSystem__GetAoExclusionTokens();

        const Na__MaterialsSystem__ResolveSwappedMaterial = (sourceMaterial) => {
            const materialName = sourceMaterial ? sourceMaterial.name : null;

            if (!materialName || !Na__MaterialsSystem__IsIndexedName(materialName)) {
                return sourceMaterial;                                         // <-- No indexed name, keep original material
            }

            const config = lookupMap.get(materialName);                        // <-- O(1) lookup by SketchUpName
            if (!config) return sourceMaterial;                                // <-- Not in library, keep existing material

            let pbrMaterial;

            if (materialCache.has(materialName)) {
                pbrMaterial = materialCache.get(materialName);                 // <-- Reuse cached material instance
            } else {
                pbrMaterial = Na__MaterialsSystem__CreatePbrMaterial(config, polygonOffsetConfig);
                materialCache.set(materialName, pbrMaterial);                  // <-- Cache for reuse

                const hasTextures = config.TextureMaps && Object.values(config.TextureMaps).some((url) => url !== null);
                if (hasTextures) {
                    texturePromises.push(
                        Na__MaterialsSystem__ApplyTextureMaps(pbrMaterial, config)
                    );
                }
            }

            swapCount++;
            return pbrMaterial;
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh) return;                                         // <-- Skip non-mesh nodes
            const isFatLine = Na__MaterialsSystem__IsFatLine(node);           // <-- Linework: no capture, no swap, AO rule only

            // ORIGINAL MATERIAL CAPTURE | Stored once (first swap only) so the
            // render engine switcher can restore the pre-swap appearance later.
            if (!isFatLine && node.userData.na_originalMaterial === undefined) {
                node.userData.na_originalMaterial = node.material;            // <-- Material or material array reference
            }

            if (isFatLine) {
                // A line keeps whatever material the linework systems gave it
            } else if (Array.isArray(node.material)) {
                node.material = node.material.map((material) => Na__MaterialsSystem__ResolveSwappedMaterial(material));
            } else {
                node.material = Na__MaterialsSystem__ResolveSwappedMaterial(node.material);
            }

            // AO EXCLUSION | Assign AO-exempt meshes to Three.js layer 1 so the
            // MaxEngine pipeline can temporarily blind the camera to layer 1
            // during depth pre-passes, preventing the SSAO shader from
            // accumulating occlusion on foliage geometry. Two drivers:
            // (a) material-level AoExclude flag, (b) name tokens from DataLib.
            let   na_aoExclude    = false;
            const primaryMaterial = Array.isArray(node.material) ? node.material[0] : node.material;
            if (primaryMaterial && Na__MaterialsSystem__IsIndexedName(primaryMaterial.name)) {
                const matConfig = lookupMap.get(primaryMaterial.name);
                if (matConfig && matConfig.AoExclude === true) {
                    na_aoExclude = true;                                      // <-- Material-driven AO exclusion
                }
            }
            if (!na_aoExclude && Na__MaterialsSystem__NodeOrAncestorExcluded(node, aoExclusionTokens, aoExclusionMatchMode)) {
                na_aoExclude = true;                                          // <-- Name-driven AO exclusion
            }
            if (na_aoExclude) {
                node.layers.set(1);                                           // <-- Layer 1 = AO-excluded; camera.layers.enable(1) in MaxEngine setup keeps it visible
                node.userData.na_aoExclude = true;                            // <-- Tag for debugging / identification
                aoExcludedCount++;
            }
        });

        if (texturePromises.length > 0) {
            await Promise.all(texturePromises);                               // <-- Wait for all texture loads
        }

        if (swapCount > 0 || aoExcludedCount > 0) {
            console.log(`[MaterialsSystem] Swapped ${swapCount} mesh material(s) across ${materialCache.size} unique material(s), AoExcluded=${aoExcludedCount}`);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Whitecard to All Indexed Materials (PureEngine Look)
    // ------------------------------------------------------------
    // PureEngine must render the classic whitecard appearance with NO face
    // colours or opacity. Since the model loader now preserves indexed
    // MAT###__ materials (required for the MaxEngine swap), this pass
    // replaces them with the shared whitecard material whenever PureEngine
    // is active. Originals are captured first so a later switch to
    // MaxEngine can restore the indexed names before its DataLib swap.
    //
    // Parameters:
    //   modelGroup             - THREE.Group containing loaded model meshes
    //   baseMeshMaterialConfig - models.baseMesh.material block from AppConfig
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ApplyWhitecardToIndexedMaterials(modelGroup, baseMeshMaterialConfig) {
        if (!modelGroup) return;

        const cfg = baseMeshMaterialConfig || {};
        const Na__Material__WhiteMat = new THREE.MeshStandardMaterial({
            color               : (cfg.whiteColor !== undefined) ? cfg.whiteColor : 0xffffff,
            roughness           : (typeof cfg.roughness === 'number') ? cfg.roughness : 1.0,
            metalness           : (typeof cfg.metalness === 'number') ? cfg.metalness : 0.0,
            side                : THREE.DoubleSide,
            polygonOffset       : true,
            polygonOffsetFactor : (typeof cfg.polygonOffsetFactor === 'number') ? cfg.polygonOffsetFactor : 2,
            polygonOffsetUnits  : (typeof cfg.polygonOffsetUnits === 'number') ? cfg.polygonOffsetUnits : 2
        });

        let replacedCount = 0;

        const resolveMaterial = (material) => {
            if (material && Na__MaterialsSystem__IsIndexedName(material.name)) {
                replacedCount++;
                return Na__Material__WhiteMat;                                // <-- Indexed material -> whitecard under PureEngine
            }
            return material;                                                  // <-- Non-indexed materials untouched
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh) return;                                         // <-- Skip non-mesh nodes
            if (Na__MaterialsSystem__IsFatLine(node)) return;                 // <-- Linework is never whitecarded, so never captured

            if (node.userData.na_originalMaterial === undefined) {
                node.userData.na_originalMaterial = node.material;            // <-- Capture for MaxEngine restore
            }

            if (Array.isArray(node.material)) {
                node.material = node.material.map(resolveMaterial);
            } else {
                node.material = resolveMaterial(node.material);
            }
        });

        if (replacedCount > 0) {
            console.log(`[MaterialsSystem] PureEngine whitecard enforced on ${replacedCount} indexed material slot(s)`);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Brightness-Match MAT000E__ Exempt Textures (PureEngine)
    // ------------------------------------------------------------
    // Exempt materials keep their embedded GLB texture (fake detail) but
    // under PureEngine's high ambient whitecard lighting they read dark
    // grey unless lifted. This pass clones each MAT000E__ slot (so the
    // MaxEngine restore original stays unboosted), forces a white base
    // colour, wires the diffuse map as emissiveMap, and applies a config
    // emissive intensity so textured detail sits near whitecard luminance.
    // Transparent exempt slots (MAT000E__ glazing carrying the SketchUp
    // Opacity slider) are skipped — they are glass, not fake detail, and an
    // emissive lift would make them glow instead of read as see-through.
    //
    // Parameters:
    //   modelGroup             - THREE.Group containing loaded model meshes
    //   baseMeshMaterialConfig - models.baseMesh.material block from AppConfig
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ApplyExemptTextureBrightness(modelGroup, baseMeshMaterialConfig) {
        if (!modelGroup) return;

        const cfg = baseMeshMaterialConfig || {};
        const emissiveIntensity = (typeof cfg.exemptTextureEmissiveIntensity === 'number')
            ? cfg.exemptTextureEmissiveIntensity
            : 0.4;                                                            // <-- Default lift toward whitecard key (keep detail readable)
        const emissiveColor = (cfg.exemptTextureEmissiveColor !== undefined)
            ? cfg.exemptTextureEmissiveColor
            : ((cfg.whiteColor !== undefined) ? cfg.whiteColor : 0xffffff);  // <-- Match whitecard white when unset

        if (emissiveIntensity <= 0) return;                                   // <-- Config can disable the boost

        let boostedCount = 0;

        const boostMaterial = (material) => {
            if (!material || !Na__MaterialsSystem__IsExemptName(material.name)) {
                return material;                                              // <-- Only MAT000E__ exempt slots
            }
            if (!material.map && !material.emissiveMap) {
                return material;                                              // <-- Nothing to lift without a texture
            }
            if (material.transparent === true || (typeof material.opacity === 'number' && material.opacity < 1.0)) {
                return material;                                              // <-- Transparent exempt = glazing, not fake detail; a lift would make it glow
            }

            const boosted               = material.clone();                   // <-- Keep na_originalMaterial undimmed for MaxEngine
            boosted.color               = new THREE.Color(0xffffff);          // <-- Avoid dark baseColourFactor multiplying the map
            boosted.emissive            = new THREE.Color(emissiveColor);
            boosted.emissiveIntensity   = emissiveIntensity;
            if (boosted.map && !boosted.emissiveMap) {
                boosted.emissiveMap = boosted.map;                            // <-- Detail drives both diffuse + emissive
            }
            if ('roughness' in boosted) boosted.roughness = 1.0;
            if ('metalness' in boosted) boosted.metalness = 0.0;
            boosted.needsUpdate = true;
            boostedCount++;
            return boosted;
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh) return;
            if (Na__MaterialsSystem__IsFatLine(node)) return;                 // <-- Linework has no MAT000E__ texture to lift

            if (Array.isArray(node.material)) {
                node.material = node.material.map(boostMaterial);
            } else {
                node.material = boostMaterial(node.material);
            }
        });

        if (boostedCount > 0) {
            console.log(`[MaterialsSystem] PureEngine MAT000E__ brightness matched on ${boostedCount} material slot(s) (emissiveIntensity=${emissiveIntensity})`);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Restore Original (Pre-Swap) Materials on a Model Group
    // ------------------------------------------------------------
    // Used when the render engine switches back to PureEngine at runtime.
    // Restores each node's captured original material and clears any AO
    // layer-1 assignment so meshes render normally on the default layer.
    // Door animation / interaction systems are unaffected: they hold
    // Object3D references and transforms, never material references.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__RestoreOriginalMaterials(modelGroup) {
        if (!modelGroup) return;

        let restoredCount = 0;

        modelGroup.traverse((node) => {
            if (!node.isMesh) return;                                         // <-- Skip non-mesh nodes

            if (!Na__MaterialsSystem__IsFatLine(node) && node.userData.na_originalMaterial !== undefined) {
                node.material = node.userData.na_originalMaterial;            // <-- Restore captured material (or array); a line's own material is never put back over the ornament fade's
                delete node.userData.na_originalMaterial;                     // <-- Allow fresh capture on next swap
                restoredCount++;
            }

            if (node.userData.na_aoExclude) {
                node.layers.set(0);                                           // <-- Return to default render layer
                delete node.userData.na_aoExclude;
            }
        });

        if (restoredCount > 0) {
            console.log(`[MaterialsSystem] Restored ${restoredCount} original mesh material(s)`);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mirror and Glass Environment Overrides
// -----------------------------------------------------------------------------

    // FUNCTION | Apply Mirror-Only Environment and Brightness Overrides
    // ------------------------------------------------------------
    // Applies env reflections and optional brightness boost only to
    // the targeted mirror material name, avoiding scene-wide tinting.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ApplyMirrorEnvironmentOverrides(modelGroup, envMapTexture, options = {}) {
        if (!modelGroup || !envMapTexture) return;

        const targetMaterialName = (typeof options.targetMaterialName === 'string' && options.targetMaterialName.length > 0)
            ? options.targetMaterialName
            : 'MAT140__Mirror__ClearDefault';

        const envIntensity      = Number.isFinite(options.envMapIntensity) ? options.envMapIntensity : 1.6;
        const brightnessBoost   = Number.isFinite(options.brightnessBoost) ? options.brightnessBoost : 1.15;
        const roughnessOverride = Number.isFinite(options.roughnessOverride) ? options.roughnessOverride : null;

        let mirrorMatchedCount = 0;
        const processedMaterials = new Set();                                 // <-- Ensures each material instance is only darkened once, even when shared across many meshes

        const applyToMaterial = (material) => {
            if (!material || material.name !== targetMaterialName) return;
            if (processedMaterials.has(material)) return;                     // <-- Skip: already processed (shared instance hit by another mesh)
            processedMaterials.add(material);

            material.envMap = envMapTexture;
            material.envMapIntensity = envIntensity;
            if (roughnessOverride !== null && 'roughness' in material) {
                material.roughness = roughnessOverride;
            }

            if (material.color && typeof material.color.multiplyScalar === 'function') {
                material.color.multiplyScalar(brightnessBoost);
            }

            material.needsUpdate = true;
            mirrorMatchedCount++;
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh || !node.material) return;

            if (Array.isArray(node.material)) {
                node.material.forEach(applyToMaterial);
            } else {
                applyToMaterial(node.material);
            }
        });

        console.log(
            `[MaterialsSystem] Mirror overrides applied: target=${targetMaterialName}, matched=${mirrorMatchedCount}, envIntensity=${envIntensity}`
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Glass Environment and Realism Overrides
    // ------------------------------------------------------------
    // Applies environment reflections plus optional realism overrides to
    // window glass. brightnessMultiplier darkens the DataLib base colour
    // (low values = dark reflective architectural glass); roughnessOverride
    // sharpens reflections; opacityOverride raises glass presence when set.
    // ------------------------------------------------------------
    function Na__MaterialsSystem__ApplyGlassEnvironmentOverrides(modelGroup, envMapTexture, options = {}) {
        if (!modelGroup || !envMapTexture) return;

        const targetMaterialName = (typeof options.targetMaterialName === 'string' && options.targetMaterialName.length > 0)
            ? options.targetMaterialName
            : 'MAT101__Glass__ClearDefault';

        const envIntensity         = Number.isFinite(options.envMapIntensity) ? options.envMapIntensity : 0.3;
        const brightnessMultiplier = Number.isFinite(options.brightnessMultiplier) ? options.brightnessMultiplier : 1.0;
        const roughnessOverride    = Number.isFinite(options.roughnessOverride) ? options.roughnessOverride : null;
        const opacityOverride      = Number.isFinite(options.opacityOverride) ? options.opacityOverride : null;
        let   glassMatchedCount    = 0;
        const processedMaterials  = new Set();                                // <-- Ensures each material instance is only darkened once, even when shared across many meshes (e.g. door leaves sharing one cached glass material)

        const applyToMaterial = (material) => {
            if (!material || material.name !== targetMaterialName) return;
            if (processedMaterials.has(material)) return;                     // <-- Skip: already processed (shared instance hit by another mesh)
            processedMaterials.add(material);

            material.envMap = envMapTexture;
            material.envMapIntensity = envIntensity;
            if (material.color && typeof material.color.multiplyScalar === 'function') {
                material.color.multiplyScalar(brightnessMultiplier);          // <-- Darken toward realistic dark glass
            }
            if (roughnessOverride !== null && 'roughness' in material) {
                material.roughness = roughnessOverride;                       // <-- Sharper reflections than DataLib default
            }
            if (opacityOverride !== null && 'opacity' in material) {
                material.opacity = opacityOverride;                           // <-- Optional stronger glass presence
            }
            material.needsUpdate = true;
            glassMatchedCount++;
        };

        modelGroup.traverse((node) => {
            if (!node.isMesh || !node.material) return;

            if (Array.isArray(node.material)) {
                node.material.forEach(applyToMaterial);
            } else {
                applyToMaterial(node.material);
            }
        });

        console.log(
            `[MaterialsSystem] Glass overrides applied: target=${targetMaterialName}, matched=${glassMatchedCount}, envIntensity=${envIntensity}, brightness=${brightnessMultiplier}, roughness=${roughnessOverride}, opacity=${opacityOverride}`
        );
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Material Swap API
    // ------------------------------------------------------------
    export {
        Na__MaterialsSystem__CreatePbrMaterial,
        Na__MaterialsSystem__ApplyMaterials,
        Na__MaterialsSystem__ApplyWhitecardToIndexedMaterials,
        Na__MaterialsSystem__ApplyExemptTextureBrightness,
        Na__MaterialsSystem__RestoreOriginalMaterials,
        Na__MaterialsSystem__ApplyMirrorEnvironmentOverrides,
        Na__MaterialsSystem__ApplyGlassEnvironmentOverrides
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
