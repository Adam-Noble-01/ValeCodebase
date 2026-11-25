// =============================================================================
// VALEVISION 3D MCP - THE FURNISHINGS CARD PICTURE, DRAWN BY THE APP'S OWN ENGINE
// =============================================================================
//
// FILE       : Na__ValeVisionMcp__FurnishingsCardRenderer__.mjs
// NAMESPACE  : Na__FurnCard
// MODULE     : ValeVision 3D MCP
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Draw one furnishings asset's GLB pair as its card picture: the app's own loader,
//              material swap, PureEngine composer and progressive refiner, on white
// CREATED    : 25-Nov-2026
//
// DESCRIPTION:
// - Adam's answer 5 (25-Nov-2026): card pictures are drawn by ValeVision's own whitecard engine at
//   conversion. Plan of record: ValeVision__PLAN__FurnishingsSystem__.md, F05.
// - NOTHING HERE IS A COPY. It imports the app's modules where they are, as the Vegetation
//   prototype does (85__EarlyStage__VegetationLinework/Na__VegLine__Demo__.js), so a card looks as
//   the piece will in a project on PureEngine: the shared white material, the graded grey fat lines
//   from each edge's own colour, the Sobel profile lines, the sixteen refine samples.
// - SERVED BY Na__ValeVisionMcp__FurnishingsCardRenderer__.py, which maps /app/ to the app's root and
//   /lib/ to the library, and writes the app's own import map into the page.
// - ONE CALL PER CARD: window.Na__FurnCard__Render({ mesh, linework, width, height }) answers a
//   WebP data URL once the picture has settled.
//
// FRAMES:
// - The GLB is metres, Y up, with the component's front facing +Z (SketchUp's -Y). The camera looks
//   from the front right and a little above, fitted to the bounding sphere.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1, MCP 1.2.1)
// - Initial build.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    import * as THREE from 'three';
    import { Na__RenderPipeline__PureEngine__SetupComposer } from '/app/02__Src__AppModules/05__RenderPipeline/01__Engine__PureEngine/Na__RenderPipeline__PureEngine__Setup.js';
    import { Na__ProgressiveRefine__Create, Na__Refine__FRAME_PRESENT, Na__Refine__FRAME_REFINE } from '/app/02__Src__AppModules/05__RenderPipeline/Na__RenderEffect__ProgressiveRefine__.js';
    import { Na__ModelLoader__LoadAllModels } from '/app/02__Src__AppModules/15__ModelLoader/Na__ModelLoader__MultiModel.js';
    import {
        Na__MaterialsSystem__RestoreOriginalMaterials,
        Na__MaterialsSystem__ApplyWhitecardToIndexedMaterials,
        Na__MaterialsSystem__ApplyExemptTextureBrightness
    } from '/app/02__Src__AppModules/20__System__MaterialsSystem/Na__MaterialsSystem__MaterialSwap.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    const Na__FurnCard__APP_CONFIG_URL = '/app/02__Src__AppModules/02__AppData/Na__AppConfig__Main.json';
    const Na__FurnCard__FOV_DEG        = 29.8628;                          // <-- The app's own default lens, as the Vegetation prototype's
    const Na__FurnCard__AZIMUTH_DEG    = 35;                               // <-- From the front, turned towards the right
    const Na__FurnCard__ELEVATION_DEG  = 22;                               // <-- Above the horizon
    const Na__FurnCard__MARGIN         = 1.08;                             // <-- Room round the bounding sphere
    const Na__FurnCard__MAX_FRAMES     = 400;

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Stage
// -----------------------------------------------------------------------------

    const Na__FurnCard__State = { appConfig: null, renderer: null, scene: null, camera: null, root: null, pipeline: null, refiner: null, size: null };

    // FUNCTION | Build the Renderer, Scene, Lights and Pipeline Once, as index.html Makes Them
    // ------------------------------------------------------------
    async function Na__FurnCard__Stage(width, height) {
        const S = Na__FurnCard__State;
        if (S.renderer && S.size === width + 'x' + height) return S;
        if (!S.appConfig) S.appConfig = await (await fetch(Na__FurnCard__APP_CONFIG_URL)).json();
        const canvas = document.getElementById('renderCanvas');
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        if (!S.renderer) {
            S.renderer = new THREE.WebGLRenderer({
                canvas, antialias: true, alpha: true, stencil: true, depth: true, powerPreference: 'high-performance',
                logarithmicDepthBuffer: true, preserveDrawingBuffer: true    // <-- Kept so the picture can be read after the frame
            });
            S.renderer.shadowMap.enabled   = true;
            S.renderer.shadowMap.type      = THREE.PCFShadowMap;
            S.renderer.outputColorSpace    = THREE.SRGBColorSpace;
            S.renderer.toneMapping         = THREE.NoToneMapping;
            S.renderer.toneMappingExposure = 1;
        }
        S.renderer.setPixelRatio(1);
        S.renderer.setSize(width, height, false);

        S.scene = new THREE.Scene();
        S.scene.background = new THREE.Color(0xffffff);
        const light = S.appConfig.Scene__Default__LightingConfig;
        S.scene.add(new THREE.AmbientLight(0xffffff, light.Scene__Default__LightingConfig__AmbientIntensity));
        const sun = new THREE.DirectionalLight(0xffffff, light.Scene__Default__LightingConfig__DirectionalIntensity);
        sun.position.set(
            light.Scene__Default__LightingConfig__DirectionalPosXMm / 1000,
            light.Scene__Default__LightingConfig__DirectionalPosYMm / 1000,
            light.Scene__Default__LightingConfig__DirectionalPosZMm / 1000
        );
        sun.castShadow = light.Scene__Default__LightingConfig__ShadowsEnabled === true;   // <-- Off by default since v2.98.6, as in the app
        S.scene.add(sun);
        S.root = new THREE.Group();
        S.root.name = 'Na__ModelGroup__Root';
        S.scene.add(S.root);

        S.camera   = new THREE.PerspectiveCamera(Na__FurnCard__FOV_DEG, width / height, 0.01, 1000);
        S.target   = new THREE.Vector3();
        S.pipeline = Na__RenderPipeline__PureEngine__SetupComposer(S.renderer, S.scene, S.camera, S.appConfig.RenderEffect__ProfileLines, null, S.target);
        S.refiner  = Na__ProgressiveRefine__Create({ renderer: S.renderer, config: S.appConfig.RenderEffect__ProgressiveRefine });
        S.size     = width + 'x' + height;
        return S;
    }
    // ------------------------------------------------------------


    // FUNCTION | Empty the Root Between Cards
    // ------------------------------------------------------------
    function Na__FurnCard__Clear(S) {
        for (const child of [...S.root.children]) {
            child.traverse((node) => {
                if (node.geometry) node.geometry.dispose();
                const materials = Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
                materials.forEach((material) => material.dispose && material.dispose());
            });
            S.root.remove(child);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | One Card
// -----------------------------------------------------------------------------

    // FUNCTION | Draw Until the Refiner Has Settled
    // ------------------------------------------------------------
    async function Na__FurnCard__Settle(S) {
        const drawChain = () => { S.pipeline.renderProfileNormals(); S.pipeline.composer.render(); };
        S.refiner.reset();
        for (let frame = 0; frame < Na__FurnCard__MAX_FRAMES; frame++) {
            S.camera.updateMatrixWorld();
            const plan = S.refiner.planFrame({ camera: S.camera, sceneBusy: false });
            let didDraw = false;
            if (plan === Na__Refine__FRAME_PRESENT) {
                didDraw = S.refiner.presentAgain(null);
            } else if (plan === Na__Refine__FRAME_REFINE) {
                didDraw = S.refiner.renderChunk({ camera: S.camera, composer: S.pipeline.composer, fxaaPass: S.pipeline.fxaaPassRef, drawChain, drawOverlay: null, onSample: null });
            }
            if (!didDraw) {
                S.refiner.noteNormalFrame(performance.now(), 16);
                drawChain();
            }
            const pending = S.refiner.getPendingWork();
            if (!pending.wanted) return frame + 1;
            await new Promise((resolve) => setTimeout(resolve, Math.max(0, Math.min(pending.delayMs || 0, 250))));
        }
        return Na__FurnCard__MAX_FRAMES;
    }
    // ------------------------------------------------------------


    // FUNCTION | One Asset's Card, as a WebP Data URL
    // ------------------------------------------------------------
    async function Na__FurnCard__Render({ mesh, linework, width = 480, height = 360, quality = 0.92 }) {
        const S = await Na__FurnCard__Stage(width, height);
        Na__FurnCard__Clear(S);
        const lineResolution = new THREE.Vector2(width, height);
        const urls = [mesh, linework].filter(Boolean);                       // <-- No linework when every edge of the piece is soft: profile lines alone
        const groups = await Na__ModelLoader__LoadAllModels(urls, S.root, S.appConfig.models, lineResolution, () => {}, S.appConfig.LoadResilience__Config || null);
        if (!groups || groups.size === 0) throw new Error('The loader made nothing of ' + mesh);

        // PUREENGINE'S MATERIAL PASS | As Na__RenderEngine__ApplyEngineMaterials does for PureEngine
        const baseMaterial = S.appConfig.models && S.appConfig.models.baseMesh ? S.appConfig.models.baseMesh.material : null;
        for (const [, group] of groups) {
            Na__MaterialsSystem__RestoreOriginalMaterials(group);
            Na__MaterialsSystem__ApplyWhitecardToIndexedMaterials(group, baseMaterial);
            Na__MaterialsSystem__ApplyExemptTextureBrightness(group, baseMaterial);
        }

        // THE CAMERA | Front right, a little above, fitted to the bounding sphere
        const box = new THREE.Box3().setFromObject(S.root);
        const sphere = box.getBoundingSphere(new THREE.Sphere());
        const halfFov = THREE.MathUtils.degToRad(Na__FurnCard__FOV_DEG) / 2;
        const fitV = sphere.radius / Math.sin(halfFov);
        const fitH = sphere.radius / Math.sin(Math.atan(Math.tan(halfFov) * (width / height)));
        const distance = Math.max(fitV, fitH) * Na__FurnCard__MARGIN;
        const az = THREE.MathUtils.degToRad(Na__FurnCard__AZIMUTH_DEG);
        const el = THREE.MathUtils.degToRad(Na__FurnCard__ELEVATION_DEG);
        S.target.copy(sphere.center);
        S.camera.position.set(
            sphere.center.x + distance * Math.sin(az) * Math.cos(el),
            sphere.center.y + distance * Math.sin(el),
            sphere.center.z + distance * Math.cos(az) * Math.cos(el)
        );
        S.camera.near = Math.max(0.01, distance - sphere.radius * 2);
        S.camera.far = distance + sphere.radius * 4;
        S.camera.lookAt(sphere.center);
        S.camera.updateProjectionMatrix();
        if (S.pipeline.invalidateProfileLinesCache) S.pipeline.invalidateProfileLinesCache();   // <-- New meshes and fat lines joined the scene

        const frames = await Na__FurnCard__Settle(S);
        return { dataUrl: S.renderer.domElement.toDataURL('image/webp', quality), frames, radiusM: sphere.radius };
    }
    // ------------------------------------------------------------

    window.Na__FurnCard__Render = Na__FurnCard__Render;
    document.documentElement.dataset.naFurnCardReady = '1';

// endregion -------------------------------------------------------------------
