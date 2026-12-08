// =============================================================================
// VALEVISION DETAIL LIBRARY - OBJECT LIBRARY 3D SCENE BUILDER
// =============================================================================
//
// FILE       : Na__DetailLibrary__SceneBuilder__.js
// NAMESPACE  : Na__DlBuilder
// MODULE     : ObjectLibraryLoader - The Viewer's Host Adapter Over the SSOT Shared Runtime
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Mount any hydrated Detail Bundle (Assembly, Component, Product,
//              or Family) in the viewer's modelRoot by calling the SSOT shared
//              runtime's scene build (80__System__SsotSharedRuntime), handing it
//              the MaxEngine PBR materials, the viewer's line layer and canvas
//              size; and isolate, ghost or highlight parts (ApplyFocusState)
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.16 (the SSOT shared runtime)
// - The scene build moved to the SSOT shared runtime
//   (Na__DetailLibrary__SsotRuntime__SceneBuild__.js), which the Lantern
//   Designer and any other host now share. This file is the viewer's host
//   adapter: MountDetailBundle calls Na__DlSsot__BuildDetailObject3d with the
//   MaxEngine materials (Na__DlEngine__CreateMaterialByName), line layer 1 (out
//   of the SSAO depth pass) and the canvas size, adds the detail's Root to
//   modelRoot, then applies the stage materials and seats the grid as before.
// - The scene context keeps its shape ({ nodeMap, meshNodes, bundle,
//   rawBundle, assemblyDoc }) plus built (the runtime's result, which the
//   kinematics adapter turns into a rig). The node groups now sit under one
//   Root group (identity) inside modelRoot, not directly in modelRoot.
// - Node transforms are composed T*Rz*Ry*Rx*S, the order the SketchUp exporter
//   writes; the old Euler set (rx, rz, -ry) differed only for a node turned
//   about X together with Y or Z, and no library assembly has one.
// - ApplyFocusState is unchanged.
//
// 08-Dec-2026 - Detail Library v0.7.12 (the Assembly Outliner window)
// - Each part's unit group (its own meshes and lines) is kept on its node
//   entry as entry.unitGroup, marked userData.na_dlUnitGroup, so the
//   outliner's eye hides a part without touching object3d.visible, which the
//   kinematics own (the ETR chain links).
// - ApplyFocusState takes one uid, or an array or Set of them (the
//   outliner's groups light every part with one Vale ID, material or tier),
//   and keeps one highlight material per mesh instead of cloning a new one
//   on every selection.
//
// =============================================================================

import * as THREE from 'three';

import {
    Na__DlSsot__BuildDetailObject3d,
    Na__DlSsot__DisposeDetailObject3d,
    Na__DlSsot__SetLineResolution
} from '../80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__SceneBuild__.js';
import {
    Na__DlEngine__State,
    Na__DlEngine__CreateMaterialByName,
    Na__DlEngine__ApplyMaterialsToRoot,
    Na__DlEngine__RequestRender
} from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';


// -----------------------------------------------------------------------------
// REGION | State
// -----------------------------------------------------------------------------

    const Na__DlBuilder__State = {
        built : null                                                            // <-- The runtime's result for the mounted detail (Root, NodesByUid, MeshNodes, LineMaterials)
    };

    const Na__DlBuilder__GhostMaterial = new THREE.MeshStandardMaterial({
        name        : 'DetailLibrary__GhostFill',
        color       : 0xe6ebf0,
        roughness   : 0.95,
        metalness   : 0.0,
        transparent : true,
        opacity     : 0.22,
        depthWrite  : false
    });

    const Na__DlBuilder__HighlightEmissive = new THREE.Color(0x1d6fd8);

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Viewer as a Host of the SSOT Shared Runtime
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Viewer's Host Object for the Runtime's Scene Build
    // ------------------------------------------------------------
    function Na__DlBuilder__RuntimeHost() {
        return {
            CreateMaterial  : (matKey) => Na__DlEngine__CreateMaterialByName(matKey),   // <-- MaxEngine PBR by DataLib key, as before
            RequestRender   : () => Na__DlEngine__RequestRender(),
            LineLayer       : 1,                                                // <-- Keep fat lines out of the SSAO depth pass
            GetViewportSize : () => {
                const canvas = Na__DlEngine__State.canvas;
                return {
                    width  : (canvas && canvas.clientWidth) || window.innerWidth,
                    height : (canvas && canvas.clientHeight) || window.innerHeight
                };
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Bundle Scene Hydration
// -----------------------------------------------------------------------------

    // FUNCTION | Clear Existing Model Scene Graph Safely
    // ------------------------------------------------------------
    function Na__DlBuilder__ClearCurrentModel() {
        if (Na__DlBuilder__State.built) {
            Na__DlSsot__DisposeDetailObject3d(Na__DlBuilder__State.built);     // <-- Geometry and fat-line materials; the MaxEngine materials stay the engine's
            Na__DlBuilder__State.built = null;
        }

        const root = Na__DlEngine__State.modelRoot;
        if (!root) return;

        while (root.children.length > 0) {
            const child = root.children[0];
            child.traverse((obj) => {
                if (obj.geometry && typeof obj.geometry.dispose === 'function') {
                    obj.geometry.dispose();
                }
            });
            root.remove(child);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Complete Scene Graph From Hydrated Detail Bundle
    // ------------------------------------------------------------
    // Returns a rich sceneContext: { nodeMap, meshNodes, bundle, rawBundle,
    // assemblyDoc, built }. overrideParams, else the saved demo's parameters,
    // configure the bundle in memory (never the fetched copy).
    // ------------------------------------------------------------
    async function Na__DlBuilder__MountDetailBundle(rawBundle, overrideParams) {
        Na__DlBuilder__ClearCurrentModel();
        const effectiveParams = overrideParams || (rawBundle && rawBundle.customDemo ? rawBundle.customDemo.parameters : null);

        const built     = await Na__DlSsot__BuildDetailObject3d(rawBundle, effectiveParams || {}, Na__DlBuilder__RuntimeHost());
        const modelRoot = Na__DlEngine__State.modelRoot;

        if (!built.AssemblyDoc) {
            return { nodeMap : built.NodesByUid, meshNodes : built.MeshNodes, bundle : built.Bundle, rawBundle : rawBundle, assemblyDoc : null, built : built };
        }

        Na__DlBuilder__State.built = built;
        modelRoot.add(built.Root);

        await Na__DlEngine__ApplyMaterialsToRoot(modelRoot);
        modelRoot.updateMatrixWorld(true);

        // Seat studio ground grid cleanly beneath the mounted model's lowest elevation
        if (Na__DlEngine__State.gridHelper) {
            const mBox = new THREE.Box3().setFromObject(modelRoot);
            if (!mBox.isEmpty()) {
                const mCenter = mBox.getCenter(new THREE.Vector3());
                Na__DlEngine__State.gridHelper.position.set(mCenter.x, Math.min(0, mBox.min.y) - 0.002, mCenter.z);
            }
        }

        return {
            nodeMap     : built.NodesByUid,
            meshNodes   : built.MeshNodes,
            bundle      : built.Bundle,
            rawBundle   : rawBundle,
            assemblyDoc : built.AssemblyDoc,
            built       : built
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Isolate, Ghost, or Highlight Selected Node (and Descendants)
    // ------------------------------------------------------------
    // selected : one uid, or an array or Set of uids (an Assembly Outliner
    //            group: every part with one Vale ID, material or tier).
    // ------------------------------------------------------------
    function Na__DlBuilder__ApplyFocusState(sceneCtx, selected, mode) {
        if (!sceneCtx || !sceneCtx.nodeMap) return;

        // Collect the selected uids + all their descendant uids
        const activeSet = new Set();
        const picked    = (selected instanceof Set || Array.isArray(selected)) ? Array.from(selected) : [selected];
        picked.forEach((uid) => { if (uid && sceneCtx.nodeMap.has(uid)) activeSet.add(uid); });
        if (activeSet.size > 0) {
            let added = true;
            while (added) {
                added = false;
                for (const entry of sceneCtx.nodeMap.values()) {
                    if (entry.parentUid && activeSet.has(entry.parentUid) && !activeSet.has(entry.uid)) {
                        activeSet.add(entry.uid);
                        added = true;
                    }
                }
            }
        }

        for (const entry of sceneCtx.nodeMap.values()) {
            const inFocus = activeSet.size === 0 || activeSet.has(entry.uid);
            entry.object3d.traverse((obj) => {
                if (!obj.isMesh) return;
                if (obj.isLineSegments2) {
                    obj.visible = (mode === 'isolate' && activeSet.size > 0) ? inFocus : true;
                    return;
                }

                if (obj.userData.na_savedRealMat === undefined) {
                    obj.userData.na_savedRealMat = obj.material;
                }

                if (activeSet.size === 0) {
                    obj.visible  = true;
                    obj.material = obj.userData.na_savedRealMat;
                } else if (mode === 'isolate') {
                    obj.visible  = inFocus;
                    obj.material = obj.userData.na_savedRealMat;
                } else if (mode === 'ghost') {
                    obj.visible  = true;
                    obj.material = inFocus ? obj.userData.na_savedRealMat : Na__DlBuilder__GhostMaterial;
                } else {
                    obj.visible = true;
                    if (inFocus) {
                        if (!obj.userData.na_highlightMat || obj.userData.na_highlightFrom !== obj.userData.na_savedRealMat) {
                            const baseMat = Array.isArray(obj.userData.na_savedRealMat)
                                ? obj.userData.na_savedRealMat[0]
                                : obj.userData.na_savedRealMat;
                            const hl = baseMat.clone();
                            if (hl.emissive) {
                                hl.emissive.copy(Na__DlBuilder__HighlightEmissive);
                                hl.emissiveIntensity = 0.22;
                            }
                            if (obj.userData.na_highlightMat) obj.userData.na_highlightMat.dispose();
                            obj.userData.na_highlightMat  = hl;                     // <-- One highlight per mesh, reused: the outliner's arrow keys select many times a second
                            obj.userData.na_highlightFrom = obj.userData.na_savedRealMat;
                        }
                        obj.material = obj.userData.na_highlightMat;
                    } else {
                        obj.material = obj.userData.na_savedRealMat;
                    }
                }
            });
        }

        if (Na__DlEngine__State.pipeline && Na__DlEngine__State.pipeline.invalidateProfileLinesCache) {
            Na__DlEngine__State.pipeline.invalidateProfileLinesCache();
        }
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // Listener to keep LineMaterial screen resolution sharp on resize
    window.addEventListener('na-viewport-size-changed', (ev) => {
        const d = (ev && ev.detail) || { width : window.innerWidth, height : window.innerHeight };
        if (Na__DlBuilder__State.built) {
            Na__DlSsot__SetLineResolution(Na__DlBuilder__State.built, d.width, d.height);
        }
    });

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlBuilder__ClearCurrentModel,
        Na__DlBuilder__MountDetailBundle,
        Na__DlBuilder__ApplyFocusState
    };

// endregion -------------------------------------------------------------------
