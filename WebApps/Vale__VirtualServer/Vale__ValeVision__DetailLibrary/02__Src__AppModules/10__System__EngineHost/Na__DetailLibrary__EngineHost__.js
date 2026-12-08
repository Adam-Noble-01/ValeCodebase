// =============================================================================
// VALEVISION DETAIL LIBRARY - ENGINE HOST (SHARED VALEVISION 3D MAXENGINE SEAM)
// =============================================================================
//
// FILE       : Na__DetailLibrary__EngineHost__.js
// NAMESPACE  : Na__DlEngine
// MODULE     : EngineHost - Sole Adapter Seam to ValeVision 3D MaxEngine
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Mount and drive ValeVision 3D's canonical MaxEngine composer,
//              DataLib PBR MaterialsSystem, HDRI environment, Maquette Studio
//              lighting stage, below-horizon OrbitControls, and 4:3 WebP
//              thumbnail capture without duplicating render engine code
// CREATED    : 01-Dec-2026
//
// DESCRIPTION:
// - CRITICAL ARCHITECTURE RULE (Adam, 01-Dec-2026):
//   "Do not reinvent the wheel, load the core engine code from ValeVision 3D
//   Max engine and add robust notes explaining we will maintain only one core
//   render engine not two, so we don't have vast amounts of parity to maintain
//   in the future."
// - This file is the ONLY module in ValeVision Detail Library that imports from
//   /valevision/02__Src__AppModules/... (mapped as "vv3d/" in index.html).
//   Every other module in Detail Library talks to Na__DlEngine__* here.
// - Renders on demand (zero GPU spin when idle) using MaxEngine's exact frame
//   sequence:
//     1. updateAoUniforms(camera)
//     2. renderDepthPrePass()
//     3. renderProfileNormals()
//     4. composer.render()
//     5. OnAfterRender overlays (SVG Measure tool, 3D Callout pin projection)
//
// =============================================================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

// SHARED VALEVISION 3D MAXENGINE IMPORTS (SINGLE ENGINE CODEBASE - NEVER COPY)
// @delegate: /valevision/02__Src__AppModules/05__RenderPipeline/02__Engine__MaxEngine/Na__RenderPipeline__MaxEngine__Setup.js
// @delegate: /valevision/02__Src__AppModules/20__System__MaterialsSystem/Na__MaterialsSystem__MaterialSwap.js
import { Na__RenderPipeline__MaxEngine__SetupComposer } from 'vv3d/05__RenderPipeline/02__Engine__MaxEngine/Na__RenderPipeline__MaxEngine__Setup.js';
import { Na__ViewportSize__Get, Na__ViewportSize__Watch } from 'vv3d/01__AppCore/Na__AppCore__ViewportSize__.js';
import { Na__MaterialsSystem__LoadLibrary, Na__MaterialsSystem__BuildLookup } from 'vv3d/20__System__MaterialsSystem/Na__MaterialsSystem__LibraryLoader.js';
import {
    Na__MaterialsSystem__CreatePbrMaterial,
    Na__MaterialsSystem__ApplyMaterials,
    Na__MaterialsSystem__ApplyGlassEnvironmentOverrides,
    Na__MaterialsSystem__ApplyWhitecardToIndexedMaterials,
    Na__MaterialsSystem__RestoreOriginalMaterials
} from 'vv3d/20__System__MaterialsSystem/Na__MaterialsSystem__MaterialSwap.js';
import { Na__MaterialsPbr__SeedFallbackLookup } from 'vv3d/20__System__MaterialsSystem/Na__MaterialsSystem__ProceduralPbr__.js';

