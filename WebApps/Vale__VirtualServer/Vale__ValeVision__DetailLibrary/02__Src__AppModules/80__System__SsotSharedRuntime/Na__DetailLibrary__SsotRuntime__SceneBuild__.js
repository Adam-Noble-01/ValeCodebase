// =============================================================================
// VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: SCENE BUILD (THREE.JS)
// =============================================================================
//
// FILE       : Na__DetailLibrary__SsotRuntime__SceneBuild__.js
// NAMESPACE  : Na__DlSsot (exports), Na__DlSsotBuild (internal)
// MODULE     : SsotSharedRuntime - One Detail Built as a three.js Group for Any Host
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Build one Detail Library detail (an assembly such as the
//              44_3001 roof vent, or a single component, product or profile)
//              as a three.js Group in metres, Y up, around the detail's own
//              00__OriginPoint, from the SketchUp-mm resolve. The host gives
//              the materials; the runtime never makes a renderer, composer,
//              environment or camera.
// CREATED    : 08-Dec-2026
//
// -----------------------------------------------------------------------------
//
// RULES:
// - Imports only three, three/addons and host-free Detail Library modules.
//   Never vv3d/ and never 10__System__EngineHost (the host page's import map
//   resolves three: both apps map it to three.js r184).
// - Every node transform is composed ONCE, in the resolve (SketchUp mm,
//   T * Rz * Ry * Rx * S); this file only swaps axes and units through
//   Na__DlCoords__SuMmToThreeMetres (x, z, -y) / 1000.
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.16 (the SSOT shared runtime)
// - Moved here from 15__System__ObjectLibraryLoader/Na__DetailLibrary__SceneBuilder__.js,
//   which is now the Detail Library viewer's host adapter. Same meshes, same
//   fat lines (0.95 px, polygon offset -4, the log-depth bias, render order
//   999), same node entries for the kinematics and the Assembly Outliner.
// - New: lean bundles (Geometry__Mode GlbLean: mesh and lines GLB copies),
//   host materials by DataLib key and finish slot, Exclude, IncludeEdgeLines,
//   the mesh identity in userData.Na__DlSsot, authored edge flags on request,
//   and CloneDetailObject3d (a second placed copy with its own node entries).
//
// =============================================================================

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

import { Na__DlCoords__SuMmToThreeMetres } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import { Na__DlSsot__ResolveDetailSuMm } from './Na__DetailLibrary__SsotRuntime__Resolve__.js';


// -----------------------------------------------------------------------------
// REGION | Constants & Shared Loader
// -----------------------------------------------------------------------------

    const Na__DlSsotBuild__DEFAULT_MATERIAL = 'MAT001__Default';
    const Na__DlSsotBuild__DEFAULT_EDGE_HEX = '#333333';
    const Na__DlSsotBuild__LINE_WIDTH_PX    = 0.95;
    const Na__DlSsotBuild__EDGE_FLAG_SOFT      = 1;
    const Na__DlSsotBuild__EDGE_FLAG_SMOOTH    = 2;
    const Na__DlSsotBuild__EDGE_FLAG_HIDDEN    = 4;
    const Na__DlSsotBuild__EDGE_FLAG_DISPLAYED = 8;

    let Na__DlSsotBuild__GltfLoader = null;                                     // <-- Made on first GLB use (Node tests never need one)

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Host's Viewport Size for Fat-Line Resolution
    // ------------------------------------------------------------
    function Na__DlSsotBuild__ViewportSize(host) {
        if (host && typeof host.GetViewportSize === 'function') {
            const s = host.GetViewportSize();
            if (s && s.width > 0 && s.height > 0) return s;
        }
        if (typeof window !== 'undefined' && window.innerWidth > 0) {
            return { width : window.innerWidth, height : window.innerHeight };
        }
        return { width : 1024, height : 768 };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Host Material for One DataLib Key (Grey Stand-In When the Host Gives None)
    // ------------------------------------------------------------
    function Na__DlSsotBuild__HostMaterial(host, matKey, slotInfo) {
        if (host && typeof host.CreateMaterial === 'function') {
            const m = host.CreateMaterial(matKey, slotInfo);
            if (m) return m;
        }
        const stand = new THREE.MeshStandardMaterial({ color : 0xb9c0c7, roughness : 0.7, metalness : 0.0 });
        stand.name = matKey || Na__DlSsotBuild__DEFAULT_MATERIAL;
        return stand;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve a GLB URL Against the Bundle's Base (API Sends Absolute Paths)
    // ------------------------------------------------------------
    function Na__DlSsotBuild__ResolveUrl(url, bundle) {
        if (!url || typeof url !== 'string') return null;
        if (/^(https?:)?\/\//i.test(url) || url.charAt(0) === '/') return url;
        const base = (bundle && bundle.__DlSsotBaseUrl) || '/detail-library';
        return base.replace(/\/+$/, '') + '/' + url.replace(/^\.?\/+/, '');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make One Fat-Line Object (the Detail Library's Own Line Look)
    // ------------------------------------------------------------
    function Na__DlSsotBuild__MakeFatLines(segCoords, hex, ctx, entry, ident) {
        const lineGeom = new LineSegmentsGeometry();
        lineGeom.setPositions(segCoords);

        const lineMat = new LineMaterial({
            color               : new THREE.Color().set(hex),
            linewidth           : Na__DlSsotBuild__LINE_WIDTH_PX,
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
        lineMat.resolution.set(ctx.viewport.width, ctx.viewport.height);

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
        ctx.lineMaterials.add(lineMat);

        const fatLines = new LineSegments2(lineGeom, lineMat);
        fatLines.name                   = entry.uid + '__Edges';
        fatLines.frustumCulled          = false;
        fatLines.renderOrder            = 999;
        fatLines.userData.Na__ModelType = 'LineworkModel';
        fatLines.userData.na_detailNode = entry;
        fatLines.userData.Na__DlSsot    = {
            Kind      : 'Lines',
            ValeId    : ident.ValeId,
            AssetId   : ident.AssetId,
            NodeUid   : entry.uid,
            ColourHex : hex
        };
        fatLines.layers.set(ctx.lineLayer);                                     // <-- The Detail Library keeps fat lines on layer 1 (out of the SSAO depth pass)
        return fatLines;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Authored Edges in the Mesh's Position Space (three.js Metres, Asset Frame)
    // ------------------------------------------------------------
    // { Positions: Float32Array (6 per edge), Flags: Uint8Array (1 soft,
    // 2 smooth, 4 hidden, 8 displayed), ColourHex: [], Count }.
    // ------------------------------------------------------------
    function Na__DlSsotBuild__AuthoredEdgesThree(g3d) {
        const edges = (g3d && Array.isArray(g3d.Geometry__Edges)) ? g3d.Geometry__Edges : [];
        const pos   = new Float32Array(edges.length * 6);
        const flags = new Uint8Array(edges.length);
        const hexes = new Array(edges.length);
        let n = 0;
        for (let e = 0; e < edges.length; e++) {
            const ed = edges[e];
            if (!ed || !Array.isArray(ed.Edge__StartMm) || !Array.isArray(ed.Edge__EndMm)) continue;
            const p0 = Na__DlCoords__SuMmToThreeMetres(ed.Edge__StartMm);
            const p1 = Na__DlCoords__SuMmToThreeMetres(ed.Edge__EndMm);
            pos.set([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z], n * 6);
            flags[n] =
                (ed.Edge__IsSoft === true ? Na__DlSsotBuild__EDGE_FLAG_SOFT : 0) |
                (ed.Edge__IsSmooth === true ? Na__DlSsotBuild__EDGE_FLAG_SMOOTH : 0) |
                (ed.Edge__IsHidden === true ? Na__DlSsotBuild__EDGE_FLAG_HIDDEN : 0) |
                (ed.Edge__IsDisplayed !== false ? Na__DlSsotBuild__EDGE_FLAG_DISPLAYED : 0);
            hexes[n] = ed.Edge__ColourHex || null;
            n++;
        }
        return {
            Positions : pos.subarray(0, n * 6),
            Flags     : flags.subarray(0, n),
            ColourHex : hexes.slice(0, n),
            Count     : n
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Geometry Builders (Resolved Part -> Meshes + Fat Lines)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Slot Info Handed to host.CreateMaterial for One Material Key
    // ------------------------------------------------------------
    function Na__DlSsotBuild__SlotInfo(leaf, matKey, appliedParams) {
        const slot  = (leaf.FinishSlots && leaf.FinishSlots[matKey]) || '';
        const slots = [];
        if (appliedParams) {
            ['ExternalFinishMat', 'InternalFinishMat', 'HardwareFinishMat'].forEach((k) => {
                if (appliedParams[k] === matKey) slots.push(k);
            });
        }
        return {
            FinishSlot  : slot,
            Slots       : slots,
            NodeUid     : leaf.Uid,
            RefValeId   : leaf.RefValeId,
            AssetValeId : leaf.ValeId,
            MaterialKey : matKey
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Inline Mesh (Also Swept Profiles and Profile Stubs) From SketchUp-mm Arrays
    // ------------------------------------------------------------
    function Na__DlSsotBuild__BuildInlineUnit(unitGroup, leaf, entry, ctx) {
        const g3d     = leaf.Geometry3d;
        const vertsSu = g3d.Geometry__VerticesMm || [];
        const normsSu = g3d.Geometry__Normals || [];
        const uvs     = g3d.Geometry__Uvs || [];
        const faces   = g3d.Geometry__Faces || [];
        const edges   = g3d.Geometry__Edges || [];
        const ident   = { ValeId : leaf.ValeId, AssetId : leaf.AssetId };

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
                const matName = faceRec.Face__Material || Na__DlSsotBuild__DEFAULT_MATERIAL;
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
            const matKeys       = [];
            const finishSlots   = [];
            let groupStart      = 0;

            byMat.forEach((triIndices, matName) => {
                const matIndex = materialsList.length;
                const info     = Na__DlSsotBuild__SlotInfo(leaf, matName, ctx.appliedParams);
                materialsList.push(Na__DlSsotBuild__HostMaterial(ctx.host, matName, info));
                matKeys.push(matName);
                finishSlots.push(info.FinishSlot);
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
            mesh.name                   = entry.uid + '__Mesh';
            mesh.userData.na_detailNode = entry;
            mesh.userData.Na__ModelType = 'MeshModel';
            mesh.userData.Na__DlSsot    = {
                Kind         : 'Mesh',
                ValeId       : leaf.ValeId,
                AssetId      : leaf.AssetId,
                NodeUid      : entry.uid,
                MaterialKeys : matKeys,                                         // <-- One per material group, in the mesh's material order
                MaterialKey  : matKeys[0] || null,
                FinishSlots  : finishSlots,
                FinishSlot   : finishSlots[0] || ''
            };
            if (ctx.keepAuthoredEdges) {
                mesh.userData.Na__DlSsot.AuthoredEdges = Na__DlSsotBuild__AuthoredEdgesThree(g3d);
            }
            unitGroup.add(mesh);
        }

        // Authored SketchUp edge linework (LineSegments2 fat lines, skipping soft/hidden edges)
        if (!ctx.includeEdgeLines) return;
        const edgesByHex = new Map();
        for (let e = 0; e < edges.length; e++) {
            const ed = edges[e];
            if (!ed || ed.Edge__IsDisplayed === false || ed.Edge__IsSoft === true || ed.Edge__IsHidden === true) {
                continue;
            }
            const hex = (ed.Edge__ColourHex || Na__DlSsotBuild__DEFAULT_EDGE_HEX).toLowerCase();
            if (!edgesByHex.has(hex)) edgesByHex.set(hex, []);
            const p0 = Na__DlCoords__SuMmToThreeMetres(ed.Edge__StartMm);
            const p1 = Na__DlCoords__SuMmToThreeMetres(ed.Edge__EndMm);
            edgesByHex.get(hex).push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        }
        edgesByHex.forEach((segCoords, hex) => {
            if (segCoords.length < 6) return;
            unitGroup.add(Na__DlSsotBuild__MakeFatLines(segCoords, hex, ctx, entry, ident));
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Legacy GLB Pair (Heavy Cast Products With Their Own GLB Materials)
    // ------------------------------------------------------------
    async function Na__DlSsotBuild__BuildGlbPairUnit(unitGroup, leaf, entry, ctx) {
        const url = Na__DlSsotBuild__ResolveUrl(leaf.Geometry3d.Geometry__GlbMeshUrl, ctx.bundle);
        try {
            const gltf = await Na__DlSsotBuild__Loader().loadAsync(url);
            gltf.scene.traverse((child) => {
                if (child.isMesh) {
                    child.userData.na_detailNode = entry;
                    child.userData.Na__ModelType = 'MeshModel';
                    child.userData.Na__DlSsot    = {
                        Kind         : 'Mesh',
                        ValeId       : leaf.ValeId,
                        AssetId      : leaf.AssetId,
                        NodeUid      : entry.uid,
                        MaterialKeys : [child.material && child.material.name ? child.material.name : null],
                        MaterialKey  : child.material && child.material.name ? child.material.name : null,
                        FinishSlots  : [''],
                        FinishSlot   : ''
                    };
                }
            });
            unitGroup.add(gltf.scene);
        } catch (error) {
            ctx.warnings.push('GLB load failed for ' + entry.uid + ': ' + url);
            console.warn('[DlSsot] GLB load failed:', url, error);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Lean GLB Copies (Mesh + Lines, Already three.js Metres Y Up, Host Materials by Key)
    // ------------------------------------------------------------
    // The mesh GLB has one primitive per material, in Geometry__GlbMaterials
    // order (each glTF material is named by its DataLib key); the lines GLB
    // has one LINES primitive per edge colour (material extras.ColourHex).
    // ------------------------------------------------------------
    async function Na__DlSsotBuild__BuildGlbLeanUnit(unitGroup, leaf, entry, ctx) {
        const g3d      = leaf.Geometry3d;
        const matList  = Array.isArray(g3d.Geometry__GlbMaterials) ? g3d.Geometry__GlbMaterials : [];
        const meshUrl  = Na__DlSsotBuild__ResolveUrl(g3d.Geometry__GlbMeshUrl, ctx.bundle);
        const linesUrl = ctx.includeEdgeLines ? Na__DlSsotBuild__ResolveUrl(g3d.Geometry__GlbLinesUrl, ctx.bundle) : null;
        const ident    = { ValeId : leaf.ValeId, AssetId : leaf.AssetId };

        if (meshUrl) {
            try {
                const gltf      = await Na__DlSsotBuild__Loader().loadAsync(meshUrl);
                const meshes    = [];
                gltf.scene.traverse((child) => { if (child.isMesh) meshes.push(child); });
                const matKeys     = [];
                const finishSlots = [];
                meshes.forEach((m, i) => {
                    const ownName = m.material && m.material.name ? m.material.name : null;
                    const key     = (ownName && matList.indexOf(ownName) >= 0) ? ownName : (matList[i] || ownName || Na__DlSsotBuild__DEFAULT_MATERIAL);
                    const info    = Na__DlSsotBuild__SlotInfo(leaf, key, ctx.appliedParams);
                    if (m.material && typeof m.material.dispose === 'function') m.material.dispose();
                    m.material = Na__DlSsotBuild__HostMaterial(ctx.host, key, info);
                    matKeys.push(key);
                    finishSlots.push(info.FinishSlot);
                    m.userData.na_detailNode = entry;
                    m.userData.Na__ModelType = 'MeshModel';
                });
                meshes.forEach((m, i) => {
                    m.name = entry.uid + '__Mesh' + (meshes.length > 1 ? ('__' + (i + 1)) : '');
                    m.userData.Na__DlSsot = {
                        Kind         : 'Mesh',
                        ValeId       : leaf.ValeId,
                        AssetId      : leaf.AssetId,
                        NodeUid      : entry.uid,
                        MaterialKeys : [matKeys[i]],
                        MaterialKey  : matKeys[i],
                        FinishSlots  : [finishSlots[i]],
                        FinishSlot   : finishSlots[i]
                    };
                });
                unitGroup.add(gltf.scene);
            } catch (error) {
                ctx.warnings.push('Lean mesh GLB failed for ' + entry.uid + ': ' + meshUrl);
                console.warn('[DlSsot] lean mesh GLB failed:', meshUrl, error);
            }
        }

        if (linesUrl) {
            try {
                const gltf = await Na__DlSsotBuild__Loader().loadAsync(linesUrl);
                gltf.scene.updateMatrixWorld(true);
                gltf.scene.traverse((child) => {
                    if (!child.isLineSegments || !child.geometry || !child.geometry.attributes.position) return;
                    const mat = child.material || {};
                    const ud  = mat.userData || {};
                    const hex = (ud.ColourHex || (mat.color ? ('#' + mat.color.getHexString()) : Na__DlSsotBuild__DEFAULT_EDGE_HEX)).toLowerCase();
                    const posAttr = child.geometry.attributes.position;
                    const index   = child.geometry.index;
                    const coords  = [];
                    const v       = new THREE.Vector3();
                    const count   = index ? index.count : posAttr.count;
                    for (let k = 0; k < count; k++) {
                        const vi = index ? index.getX(k) : k;
                        v.fromBufferAttribute(posAttr, vi).applyMatrix4(child.matrixWorld);
                        coords.push(v.x, v.y, v.z);
                    }
                    if (coords.length >= 6) {
                        unitGroup.add(Na__DlSsotBuild__MakeFatLines(coords, hex, ctx, entry, ident));
                    }
                    child.geometry.dispose();
                });
            } catch (error) {
                ctx.warnings.push('Lean lines GLB failed for ' + entry.uid + ': ' + linesUrl);
                console.warn('[DlSsot] lean lines GLB failed:', linesUrl, error);
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Shared GLTF Loader
    // ------------------------------------------------------------
    function Na__DlSsotBuild__Loader() {
        if (!Na__DlSsotBuild__GltfLoader) Na__DlSsotBuild__GltfLoader = new GLTFLoader();
        return Na__DlSsotBuild__GltfLoader;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Part's Unit Group (Meshes + Lines Under the Node's Own Group)
    // ------------------------------------------------------------
    async function Na__DlSsotBuild__BuildUnitGroup(leaf, entry, ctx) {
        const unitGroup = new THREE.Group();
        unitGroup.userData.na_dlUnitGroup = true;
        if (!leaf || !leaf.Geometry3d) return unitGroup;

        if (leaf.GeometrySource === 'GlbPair') {
            await Na__DlSsotBuild__BuildGlbPairUnit(unitGroup, leaf, entry, ctx);
        } else if (leaf.GeometrySource === 'GlbLean') {
            await Na__DlSsotBuild__BuildGlbLeanUnit(unitGroup, leaf, entry, ctx);
        } else {
            Na__DlSsotBuild__BuildInlineUnit(unitGroup, leaf, entry, ctx);
        }
        return unitGroup;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Node Transforms (SketchUp-mm Matrix -> three.js Position, Quaternion, Scale)
// -----------------------------------------------------------------------------

    // FUNCTION | Set an Object3D's Local Transform From a Resolved SketchUp-mm Local Matrix
    // ------------------------------------------------------------
    // three = A * su with A (x, y, z) -> (x, z, -y), metres. The rotation
    // columns map as x3 = A*c0, y3 = A*c2, z3 = -A*c1 and the scale as
    // (sx, sz, sy): exactly the Detail Library's long-standing node set-up,
    // now fed by the one composed matrix.
    // ------------------------------------------------------------
    function Na__DlSsot__ApplySuMatrixToObject3d(obj, localMatrixSuMm, scaleSu) {
        const m  = localMatrixSuMm;
        const s  = scaleSu || [1, 1, 1];
        const s0 = Number(s[0]) || 1;
        const s1 = Number(s[1]) || 1;
        const s2 = Number(s[2]) || 1;

        const c0 = [m[0] / s0, m[1] / s0, m[2] / s0];                           // <-- Rotation columns (unit) in SketchUp axes
        const c1 = [m[4] / s1, m[5] / s1, m[6] / s1];
        const c2 = [m[8] / s2, m[9] / s2, m[10] / s2];

        const x3 = new THREE.Vector3(c0[0], c0[2], -c0[1]);
        const y3 = new THREE.Vector3(c2[0], c2[2], -c2[1]);
        const z3 = new THREE.Vector3(-c1[0], -c1[2], c1[1]);

        obj.position.copy(Na__DlCoords__SuMmToThreeMetres([m[12], m[13], m[14]]));
        obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x3, y3, z3));
        obj.scale.set(s0, s2, s1);
        obj.updateMatrix();
    }
    // ------------------------------------------------------------


    // FUNCTION | A Resolved SketchUp-mm Matrix as a three.js Matrix4 (Metres, Y Up)
    // ------------------------------------------------------------
    // M3 = S * A * Msu * A^-1 * S^-1 with S = 1/1000 on translation only. For
    // hosts and tests: a node's three.js matrix under the Root equals this of
    // its MatrixSuMm.
    // ------------------------------------------------------------
    function Na__DlSsot__SuMatrixToThree(matrixSuMm, target) {
        const m   = matrixSuMm;
        const out = target || new THREE.Matrix4();
        const map = [0, 2, 1];                                                  // <-- three axis i reads SketchUp axis map[i]
        const sgn = [1, 1, -1];
        const e   = out.elements;
        for (let col = 0; col < 3; col++) {
            for (let row = 0; row < 3; row++) {
                e[col * 4 + row] = sgn[row] * sgn[col] * m[map[col] * 4 + map[row]];
            }
            e[col * 4 + 3] = 0;
        }
        e[12] = m[12] / 1000.0;
        e[13] = m[14] / 1000.0;
        e[14] = -m[13] / 1000.0;
        e[15] = 1;
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Scene Build API
// -----------------------------------------------------------------------------

    // FUNCTION | Build One Detail as a three.js Group (Async: Lean Parts Load GLB Copies)
    // ------------------------------------------------------------
    // bundle : as fetched (Na__DlSsot__FetchBundle, or the Detail Library's own
    //          API client); never mutated.
    // params : configurator params, plus Exclude and IncludeEdgeLines (see
    //          Na__DlSsot__ResolveDetailSuMm).
    // host   : {
    //   CreateMaterial(matKey, slotInfo) -> THREE.Material   (slotInfo:
    //       { FinishSlot, Slots, NodeUid, RefValeId, AssetValeId, MaterialKey })
    //   RequestRender()                    optional
    //   LineLayer                          optional, default 0 (the Detail Library: 1)
    //   GetViewportSize() -> {width,height} optional, for fat-line resolution
    //   KeepAuthoredEdges                  optional: every mesh's authored edges and
    //                                      flags in userData.Na__DlSsot.AuthoredEdges
    // }
    // Returns {
    //   Root (THREE.Group, the detail's own frame), NodesByUid (Map of node
    //   entries: uid, parentUid, kind, label, refValeId, valeId, quantity,
    //   jointId, nodeRec, assetDoc, object3d, basePos, baseQuat, explodeVecM,
    //   unitGroup, leaf), MeshNodes, LineMaterials, Record, Assets,
    //   AppliedParams, VersionStamp, Bundle, RawBundle, AssemblyDoc,
    //   Resolved (the SketchUp-mm resolve), Warnings, DetailId
    // }
    // ------------------------------------------------------------
    async function Na__DlSsot__BuildDetailObject3d(bundle, params, host) {
        const resolved = Na__DlSsot__ResolveDetailSuMm(bundle, params);
        const hostObj  = host || {};
        const detailId = (bundle && bundle.detailId) || (resolved.VersionStamp && resolved.VersionStamp.ValeId) || 'Detail';

        const root = new THREE.Group();
        root.name  = 'DlSsot__Root__' + detailId;
        root.userData.Na__DlSsot = {
            Kind         : 'Root',
            ValeId       : detailId,
            VersionStamp : resolved.VersionStamp
        };

        const ctx = {
            host              : hostObj,
            bundle            : bundle,
            appliedParams     : resolved.AppliedParams,
            includeEdgeLines  : resolved.Options.IncludeEdgeLines,
            keepAuthoredEdges : hostObj.KeepAuthoredEdges === true,
            lineLayer         : Number.isFinite(hostObj.LineLayer) ? hostObj.LineLayer : 0,
            lineMaterials     : new Set(),
            viewport          : Na__DlSsotBuild__ViewportSize(hostObj),
            warnings          : []
        };

        const nodesByUid = new Map();
        const meshNodes  = [];

        // Pass 1: one Group per node, its transform from the resolve
        for (let i = 0; i < resolved.Nodes.length; i++) {
            const rn  = resolved.Nodes[i];
            const grp = new THREE.Group();
            grp.name  = rn.Uid;
            Na__DlSsot__ApplySuMatrixToObject3d(grp, rn.LocalMatrixSuMm, rn.Scale);

            const entry = {
                uid         : rn.Uid,
                parentUid   : rn.ParentUid,
                kind        : rn.Kind,
                label       : rn.Label,
                refValeId   : rn.RefValeId,
                valeId      : rn.ValeId,
                quantity    : rn.Quantity,
                jointId     : rn.JointId,
                nodeRec     : rn.NodeRec,
                assetDoc    : rn.AssetDoc,
                object3d    : grp,
                basePos     : grp.position.clone(),
                baseQuat    : grp.quaternion.clone(),
                explodeVecM : Na__DlCoords__SuMmToThreeMetres(rn.ExplodeOffsetMm || [0, 0, 0]),
                leaf        : rn.Leaf
            };
            nodesByUid.set(entry.uid, entry);
        }

        // Pass 2: wire the hierarchy (record order), then build every part's geometry
        for (const entry of nodesByUid.values()) {
            if (entry.parentUid && nodesByUid.has(entry.parentUid)) {
                nodesByUid.get(entry.parentUid).object3d.add(entry.object3d);
            } else {
                root.add(entry.object3d);
            }
        }

        const entries = Array.from(nodesByUid.values()).filter((en) => Boolean(en.assetDoc));
        const units   = await Promise.all(entries.map((en) => Na__DlSsotBuild__BuildUnitGroup(en.leaf, en, ctx)));
        for (let u = 0; u < entries.length; u++) {
            const en = entries[u];
            en.unitGroup = units[u];                                            // <-- The part's own meshes and lines: an Outliner eye hides this, never object3d (the rig owns that flag)
            en.object3d.add(units[u]);
            units[u].traverse((m) => {
                if (m.isMesh && !m.isLineSegments2) meshNodes.push(m);
            });
        }

        root.updateMatrixWorld(true);
        if (typeof hostObj.RequestRender === 'function') hostObj.RequestRender();

        return {
            Root          : root,
            NodesByUid    : nodesByUid,
            MeshNodes     : meshNodes,
            LineMaterials : ctx.lineMaterials,
            Record        : resolved.Record,
            Assets        : resolved.Assets,
            AppliedParams : resolved.AppliedParams,
            VersionStamp  : resolved.VersionStamp,
            Bundle        : resolved.Bundle,
            RawBundle     : resolved.RawBundle,
            AssemblyDoc   : resolved.AssemblyDoc,
            Resolved      : resolved,
            Warnings      : ctx.warnings,
            DetailId      : detailId
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | A Second Placed Copy of a Built Detail (Shared Geometry and Materials, Its Own Node Entries)
    // ------------------------------------------------------------
    // For a host that places the same configured detail twice (the Lantern's
    // Front and Back vents): one build, one clone, one rig each. The copy is
    // taken at the source's REST pose. Disposing either disposes the shared
    // geometry: dispose the last one only.
    // ------------------------------------------------------------
    function Na__DlSsot__CloneDetailObject3d(built) {
        if (!built || !built.Root) throw new Error('[DlSsot] CloneDetailObject3d needs a built detail');

        // userData is JSON-copied by Object3D.clone: take the live references out first (entries are circular)
        const stash = [];
        built.Root.traverse((o) => {
            const u = o.userData;
            if (u && (u.na_detailNode || u.Na__DlSsot)) {
                stash.push([o, u.na_detailNode, u.Na__DlSsot]);
                delete u.na_detailNode;
                delete u.Na__DlSsot;
            }
        });

        let rootCopy = null;
        const srcList = [];
        const dstList = [];
        try {
            rootCopy = built.Root.clone(true);
            built.Root.traverse((o) => srcList.push(o));
            rootCopy.traverse((o) => dstList.push(o));
        } finally {
            stash.forEach((s) => {
                if (s[1]) s[0].userData.na_detailNode = s[1];
                if (s[2]) s[0].userData.Na__DlSsot    = s[2];
            });
        }
        const copyOf = new Map();
        for (let i = 0; i < srcList.length; i++) copyOf.set(srcList[i], dstList[i]);

        const nodesByUid = new Map();
        for (const en of built.NodesByUid.values()) {
            const obj = copyOf.get(en.object3d);
            obj.position.copy(en.basePos);
            obj.quaternion.copy(en.baseQuat);
            obj.visible = true;
            nodesByUid.set(en.uid, Object.assign({}, en, {
                object3d          : obj,
                basePos           : en.basePos.clone(),
                baseQuat          : en.baseQuat.clone(),
                explodeVecM       : en.explodeVecM.clone(),
                unitGroup         : en.unitGroup ? copyOf.get(en.unitGroup) : undefined,
                hiddenByMechanism : false
            }));
        }
        stash.forEach((s) => {
            const copy = copyOf.get(s[0]);
            if (!copy) return;
            if (s[1]) copy.userData.na_detailNode = nodesByUid.get(s[1].uid) || null;
            if (s[2]) copy.userData.Na__DlSsot    = s[2];                     // <-- Identity is shared, read-only
        });

        const meshNodes = [];
        built.MeshNodes.forEach((m) => { const c = copyOf.get(m); if (c) meshNodes.push(c); });
        rootCopy.updateMatrixWorld(true);

        return Object.assign({}, built, {
            Root       : rootCopy,
            NodesByUid : nodesByUid,
            MeshNodes  : meshNodes,
            IsClone    : true
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Keep Fat Lines Sharp After a Viewport Resize
    // ------------------------------------------------------------
    function Na__DlSsot__SetLineResolution(built, width, height) {
        if (!built || !built.LineMaterials) return;
        built.LineMaterials.forEach((mat) => mat.resolution.set(width, height));
    }
    // ------------------------------------------------------------


    // FUNCTION | Dispose a Built Detail's Geometry and Its Own Line Materials
    // ------------------------------------------------------------
    // Host materials are the host's to dispose (opts.disposeHostMaterials to
    // let the runtime do it).
    // ------------------------------------------------------------
    function Na__DlSsot__DisposeDetailObject3d(built, opts) {
        if (!built || !built.Root) return;
        const o = opts || {};
        built.Root.traverse((obj) => {
            if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
            if (o.disposeHostMaterials && obj.material && !obj.isLineSegments2) {
                (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m) => m && m.dispose && m.dispose());
            }
        });
        if (built.LineMaterials) built.LineMaterials.forEach((m) => m.dispose());
        if (built.Root.parent) built.Root.parent.remove(built.Root);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlSsot__BuildDetailObject3d,
        Na__DlSsot__CloneDetailObject3d,
        Na__DlSsot__SetLineResolution,
        Na__DlSsot__DisposeDetailObject3d,
        Na__DlSsot__ApplySuMatrixToObject3d,
        Na__DlSsot__SuMatrixToThree
    };

// endregion -------------------------------------------------------------------
