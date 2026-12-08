// =============================================================================
// VALEVISION DETAIL LIBRARY - OBJECT LIBRARY 3D SCENE BUILDER
// =============================================================================
//
// FILE       : Na__DetailLibrary__SceneBuilder__.js
// NAMESPACE  : Na__DlBuilder
// MODULE     : ObjectLibraryLoader - Bundle Hydration to Three.js Scene Graph
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Convert any hydrated Detail Bundle (Assembly, Component, Product,
//              or Family) into a nested Three.js scene graph with MaxEngine PBR
//              materials, fat-line authored edge colours (LineSegments2),
//              pickable part metadata, ghosting, and isolation support
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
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
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

import { Na__DlCoords__SuMmToThreeMetres } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import { Na__DlProfileSweep__BuildGeometry3dFromSweep } from '../04__MathUtils/Na__DetailLibrary__ProfileSweep__.js';
import {
    Na__DlParametric__HasConfigurator,
    Na__DlParametric__ApplyToBundle
} from '../72__Feature__CustomConfigurator/Na__DetailLibrary__ParametricBuilder__.js';
import {
    Na__DlEngine__State,
    Na__DlEngine__CreateMaterialByName,
    Na__DlEngine__ApplyMaterialsToRoot,
    Na__DlEngine__RequestRender
} from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';


// -----------------------------------------------------------------------------
// REGION | State & Caches
// -----------------------------------------------------------------------------

    const Na__DlBuilder__GltfLoader   = new GLTFLoader();
    const Na__DlBuilder__LineMaterials = new Set();                             // <-- Updated on viewport resize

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
// REGION | Geometry Builders (Unified Asset JSON -> Three.js Mesh + Fat Lines)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build Mesh + Fat-Line Group From One Asset Record
    // ------------------------------------------------------------
    async function Na__DlBuilder__BuildAssetUnitGroup(assetDoc, nodeMeta) {
        const unitGroup = new THREE.Group();
        const geom3d    = assetDoc ? assetDoc.DetailAsset__Record__Geometry3d : null;
        if (!geom3d) return unitGroup;

        // Optional GLB pair mode for heavy cast products (finials, crestings, ironmongery)
        if (geom3d.Geometry__Mode === 'GlbPair' && geom3d.Geometry__GlbMeshUrl) {
            try {
                const gltf = await Na__DlBuilder__GltfLoader.loadAsync(geom3d.Geometry__GlbMeshUrl);
                gltf.scene.traverse((child) => {
                    if (child.isMesh) {
                        child.userData.na_detailNode = nodeMeta;
                        child.userData.Na__ModelType = 'MeshModel';
                    }
                });
                unitGroup.add(gltf.scene);
            } catch (error) {
                console.warn('[DetailLibrary] GLB load failed:', geom3d.Geometry__GlbMeshUrl, error);
            }
            return unitGroup;
        }

        // Primary Mode: Component Editor Unified InlineMesh3d (SketchUp mm, Z-up)
        const vertsSu = geom3d.Geometry__VerticesMm || [];
        const normsSu = geom3d.Geometry__Normals || [];
        const uvs     = geom3d.Geometry__Uvs || [];
        const faces   = geom3d.Geometry__Faces || [];
        const edges   = geom3d.Geometry__Edges || [];

        if (vertsSu.length > 0 && faces.length > 0) {
            const posArr = new Float32Array(vertsSu.length * 3);
            const nrmArr = new Float32Array(vertsSu.length * 3);
            const uvArr  = new Float32Array(vertsSu.length * 2);

            for (let i = 0; i < vertsSu.length; i++) {
                const v = Na__DlCoords__SuMmToThreeMetres(vertsSu[i]);
                posArr[i * 3]     = v.x;
                posArr[i * 3 + 1] = v.y;
                posArr[i * 3 + 2] = v.z;

                const n = normsSu[i] || [0, 0, 1];
                nrmArr[i * 3]     = n[0];
                nrmArr[i * 3 + 1] = n[2];
                nrmArr[i * 3 + 2] = -n[1];

                const uv = uvs[i] || [0, 0];
                uvArr[i * 2]      = uv[0];
                uvArr[i * 2 + 1]  = uv[1];
            }

            // Group triangles by Face__Material for clean multi-material meshes (Three.js r184 handles negative scale determinant via frontFaceCW automatically)
            const byMat = new Map();
            for (let f = 0; f < faces.length; f++) {
                const faceRec = faces[f];
                if (!faceRec || faceRec.Face__IsHidden === true) continue;
                const matName = faceRec.Face__Material || 'MAT001__Default';
                if (!byMat.has(matName)) byMat.set(matName, []);
                const dst  = byMat.get(matName);
                const idxs = faceRec.Face__Indices || [];
                for (let k = 0; k < idxs.length; k++) dst.push(idxs[k]);
            }

            const bufferGeom = new THREE.BufferGeometry();
            bufferGeom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
            bufferGeom.setAttribute('normal', new THREE.BufferAttribute(nrmArr, 3));
            bufferGeom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

            const mergedIndices = [];
            const materialsList = [];
            let groupStart      = 0;

            byMat.forEach((triIndices, matName) => {
                const matIndex = materialsList.length;
                materialsList.push(Na__DlEngine__CreateMaterialByName(matName));
                for (let k = 0; k < triIndices.length; k++) mergedIndices.push(triIndices[k]);
                bufferGeom.addGroup(groupStart, triIndices.length, matIndex);
                groupStart += triIndices.length;
            });

            bufferGeom.setIndex(mergedIndices);
            bufferGeom.computeBoundingBox();
            bufferGeom.computeBoundingSphere();

            const mesh = new THREE.Mesh(
                bufferGeom,
                materialsList.length === 1 ? materialsList[0] : materialsList
            );
            mesh.name                   = nodeMeta.uid + '__Mesh';
            mesh.userData.na_detailNode = nodeMeta;
            mesh.userData.Na__ModelType = 'MeshModel';
            unitGroup.add(mesh);
        }

        // Build Authored SketchUp Edge Linework (LineSegments2 fat lines, skipping soft/hidden edges)
        const edgesByHex = new Map();
        for (let e = 0; e < edges.length; e++) {
            const ed = edges[e];
            if (!ed || ed.Edge__IsDisplayed === false || ed.Edge__IsSoft === true || ed.Edge__IsHidden === true) {
                continue;
            }
            const hex = (ed.Edge__ColourHex || '#333333').toLowerCase();
            if (!edgesByHex.has(hex)) edgesByHex.set(hex, []);
            const p0 = Na__DlCoords__SuMmToThreeMetres(ed.Edge__StartMm);
            const p1 = Na__DlCoords__SuMmToThreeMetres(ed.Edge__EndMm);
            edgesByHex.get(hex).push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        }

        const canvasW = (Na__DlEngine__State.canvas && Na__DlEngine__State.canvas.clientWidth) || window.innerWidth;
        const canvasH = (Na__DlEngine__State.canvas && Na__DlEngine__State.canvas.clientHeight) || window.innerHeight;

        edgesByHex.forEach((segCoords, hex) => {
            if (segCoords.length < 6) return;
            const lineGeom = new LineSegmentsGeometry();
            lineGeom.setPositions(segCoords);

            const lineMat = new LineMaterial({
                color               : new THREE.Color().set(hex),
                linewidth           : 0.95,
                worldUnits          : false,
                vertexColors        : false,
                dashed              : false,
                alphaToCoverage     : false,
                depthTest           : true,
                depthWrite          : true,
                polygonOffset       : true,
                polygonOffsetFactor : -4,
                polygonOffsetUnits  : -4
            });
            lineMat.resolution.set(canvasW, canvasH);

            // Camera-aware logarithmic depth buffer bias matching ValeVision 3D MultiModel 1.3.1
            lineMat.onBeforeCompile = (shader) => {
                shader.vertexShader = shader.vertexShader
                    .replace('#include <logdepthbuf_pars_vertex>', '#include <logdepthbuf_pars_vertex>\nvarying float vNaOrthoDepthPerUnit;')
                    .replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\nvNaOrthoDepthPerUnit = abs( projectionMatrix[ 2 ][ 2 ] ) * 0.5;');
                shader.fragmentShader = shader.fragmentShader
                    .replace('#include <logdepthbuf_pars_fragment>', '#include <logdepthbuf_pars_fragment>\nvarying float vNaOrthoDepthPerUnit;')
                    .replace('#include <logdepthbuf_fragment>', [
                        '#include <logdepthbuf_fragment>',
                        '#ifdef USE_LOGARITHMIC_DEPTH_BUFFER',
                        'if (gl_FragDepth > 0.0) {',
                        '    gl_FragDepth -= (vIsPerspective == 0.0) ? (0.000800000 * vNaOrthoDepthPerUnit) : 0.000035000;',
                        '}',
                        '#endif'
                    ].join('\n'));
            };

            Na__DlBuilder__LineMaterials.add(lineMat);

            const fatLines = new LineSegments2(lineGeom, lineMat);
            fatLines.name                   = nodeMeta.uid + '__Edges';
            fatLines.frustumCulled          = false;
            fatLines.renderOrder            = 999;
            fatLines.userData.Na__ModelType = 'LineworkModel';
            fatLines.userData.na_detailNode = nodeMeta;
            fatLines.layers.set(1);                                             // <-- Keep fat lines out of SSAO depth pass
            unitGroup.add(fatLines);
        });

        return unitGroup;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Bundle Scene Hydration
// -----------------------------------------------------------------------------

    // FUNCTION | Clear Existing Model Scene Graph Safely
    // ------------------------------------------------------------
    function Na__DlBuilder__ClearCurrentModel() {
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
        Na__DlBuilder__LineMaterials.clear();
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Complete Scene Graph From Hydrated Detail Bundle
    // ------------------------------------------------------------
    // Returns a rich sceneContext: { nodeMap, meshNodes, bundle, rawBundle, assemblyDoc }
    // ------------------------------------------------------------
    async function Na__DlBuilder__MountDetailBundle(rawBundle, overrideParams) {
        Na__DlBuilder__ClearCurrentModel();
        const effectiveParams = overrideParams || (rawBundle && rawBundle.customDemo ? rawBundle.customDemo.parameters : null);
        const bundle = (rawBundle && Na__DlParametric__HasConfigurator(rawBundle.record))
            ? Na__DlParametric__ApplyToBundle(rawBundle, effectiveParams)
            : rawBundle;

        const modelRoot = Na__DlEngine__State.modelRoot;
        const nodeMap   = new Map();                                            // <-- uid -> { uid, record, object3d, basePos, baseQuat, explodeVecM, assetDoc }
        const meshNodes = [];

        let assemblyDoc = null;
        const tier      = bundle.tier;

        if (tier === 'assembly') {
            assemblyDoc = bundle.record;
        } else if (tier === 'family') {
            const hydrated = (bundle.record && bundle.record._HydratedAssemblies) || {};
            const firstKey = Object.keys(hydrated)[0];
            if (firstKey) assemblyDoc = hydrated[firstKey];
        } else if (tier === 'component' || tier === 'product' || tier === 'profile') {
            // Wrap atomic Component, Product, or 2D Profile into a synthetic 1-node stage so all viewer tools work identically
            const ident = (bundle.record && bundle.record.DetailAsset__Record__Identity) || {};
            const atomKind = tier === 'product' ? 'ProductInstance' : 'ComponentInstance';
            assemblyDoc = {
                DetailAssembly__Record__Identity : ident,
                DetailAssembly__Record__Nodes    : [
                    {
                        Node__Uid             : 'ATOM-' + bundle.detailId,
                        Node__ParentUid       : null,
                        Node__Kind            : atomKind,
                        Node__RefValeId       : bundle.detailId,
                        Node__Label           : ident.Identity__Name || bundle.detailId,
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [0, 0, 0],
                        Node__RotationSuDeg   : [0, 0, 0],
                        Node__Scale           : [1, 1, 1],
                        Node__ExplodeOffsetMm : [0, 0, 0]
                    }
                ],
                DetailAssembly__Record__Kinematics : { Kinematics__Joints : [] },
                DetailAssembly__Record__Callouts   : [],
                DetailAssembly__Record__Scenes     : []
            };
        }

        if (!assemblyDoc) {
            return { nodeMap : nodeMap, meshNodes : meshNodes, bundle : bundle, assemblyDoc : null };
        }

        const nodes = assemblyDoc.DetailAssembly__Record__Nodes || [];

        // Pass 1: Create Object3D containers for every node
        for (let i = 0; i < nodes.length; i++) {
            const nRec = nodes[i];
            const grp  = new THREE.Group();
            grp.name   = nRec.Node__Uid;

            const basePos = Na__DlCoords__SuMmToThreeMetres(nRec.Node__PositionSuMm || [0, 0, 0]);
            const rotDeg  = nRec.Node__RotationSuDeg || [0, 0, 0];
            const scl     = nRec.Node__Scale || [1, 1, 1];

            grp.position.copy(basePos);
            grp.rotation.set(
                THREE.MathUtils.degToRad(rotDeg[0] || 0),
                THREE.MathUtils.degToRad(rotDeg[2] || 0),
                THREE.MathUtils.degToRad(-(rotDeg[1] || 0))
            );
            grp.scale.set(scl[0] || 1, scl[2] || 1, scl[1] || 1);

            const explodeVecM = Na__DlCoords__SuMmToThreeMetres(nRec.Node__ExplodeOffsetMm || [0, 0, 0]);
            const refId       = nRec.Node__RefValeId || null;
            const assetDoc    = (refId && bundle.assets) ? (bundle.assets[refId] || null) : null;

            const entry = {
                uid         : nRec.Node__Uid,
                parentUid   : nRec.Node__ParentUid || null,
                kind        : nRec.Node__Kind,
                label       : nRec.Node__Label || nRec.Node__Uid,
                refValeId   : refId,
                quantity    : nRec.Node__Quantity || 1,
                jointId     : nRec.Node__JointId || null,
                nodeRec     : nRec,
                assetDoc    : assetDoc,
                object3d    : grp,
                basePos     : basePos.clone(),
                baseQuat    : grp.quaternion.clone(),
                explodeVecM : explodeVecM
            };
            nodeMap.set(entry.uid, entry);
        }

        // Pass 2: Wire parent-child hierarchy and populate geometry for leaf instances
        for (const entry of nodeMap.values()) {
            if (entry.parentUid && nodeMap.has(entry.parentUid)) {
                nodeMap.get(entry.parentUid).object3d.add(entry.object3d);
            } else {
                modelRoot.add(entry.object3d);
            }

            if (entry.assetDoc) {
                let effectiveAssetDoc = entry.assetDoc;
                if (entry.kind === 'ProfileSweepInstance' && entry.nodeRec && entry.nodeRec.Node__Sweep) {
                    const sweptGeom = Na__DlProfileSweep__BuildGeometry3dFromSweep(
                        entry.assetDoc,
                        entry.nodeRec.Node__Sweep,
                        entry.nodeRec.Node__SlotMaterials || null
                    );
                    effectiveAssetDoc = Object.assign({}, entry.assetDoc, { DetailAsset__Record__Geometry3d : sweptGeom });
                } else if (
                    entry.assetDoc.DetailAsset__Record__Profile2d &&
                    !(entry.assetDoc.DetailAsset__Record__Geometry3d &&
                      Array.isArray(entry.assetDoc.DetailAsset__Record__Geometry3d.Geometry__VerticesMm) &&
                      entry.assetDoc.DetailAsset__Record__Geometry3d.Geometry__VerticesMm.length > 0)
                ) {
                    const stubLen = Number(entry.assetDoc.DetailAsset__Record__Profile2d.Profile__ReferenceStubLengthMm) || 300.0;
                    const stubGeom = Na__DlProfileSweep__BuildGeometry3dFromSweep(entry.assetDoc, {
                        Sweep__StartSuMm : [0, 0, 0],
                        Sweep__EndSuMm   : [0, 0, stubLen]
                    });
                    effectiveAssetDoc = Object.assign({}, entry.assetDoc, { DetailAsset__Record__Geometry3d : stubGeom });
                }
                const unitMeshGroup = await Na__DlBuilder__BuildAssetUnitGroup(effectiveAssetDoc, entry);
                unitMeshGroup.userData.na_dlUnitGroup = true;
                entry.unitGroup = unitMeshGroup;                                // <-- The part's own meshes and lines: the Assembly Outliner's eye hides this, never object3d (the kinematics own that flag)
                entry.object3d.add(unitMeshGroup);
                unitMeshGroup.traverse((m) => {
                    if (m.isMesh && !m.isLineSegments2) meshNodes.push(m);
                });
            }
        }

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
            nodeMap     : nodeMap,
            meshNodes   : meshNodes,
            bundle      : bundle,
            rawBundle   : rawBundle,
            assemblyDoc : assemblyDoc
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
        Na__DlBuilder__LineMaterials.forEach((mat) => {
            mat.resolution.set(d.width, d.height);
        });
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
