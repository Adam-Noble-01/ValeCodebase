// =============================================================================
// VALEVISION3D - MULTI-MODEL LOADER
// =============================================================================
//
// FILE       : Na__ModelLoader__MultiModel.js
// NAMESPACE  : Na__ModelLoader
// MODULE     : MultiModel
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Load multiple categorized GLB model pairs (Mesh + Linework)
// CREATED    : 10-Feb-2026
//
// DESCRIPTION:
// - Loads multiple GLB model pairs from an array of CDN URLs.
// - Classifies each URL by parsing the ValeVision category and model type.
// - Accepts both __ValeVision__ (preferred) and __NaModel__ (backstop) namespaces.
// - Supports storey-based exports (Storey__{Name}__{Element}) producing distinct
//   per-element category keys — TrueVision parity for MaxModel projects.
// - Loads models sequentially in priority order defined by the GLB Builder tag ranges;
//   storey and unrecognised-but-valid categories load via the unordered second pass.
// - Indexed MAT###__ materials are preserved at load so the render-engine materials
//   swap pass can match them by name (glass, mirrors, etc.).
// - Transparent MAT000E__ exempt materials are preserved at load as glazing so the
//   SketchUp Opacity slider carried in the GLB survives into both render engines.
// - Each category gets its own THREE.Group for future per-category toggling.
// - Material config and linework config are read from AppConfig (passed in).
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/15__ModelLoader/Na__ModelLoader__MultiModel.js - hunks
//                   only: the camera-aware linework depth bias and its GLSL float literals (TrueVision
//                   MultiModel 1.3.0, TrueVision3D v2.38.1), beside the linetype categories (1.3.1,
//                   1.3.2) and the content stamp (1.4.0) this file already carried; the rest of the
//                   file is ValeVision's own
// - Source version: 1.4.0 (TrueVision3D v2.64.1, 18-Sep-2026; read at b2aa9151)
// - Ported on     : 01-Oct-2026 for ValeVision3D v2.71.2
// - Parity        : diverged (two independent lines since 10-Feb-2026: TrueVision's hunks are replayed
//                   into ValeVision's file, never taken whole)
// - Divergences   :
//   - ValeVision's own loader: the ValeVision and NaModel namespaces and storey categories, resilient
//     loads under a concurrency cap, the indexed and exempt material pass, and the linework colour
//     helpers kept in this file.
//   - Not taken from TrueVision: the LineworkColours__ module split with its edge lightness reduction,
//     and the instance consolidation - 3D-tab concerns outside the drawing system.
//   - Banner and console prefix read ValeVision3D.
// - Back-port     : none.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 01-Dec-2026 - Version 1.3.3 (ValeVision3D v2.99.22)
// - Anisotropic filtering (anisotropy = 8) applied to embedded GLB mesh textures (map and
//   emissiveMap) in Na__ModelLoader__PrepareMeshMaterial, plus neutral 0xffffff base colour
//   safeguard on MAT000E__BakedPattern__ textures so baked pitched-roof and wall linework stays
//   razor-sharp at low grazing camera angles and matches adjacent whitecard surfaces.
//
// 25-Nov-2026 - Version 1.3.2 (ValeVision3D v2.99.1)
// - Na__ModelLoader__LoadPlacedPair: one placed asset's GLB pair, prepared exactly as a model
//   category is, for 19__System__Furnishings. Additive: nothing the model loads changed.
//
// 01-Oct-2026 - Version 1.3.1
// - The linework depth bias is camera-aware, ported from TrueVision3D
//   MultiModel 1.3.0 (v2.38.1, 14-Sep-2026). Through an orthographic camera the
//   logarithmic depth buffer writes LINEAR depth (gl_FragCoord.z), so the fixed
//   0.00015 was that share of the whole camera range: 75 mm across the drawing
//   cameras' 10 mm to 500 m, and every SketchUp line up to 75 mm behind a face
//   drew through it in plans, elevations and their Layout Editor base images -
//   the line bleed at fascias and parapets. An orthographic camera now takes
//   RenderConfig__Linework__OrthoDepthBiasMm as a distance (2 mm, in the app
//   config); perspective renders keep the constant unchanged.
// - Bias values go into the shader as GLSL float literals, inside
//   USE_LOGARITHMIC_DEPTH_BUFFER: a whole-number config value pasted in as-is
//   was a compile error.
// - Header: PORT NOTE added; the three June entries below put newest first.
//   Ported for ValeVision3D v2.71.2.
//
// 18-Sep-2026 - Version 1.3.0
// - Content stamp. Each GLB's scene is hashed the moment it is parsed - node
//   placements, every geometry attribute and index, material names and colours
//   (Na__ModelLoader__ContentStamp__) - and the hash rides on the mesh or
//   linework root's userData. The model fingerprint reads it, so a re-export
//   that moves something without changing a triangle count re-keys every
//   drawing cached from the model. Read before the material pass and the fat
//   line upgrade, which are the loader's doing and not the model's. Categories
//   load in parallel here; a stamp belongs to one file, so the order they land
//   in does not matter. Ported from TrueVision3D 1.4.0 (v2.64.1).
//
// 18-Sep-2026 - Version 1.2.3
// - Linetype linework. The eight Linetype__ categories take their place at the
//   end of the load order; the URL parse and the mesh-optional pair loader
//   already handled them. A category matching RenderConfig__Linework__Projection-
//   OnlyCategoryTokens then loads with material.visible false on every fat line,
//   so no 3D render draws it while the objects stay visible for the projected
//   linework to read. Ported from TrueVision3D MultiModel 1.3.2.
//
// 21-Aug-2026 - Version 1.2.2
// - LoadSingleMesh preserves transparent MAT000E__ exempt materials (clone +
//   transparent + depthWrite false) instead of collapsing them into the opaque
//   shared whitecard, so exempt glazing reads as see-through under PureEngine.
//
// 25-Jun-2026 - Version 1.2.1
// - Orbit Helper Cube visibility regression fix (ValeVision3D v2.9.1): strip ?query
//   from filename before OrbitHelperCube regex and ParseModelUrl classification so
//   v2.9.0 build-version cache-bust (?v=) no longer prevents cube separation.
//
// 11-Jun-2026 - Version 1.2.0
// - PWA stability fix: LoadSingleMesh, LoadSingleLinework, LoadOrbitHelperCube
//   now use Na__ResilientLoad__GltfLoadWithTimeout (timeout + retry) instead of
//   bare loader.loadAsync, preventing stalled iOS connections from hanging the
//   pipeline indefinitely.
// - LoadAllModels accepts resilienceConfig parameter and uses
//   Na__ResilientLoad__RunWithConcurrencyCap to load categories in parallel
//   (default cap 3) instead of fully sequential. Mesh+linework within each
//   category remain sequential. Results are ordered to preserve Map insertion
//   order matching priority order.
//
// 10-Jun-2026 - Version 1.1.0
// - Added Na__ModelUrl__StoreyParseRegex + storey branch in ParseModelUrl (before
//   the legacy fallback) so storey GLB sets no longer collapse into the single
//   ValeVision__LegacyModel bucket (was causing 5-of-13 file loads).
// - LoadSingleMesh now preserves indexed MAT###__ materials (clone + polygon
//   offset only) instead of whitecard-replacing them, and handles multi-material
//   arrays. Non-indexed materials keep the exact previous whitecard treatment.
//
// =============================================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { Na__Math__ConvertMmToUnits } from '../04__MathUtils/Na__Math__Units.js';

