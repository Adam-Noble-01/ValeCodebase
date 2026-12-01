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
            const localResp = await fetch('api/datalib/materials', { credentials : 'same-origin' });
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
    function Na__DlEngine__RenderFrameNow() {
        const st = Na__DlEngine__State;
        if (!st.initialized || !st.pipeline) return;

        if (st.pipeline.updateAoUniforms) st.pipeline.updateAoUniforms(st.camera);
        if (st.pipeline.renderDepthPrePass) st.pipeline.renderDepthPrePass();
        if (st.pipeline.renderProfileNormals) st.pipeline.renderProfileNormals();
        st.pipeline.composer.render();

        st.afterDrawHooks.forEach((fn) => {
            try { fn(st); } catch (error) { /* isolated overlay hook */ }
        });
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
            Na__DlEngine__State.frameCallbacks.forEach((fn) => {
                if (fn(dtMs, now) === true) animated = true;
            });

            if (Na__DlEngine__State.controls && Na__DlEngine__State.controls.enableDamping) {
                if (Na__DlEngine__State.controls.update() === true) animated = true;
            }

            if (animated || Na__DlEngine__State.needsRender) {
                Na__DlEngine__State.needsRender = false;
                Na__DlEngine__RenderFrameNow();
            }
        }

        Na__DlEngine__State.rafId = requestAnimationFrame(tick);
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
            return Na__MaterialsSystem__CreatePbrMaterial(cfg, { factor : 2, units : 2 });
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


    // FUNCTION | Apply Saved Camera Scene ({ Scene__PositionMm, Scene__TargetMm, Scene__FovDeg })
    // ------------------------------------------------------------
    function Na__DlEngine__ApplyCameraScene(sceneRec) {
        const st = Na__DlEngine__State;
        if (!st.initialized || !sceneRec) return;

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


    // FUNCTION | Capture Clean 4:3 WebP Thumbnail DataURL (Hiding Grid & Overlays)
    // ------------------------------------------------------------
    function Na__DlEngine__CaptureCardThumbnailWebp(targetWidthPx) {
        const st = Na__DlEngine__State;
        if (!st.initialized || !st.canvas) return null;

        const outW = targetWidthPx || 960;
        const outH = Math.round(outW * 0.75);                                   // <-- Strict 4:3 Gallery card aspect

        Na__DlEngine__SetGridSuppressed('thumbnail', true);
        if (st.pipeline && st.pipeline.holdAoForExport) st.pipeline.holdAoForExport();
        Na__DlEngine__RenderFrameNow();

        const srcW = st.canvas.width;
        const srcH = st.canvas.height;
        const targetAspect = 4 / 3;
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

        let dataUrl = offCanvas.toDataURL('image/webp', 0.90);
        if (!dataUrl.startsWith('data:image/webp')) {
            dataUrl = offCanvas.toDataURL('image/png');
        }
        return dataUrl;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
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
        Na__DlEngine__ApplyCameraScene,
        Na__DlEngine__CaptureCardThumbnailWebp
    };

// endregion -------------------------------------------------------------------