import { Na__DlCoords__ThreeMmToMetres } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    const Na__DlEngine__DATALIB_GITHUB_URL = 'https://raw.githubusercontent.com/Adam-Noble-01/Plugins/main/Na__Common__DataLib__CoreSuEntityStandards/Na__DataLib__CoreIndex__Materials__.json';
    const Na__DlEngine__ANIM_SPEED_SCALE   = 0.75;                              // <-- Global 75% animation velocity scale (duration / 0.75)

    const Na__DlEngine__State = {
        initialized      : false,
        config           : null,
        canvas           : null,
        renderer         : null,
        scene            : null,
        camera           : null,
        controls         : null,
        orbitTarget      : new THREE.Vector3(0.45, 0.58, 0),
        modelRoot        : null,
        helpersGroup     : null,
        sectionCapGroup  : null,
        gridHelper       : null,
        pipeline         : null,
        envTexture       : null,
        materialsLookup  : new Map(),
        whitecardMode    : false,
        gridVisible      : true,
        gridSuppressedBy : new Set(),
        rafId            : 0,
        needsRender      : false,
        cameraFlight     : null,
        frameCallbacks   : new Set(),
        afterDrawHooks   : new Set()
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization & Stage Setup
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Load DataLib Materials Lookup (Local PC First, Then GitHub SSOT)
    // ------------------------------------------------------------
    async function Na__DlEngine__LoadMaterialsLookup() {
        let rawLib = null;
        try {
            const qs = window.location.search || '';
            const localResp = await fetch('api/datalib/materials' + qs, { credentials : 'same-origin' });
            if (localResp.ok) {
                rawLib = await localResp.json();
            }
        } catch (error) {
            rawLib = null;
        }

        if (!rawLib) {
            rawLib = await Na__MaterialsSystem__LoadLibrary(Na__DlEngine__DATALIB_GITHUB_URL, false);
        }

        const map = rawLib ? Na__MaterialsSystem__BuildLookup(rawLib, true) : new Map();
        Na__MaterialsPbr__SeedFallbackLookup(map);

        // Ensure all 6 DataLib v1.15.0 MAT612..MAT617 ironmongery finishes exist in lookup even before GitHub push
        const ironmongeryFallbacks = {
            'MAT612__Metal__Ironmongery__Brass'        : { SketchUpName : 'MAT612__Metal__Ironmongery__Brass',        BaseColor : 'rgb(192, 174, 138)', PbrRoughness : 0.35, PbrMetallic : 0.85, EnvMapIntensity : 0.70 },
            'MAT613__Metal__Ironmongery__Bronze'       : { SketchUpName : 'MAT613__Metal__Ironmongery__Bronze',       BaseColor : 'rgb(67, 61, 55)',    PbrRoughness : 0.50, PbrMetallic : 0.70, EnvMapIntensity : 0.50 },
            'MAT614__Metal__Ironmongery__SatinNickel'  : { SketchUpName : 'MAT614__Metal__Ironmongery__SatinNickel',  BaseColor : 'rgb(170, 172, 176)', PbrRoughness : 0.45, PbrMetallic : 0.85, EnvMapIntensity : 0.60 },
            'MAT615__Metal__Ironmongery__Chrome'       : { SketchUpName : 'MAT615__Metal__Ironmongery__Chrome',       BaseColor : 'rgb(205, 210, 214)', PbrRoughness : 0.10, PbrMetallic : 1.00, EnvMapIntensity : 1.00 },
            'MAT616__Metal__Ironmongery__BrushedSteel' : { SketchUpName : 'MAT616__Metal__Ironmongery__BrushedSteel', BaseColor : 'rgb(176, 181, 186)', PbrRoughness : 0.60, PbrMetallic : 0.85, EnvMapIntensity : 0.50 },
            'MAT617__Metal__Ironmongery__SatinChrome'  : { SketchUpName : 'MAT617__Metal__Ironmongery__SatinChrome',  BaseColor : 'rgb(214, 218, 222)', PbrRoughness : 0.35, PbrMetallic : 0.50, EnvMapIntensity : 0.30 }
        };
        Object.keys(ironmongeryFallbacks).forEach((matKey) => {
            if (!map.has(matKey)) map.set(matKey, ironmongeryFallbacks[matKey]);
        });

        // Align MAT312 Powder-Coated Anthracite & MAT622 Mill Aluminium with Lantern Designer Na__PbrMaterials__Config.json parity
        const existingMat312 = map.get('MAT312__Paint__ValeCard__Anthracite') || {};
        map.set('MAT312__Paint__ValeCard__Anthracite', Object.assign({}, existingMat312, {
            SketchUpName          : 'MAT312__Paint__ValeCard__Anthracite',
            BaseColor             : 'rgb(56, 62, 66)',
            RenderAlbedoHex       : '#424850',
            PbrRoughness          : 0.45,
            PbrMetallic           : 0.08,
            PbrClearCoat          : 0.18,
            PbrClearCoatRoughness : 0.38,
            EnvMapIntensity       : 0.55
        }));

        const existingMat622 = map.get('MAT622__Metal__Extrusion__MillAluminium') || {};
        map.set('MAT622__Metal__Extrusion__MillAluminium', Object.assign({}, existingMat622, {
            SketchUpName          : 'MAT622__Metal__Extrusion__MillAluminium',
            BaseColor             : 'rgb(206, 211, 216)',
            RenderAlbedoHex       : '#ced3d8',
            PbrRoughness          : 0.50,
            PbrMetallic           : 0.82,
            EnvMapIntensity       : 0.85
        }));

        Na__DlEngine__State.materialsLookup = map;
        return map;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Load Studio HDRI Environment Map With Fallback
    // ------------------------------------------------------------
    async function Na__DlEngine__LoadEnvironment(stageCfg) {
        const urls = [stageCfg.Stage__PrimaryHdriUrl, stageCfg.Stage__FallbackHdriUrl].filter(Boolean);
        const loader = new RGBELoader();

        for (let i = 0; i < urls.length; i++) {
            try {
                const hdrTex = await loader.loadAsync(urls[i]);
                hdrTex.mapping = THREE.EquirectangularReflectionMapping;
                const pmrem = new THREE.PMREMGenerator(Na__DlEngine__State.renderer);
                const envRT = pmrem.fromEquirectangular(hdrTex);
                hdrTex.dispose();
                pmrem.dispose();

                Na__DlEngine__State.envTexture = envRT.texture;
                Na__DlEngine__State.scene.environment = envRT.texture;
                Na__DlEngine__State.scene.environmentIntensity = Number.isFinite(stageCfg.Stage__EnvIntensity)
                    ? stageCfg.Stage__EnvIntensity
                    : 0.95;
                if (!Na__DlEngine__State.whitecardMode && Na__DlEngine__State.modelRoot) {
                    Na__DlEngine__TuneRootPbrMaterials(Na__DlEngine__State.modelRoot);
                }
                Na__DlEngine__RequestRender();
                return envRT.texture;
            } catch (error) {
                // Try fallback SkyDome
            }
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Shared MaxEngine and Maquette Studio Stage
    // ------------------------------------------------------------
    async function Na__DlEngine__Initialize(canvasEl, appConfig) {
        if (Na__DlEngine__State.initialized) return Na__DlEngine__State;

        const stageCfg = appConfig.DetailLibrary__AppConfig__Stage || {};
        const maxCfg   = appConfig.DetailLibrary__AppConfig__MaxEngine || {};
        const camCfg   = appConfig.DetailLibrary__AppConfig__Camera || {};

        const viewSize = Na__ViewportSize__Get();
        const renderer = new THREE.WebGLRenderer({
            canvas                 : canvasEl,
            antialias              : true,
            alpha                  : true,
            stencil                : true,
            depth                  : true,
            logarithmicDepthBuffer : true,                                      // <-- Required by MaxEngine SSAO & ProfileLines shaders
            preserveDrawingBuffer  : true,                                      // <-- Needed for instant 4:3 Save Thumbnail captures
            powerPreference        : 'high-performance'
        });

        const dprCap = Number.isFinite(stageCfg.Stage__PixelRatioCap) ? stageCfg.Stage__PixelRatioCap : 1.75;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
        renderer.setSize(viewSize.width, viewSize.height, false);               // <-- False keeps CSS ownership of #renderCanvas box
        renderer.outputColorSpace   = THREE.SRGBColorSpace;
        renderer.toneMapping        = THREE.NoToneMapping;                      // <-- Matches MaxEngine tuned working-space contract
        renderer.toneMappingExposure = 1.0;
        renderer.localClippingEnabled = true;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(stageCfg.Stage__BackgroundHex || '#f4f6f8');

        const camera = new THREE.PerspectiveCamera(
            camCfg.Camera__DefaultFovDeg || 32.0,
            viewSize.width / Math.max(1, viewSize.height),
            camCfg.Camera__NearM || 0.02,
            camCfg.Camera__FarM || 250.0
        );
        camera.position.set(-1.1, 1.15, 1.85);

        const controls = new OrbitControls(camera, canvasEl);
        controls.enableDamping   = true;
        controls.dampingFactor   = 0.08;
        controls.minDistance     = camCfg.Camera__MinDistanceM || 0.12;
        controls.maxDistance     = camCfg.Camera__MaxDistanceM || 22.0;
        controls.maxPolarAngle   = (camCfg.Camera__AllowBelowFloor === false) ? (Math.PI * 0.495) : Math.PI; // <-- Full below-horizon soffit/cill orbit
        controls.target.copy(Na__DlEngine__State.orbitTarget);
        controls.addEventListener('start', () => {
            Na__DlEngine__CancelCameraTransition();
        });
        controls.addEventListener('change', () => {
            Na__DlEngine__State.orbitTarget.copy(controls.target);
            Na__DlEngine__RequestRender();
        });

        // Maquette Studio Lighting Rig + Suppressible Ground Grid (kept inside helpersGroup)
        const helpersGroup = new THREE.Group();
        helpersGroup.name  = 'DetailLibrary__StudioHelpers';

        const ambient = new THREE.AmbientLight(0xffffff, stageCfg.Stage__AmbientIntensity || 2.15);
        const keyLight = new THREE.DirectionalLight(0xfffcf5, stageCfg.Stage__KeyLightIntensity || 0.72);
        keyLight.position.copy(Na__DlCoords__ThreeMmToMetres(stageCfg.Stage__KeyLightPositionMm || [2800, 4200, 3200]));

        const fillLight = new THREE.DirectionalLight(0xeef4ff, stageCfg.Stage__FillLightIntensity || 0.35);
        fillLight.position.copy(Na__DlCoords__ThreeMmToMetres(stageCfg.Stage__FillLightPositionMm || [-2600, 1800, -2200]));

        const bounceLight = new THREE.DirectionalLight(0xf6f1e9, stageCfg.Stage__BounceIntensity || 0.18);
        bounceLight.position.set(0, -3.0, 0);

        helpersGroup.add(ambient, keyLight, fillLight, bounceLight);

        const gridSizeM = (stageCfg.Stage__GridSizeMm || 2600) / 1000.0;
        const gridDivs  = stageCfg.Stage__GridDivisions || 26;
        const grid      = new THREE.GridHelper(gridSizeM, gridDivs, 0xcbd5e1, 0xe2e8f0);
        grid.position.y = -0.002;
        grid.layers.set(1);                                                     // <-- Layer 1 excludes ground grid from SSAO & Sobel outlines
        helpersGroup.add(grid);
        scene.add(helpersGroup);

        const modelRoot = new THREE.Group();
        modelRoot.name  = 'DetailLibrary__ModelRoot';
        scene.add(modelRoot);

        const sectionCapGroup = new THREE.Group();
        sectionCapGroup.name  = 'DetailLibrary__SectionCaps';
        sectionCapGroup.layers.set(1);
        scene.add(sectionCapGroup);

        // Build ValeVision 3D's Canonical MaxEngine Composer
        const pipeline = Na__RenderPipeline__MaxEngine__SetupComposer(
            renderer,
            scene,
            camera,
            maxCfg.RenderEffect__ProfileLines || null,
            null,
            Na__DlEngine__State.orbitTarget,
            maxCfg.RenderEffect__AmbientOcclusion || null
        );

        Na__DlEngine__State.initialized     = true;
        Na__DlEngine__State.config          = appConfig;
        Na__DlEngine__State.canvas          = canvasEl;
        Na__DlEngine__State.renderer        = renderer;
        Na__DlEngine__State.scene           = scene;
        Na__DlEngine__State.camera          = camera;
        Na__DlEngine__State.controls        = controls;
        Na__DlEngine__State.modelRoot       = modelRoot;
        Na__DlEngine__State.helpersGroup    = helpersGroup;
        Na__DlEngine__State.sectionCapGroup = sectionCapGroup;
        Na__DlEngine__State.gridHelper      = grid;
        Na__DlEngine__State.pipeline        = pipeline;

        Na__ViewportSize__Watch((w, h) => {
            Na__DlEngine__Resize(w, h);
        });

        await Promise.all([
            Na__DlEngine__LoadMaterialsLookup(),
            Na__DlEngine__LoadEnvironment(stageCfg)
        ]);

        Na__DlEngine__StartLoop();
        Na__DlEngine__RequestRender();
        return Na__DlEngine__State;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Render Loop, Resize, Materials & Thumbnail Capture
// -----------------------------------------------------------------------------

    // FUNCTION | Resize Renderer and MaxEngine Targets
    // ------------------------------------------------------------
    function Na__DlEngine__Resize(width, height) {
        if (!Na__DlEngine__State.initialized) return;
        const w = Math.max(1, width);
        const h = Math.max(1, height);
        const { renderer, camera, pipeline } = Na__DlEngine__State;

        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);

        if (pipeline) {
            pipeline.composer.setSize(w, h);
            if (pipeline.setDepthPrePassSize) pipeline.setDepthPrePassSize(w, h);
            if (pipeline.setProfileLinesSize) pipeline.setProfileLinesSize(w, h);
            if (pipeline.setAoSize) pipeline.setAoSize(w, h);
            if (pipeline.setFxaaSize) pipeline.setFxaaSize(w, h);
        }
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Request Single On-Demand Frame
    // ------------------------------------------------------------
    function Na__DlEngine__RequestRender() {
        Na__DlEngine__State.needsRender = true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Execute One MaxEngine Frame
    // ------------------------------------------------------------
    function Na__DlEngine__RenderFrameNow(skipOverlays) {
        const st = Na__DlEngine__State;
        if (!st.initialized || !st.pipeline) return;

        if (st.pipeline.updateAoUniforms) st.pipeline.updateAoUniforms(st.camera);
        if (st.pipeline.renderDepthPrePass) st.pipeline.renderDepthPrePass();
        if (st.pipeline.renderProfileNormals) st.pipeline.renderProfileNormals();
        st.pipeline.composer.render();

        if (!skipOverlays) {
            st.afterDrawHooks.forEach((fn) => {
                try { fn(st); } catch (error) { /* isolated overlay hook */ }
            });
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Main RequestAnimationFrame Loop (Idle When Unchanged)
    // ------------------------------------------------------------
    function Na__DlEngine__StartLoop() {
        let prevTime = performance.now();

        function tick(now) {
            Na__DlEngine__State.rafId = requestAnimationFrame(tick);
            const dtMs = Math.min(50, Math.max(0, now - prevTime));
            prevTime = now;

            let animated = false;
            const flight = Na__DlEngine__State.cameraFlight;
            if (flight) {
                flight.elapsedMs += dtMs;
                const rawT = Math.min(1.0, flight.elapsedMs / Math.max(160, flight.durationMs));
                const k    = rawT < 0.5
                    ? 4 * rawT * rawT * rawT
                    : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

                Na__DlEngine__State.camera.position.lerpVectors(flight.startPos, flight.endPos, k);
                Na__DlEngine__State.controls.target.lerpVectors(flight.startTarget, flight.endTarget, k);
                Na__DlEngine__State.orbitTarget.copy(Na__DlEngine__State.controls.target);

                const nextFov = flight.startFov + (flight.endFov - flight.startFov) * k;
                if (Math.abs(nextFov - Na__DlEngine__State.camera.fov) > 0.005) {
                    Na__DlEngine__State.camera.fov = nextFov;
                    Na__DlEngine__State.camera.updateProjectionMatrix();
                }
                Na__DlEngine__State.controls.update();
                animated = true;

                if (rawT >= 1.0) {
                    const doneCb = flight.onComplete;
                    Na__DlEngine__State.cameraFlight = null;
                    if (typeof doneCb === 'function') {
                        try { doneCb(); } catch (e) { /* ignore */ }
                    }
                }
            }

            Na__DlEngine__State.frameCallbacks.forEach((fn) => {
                if (fn(dtMs, now) === true) animated = true;
            });

            if (!Na__DlEngine__State.cameraFlight && Na__DlEngine__State.controls && Na__DlEngine__State.controls.enableDamping) {
                if (Na__DlEngine__State.controls.update() === true) animated = true;
            }

            if (animated || Na__DlEngine__State.needsRender) {
                Na__DlEngine__State.needsRender = false;
                Na__DlEngine__RenderFrameNow(false);
            }
        }

        Na__DlEngine__State.rafId = requestAnimationFrame(tick);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Align PBR Material Working-Space Albedo and Explicit HDRI Reflection Intensity
    // ------------------------------------------------------------
    // MaxEngine's EffectComposer renders in tuned working space with no OutputPass
    // (matching Na__MaterialsSystem__ParseRgbString), whereas new THREE.Color(hex)
    // applies a one-way sRGB-to-Linear ^2.2 decode that crushes dark and midtone
    // RenderAlbedoHex finishes. In addition, Three.js r184 ignores per-material
    // envMapIntensity whenever mat.envMap is null (falling back to Stage__EnvIntensity),
    // so binding st.envTexture explicitly honours DataLib EnvMapIntensity per finish.
    // ------------------------------------------------------------
    function Na__DlEngine__TunePbrMaterialForStage(mat, cfg) {
        if (!mat || !cfg || !mat.isMeshStandardMaterial) return mat;
        const matName = cfg.SketchUpName || mat.name || '';
        if (matName === 'MAT101__Glass__ClearDefault') return mat;

        if (typeof cfg.RenderAlbedoHex === 'string' && cfg.RenderAlbedoHex.length > 0) {
            mat.color.setStyle(cfg.RenderAlbedoHex, THREE.LinearSRGBColorSpace);
        }

        if (!mat.roughnessMap && typeof cfg.PbrRoughness === 'number') {
            mat.roughness = cfg.PbrRoughness;
        }
        if (typeof cfg.PbrMetallic === 'number') {
            mat.metalness = cfg.PbrMetallic;
        }
        if (mat.isMeshPhysicalMaterial && typeof cfg.PbrClearCoat === 'number' && cfg.PbrClearCoat > 0) {
            mat.clearcoat          = cfg.PbrClearCoat;
            mat.clearcoatRoughness = (typeof cfg.PbrClearCoatRoughness === 'number')
                ? cfg.PbrClearCoatRoughness
                : 0.38;
        }

        if (Na__DlEngine__State.envTexture && typeof cfg.EnvMapIntensity === 'number') {
            mat.envMap          = Na__DlEngine__State.envTexture;
            mat.envMapIntensity = cfg.EnvMapIntensity;
        }

        mat.needsUpdate = true;
        return mat;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply Stage Working-Space & EnvMap Tuning Across Scene Group
    // ------------------------------------------------------------
    function Na__DlEngine__TuneRootPbrMaterials(root) {
        const st = Na__DlEngine__State;
        if (!root || !st.materialsLookup) return;
        const visited = new Set();

        root.traverse((obj) => {
            if (!obj || !obj.isMesh || obj.isLineSegments2 === true || obj.isLine2 === true || !obj.material) {
                return;
            }
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (let i = 0; i < mats.length; i++) {
                const mat = mats[i];
                if (!mat || visited.has(mat)) continue;
                visited.add(mat);
                const cfg = mat.name ? st.materialsLookup.get(mat.name) : null;
                if (cfg) {
                    Na__DlEngine__TunePbrMaterialForStage(mat, cfg);
                }
            }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Shared MaxEngine Materials (PBR or Whitecard Mode)
    // ------------------------------------------------------------
    async function Na__DlEngine__ApplyMaterialsToRoot(targetGroup) {
        const st   = Na__DlEngine__State;
        const root = targetGroup || st.modelRoot;
        if (!root) return;

        const matCfg = (st.config && st.config.DetailLibrary__AppConfig__MaxEngine && st.config.DetailLibrary__AppConfig__MaxEngine.MaterialsSystem__Config)
            || { MaterialsSystem__Config__PolygonOffsetFactor : 2, MaterialsSystem__Config__PolygonOffsetUnits : 2 };

        if (st.whitecardMode) {
            Na__MaterialsSystem__RestoreOriginalMaterials(root);
            Na__MaterialsSystem__ApplyWhitecardToIndexedMaterials(root, '#f2f3f5');
        } else {
            Na__MaterialsSystem__RestoreOriginalMaterials(root);
            await Na__MaterialsSystem__ApplyMaterials(root, st.materialsLookup, matCfg);
            Na__DlEngine__TuneRootPbrMaterials(root);
            if (st.envTexture) {
                Na__MaterialsSystem__ApplyGlassEnvironmentOverrides(root, st.envTexture, {
                    targetMaterialName   : 'MAT101__Glass__ClearDefault',
                    envMapIntensity      : 0.85,
                    brightnessMultiplier : 0.25,
                    roughnessOverride    : 0.04,
                    opacityOverride      : 0.30
                });
            }
        }

        if (st.pipeline && st.pipeline.invalidateProfileLinesCache) {
            st.pipeline.invalidateProfileLinesCache();
        }
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Build One PBR Material From Lookup Name
    // ------------------------------------------------------------
    function Na__DlEngine__CreateMaterialByName(matName) {
        const st  = Na__DlEngine__State;
        const cfg = st.materialsLookup.get(matName);
        if (cfg) {
            const mat = Na__MaterialsSystem__CreatePbrMaterial(cfg, { factor : 2, units : 2 });
            return Na__DlEngine__TunePbrMaterialForStage(mat, cfg);
        }
        return new THREE.MeshStandardMaterial({
            name                : matName || 'MAT001__Default',
            color               : 0xf1f3f5,
            roughness           : 0.82,
            metalness           : 0.0,
            polygonOffset       : true,
            polygonOffsetFactor : 2,
            polygonOffsetUnits  : 2
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Suppress Ground Grid by Reason (e.g. 'section' or 'thumbnail')
    // ------------------------------------------------------------
    function Na__DlEngine__SetGridSuppressed(reason, suppressed) {
        const st = Na__DlEngine__State;
        if (suppressed) st.gridSuppressedBy.add(reason);
        else st.gridSuppressedBy.delete(reason);

        if (st.gridHelper) {
            st.gridHelper.visible = st.gridVisible && st.gridSuppressedBy.size === 0;
        }
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle Ground Grid Visibility
    // ------------------------------------------------------------
    function Na__DlEngine__SetGridVisible(visible) {
        Na__DlEngine__State.gridVisible = Boolean(visible);
        if (Na__DlEngine__State.gridHelper) {
            Na__DlEngine__State.gridHelper.visible = Na__DlEngine__State.gridVisible && Na__DlEngine__State.gridSuppressedBy.size === 0;
        }
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle Employee Whitecard vs Full PBR Mode
    // ------------------------------------------------------------
    async function Na__DlEngine__SetWhitecardMode(enabled) {
        Na__DlEngine__State.whitecardMode = Boolean(enabled);
        await Na__DlEngine__ApplyMaterialsToRoot(Na__DlEngine__State.modelRoot);
        return Na__DlEngine__State.whitecardMode;
    }
    // ------------------------------------------------------------


    // FUNCTION | Fit Camera Smoothly to Current Model Bounds
    // ------------------------------------------------------------
    function Na__DlEngine__ZoomExtents() {
        const st = Na__DlEngine__State;
        if (!st.modelRoot) return;

        const box = new THREE.Box3().setFromObject(st.modelRoot);
        if (box.isEmpty()) return;

        const center = box.getCenter(new THREE.Vector3());
        const size   = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.11);
        const fovRad = THREE.MathUtils.degToRad(st.camera.fov);
        const dist   = (maxDim / (2 * Math.tan(fovRad / 2))) * 1.32;

        const dir = st.camera.position.clone().sub(st.controls.target);
        if (dir.lengthSq() < 1e-6) dir.set(-0.6, 0.45, 0.95);
        dir.normalize();

        st.controls.target.copy(center);
        st.orbitTarget.copy(center);
        st.camera.position.copy(center).addScaledVector(dir, dist);
        st.controls.update();
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Cancel Any Active Smooth Camera Transition
    // ------------------------------------------------------------
    function Na__DlEngine__CancelCameraTransition() {
        Na__DlEngine__State.cameraFlight = null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply Saved Camera Scene Immediately ({ Scene__PositionMm, Scene__TargetMm, Scene__FovDeg })
    // ------------------------------------------------------------
    function Na__DlEngine__ApplyCameraScene(sceneRec) {
        const st = Na__DlEngine__State;
        if (!st.initialized || !sceneRec) return;

        Na__DlEngine__CancelCameraTransition();

        if (Array.isArray(sceneRec.Scene__PositionMm)) {
            st.camera.position.copy(Na__DlCoords__ThreeMmToMetres(sceneRec.Scene__PositionMm));
        }
        if (Array.isArray(sceneRec.Scene__TargetMm)) {
            const tgt = Na__DlCoords__ThreeMmToMetres(sceneRec.Scene__TargetMm);
            st.controls.target.copy(tgt);
            st.orbitTarget.copy(tgt);
        }
        if (Number.isFinite(sceneRec.Scene__FovDeg)) {
            st.camera.fov = sceneRec.Scene__FovDeg;
            st.camera.updateProjectionMatrix();
        }
        st.controls.update();
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Smoothly Fly Camera to Saved Scene (Matches VV3D Presentation SceneTransition)
    // ------------------------------------------------------------
    function Na__DlEngine__AnimateCameraToScene(sceneRec, durationMs, onComplete) {
        const st = Na__DlEngine__State;
        if (!st.initialized || !sceneRec) return;

        const endPos = Array.isArray(sceneRec.Scene__PositionMm)
            ? Na__DlCoords__ThreeMmToMetres(sceneRec.Scene__PositionMm)
            : st.camera.position.clone();
        const endTarget = Array.isArray(sceneRec.Scene__TargetMm)
            ? Na__DlCoords__ThreeMmToMetres(sceneRec.Scene__TargetMm)
            : st.controls.target.clone();
        const endFov = Number.isFinite(sceneRec.Scene__FovDeg) ? sceneRec.Scene__FovDeg : st.camera.fov;

        const distSq = st.camera.position.distanceToSquared(endPos) + st.controls.target.distanceToSquared(endTarget);
        if (distSq < 1e-6 && Math.abs(st.camera.fov - endFov) < 0.05) {
            Na__DlEngine__ApplyCameraScene(sceneRec);
            if (typeof onComplete === 'function') onComplete();
            return;
        }

        const baseDurationMs   = Number.isFinite(durationMs) ? durationMs : 1050;
        const scaledDurationMs = Math.round(baseDurationMs / Na__DlEngine__ANIM_SPEED_SCALE);

        st.cameraFlight = {
            startPos    : st.camera.position.clone(),
            endPos      : endPos,
            startTarget : st.controls.target.clone(),
            endTarget   : endTarget,
            startFov    : st.camera.fov,
            endFov      : endFov,
            durationMs  : Math.min(2600, Math.max(240, scaledDurationMs)),
            elapsedMs   : 0,
            onComplete  : onComplete || null
        };
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Centre-Crop Canvas Into Target Aspect Ratio WebP DataURL
    // ------------------------------------------------------------
    function Na__DlEngine__CaptureAspectWebp(outW, outH, quality, skipOverlays) {
        const st = Na__DlEngine__State;
        if (!st.initialized || !st.canvas) return null;

        Na__DlEngine__SetGridSuppressed('thumbnail', true);
        if (st.pipeline && st.pipeline.holdAoForExport) st.pipeline.holdAoForExport();
        Na__DlEngine__RenderFrameNow(Boolean(skipOverlays));

        const srcW = st.canvas.width;
        const srcH = st.canvas.height;
        const targetAspect = outW / Math.max(1, outH);
        const srcAspect    = srcW / Math.max(1, srcH);

        let cropW = srcW;
        let cropH = srcH;
        let cropX = 0;
        let cropY = 0;

        if (srcAspect > targetAspect) {
            cropW = Math.round(srcH * targetAspect);
            cropX = Math.round((srcW - cropW) / 2);
        } else {
            cropH = Math.round(srcW / targetAspect);
            cropY = Math.round((srcH - cropH) / 2);
        }

        const offCanvas  = document.createElement('canvas');
        offCanvas.width  = outW;
        offCanvas.height = outH;
        const ctx = offCanvas.getContext('2d');
        ctx.fillStyle = '#f4f6f8';
        ctx.fillRect(0, 0, outW, outH);
        ctx.drawImage(st.canvas, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

        if (st.pipeline && st.pipeline.releaseAoForExport) st.pipeline.releaseAoForExport();
        Na__DlEngine__SetGridSuppressed('thumbnail', false);

        let dataUrl = offCanvas.toDataURL('image/webp', Number.isFinite(quality) ? quality : 0.88);
        if (!dataUrl.startsWith('data:image/webp')) {
            dataUrl = offCanvas.toDataURL('image/png');
        }
        return dataUrl;
    }
    // ------------------------------------------------------------


    // FUNCTION | Perspectively Centre & Fit Current 3D Model Into Exact 4:3 Card Crop
    // ------------------------------------------------------------
    function Na__DlEngine__FrameForCardThumbnail(opts) {
        const st = Na__DlEngine__State;
        if (!st.initialized || !st.modelRoot || !st.canvas) return null;

        const cfg = opts || {};
        Na__DlEngine__CancelCameraTransition();
        st.modelRoot.updateMatrixWorld(true);

        const pts      = [];
        const localBox = new THREE.Box3();
        const corner   = new THREE.Vector3();

        st.modelRoot.traverse((obj) => {
            if (!obj.visible || !obj.isMesh || !obj.geometry) return;
            if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
            const bb = obj.geometry.boundingBox;
            if (!bb || bb.isEmpty()) return;
            localBox.copy(bb);
            for (let ix = 0; ix < 2; ix++) {
                for (let iy = 0; iy < 2; iy++) {
                    for (let iz = 0; iz < 2; iz++) {
                        corner.set(
                            ix ? localBox.max.x : localBox.min.x,
                            iy ? localBox.max.y : localBox.min.y,
                            iz ? localBox.max.z : localBox.min.z
                        ).applyMatrix4(obj.matrixWorld);
                        pts.push(corner.clone());
                    }
                }
            }
        });

        if (!pts.length) {
            Na__DlEngine__ZoomExtents();
            return null;
        }

        const fovDeg = Number.isFinite(cfg.fovDeg) ? cfg.fovDeg : 30.0;
        st.camera.fov = fovDeg;
        st.camera.updateProjectionMatrix();

        const dirArr = Array.isArray(cfg.dir) && cfg.dir.length === 3 ? cfg.dir : [-0.54, 0.44, 0.78];
        const dirVec = new THREE.Vector3(Number(dirArr[0]) || -0.54, Number(dirArr[1]) || 0.44, Number(dirArr[2]) || 0.78);
        if (dirVec.lengthSq() < 1e-6) dirVec.set(-0.54, 0.44, 0.78);
        dirVec.normalize();

        const fwd     = dirVec.clone().negate();
        const refUp   = Math.abs(fwd.y) > 0.97 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
        const right   = new THREE.Vector3().crossVectors(fwd, refUp).normalize();
        const camUp   = new THREE.Vector3().crossVectors(right, fwd).normalize();

        const srcAspect    = st.canvas.width / Math.max(1, st.canvas.height);
        const targetAspect = 4 / 3;
        const tanCanvasY   = Math.tan(THREE.MathUtils.degToRad(fovDeg) * 0.5);
        const tanCropY     = srcAspect >= targetAspect ? tanCanvasY : (tanCanvasY * srcAspect) / targetAspect;
        const tanCropX     = tanCropY * targetAspect;

        const pad     = Number.isFinite(cfg.padding) ? Math.max(1.02, cfg.padding) : 1.18;
        const effTanX = tanCropX / pad;
        const effTanY = tanCropY / pad;

        let minR = Infinity, maxR = -Infinity;
        let minU = Infinity, maxU = -Infinity;
        let minD = Infinity, maxD = -Infinity;
        for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            const r = p.dot(right);
            const u = p.dot(camUp);
            const d = p.dot(dirVec);
            if (r < minR) minR = r; if (r > maxR) maxR = r;
            if (u < minU) minU = u; if (u > maxU) maxU = u;
            if (d < minD) minD = d; if (d > maxD) maxD = d;
        }

        const center = new THREE.Vector3()
            .addScaledVector(right, (minR + maxR) * 0.5)
            .addScaledVector(camUp, (minU + maxU) * 0.5)
            .addScaledVector(dirVec, (minD + maxD) * 0.5);

        const computeDist = (tgt) => {
            let need = 0.12;
            const rel = new THREE.Vector3();
            for (let i = 0; i < pts.length; i++) {
                rel.subVectors(pts[i], tgt);
                const rx = Math.abs(rel.dot(right));
                const ry = Math.abs(rel.dot(camUp));
                const rz = rel.dot(dirVec);
                const dReq = rz + Math.max(rx / effTanX, ry / effTanY);
                if (dReq > need) need = dReq;
            }
            return need;
        };

        let dist = computeDist(center);

        // Perspective screen-space centring refinement pass
        let minSx = Infinity, maxSx = -Infinity;
        let minSy = Infinity, maxSy = -Infinity;
        const relTmp = new THREE.Vector3();
        for (let i = 0; i < pts.length; i++) {
            relTmp.subVectors(pts[i], center);
            const depth = Math.max(0.04, dist - relTmp.dot(dirVec));
            const sx    = relTmp.dot(right) / (depth * tanCropX);
            const sy    = relTmp.dot(camUp) / (depth * tanCropY);
            if (sx < minSx) minSx = sx; if (sx > maxSx) maxSx = sx;
            if (sy < minSy) minSy = sy; if (sy > maxSy) maxSy = sy;
        }
        const shiftX = ((minSx + maxSx) * 0.5) * dist * tanCropX * 0.85;
        const shiftY = ((minSy + maxSy) * 0.5) * dist * tanCropY * 0.85;
        center.addScaledVector(right, shiftX).addScaledVector(camUp, shiftY);
        dist = computeDist(center);

        st.controls.target.copy(center);
        st.orbitTarget.copy(center);
        st.camera.position.copy(center).addScaledVector(dirVec, dist);
        st.controls.update();
        Na__DlEngine__RenderFrameNow(true);

        return {
            distanceMetres : Number(dist.toFixed(4)),
            fovDeg         : fovDeg
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Capture Clean 4:3 WebP Gallery Card Thumbnail DataURL
    // ------------------------------------------------------------
    function Na__DlEngine__CaptureCardThumbnailWebp(targetWidthPx) {
        const outW = targetWidthPx || 1200;
        const outH = Math.round(outW * 0.75);                                   // <-- Strict 4:3 Gallery card aspect
        return Na__DlEngine__CaptureAspectWebp(outW, outH, 0.90, true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Capture Clean 16:10 WebP View Carousel Thumbnail DataURL
    // ------------------------------------------------------------
    function Na__DlEngine__CaptureSceneThumbnailWebp(targetWidthPx) {
        const outW = targetWidthPx || 336;
        const outH = Math.round((outW * 54) / 84);                              // <-- Matches 84x54 carousel thumb card aspect
        return Na__DlEngine__CaptureAspectWebp(outW, outH, 0.86, true);
    }
    // ------------------------------------------------------------


    // FUNCTION | Synchronously Render Missing or Live-Customised Carousel Scene Thumbnails
    // ------------------------------------------------------------
    function Na__DlEngine__RenderSceneThumbnailsBatch(scenes, applyPoseFn, restoreLivePoseFn, targetWidthPx) {
        const st  = Na__DlEngine__State;
        const out = {};
        if (!st.initialized || !st.canvas || !Array.isArray(scenes) || !scenes.length) return out;

        const savedPos    = st.camera.position.clone();
        const savedTarget = st.controls.target.clone();
        const savedFov    = st.camera.fov;
        const savedFlight = st.cameraFlight;
        st.cameraFlight   = null;

        try {
            for (let i = 0; i < scenes.length; i++) {
                const sc = scenes[i];
                if (!sc || !sc.Scene__Id) continue;
                if (typeof applyPoseFn === 'function') applyPoseFn(sc);
                if (Array.isArray(sc.Scene__PositionMm)) {
                    st.camera.position.copy(Na__DlCoords__ThreeMmToMetres(sc.Scene__PositionMm));
                }
                if (Array.isArray(sc.Scene__TargetMm)) {
                    const tgt = Na__DlCoords__ThreeMmToMetres(sc.Scene__TargetMm);
                    st.controls.target.copy(tgt);
                    st.orbitTarget.copy(tgt);
                }
                if (Number.isFinite(sc.Scene__FovDeg)) {
                    st.camera.fov = sc.Scene__FovDeg;
                    st.camera.updateProjectionMatrix();
                }
                st.controls.update();
                out[sc.Scene__Id] = Na__DlEngine__CaptureSceneThumbnailWebp(targetWidthPx || 336);
            }
        } finally {
            if (typeof restoreLivePoseFn === 'function') restoreLivePoseFn();
            st.camera.position.copy(savedPos);
            st.controls.target.copy(savedTarget);
            st.orbitTarget.copy(savedTarget);
            st.camera.fov = savedFov;
            st.camera.updateProjectionMatrix();
            st.controls.update();
            st.cameraFlight = savedFlight;
            Na__DlEngine__RenderFrameNow(false);
        }

        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlEngine__ANIM_SPEED_SCALE,
        Na__DlEngine__State,
        Na__DlEngine__Initialize,
        Na__DlEngine__Resize,
        Na__DlEngine__RequestRender,
        Na__DlEngine__ApplyMaterialsToRoot,
        Na__DlEngine__CreateMaterialByName,
        Na__DlEngine__SetGridSuppressed,
        Na__DlEngine__SetGridVisible,
        Na__DlEngine__SetWhitecardMode,
        Na__DlEngine__ZoomExtents,
        Na__DlEngine__FrameForCardThumbnail,
        Na__DlEngine__CancelCameraTransition,
        Na__DlEngine__ApplyCameraScene,
        Na__DlEngine__AnimateCameraToScene,
        Na__DlEngine__CaptureCardThumbnailWebp,
        Na__DlEngine__CaptureSceneThumbnailWebp,
        Na__DlEngine__RenderSceneThumbnailsBatch
    };

// endregion -------------------------------------------------------------------