// MODULE IMPORTS | Resilient Load Helpers (timeout, retry, concurrency cap)
// @delegate: ../03__AppUtils/Na__AppUtils__ResilientLoad__.js
import {
    Na__ResilientLoad__GltfLoadWithTimeout,
    Na__ResilientLoad__RunWithConcurrencyCap
} from '../03__AppUtils/Na__AppUtils__ResilientLoad__.js';

// MODULE IMPORTS | Content Stamp (what each GLB held when it loaded)
// @delegate: ./Na__ModelLoader__ContentStamp__.js
import {
    Na__ModelStamp__Stamp,
    Na__ModelStamp__Carry
} from './Na__ModelLoader__ContentStamp__.js';


// -----------------------------------------------------------------------------
// REGION | Module Constants and Category Registry
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Model Category Loading Priority Order
    // ------------------------------------------------------------
    // Matches GLB Builder tag range definitions, rebranded to ValeVision namespace.
    // Building models load first, then environment, furniture, vegetation, context.
    // ------------------------------------------------------------
    const Na__ModelCategories__LoadOrder = [
        "ValeVision__MainBuildingModel__Existing",   // <-- Tag 10-19: Existing building
        "ValeVision__MainBuildingModel__Proposed",   // <-- Tag 20-24: Proposed building (non-door)
        "ValeVision__MainBuildingModel__ProposedDoors",  // <-- Tag 25: Proposed building doors (ADR assemblies)
        "ValeVision__SiteBoundaries",                // <-- Tag 08: Site boundaries (fences, walls, site lines)
        "ValeVision__LandscapeEnvironment",          // <-- Tag 07, 09: Landscape & environment
        "ValeVision__GroundFloorFurniture",          // <-- Tag 30-38: Ground floor furniture
        "ValeVision__GroundFloorDecor",              // <-- Tag 39:    Ground floor high detail
        "ValeVision__FirstFloorFurniture",           // <-- Tag 40-48: First floor furniture
        "ValeVision__FirstFloorDecor",               // <-- Tag 49:    First floor high detail
        "ValeVision__Vegetation",                    // <-- Tag 50-59: Vegetation
        "ValeVision__SceneContextual",               // <-- Tag 62-70: Scene context (60 Entourage 2D and 61 Entourage Silhouette load unordered, after this list)
        "ValeVision__Linetype__DashedLines",         // <-- Linetype tag: 2D dashed linework, no mesh
        "ValeVision__Linetype__CentreLines",         // <-- Linetype tag: 2D centre linework, no mesh
        "ValeVision__Linetype__DottedLines",         // <-- Linetype tag: 2D dotted linework, no mesh
        "ValeVision__Linetype__DoorSwings",          // <-- Linetype tag: 2D door swing arcs, no mesh
        "ValeVision__Linetype__ClearanceLines",      // <-- Linetype tag: clearance zones, no mesh
        "ValeVision__Linetype__OverheadObjects",     // <-- Linetype tag: overhead extents in plan, no mesh
        "ValeVision__Linetype__BuildingJoins",       // <-- Linetype tag: building / party wall joins, no mesh
        "ValeVision__Linetype__ElementsForRemoval"   // <-- Linetype tag: demolition, no mesh
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | URL Parsing Regex
    // ------------------------------------------------------------
    // Primary: Accepts __ValeVision__ (CDN rebranded) and __NaModel__ (raw SketchUp export).
    // Supports optional project prefix (e.g., DeLisle__ValeVision__).
    // Captures: [1] namespace (ValeVision|NaModel), [2] category, [3] model type.
    // Storey:  Matches storey-based exports (e.g. Bagot__Storey__GroundFloor__ProposedWindows__MeshModel__.glb).
    // Captures: [1] storey name (GroundFloor), [2] element type (ProposedWindows), [3] model type.
    // Legacy:  Matches older __Layer-XX__BaseMeshModel__ / __LineworkModel__ patterns.
    // Captures: [1] model type indicator (BaseMeshModel|LineworkModel).
    // OrbitHelperCube: Matches OrbitHelperCube GLB files exported from SketchUp for orbit target positioning.
    // ------------------------------------------------------------
    const Na__ModelUrl__ParseRegex        = /(?:.*?__)?(ValeVision|NaModel|TrueVision)__(.+?)__(MeshModel|LineworkModel)__\.glb/i;
    const Na__ModelUrl__StoreyParseRegex  = /(?:.*?__)?Storey__([A-Za-z]+)__([A-Za-z]+)__(MeshModel|LineworkModel)__\.glb/i;  // <-- Storey-based export naming (TrueVision parity)
    const Na__ModelUrl__LegacyParseRegex  = /__(BaseMeshModel|LineworkModel|MeshModel)__/i;
    const Na__ModelUrl__LegacyCategoryKey = "ValeVision__LegacyModel";   // <-- Fallback category for legacy URLs
    const Na__ModelUrl__OrbitCubeRegex    = /OrbitHelperCube__MeshModel__\.glb$/i;  // <-- Orbit helper cube detection
    const Na__ModelLoader__ProjectionOnlyTokens = ['Linetype__'];                   // <-- Hardcoded fallback - overridden by AppConfig at runtime
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | URL Classification Functions
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Parse Single Model URL Into Category and Type
    // ------------------------------------------------------------
    function Na__ModelLoader__ParseModelUrl(url) {
        if (!url || typeof url !== 'string') return null;                // <-- Guard against invalid input

        const filename  = url.split('/').pop().split('?')[0];            // <-- Filename without any ?query (robust to cache-bust tokens)

        // PRIMARY REGEX | New ValeVision / NaModel naming convention
        const match = Na__ModelUrl__ParseRegex.exec(filename);           // <-- Run primary regex
        if (match) {
            const namespace = match[1];                                  // <-- ValeVision or NaModel
            const category  = match[2];                                  // <-- e.g. MainBuildingModel__Existing
            const modelType = match[3];                                  // <-- MeshModel or LineworkModel

            // NORMALIZE NAMESPACE | NaModel -> ValeVision (backstop support)
            const normalizedCategory = `ValeVision__${category}`;        // <-- Always use ValeVision prefix

            return {
                url            : url,                                    // <-- Original full URL
                category       : normalizedCategory,                     // <-- Normalized category key
                modelType      : modelType,                              // <-- MeshModel or LineworkModel
                rawNamespace   : namespace                               // <-- Original namespace for logging
            };
        }

        // STOREY REGEX | Storey-based exports (TrueVision parity — MUST run before legacy fallback)
        // Produces distinct category keys per storey element (e.g. Storey__GroundFloor__ProposedDoors)
        // so multi-storey GLB sets do not collapse into the single legacy bucket.
        const storeyMatch = Na__ModelUrl__StoreyParseRegex.exec(filename);
        if (storeyMatch) {
            const storeyName  = storeyMatch[1];                          // <-- e.g. GroundFloor
            const elementType = storeyMatch[2];                          // <-- e.g. ProposedWindows
            const modelType   = storeyMatch[3];                          // <-- MeshModel or LineworkModel

            const storeyCategory = `Storey__${storeyName}__${elementType}`;  // <-- Distinct per storey element

            return {
                url            : url,                                    // <-- Original full URL
                category       : storeyCategory,                         // <-- Storey-scoped category key
                modelType      : modelType,                              // <-- MeshModel or LineworkModel
                rawNamespace   : 'Storey'                                // <-- Flag as storey for logging
            };
        }

        // LEGACY REGEX | Older __Layer-XX__BaseMeshModel__ / __LineworkModel__ patterns
        const legacyMatch = Na__ModelUrl__LegacyParseRegex.exec(filename);
        if (legacyMatch) {
            const legacyType = legacyMatch[1];                           // <-- BaseMeshModel, MeshModel, or LineworkModel
            const modelType  = (legacyType === 'LineworkModel')
                ? 'LineworkModel'                                        // <-- Map to LineworkModel
                : 'MeshModel';                                           // <-- BaseMeshModel and MeshModel -> MeshModel

            return {
                url            : url,                                    // <-- Original full URL
                category       : Na__ModelUrl__LegacyCategoryKey,        // <-- Fallback legacy category
                modelType      : modelType,                              // <-- MeshModel or LineworkModel
                rawNamespace   : 'Legacy'                                // <-- Flag as legacy for logging
            };
        }

        return null;                                                     // <-- No match at all
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Classify All Model URLs Into Category Map
    // ------------------------------------------------------------
    function Na__ModelLoader__ClassifyUrls(modelUrls) {
        const categoryMap = {};                                          // <-- { category: { meshUrl, lineworkUrl } }

        for (const url of modelUrls) {
            const parsed = Na__ModelLoader__ParseModelUrl(url);          // <-- Parse each URL
            if (!parsed) {
                console.warn('[ValeVision3D] Unrecognized model URL, skipping:', url);
                continue;                                                // <-- Skip unrecognized URLs
            }

            if (!categoryMap[parsed.category]) {
                categoryMap[parsed.category] = {
                    meshUrl     : null,                                  // <-- MeshModel URL slot
                    lineworkUrl : null                                   // <-- LineworkModel URL slot
                };
            }

            if (parsed.modelType === 'MeshModel') {
                categoryMap[parsed.category].meshUrl = parsed.url;       // <-- Assign mesh URL
            } else if (parsed.modelType === 'LineworkModel') {
                categoryMap[parsed.category].lineworkUrl = parsed.url;   // <-- Assign linework URL
            }
        }

        return categoryMap;                                              // <-- Return classified map
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Orbit Helper Cube Functions
// -----------------------------------------------------------------------------

    // FUNCTION | Separate OrbitHelperCube URL from Model URLs
    // ------------------------------------------------------------
    // Filters out the OrbitHelperCube URL from the model URLs array.
    // Returns both the orbit cube URL (if found) and the filtered URLs array.
    // ------------------------------------------------------------
    function Na__ModelLoader__SeparateOrbitCubeUrl(modelUrls) {
        if (!Array.isArray(modelUrls) || modelUrls.length === 0) {
            return { orbitCubeUrl: null, filteredUrls: [] };  // <-- Return empty result for invalid input
        }

        const filteredUrls = [];                              // <-- Filtered URLs without orbit cube
        let orbitCubeUrl = null;                              // <-- Extracted orbit cube URL

        for (const url of modelUrls) {
            if (typeof url !== 'string') continue;            // <-- Skip invalid URLs

            const filename = url.split('/').pop().split('?')[0];  // <-- Strip ?v= cache-bust token before matching
            if (Na__ModelUrl__OrbitCubeRegex.test(filename)) {
                orbitCubeUrl = url;                           // <-- Found orbit cube URL
                console.log('[ValeVision3D] Found OrbitHelperCube:', url);
            } else {
                filteredUrls.push(url);                       // <-- Keep non-cube URLs
            }
        }

        return { orbitCubeUrl, filteredUrls };                // <-- Return separated URLs
    }
    // ------------------------------------------------------------


    // FUNCTION | Load OrbitHelperCube GLB and Extract Center Position
    // ------------------------------------------------------------
    // Loads the OrbitHelperCube GLB file and calculates its bounding box center.
    // Returns the loaded mesh root and the center position as a THREE.Vector3.
    // The center position is in 3D units (not millimeters).
    // ------------------------------------------------------------
    async function Na__ModelLoader__LoadOrbitHelperCube(orbitCubeUrl, loader, resilienceConfig) {
        if (!orbitCubeUrl || typeof orbitCubeUrl !== 'string') {
            return null;                                      // <-- Guard against invalid input
        }

        const gltfTimeoutMs = (resilienceConfig && resilienceConfig.LoadResilience__Config__GltfTimeoutMs)   || 45000;
        const retries       = (resilienceConfig && resilienceConfig.LoadResilience__Config__RetryCount)       || 2;
        const retryDelayMs  = (resilienceConfig && resilienceConfig.LoadResilience__Config__RetryBaseDelayMs) || 1000;

        try {
            const gltf = await Na__ResilientLoad__GltfLoadWithTimeout(loader, orbitCubeUrl, { timeoutMs: gltfTimeoutMs, retries, retryDelayMs }); // <-- Bounded load
            const meshRoot = gltf.scene;                      // <-- Extract scene graph

            // CALCULATE BOUNDING BOX CENTER
            const box = new THREE.Box3();                     // <-- Create bounding box
            box.setFromObject(meshRoot);                      // <-- Compute bounding box from scene

            const centerPosition = new THREE.Vector3();       // <-- Create center vector
            box.getCenter(centerPosition);                    // <-- Extract center point

            console.log('[ValeVision3D] OrbitHelperCube loaded. Center:', centerPosition);

            return {
                mesh: meshRoot,                               // <-- THREE.Group containing the cube mesh
                centerPosition: centerPosition                // <-- THREE.Vector3 center position
            };
        } catch (error) {
            console.error('[ValeVision3D] Failed to load OrbitHelperCube:', error);
            return null;                                      // <-- Return null on error
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Single Model Loading Functions
// -----------------------------------------------------------------------------

    // FUNCTION | Load Single Base Mesh GLB (Faces)
    // ------------------------------------------------------------
    async function Na__ModelLoader__LoadSingleMesh(modelUrl, baseMeshConfig, loader, resilienceConfig) {
        const gltfTimeoutMs    = (resilienceConfig && resilienceConfig.LoadResilience__Config__GltfTimeoutMs)   || 45000;
        const retries          = (resilienceConfig && resilienceConfig.LoadResilience__Config__RetryCount)       || 2;
        const retryDelayMs     = (resilienceConfig && resilienceConfig.LoadResilience__Config__RetryBaseDelayMs) || 1000;
        const gltf             = await Na__ResilientLoad__GltfLoadWithTimeout(loader, modelUrl, { timeoutMs: gltfTimeoutMs, retries, retryDelayMs }); // <-- Bounded load
        const meshRoot     = gltf.scene;                                 // <-- Extract scene graph
        Na__ModelStamp__Stamp(meshRoot);                                 // <-- What this file holds, read before anything below alters it: the model fingerprint's content half

        const indexedNameRegex      = /^MAT\d{3}__/;                     // <-- Indexed materials that survive to the swap pass (TrueVision parity)
        const exemptNameRegex       = /^MAT000E__/;                      // <-- MAT000E__ "Material Exempt" one-off materials (never SSOT enriched)
        const bakedPatternNameRegex = /^MAT000E__BakedPattern__/i;       // <-- Baked vector pattern textures (whitecard albedo parity)
        const embeddedTexAnisotropy = 8;                                 // <-- Keeps pitched roof / oblique wall linework sharp at grazing angles

        const Na__ApplyEmbeddedTextureAnisotropy = (mat) => {
            if (mat.map) {
                mat.map.anisotropy = Math.max(mat.map.anisotropy || 1, embeddedTexAnisotropy);
            }
            if (mat.emissiveMap && mat.emissiveMap !== mat.map) {
                mat.emissiveMap.anisotropy = Math.max(mat.emissiveMap.anisotropy || 1, embeddedTexAnisotropy);
            }
        };

        const Na__Material__WhiteMat = new THREE.MeshStandardMaterial({
            color               : baseMeshConfig.material.whiteColor,    // <-- White base color
            roughness           : baseMeshConfig.material.roughness,     // <-- Surface roughness
            metalness           : baseMeshConfig.material.metalness,     // <-- Metallic factor
            side                : THREE.DoubleSide,                      // <-- Render both faces
            polygonOffset       : true,                                  // <-- Enable polygon offset
            polygonOffsetFactor : baseMeshConfig.material.polygonOffsetFactor,
            polygonOffsetUnits  : baseMeshConfig.material.polygonOffsetUnits
        });

        let indexedMaterialsSeen = 0;                                    // <-- Diagnostics: indexed materials preserved
        let exemptGlazingSeen    = 0;                                    // <-- Diagnostics: transparent MAT000E__ materials preserved

        // SUB HELPER FUNCTION | Resolve Prepared Material for a Mesh Node
        // ------------------------------------------------------------
        // Indexed MAT###__ materials are PRESERVED (cloned + polygon offset only)
        // so the engine materials swap pass can match them by name (glass etc.).
        // Transparent MAT000E__ exempt materials are PRESERVED as glazing — the
        // GLB carries the SketchUp Opacity slider as alphaMode BLEND, and the
        // shared whitecard below is opaque, so collapsing them would block the
        // view out. Everything else keeps the exact pre-existing whitecard
        // treatment: textured -> emissive prep, untextured -> shared whitecard.
        // ------------------------------------------------------------
        const Na__ModelLoader__PrepareMeshMaterial = (sourceMaterial) => {
            if (!sourceMaterial || !sourceMaterial.isMaterial) {
                return Na__Material__WhiteMat;                           // <-- Missing material; apply shared whitecard
            }

            if (indexedNameRegex.test(sourceMaterial.name || '')) {
                indexedMaterialsSeen++;
                const preparedMaterial               = sourceMaterial.clone();  // <-- Preserve indexed material for swap pass
                preparedMaterial.side                = THREE.DoubleSide;
                preparedMaterial.polygonOffset       = true;
                preparedMaterial.polygonOffsetFactor = baseMeshConfig.material.polygonOffsetFactor;
                preparedMaterial.polygonOffsetUnits  = baseMeshConfig.material.polygonOffsetUnits;
                Na__ApplyEmbeddedTextureAnisotropy(preparedMaterial);
                return preparedMaterial;
            }

            // EXEMPT GLAZING | MAT000E__ + SketchUp opacity < 100% -> see-through
            const sourceIsTransparent = sourceMaterial.transparent === true
                || (typeof sourceMaterial.opacity === 'number' && sourceMaterial.opacity < 1.0);

            if (sourceIsTransparent && exemptNameRegex.test(sourceMaterial.name || '')) {
                exemptGlazingSeen++;
                const preparedMaterial               = sourceMaterial.clone();  // <-- Preserve GLB alpha (SketchUp Opacity slider)
                preparedMaterial.side                = THREE.DoubleSide;
                preparedMaterial.polygonOffset       = true;
                preparedMaterial.polygonOffsetFactor = baseMeshConfig.material.polygonOffsetFactor;
                preparedMaterial.polygonOffsetUnits  = baseMeshConfig.material.polygonOffsetUnits;
                preparedMaterial.transparent         = true;             // <-- Blend even when only opacity < 1 survived the GLB
                preparedMaterial.depthWrite          = false;            // <-- Glazing must not occlude geometry behind it
                preparedMaterial.userData            = Object.assign({}, preparedMaterial.userData, { na_exemptGlazing: true });  // <-- Tag for the shadow-cast opt-out below

                if (preparedMaterial.map && !preparedMaterial.emissiveMap) {
                    preparedMaterial.emissiveMap       = preparedMaterial.map;  // <-- Textured glazing keeps the emissive prep path
                    preparedMaterial.emissive          = new THREE.Color(baseMeshConfig.material.textureEmissive);
                    preparedMaterial.emissiveIntensity = 0.0;
                }
                Na__ApplyEmbeddedTextureAnisotropy(preparedMaterial);

                return preparedMaterial;
            }

            if (sourceMaterial.map || sourceMaterial.emissiveMap) {
                const preparedMaterial               = sourceMaterial.clone();  // <-- Textured: emissive whitecard treatment (unchanged)
                preparedMaterial.side                = THREE.DoubleSide;
                preparedMaterial.polygonOffset       = true;
                preparedMaterial.polygonOffsetFactor = baseMeshConfig.material.polygonOffsetFactor;
                preparedMaterial.polygonOffsetUnits  = baseMeshConfig.material.polygonOffsetUnits;
                preparedMaterial.emissive            = new THREE.Color(baseMeshConfig.material.textureEmissive);
                preparedMaterial.emissiveIntensity   = 0.0;

                if (preparedMaterial.map && !preparedMaterial.emissiveMap) {
                    preparedMaterial.emissiveMap = preparedMaterial.map; // <-- Use diffuse as emissive fallback
                }
                if (bakedPatternNameRegex.test(preparedMaterial.name || '') && preparedMaterial.color) {
                    preparedMaterial.color.setHex(baseMeshConfig.material.whiteColor);  // <-- Exact whitecard background parity
                }
                Na__ApplyEmbeddedTextureAnisotropy(preparedMaterial);

                preparedMaterial.roughness = 1.0;                        // <-- Override roughness for textured
                preparedMaterial.metalness = 0.0;                        // <-- Override metalness for textured
                return preparedMaterial;
            }

            return Na__Material__WhiteMat;                               // <-- Untextured non-indexed: shared whitecard (unchanged)
        };
        // ------------------------------------------------------------

        meshRoot.traverse((node) => {
            if (!node.isMesh) return;                                    // <-- Skip non-mesh nodes

            node.castShadow    = true;                                   // <-- Enable shadow casting
            node.receiveShadow = true;                                   // <-- Enable shadow receiving

            if (Array.isArray(node.material)) {
                node.material = node.material.map((mat) => Na__ModelLoader__PrepareMeshMaterial(mat));  // <-- Multi-material meshes
            } else {
                node.material = Na__ModelLoader__PrepareMeshMaterial(node.material);
            }

            // EXEMPT GLAZING | Shadow maps ignore opacity, so glass would drop a
            // solid silhouette onto whatever sits behind it. Opt these meshes out.
            const nodeMaterials = Array.isArray(node.material) ? node.material : [node.material];
            if (nodeMaterials.some((mat) => mat && mat.userData && mat.userData.na_exemptGlazing === true)) {
                node.castShadow = false;                                 // <-- Glazing lets light through
            }
        });

        if (indexedMaterialsSeen > 0 || exemptGlazingSeen > 0) {
            const modelNameForLog = (typeof modelUrl === 'string') ? modelUrl.split('/').pop() : 'UnknownModel.glb';
            console.log(`[ValeVision3D] Mesh material prep ${modelNameForLog}: preserved ${indexedMaterialsSeen} indexed material(s) for swap pass, ${exemptGlazingSeen} transparent MAT000E__ glazing material(s)`);
        }

        return meshRoot;                                                 // <-- Return processed mesh root
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Extract Imported Line Vertex Colours
    // ------------------------------------------------------------
    function Na__ModelLoader__ExtractLineColors(geometry) {
        const colorAttribute = geometry && geometry.getAttribute ? geometry.getAttribute('color') : null;
        if (!colorAttribute || colorAttribute.itemSize < 3) {
            return null;                                                     // <-- No usable imported line colours
        }

        const lineColors = [];
        const tempColor  = new THREE.Color();

        for (let vertexIndex = 0; vertexIndex < colorAttribute.count; vertexIndex++) {
            tempColor.fromBufferAttribute(colorAttribute, vertexIndex);      // <-- Reads RGB, safely ignoring alpha if present
            lineColors.push(tempColor.r, tempColor.g, tempColor.b);
        }

        return lineColors;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Quantized Colour Key
    // ------------------------------------------------------------
    function Na__ModelLoader__BuildColorKey(colorTriplet) {
        if (!Array.isArray(colorTriplet) || colorTriplet.length < 3) {
            return null;                                                     // <-- Guard against invalid colour triplets
        }

        const r = Math.round(THREE.MathUtils.clamp(colorTriplet[0], 0, 1) * 255);
        const g = Math.round(THREE.MathUtils.clamp(colorTriplet[1], 0, 1) * 255);
        const b = Math.round(THREE.MathUtils.clamp(colorTriplet[2], 0, 1) * 255);
        return `${r}_${g}_${b}`;                                             // <-- Stable RGB key for vote maps
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Register Colour Vote
    // ------------------------------------------------------------
    function Na__ModelLoader__RegisterColorVote(voteMap, colorTriplet, weight = 1) {
        const colorKey = Na__ModelLoader__BuildColorKey(colorTriplet);
        if (!colorKey) return;                                               // <-- Ignore invalid colours

        const existingVote = voteMap.get(colorKey);
        if (existingVote) {
            existingVote.weight += weight;                                   // <-- Accumulate weight for repeated colours
            return;
        }

        voteMap.set(colorKey, {
            color  : [colorTriplet[0], colorTriplet[1], colorTriplet[2]],    // <-- Store normalized RGB triplet
            weight : weight
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Dominant Colour from Vote Map
    // ------------------------------------------------------------
    function Na__ModelLoader__ResolveDominantColor(voteMap) {
        let dominantVote = null;

        voteMap.forEach((vote) => {
            if (!dominantVote || vote.weight > dominantVote.weight) {
                dominantVote = vote;                                          // <-- Track strongest vote
            }
        });

        return dominantVote ? [...dominantVote.color] : null;                 // <-- Return detached RGB triplet
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Dominant Imported Line Colour
    // ------------------------------------------------------------
    function Na__ModelLoader__ResolveDominantImportedLineColor(importedColors) {
        if (!Array.isArray(importedColors) || importedColors.length < 3) {
            return null;                                                      // <-- No imported colours to resolve
        }

        const colorVotes = new Map();
        for (let colorIndex = 0; colorIndex < importedColors.length; colorIndex += 3) {
            Na__ModelLoader__RegisterColorVote(colorVotes, [
                importedColors[colorIndex],
                importedColors[colorIndex + 1],
                importedColors[colorIndex + 2]
            ]);
        }

        return Na__ModelLoader__ResolveDominantColor(colorVotes);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find Colour by Exact or Prefix Name Match
    // ------------------------------------------------------------
    // Exact match first; otherwise longest prefix match (e.g. linework "CubeInstance1"
    // preferred over "Cube" when mesh is "CubeInstance1").
    // ------------------------------------------------------------
    function Na__ModelLoader__FindColorByName(objectName, colorByName) {
        if (!objectName || typeof objectName !== 'string') return null;

        if (colorByName[objectName]) {
            return colorByName[objectName];                                   // <-- Exact match
        }

        let bestMatch = null;
        let bestLength = 0;
        for (const key of Object.keys(colorByName)) {
            if (!key) continue;
            const objectStartsKey = objectName.startsWith(key);
            const keyStartsObject = key.startsWith(objectName);
            if (objectStartsKey || keyStartsObject) {
                const matchLen = Math.min(key.length, objectName.length);
                if (matchLen > bestLength) {
                    bestLength = matchLen;
                    bestMatch = colorByName[key];
                }
            }
        }
        return bestMatch;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Profile Colour from Named Context
    // ------------------------------------------------------------
    function Na__ModelLoader__ResolveProfileColorForObject(object, colorByName, rootColor) {
        let current = object;

        while (current) {
            const matchedColor = current.name ? Na__ModelLoader__FindColorByName(current.name, colorByName) : null;
            if (matchedColor) {
                return [...matchedColor];                                    // <-- Prefer nearest named colour match (exact or prefix)
            }
            current = current.parent;
        }

        return rootColor ? [...rootColor] : null;                             // <-- Fall back to linework root colour
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Profile Line Colours to Mesh Root
    // ------------------------------------------------------------
    function Na__ModelLoader__ApplyProfileLineColoursToMeshRoot(meshRoot, lineworkRoot) {
        if (!meshRoot || !lineworkRoot) {
            return meshRoot;                                                  // <-- Need both roots to build profile-colour mapping
        }

        const colorByName = lineworkRoot.userData.Na__ProfileLineColorByName || {};
        const rootColor   = lineworkRoot.userData.Na__ProfileLineColorDominant || null;
        if (!rootColor && Object.keys(colorByName).length === 0) {
            return meshRoot;                                                  // <-- No usable linework colours to propagate
        }

        meshRoot.userData.Na__ProfileLineColorDominant = rootColor ? [...rootColor] : null;
        if (rootColor) {
            meshRoot.userData.Na__ProfileLineColor = [...rootColor];           // <-- Set on root so child meshes inherit when no name match
        }

        meshRoot.traverse((node) => {
            if (!node.isMesh) return;                                         // <-- Profile colour is only needed on mesh objects

            const resolvedColor = Na__ModelLoader__ResolveProfileColorForObject(node, colorByName, rootColor);
            if (resolvedColor) {
                node.userData.Na__ProfileLineColor = resolvedColor;            // <-- Store per-mesh dominant colour for profile prepass
            }
        });

        return meshRoot;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Number as a GLSL Float Literal
    // ------------------------------------------------------------
    // GLSL ES has no implicit int-to-float conversion, so a whole-number config
    // value pasted into a float expression as-is does not compile.
    // ------------------------------------------------------------
    function Na__ModelLoader__GlslFloat(value) {
        const number = Number(value);
        return Number.isFinite(number) ? number.toFixed(9) : '0.000000000';
    }
    // ------------------------------------------------------------


    // FUNCTION | Upgrade Imported Linework Root to Fat Lines
    // ------------------------------------------------------------
    function Na__ModelLoader__UpgradeLineworkRoot(lineworkRoot, lineworkConfig, lineResolution) {
        if (!lineworkRoot) {
            return lineworkRoot;                                              // <-- Guard against invalid scene roots
        }

        const nodesToReplace = [];                                            // <-- Collect line nodes for replacement
        const rootColorVotes = new Map();                                     // <-- Dominant colour votes for whole linework root
        const colorVotesByName = new Map();                                   // <-- Dominant colour votes keyed by line object name
        lineworkRoot.traverse((node) => {
            if (node.isLineSegments || node.isLine) {
                nodesToReplace.push(node);                                    // <-- Queue for fat-line replacement
            }
        });

        nodesToReplace.forEach((node) => {
            const positions = node.geometry.attributes.position.array;         // <-- Get vertex positions
            const importedColors = Na__ModelLoader__ExtractLineColors(node.geometry);   // <-- Preserve exported SketchUp edge colours when present
            const dominantLineColor = Na__ModelLoader__ResolveDominantImportedLineColor(importedColors);

            const fatLineGeometry = new LineSegmentsGeometry();
            fatLineGeometry.setPositions(positions);                           // <-- Set line segment positions
            if (importedColors) {
                fatLineGeometry.setColors(importedColors);                     // <-- Carry glTF COLOR_0 into fat-line geometry
            }
            fatLineGeometry.computeBoundingBox();                              // <-- Required for frustum culling
            fatLineGeometry.computeBoundingSphere();                           // <-- Required for frustum culling

            const fatLineMaterial = new LineMaterial({
                color               : importedColors ? 0xffffff : lineworkConfig.RenderConfig__Linework__EdgeColor,  // <-- Imported colours use white multiplier; config colour is fallback
                linewidth           : lineworkConfig.RenderConfig__Linework__LineWidth,          // <-- Line width from config
                resolution          : lineResolution,                                            // <-- Screen resolution for line width
                worldUnits          : false,                                                     // <-- Screen-space line width
                vertexColors        : !!importedColors,                                          // <-- Enable per-vertex colours when exported linework provides them
                depthTest           : true,                                                      // <-- Enable depth testing
                depthWrite          : true,                                                      // <-- Enable depth writing
                polygonOffset       : true,                                                      // <-- Enable polygon offset
                polygonOffsetFactor : lineworkConfig.RenderConfig__Linework__PolygonOffsetFactor,
                polygonOffsetUnits  : lineworkConfig.RenderConfig__Linework__PolygonOffsetUnits
            });

            // DEPTH BIAS | Pull line fragments forward so a line wins against its own face
            // ------------------------------------------------------------
            // TWO CAMERAS, TWO KINDS OF DEPTH. Through a perspective camera the
            // logarithmic depth buffer writes log depth, and DepthBias is a small
            // share of it. Through an orthographic camera three writes
            // gl_FragCoord.z instead - linear from near to far - so the same
            // constant is that share of the whole camera range: 0.00015 of the
            // drawing cameras' 500 m is 75 mm, and every line up to 75 mm behind
            // a face drew through it in plans, elevations and their base images.
            // An orthographic camera therefore takes the bias as a DISTANCE,
            // OrthoDepthBiasMm, turned into depth by its own range: for an
            // orthographic projection |projectionMatrix[2][2]| / 2 is exactly
            // 1 / (far - near) of window depth per scene unit.
            // ------------------------------------------------------------
            const depthBias      = Na__ModelLoader__GlslFloat((lineworkConfig.RenderConfig__Linework__DepthBias != null)
                ? lineworkConfig.RenderConfig__Linework__DepthBias
                : 0.00015);
            const orthoBiasUnits = Na__ModelLoader__GlslFloat(Na__Math__ConvertMmToUnits((lineworkConfig.RenderConfig__Linework__OrthoDepthBiasMm != null)
                ? lineworkConfig.RenderConfig__Linework__OrthoDepthBiasMm
                : 2));
            fatLineMaterial.onBeforeCompile = (shader) => {
                shader.vertexShader = shader.vertexShader
                    .replace('#include <logdepthbuf_pars_vertex>', `#include <logdepthbuf_pars_vertex>
                    varying float vNaOrthoDepthPerUnit;`)
                    .replace('#include <logdepthbuf_vertex>', `#include <logdepthbuf_vertex>
                    vNaOrthoDepthPerUnit = abs( projectionMatrix[ 2 ][ 2 ] ) * 0.5;`);
                shader.fragmentShader = shader.fragmentShader
                    .replace('#include <logdepthbuf_pars_fragment>', `#include <logdepthbuf_pars_fragment>
                    varying float vNaOrthoDepthPerUnit;`)
                    .replace('#include <logdepthbuf_fragment>', `#include <logdepthbuf_fragment>
                    #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
                    if (gl_FragDepth > 0.0) {
                        gl_FragDepth -= (vIsPerspective == 0.0) ? (${orthoBiasUnits} * vNaOrthoDepthPerUnit) : ${depthBias};
                    }
                    #endif`);
            };
            // ------------------------------------------------------------

            const fatLineSegment = new LineSegments2(fatLineGeometry, fatLineMaterial);
            fatLineSegment.computeLineDistances();                             // <-- Compute for proper rendering
            fatLineSegment.frustumCulled = true;                               // <-- Allow frustum culling with computed bounds
            fatLineSegment.renderOrder   = lineworkConfig.RenderConfig__Linework__RenderOrder;   // <-- Render order from config
            fatLineSegment.name          = node.name;                          // <-- Preserve original node naming for hierarchy/debug
            fatLineSegment.visible       = node.visible;                       // <-- Preserve visibility state
            fatLineSegment.userData      = { ...node.userData };               // <-- Preserve glTF extras/user data
            if (dominantLineColor) {
                fatLineSegment.userData.Na__ProfileLineColor = [...dominantLineColor];  // <-- Store object-level dominant colour
                Na__ModelLoader__RegisterColorVote(rootColorVotes, dominantLineColor, importedColors.length / 3);

                if (node.name) {
                    if (!colorVotesByName.has(node.name)) {
                        colorVotesByName.set(node.name, new Map());
                    }
                    Na__ModelLoader__RegisterColorVote(colorVotesByName.get(node.name), dominantLineColor, importedColors.length / 3);
                }
            }

            fatLineSegment.position.copy(node.position);                       // <-- Copy transform from original
            fatLineSegment.rotation.copy(node.rotation);
            fatLineSegment.scale.copy(node.scale);
            fatLineSegment.matrix.copy(node.matrix);
            fatLineSegment.matrixAutoUpdate = node.matrixAutoUpdate;

            if (node.parent) {
                node.parent.add(fatLineSegment);                               // <-- Replace in parent
                node.parent.remove(node);
            } else {
                lineworkRoot.add(fatLineSegment);                              // <-- Add to root fallback
            }

            node.geometry.dispose();                                           // <-- Clean up original geometry
        });

        lineworkRoot.renderOrder = 100;                                        // <-- Linework always renders on top
        lineworkRoot.userData.Na__ProfileLineColorDominant = Na__ModelLoader__ResolveDominantColor(rootColorVotes);
        lineworkRoot.userData.Na__ProfileLineColorByName = {};
        colorVotesByName.forEach((voteMap, objectName) => {
            const dominantNamedColor = Na__ModelLoader__ResolveDominantColor(voteMap);
            if (dominantNamedColor) {
                lineworkRoot.userData.Na__ProfileLineColorByName[objectName] = dominantNamedColor;
            }
        });
        return lineworkRoot;                                                   // <-- Return processed linework root
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is This Category's Linework for Drawings Only?
    // ------------------------------------------------------------
    function Na__ModelLoader__IsProjectionOnlyCategory(category, lineworkConfig) {
        const configured = lineworkConfig ? lineworkConfig.RenderConfig__Linework__ProjectionOnlyCategoryTokens : null;
        const tokens     = Array.isArray(configured) ? configured : Na__ModelLoader__ProjectionOnlyTokens;
        if (!category || tokens.length === 0) return false;

        const lower = String(category).toLowerCase();
        return tokens.some((token) => token && lower.indexOf(String(token).toLowerCase()) !== -1);
    }
    // ------------------------------------------------------------


    // FUNCTION | Take a Category's Linework Out of Every 3D Render
    // ------------------------------------------------------------
    // MATERIAL VISIBILITY, NOT OBJECT VISIBILITY, and the distinction is the
    // whole point. THREE skips an object whose material.visible is false, so no
    // 3D render draws these lines - the viewer, the image export, the Layout
    // Editor's raster underlay. The OBJECTS stay visible, because the projected
    // linework pipeline reads them by walking the scene graph and skips anything
    // whose .visible is false. Setting the root invisible would have hidden them
    // from the drawings as well, which is the opposite of what they are for.
    //
    // Each fat line carries its own LineMaterial (built per node in the upgrade
    // above), so this can never reach another category's lines.
    // ------------------------------------------------------------
    function Na__ModelLoader__HideLineworkFromRender(categoryGroup, lineworkRoot) {
        if (!lineworkRoot) return;

        if (categoryGroup) categoryGroup.userData.Na__LineworkProjectionOnly = true;
        lineworkRoot.userData.Na__LineworkProjectionOnly = true;

        lineworkRoot.traverse((node) => {
            if (!node.material) return;
            const materials = Array.isArray(node.material) ? node.material : [ node.material ];
            materials.forEach((material) => { if (material) material.visible = false; });
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Load Single Linework GLB (Fat Lines)
    // ------------------------------------------------------------
    async function Na__ModelLoader__LoadSingleLinework(modelUrl, lineworkConfig, loader, lineResolution, resilienceConfig) {
        const gltfTimeoutMs = (resilienceConfig && resilienceConfig.LoadResilience__Config__GltfTimeoutMs)   || 45000;
        const retries       = (resilienceConfig && resilienceConfig.LoadResilience__Config__RetryCount)       || 2;
        const retryDelayMs  = (resilienceConfig && resilienceConfig.LoadResilience__Config__RetryBaseDelayMs) || 1000;
        const gltf          = await Na__ResilientLoad__GltfLoadWithTimeout(loader, modelUrl, { timeoutMs: gltfTimeoutMs, retries, retryDelayMs }); // <-- Bounded load
        const lineworkRoot = gltf.scene;                                 // <-- Extract scene graph
        const stamp        = Na__ModelStamp__Stamp(lineworkRoot);        // <-- Before the fat line upgrade replaces every line it was read from
        const upgradedRoot = Na__ModelLoader__UpgradeLineworkRoot(lineworkRoot, lineworkConfig, lineResolution);
        Na__ModelStamp__Carry(stamp, upgradedRoot);
        return upgradedRoot;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Multi-Model Orchestration
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Dispatch Red Error Toast for a Failed GLB Load
    // ------------------------------------------------------------
    function Na__ModelLoader__DispatchLoadErrorToast(assetLabel) {
        window.dispatchEvent(new CustomEvent('na-show-toast', {
            detail: { message: `Model file failed to load: ${assetLabel}. Check console for details.`, isError: true }
        }));
    }
    // ------------------------------------------------------------


    // FUNCTION | Load All Models — Concurrency-Capped Parallel Categories
    // ------------------------------------------------------------
    // Main entry point. Accepts an array of CDN URLs, classifies them by
    // category and type, then loads all category pairs (Mesh + Linework)
    // in parallel with a concurrency cap from resilienceConfig. Within each
    // category, Mesh is loaded before Linework (Linework references Mesh for
    // profile-line colour application). Individual file failures are caught,
    // logged, and toasted — they do not abort sibling categories.
    // Returns a Map of category -> THREE.Group for future toggling support.
    //
    // resilienceConfig {object} - LoadResilience__Config block (timeouts, retries, cap).
    //   Expected key: LoadResilience__Config__GlbConcurrencyCap {number}
    // ------------------------------------------------------------
    async function Na__ModelLoader__LoadAllModels(modelUrls, modelGroupRoot, config, lineResolution, statusCallback, resilienceConfig) {
        const concurrencyCap  = (resilienceConfig && resilienceConfig.LoadResilience__Config__GlbConcurrencyCap) || 3; // <-- Max simultaneous category loads
        const loader          = new GLTFLoader();                         // <-- Shared GLB loader instance
        const categoryMap     = Na__ModelLoader__ClassifyUrls(modelUrls); // <-- Classify URLs by category
        const loadedGroups    = new Map();                                // <-- Ordered result Map (category -> Group)

        // LOG DISCOVERY SUMMARY
        const discoveredCategories = Object.keys(categoryMap);
        console.log(`[ValeVision3D] Discovered ${discoveredCategories.length} model categories (concurrency cap: ${concurrencyCap}):`);
        discoveredCategories.forEach((cat) => {
            const entry = categoryMap[cat];
            console.log(`  - ${cat}: Mesh=${entry.meshUrl ? 'YES' : 'NO'}, Linework=${entry.lineworkUrl ? 'YES' : 'NO'}`);
        });

        // BUILD ORDERED CATEGORY LIST (priority order first, then unordered)
        const orderedCategories = [
            ...Na__ModelCategories__LoadOrder.filter((cat) => !!categoryMap[cat]),       // <-- Priority categories in order
            ...Object.keys(categoryMap).filter((cat) => !Na__ModelCategories__LoadOrder.includes(cat)) // <-- Remaining (unordered)
        ];

        // SUB HELPER FUNCTION | Load a Single Category (Mesh then Linework, sequential within)
        // ---------------------------------------------------------------
        async function Na__ModelLoader__LoadCategory(category) {
            const entry           = categoryMap[category];
            const categoryGroup   = new THREE.Group();
            categoryGroup.name    = category;
            const shortName       = category.replace('ValeVision__', '').replace('Storey__', 'Storey.');

            // LOAD MESH
            if (entry.meshUrl) {
                if (statusCallback) statusCallback(`Loading ${shortName} Mesh...`);
                try {
                    const meshRoot = await Na__ModelLoader__LoadSingleMesh(entry.meshUrl, config.baseMesh, loader, resilienceConfig);
                    meshRoot.userData.Na__ModelType = 'mesh';             // <-- Tag for render passes & collision filters
                    categoryGroup.add(meshRoot);
                    console.log(`[ValeVision3D] Loaded Mesh: ${shortName}`);
                } catch (error) {
                    console.error(`[ValeVision3D] Failed to load Mesh for ${shortName}:`, error);
                    Na__ModelLoader__DispatchLoadErrorToast(`${shortName} (Mesh)`);
                }
            }

            // LOAD LINEWORK (after mesh; references mesh for profile colour application)
            if (entry.lineworkUrl) {
                if (statusCallback) statusCallback(`Loading ${shortName} Linework...`);
                try {
                    const lineworkRoot = await Na__ModelLoader__LoadSingleLinework(entry.lineworkUrl, config.RenderConfig__Linework, loader, lineResolution, resilienceConfig);
                    lineworkRoot.userData.Na__ModelType = 'linework';     // <-- Tag for render passes & collision filters
                    categoryGroup.add(lineworkRoot);
                    Na__ModelLoader__ApplyProfileLineColoursToMeshRoot(categoryGroup.children.find((child) => child !== lineworkRoot), lineworkRoot);
                    if (Na__ModelLoader__IsProjectionOnlyCategory(category, config.RenderConfig__Linework)) {
                        Na__ModelLoader__HideLineworkFromRender(categoryGroup, lineworkRoot);
                        console.log(`[ValeVision3D] Loaded Linework (drawings only, not rendered in 3D): ${shortName}`);
                    } else {
                        console.log(`[ValeVision3D] Loaded Linework: ${shortName}`);
                    }
                } catch (error) {
                    console.error(`[ValeVision3D] Failed to load Linework for ${shortName}:`, error);
                    Na__ModelLoader__DispatchLoadErrorToast(`${shortName} (Linework)`);
                }
            }

            return { category, categoryGroup };                           // <-- Return for ordered map insertion
        }
        // ---------------------------------------------------------------

        // RUN CATEGORIES VIA CONCURRENCY-CAPPED POOL
        const taskFactories = orderedCategories.map((cat) => () => Na__ModelLoader__LoadCategory(cat)); // <-- Zero-arg factories
        const results       = await Na__ResilientLoad__RunWithConcurrencyCap(taskFactories, concurrencyCap);

        // COLLECT RESULTS INTO ORDERED MAP (preserves priority order)
        for (const result of results) {
            if (!result || result instanceof Error) continue;             // <-- Skip pool-level failures (task errors are already caught inside)
            const { category, categoryGroup } = result;
            modelGroupRoot.add(categoryGroup);                            // <-- Add to scene
            loadedGroups.set(category, categoryGroup);                    // <-- Store for toggling
        }

        console.log(`[ValeVision3D] Multi-model loading complete. ${loadedGroups.size} categories loaded.`);
        return loadedGroups;
    }
    // ------------------------------------------------------------


    // FUNCTION | Load One Placed Asset's GLB Pair, Prepared Exactly as a Model Category
    // ------------------------------------------------------------
    // For pieces staff place in the scene (19__System__Furnishings, v2.99.1): the mesh and the
    // linework go through the very functions LoadAllModels gives a category, so a placed sofa is
    // dressed as a sofa exported with the model is: the same whitecard, the same kept MAT###__
    // materials for the engine swap, the same fat lines in each edge's own grey, the same profile
    // colours. Returns a Group holding the two roots, tagged as the model's are. It never touches
    // the model root, and a failure throws for the caller to report.
    // ------------------------------------------------------------
    let Na__ModelLoader__PlacedLoader = null;                             // <-- One loader for every placed pair, made on first use
    async function Na__ModelLoader__LoadPlacedPair(meshUrl, lineworkUrl, config, lineResolution, resilienceConfig) {
        if (!Na__ModelLoader__PlacedLoader) Na__ModelLoader__PlacedLoader = new GLTFLoader();
        const loader = Na__ModelLoader__PlacedLoader;
        const pairGroup = new THREE.Group();
        let meshRoot = null;

        if (meshUrl) {
            meshRoot = await Na__ModelLoader__LoadSingleMesh(meshUrl, config.baseMesh, loader, resilienceConfig);
            meshRoot.userData.Na__ModelType = 'mesh';                     // <-- As LoadAllModels tags it
            pairGroup.add(meshRoot);
        }
        if (lineworkUrl) {
            const lineworkRoot = await Na__ModelLoader__LoadSingleLinework(lineworkUrl, config.RenderConfig__Linework, loader, lineResolution, resilienceConfig);
            lineworkRoot.userData.Na__ModelType = 'linework';             // <-- Export line weights reach what is under this tag (T14)
            pairGroup.add(lineworkRoot);
            if (meshRoot) Na__ModelLoader__ApplyProfileLineColoursToMeshRoot(meshRoot, lineworkRoot);
        }
        return pairGroup;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Multi-Model Loader API
    // ------------------------------------------------------------
    export {
        Na__ModelLoader__LoadAllModels,
        Na__ModelLoader__LoadPlacedPair,
        Na__ModelLoader__UpgradeLineworkRoot,
        Na__ModelLoader__ApplyProfileLineColoursToMeshRoot,
        Na__ModelLoader__ClassifyUrls,
        Na__ModelLoader__ParseModelUrl,
        Na__ModelLoader__SeparateOrbitCubeUrl,
        Na__ModelLoader__LoadOrbitHelperCube,
        Na__ModelCategories__LoadOrder
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
