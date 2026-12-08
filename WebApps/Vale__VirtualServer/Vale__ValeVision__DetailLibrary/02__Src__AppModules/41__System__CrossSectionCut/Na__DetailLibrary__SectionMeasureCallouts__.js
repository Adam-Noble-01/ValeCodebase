// =============================================================================
// VALEVISION DETAIL LIBRARY - CROSS-SECTION CUT, 3D MEASURE & CALLOUT PINS
// =============================================================================
//
// FILE       : Na__DetailLibrary__SectionMeasureCallouts__.js
// NAMESPACE  : Na__DlTools3d
// MODULE     : ViewerTools - Live Capped Cross-Section, 3D Measure & Callouts
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Provide (1) live X/Y/Z clipping planes with ValeVision 3D's own
//              clean section caps (solid fill, true holes, fat profile lines),
//              (2) Vertex-to-Vertex / Face-to-Face 3D measurement over an SVG
//              overlay, and (3) 3D anchored leader callout pins for both Staff
//              and Client views
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.9 (ValeVision Section Fill)
// - Adam, 08-Dec-2026: "use the same style of Cross section fill as
//   ValeVision 3D so it creates a lovely clean infill on the cut, currently
//   it dosnt fill the cuts correctly".
// - The old cap was a fan of triangles from each mesh's centroid: it filled
//   straight across hollow chambers, rebates and every concave profile, and
//   drew on layer 1, so MaxEngine's SSAO and profile-line passes saw the
//   model's insides through it (grey smears on the fill).
// - Now each part's cut runs through ValeVision 3D's own cap engine (welded
//   loops, Clipper2 union, earcut with holes) via
//   10__System__EngineHost/Na__DetailLibrary__EngineHost__SectionCaps__.js,
//   one part at a time so touching parts keep their own outlines. All parts
//   merge into ONE persistent fill mesh and ONE fat-line outline (ValeVision's
//   LineSegments2 profile line), on layer 0 like ValeVision so the pre-passes
//   see the flat fill, with the fill turned to face the viewer of the cut.
// - Fill colour, line colour and width come from ValeVision's
//   Na__CrossSectionView__Config.json (#f0f0f0, #323232, 2 px today).
// - Hidden parts (a hidden ancestor, not only a hidden mesh) no longer cap.
// - Na__DlTools3d__State.sectionStats reports parts, loops, open chains,
//   triangles and the time of the last cut, for the MCP and tests.
// - Live re-cut (Adam, 08-Dec-2026: "Yes live recut"): a frameCallback
//   registered after the kinematics re-cuts whenever a part moves, shows or
//   hides (casement and vent swings, explode, chain links). Each part's cap
//   is cached against its world matrix, so only moving parts are cut again;
//   the plane holds still while parts move. A slow cut waits as long as it
//   took before the next. sectionStats adds recutParts and live.
//
// 02-Dec-2026 - Detail Library v0.7.4 (Interactive Annotations)
// - Callout drawing hands over to a registered renderer
//   (Na__DlTools3d__State.calloutRenderer, set by
//   42__Feature__InteractiveAnnotations): RebuildCalloutDom calls its
//   rebuild(sceneCtx), and RedrawOverlays skips the old pins. Without one,
//   the old read-only pins draw as before. Section Cut and Measure unchanged.
//   Adam, 02-Dec-2026: "make a more interactive annotation adding and
//   editing system".
// 02-Dec-2026 - Detail Library, the finishing pass
// - Removed what the annotation editor replaced: ShowCalloutDetail and its
//   card (the old pins without a renderer now draw read-only, with no click),
//   and the pickPointCallback path Place Callout used. Initialize still takes
//   the card argument Main.js passes, and ignores it. Measure unchanged.
//
// =============================================================================

import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { Na__DlCoords__SuMmToThreeMetres } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import {
    Na__DlEngine__State,
    Na__DlEngine__SetGridSuppressed,
    Na__DlEngine__RequestRender
} from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';
import {
    Na__DlSectCapHost__ComputePartCap,
    Na__DlSectCapHost__LoadStyle,
    Na__DlSectCapHost__GetStyle
} from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__SectionCaps__.js';


// -----------------------------------------------------------------------------
// REGION | State
// -----------------------------------------------------------------------------

    const Na__DlTools3d__Raycaster = new THREE.Raycaster();
    const Na__DlTools3d__Pointer   = new THREE.Vector2();

    const Na__DlTools3d__State = {
        sceneCtx          : null,
        svgOverlay        : null,
        calloutsHost      : null,
        // Cross Section
        sectionEnabled    : false,
        sectionAxis       : 'X',                                                // <-- 'X' (vertical section), 'Y' (plan cut), 'Z' (depth cut)
        sectionFraction   : 0.5,                                                // <-- 0..1 across model bounds
        sectionFlipped    : false,
        clipPlane         : new THREE.Plane(new THREE.Vector3(1, 0, 0), 0),
        sectionStats      : null,                                               // <-- { parts, loops, openChains, capTriangles, outlineSegments, aborted, ms }
        // 3D Measure
        measureActive     : false,
        measurePendingPt  : null,
        measurements      : [],                                                 // <-- [{ a: Vector3, b: Vector3, distMm }]
        // Callouts
        calloutsVisible   : true,
        activeCalloutId   : null,
        calloutRenderer   : null                                                // <-- { rebuild(sceneCtx) } from 42__Feature__InteractiveAnnotations
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Live Cross-Section Plane + ValeVision 3D Section Caps
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Cap Placement (metres)
    // ------------------------------------------------------------
    // The Detail Library clips with renderer.clippingPlanes (global), which also
    // clips the caps, so they sit a hair INTO the kept half-space (ValeVision
    // clips per material and puts its caps on the removed side instead).
    // ------------------------------------------------------------
    const Na__DlTools3d__CAP_OFFSET_M  = 0.00002;                               // <-- 0.02 mm: the fill, clear of the clip plane
    const Na__DlTools3d__LINE_OFFSET_M = 0.00001;                               // <-- 0.01 mm: profile lines just in front of the fill
    // ------------------------------------------------------------

    // MODULE VARIABLES | The One Persistent Fill Mesh and Outline (ValeVision's pattern)
    // ------------------------------------------------------------
    const Na__DlTools3d__Section = {
        capMesh     : null,
        outlineMesh : null
    };
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Fill Mesh and Fat Outline Once
    // ------------------------------------------------------------
    // Returns true when they were just added to the scene, so the caller can
    // invalidate MaxEngine's profile-line scene cache (as ValeVision does).
    // ------------------------------------------------------------
    function Na__DlTools3d__EnsureSectionMeshes() {
        const eng = Na__DlEngine__State;
        const sec = Na__DlTools3d__Section;
        if (!eng.sectionCapGroup) return false;
        if (sec.capMesh && sec.capMesh.parent === eng.sectionCapGroup) return false;

        const style = Na__DlSectCapHost__GetStyle();

        const capMaterial = new THREE.MeshBasicMaterial({
            color      : new THREE.Color(style.fillHex),
            side       : THREE.DoubleSide,
            fog        : false,
            toneMapped : false
        });
        const capMesh = new THREE.Mesh(new THREE.BufferGeometry(), capMaterial);
        capMesh.name                          = 'DetailLibrary__SectionCap__Fill';
        capMesh.userData.naCrossSectionHelper = true;
        capMesh.renderOrder                   = 1;
        capMesh.visible                       = false;

        const outlineMaterial = new LineMaterial({
            color      : new THREE.Color(style.lineHex).getHex(),
            linewidth  : style.lineWidthPx,
            worldUnits : false
        });
        const canvas = eng.canvas;
        outlineMaterial.resolution.set(
            (canvas && canvas.clientWidth)  || window.innerWidth,
            (canvas && canvas.clientHeight) || window.innerHeight
        );

        // Same camera-aware logarithmic depth bias as the authored SketchUp edges (SceneBuilder)
        outlineMaterial.onBeforeCompile = (shader) => {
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

        const outlineMesh = new LineSegments2(new LineSegmentsGeometry(), outlineMaterial);
        outlineMesh.name                          = 'DetailLibrary__SectionCap__Outline';
        outlineMesh.userData.naCrossSectionHelper = true;
        outlineMesh.renderOrder                   = 2;
        outlineMesh.frustumCulled                 = false;
        outlineMesh.visible                       = false;

        eng.sectionCapGroup.add(capMesh, outlineMesh);
        sec.capMesh     = capMesh;
        sec.outlineMesh = outlineMesh;
        return true;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply ValeVision's Loaded Fill and Line Style
    // ------------------------------------------------------------
    function Na__DlTools3d__ApplySectionStyle() {
        const sec   = Na__DlTools3d__Section;
        const style = Na__DlSectCapHost__GetStyle();
        if (sec.capMesh) sec.capMesh.material.color.set(style.fillHex);
        if (sec.outlineMesh) {
            sec.outlineMesh.material.color.set(style.lineHex);
            sec.outlineMesh.material.linewidth = style.lineWidthPx;
        }
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hide the Fill and Outline (Section Off)
    // ------------------------------------------------------------
    function Na__DlTools3d__HideSectionCaps() {
        const sec = Na__DlTools3d__Section;
        if (sec.capMesh)     sec.capMesh.visible     = false;
        if (sec.outlineMesh) sec.outlineMesh.visible = false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Each Part's Own Root (Its Asset Unit Group)
    // ------------------------------------------------------------
    // A part's meshes (one per material, or a GLB's several) cap together, so
    // a solid split across materials still closes; different parts never
    // merge, so the frame, bead, gasket and glass keep their own outlines.
    // ------------------------------------------------------------
    function Na__DlTools3d__CollectPartRoots(meshNodes) {
        const roots = new Set();
        (meshNodes || []).forEach((mesh) => {
            const node  = mesh.userData ? mesh.userData.na_detailNode : null;
            const owner = node ? node.object3d : null;
            let root = mesh;
            if (owner) {
                while (root.parent && root.parent !== owner) root = root.parent;
                if (root.parent !== owner) root = mesh;                         // <-- Not under its node: cap the mesh alone
            }
            roots.add(root);
        });
        return roots;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Shown All the Way Up to the Model Root
    // ------------------------------------------------------------
    function Na__DlTools3d__IsShownUnder(obj, modelRoot) {
        for (let o = obj; o; o = o.parent) {
            if (!o.visible) return false;                                       // <-- Hidden part or a hidden parent node
            if (o === modelRoot) return true;
        }
        return false;                                                           // <-- Not in the open model (a stale mesh)
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Turn Every Cap Triangle to Face the Viewer of the Cut
    // ------------------------------------------------------------
    // MaxEngine's normal pre-pass draws front faces only. A fill facing the
    // kept half-space would vanish from it and let the model's insides
    // through to the SSAO and profile lines.
    // ------------------------------------------------------------
    function Na__DlTools3d__FaceTowardsCut(pos, keptNormal) {
        const nx = keptNormal.x, ny = keptNormal.y, nz = keptNormal.z;
        for (let i = 0; i + 8 < pos.length; i += 9) {
            const e1x = pos[i + 3] - pos[i],     e1y = pos[i + 4] - pos[i + 1], e1z = pos[i + 5] - pos[i + 2];
            const e2x = pos[i + 6] - pos[i],     e2y = pos[i + 7] - pos[i + 1], e2z = pos[i + 8] - pos[i + 2];
            const cx  = e1y * e2z - e1z * e2y;
            const cy  = e1z * e2x - e1x * e2z;
            const cz  = e1x * e2y - e1y * e2x;
            if (cx * nx + cy * ny + cz * nz > 0) {                              // <-- Faces the kept side: swap two corners
                for (let k = 0; k < 3; k++) {
                    const t = pos[i + 3 + k];
                    pos[i + 3 + k] = pos[i + 6 + k];
                    pos[i + 6 + k] = t;
                }
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Join Float32Array Chunks
    // ------------------------------------------------------------
    function Na__DlTools3d__Concat(chunks, total) {
        const out = new Float32Array(total);
        let o = 0;
        chunks.forEach((c) => { out.set(c, o); o += c.length; });
        return out;
    }
    // ------------------------------------------------------------


    // MODULE VARIABLES | Live Re-Cut Cache (Parts That Did Not Move Keep Their Cap)
    // ------------------------------------------------------------
    // Adam, 08-Dec-2026: "Yes live recut". While a casement or vent opens,
    // the explode slider moves or a chain link hides, the cut follows every
    // frame. Each part's cap is cached against its world matrix, so only the
    // parts that actually moved are cut again.
    // ------------------------------------------------------------
    const Na__DlTools3d__LIVE_BUDGET_SHARE = 0.5;                               // <-- A slow cut waits as long as it took (cuts use at most half the time)

    const Na__DlTools3d__Live = {
        sceneCtx      : null,                                                   // <-- The scene the cache belongs to
        planeKey      : '',                                                     // <-- The plane the cache was cut with
        roots         : [],                                                     // <-- Part roots of that scene, in order
        entries       : new Map(),                                              // <-- root -> { seenShown, seenSig, resultSig, result }
        nextAllowedMs : 0
    };
    // ------------------------------------------------------------


    // HELPER FUNCTION | World Matrix Differs From a Stored Copy
    // ------------------------------------------------------------
    function Na__DlTools3d__SigDiffers(stored, elements) {
        if (!stored) return true;
        for (let i = 0; i < 16; i++) {
            if (Math.abs(stored[i] - elements[i]) > 1e-9) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Has Any Part Moved, Shown or Hidden Since the Last Cut
    // ------------------------------------------------------------
    function Na__DlTools3d__AnyPartChanged(modelRoot) {
        const live = Na__DlTools3d__Live;
        for (let i = 0; i < live.roots.length; i++) {
            const root  = live.roots[i];
            const e     = live.entries.get(root);
            const shown = Na__DlTools3d__IsShownUnder(root, modelRoot);
            if (!e || e.seenShown !== shown) return true;
            if (shown && Na__DlTools3d__SigDiffers(e.seenSig, root.matrixWorld.elements)) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Update Live Cross-Section Plane & Section Cap Geometry
    // ------------------------------------------------------------
    // Called with no argument by every control (axis, slider, flip, open,
    // rebuild): cuts every part afresh. The per-frame live hook passes
    // incremental = true: only parts that moved are cut again.
    // ------------------------------------------------------------
    function Na__DlTools3d__UpdateSection(incremental) {
        const st   = Na__DlTools3d__State;
        const eng  = Na__DlEngine__State;
        const live = Na__DlTools3d__Live;
        if (!eng.initialized || !eng.renderer) return;

        if (!st.sectionEnabled || !st.sceneCtx || !eng.modelRoot) {
            Na__DlTools3d__HideSectionCaps();
            st.sectionStats = null;
            live.sceneCtx = null;
            live.entries.clear();
            eng.renderer.clippingPlanes = [];
            Na__DlEngine__SetGridSuppressed('section', false);
            Na__DlEngine__RequestRender();
            return;
        }

        eng.modelRoot.updateMatrixWorld(true);

        if (incremental !== true || live.sceneCtx !== st.sceneCtx) {
            // FULL CUT | Plane position follows the model's current bounds
            const box = new THREE.Box3().setFromObject(eng.modelRoot);
            if (box.isEmpty()) return;

            const sign = st.sectionFlipped ? -1 : 1;
            const normal = new THREE.Vector3(
                st.sectionAxis === 'X' ? sign : 0,
                st.sectionAxis === 'Y' ? sign : 0,
                st.sectionAxis === 'Z' ? sign : 0
            );

            const minAxis = st.sectionAxis === 'X' ? box.min.x : (st.sectionAxis === 'Y' ? box.min.y : box.min.z);
            const maxAxis = st.sectionAxis === 'X' ? box.max.x : (st.sectionAxis === 'Y' ? box.max.y : box.max.z);
            const cutPos  = minAxis + (maxAxis - minAxis) * st.sectionFraction;

            const pointOnPlane = new THREE.Vector3(
                st.sectionAxis === 'X' ? cutPos : 0,
                st.sectionAxis === 'Y' ? cutPos : 0,
                st.sectionAxis === 'Z' ? cutPos : 0
            );
            st.clipPlane.setFromNormalAndCoplanarPoint(normal, pointOnPlane);

            live.entries.clear();
            live.sceneCtx = st.sceneCtx;
            live.roots    = Array.from(Na__DlTools3d__CollectPartRoots(st.sceneCtx.meshNodes));
        }
        // LIVE CUT | The plane stays put while parts move (it never chases the moving bounds)

        const normal   = st.clipPlane.normal;
        const planeKey = normal.x + ',' + normal.y + ',' + normal.z + ',' + st.clipPlane.constant;
        if (live.planeKey !== planeKey) {
            live.entries.clear();
            live.planeKey = planeKey;
        }
        eng.renderer.clippingPlanes = [st.clipPlane];
        Na__DlEngine__SetGridSuppressed('section', true);

        const justAdded = Na__DlTools3d__EnsureSectionMeshes();
        const sec       = Na__DlTools3d__Section;
        if (!sec.capMesh) return;

        // ValeVision 3D's cap engine, one part at a time (cached parts reused)
        const t0         = performance.now();
        const capChunks  = [];
        const lineChunks = [];
        let capFloats = 0, lineFloats = 0, parts = 0, loops = 0, openChains = 0, aborted = false, recut = 0;

        for (let i = 0; i < live.roots.length; i++) {
            const partRoot = live.roots[i];
            const elements = partRoot.matrixWorld.elements;
            const shown    = Na__DlTools3d__IsShownUnder(partRoot, eng.modelRoot);
            let e = live.entries.get(partRoot);
            if (!e) {
                e = { seenShown : false, seenSig : null, resultSig : null, result : null };
                live.entries.set(partRoot, e);
            }
            e.seenShown = shown;
            e.seenSig   = Float64Array.from(elements);
            if (!shown) continue;

            if (!e.result || Na__DlTools3d__SigDiffers(e.resultSig, elements)) {
                const r = Na__DlSectCapHost__ComputePartCap(partRoot, st.clipPlane);
                if (r && r.capPositions) Na__DlTools3d__FaceTowardsCut(r.capPositions, normal);
                e.result    = r || { capPositions : null, outlinePositions : null, loopCount : 0, openChainCount : 0, aborted : false };
                e.resultSig = e.seenSig;
                recut++;
            }

            const r = e.result;
            if (r.aborted) aborted = true;
            if (r.capPositions) {
                capChunks.push(r.capPositions);
                capFloats += r.capPositions.length;
            }
            if (r.outlinePositions) {
                lineChunks.push(r.outlinePositions);
                lineFloats += r.outlinePositions.length;
            }
            if (r.capPositions || r.outlinePositions) parts++;
            loops      += r.loopCount      || 0;
            openChains += r.openChainCount || 0;
        }

        // FILL | Swap in the joined geometry
        const oldCap = sec.capMesh.geometry;
        const capGeom = new THREE.BufferGeometry();
        if (capFloats > 0) {
            capGeom.setAttribute('position', new THREE.BufferAttribute(Na__DlTools3d__Concat(capChunks, capFloats), 3));
            capGeom.computeVertexNormals();                                     // <-- Flat normals toward the viewer for the profile-line pass
            capGeom.computeBoundingSphere();
        }
        sec.capMesh.geometry = capGeom;
        sec.capMesh.visible  = capFloats > 0;
        sec.capMesh.position.copy(normal).multiplyScalar(Na__DlTools3d__CAP_OFFSET_M);
        if (oldCap) oldCap.dispose();

        // PROFILE OUTLINE | Fat lines round every part's cut
        const oldLine  = sec.outlineMesh.geometry;
        const lineGeom = new LineSegmentsGeometry();
        if (lineFloats > 0) lineGeom.setPositions(Na__DlTools3d__Concat(lineChunks, lineFloats));
        sec.outlineMesh.geometry = lineGeom;
        sec.outlineMesh.visible  = lineFloats > 0;
        sec.outlineMesh.position.copy(normal).multiplyScalar(Na__DlTools3d__LINE_OFFSET_M);
        if (oldLine) oldLine.dispose();

        if (justAdded && eng.pipeline && eng.pipeline.invalidateProfileLinesCache) {
            eng.pipeline.invalidateProfileLinesCache();                         // <-- The fill joined the scene: MaxEngine re-reads its meshes
        }

        const ms = Math.round((performance.now() - t0) * 10) / 10;
        live.nextAllowedMs = performance.now() + ms / Na__DlTools3d__LIVE_BUDGET_SHARE - ms;
        st.sectionStats = {
            parts           : parts,
            recutParts      : recut,
            live            : incremental === true,
            loops           : loops,
            openChains      : openChains,
            capTriangles    : capFloats / 9,
            outlineSegments : lineFloats / 6,
            aborted         : aborted,
            ms              : ms
        };
        if (aborted && recut > 0) {
            console.warn('[DetailLibrary] Section cap skipped on a part too dense for a live cut; the clip plane still applies.');
        }

        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Per-Frame Live Re-Cut (Registered After the Kinematics)
    // ------------------------------------------------------------
    // Runs in the engine's frameCallbacks, after Na__DlKinematics has moved
    // the parts for this frame, so the fill is cut in step with the drawing.
    // Returns true when it re-cut, so the engine draws the frame.
    // ------------------------------------------------------------
    function Na__DlTools3d__LiveRecutFrame() {
        const st   = Na__DlTools3d__State;
        const eng  = Na__DlEngine__State;
        const live = Na__DlTools3d__Live;
        if (!st.sectionEnabled || !st.sceneCtx || !eng.modelRoot) return false;
        if (live.sceneCtx !== st.sceneCtx) return false;                        // <-- A new scene gets its full cut from BindScene
        if (performance.now() < live.nextAllowedMs) return false;               // <-- A slow detail: the next frame checks again

        eng.modelRoot.updateMatrixWorld(true);
        if (!Na__DlTools3d__AnyPartChanged(eng.modelRoot)) return false;

        Na__DlTools3d__UpdateSection(true);
        return true;
    }
    // ------------------------------------------------------------


    // Keep the fat outline sharp when the 3D view changes size
    window.addEventListener('na-viewport-size-changed', (ev) => {
        const sec = Na__DlTools3d__Section;
        if (!sec.outlineMesh) return;
        const d = (ev && ev.detail) || { width : window.innerWidth, height : window.innerHeight };
        sec.outlineMesh.material.resolution.set(d.width, d.height);
    });

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | 3D Measure Overlay & Callout Leader Pins
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Project World Point to Canvas CSS Pixels
    // ------------------------------------------------------------
    function Na__DlTools3d__ProjectToScreen(worldVec3) {
        const eng = Na__DlEngine__State;
        if (!eng.camera || !eng.canvas) return null;
        const p = worldVec3.clone().project(eng.camera);
        if (p.z < -1 || p.z > 1) return null;
        const w = eng.canvas.clientWidth;
        const h = eng.canvas.clientHeight;
        return {
            x : (p.x * 0.5 + 0.5) * w,
            y : (-p.y * 0.5 + 0.5) * h
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Redraw SVG Overlay (Measurements + Callout Leaders)
    // ------------------------------------------------------------
    function Na__DlTools3d__RedrawOverlays() {
        const st  = Na__DlTools3d__State;
        const svg = st.svgOverlay;
        if (!svg) return;
        svg.innerHTML = '';
        const ns = 'http://www.w3.org/2000/svg';

        // 1. Draw Active 3D Measurements
        st.measurements.forEach((m) => {
            const pA = Na__DlTools3d__ProjectToScreen(m.a);
            const pB = Na__DlTools3d__ProjectToScreen(m.b);
            if (!pA || !pB) return;

            const line = document.createElementNS(ns, 'line');
            line.setAttribute('x1', String(pA.x));
            line.setAttribute('y1', String(pA.y));
            line.setAttribute('x2', String(pB.x));
            line.setAttribute('y2', String(pB.y));
            line.setAttribute('stroke', '#d97706');
            line.setAttribute('stroke-width', '2');

            const midX = (pA.x + pB.x) * 0.5;
            const midY = (pA.y + pB.y) * 0.5;

            const rect = document.createElementNS(ns, 'rect');
            rect.setAttribute('x', String(midX - 34));
            rect.setAttribute('y', String(midY - 11));
            rect.setAttribute('width', '68');
            rect.setAttribute('height', '22');
            rect.setAttribute('rx', '5');
            rect.setAttribute('fill', '#172b3a');

            const txt = document.createElementNS(ns, 'text');
            txt.setAttribute('x', String(midX));
            txt.setAttribute('y', String(midY + 4));
            txt.setAttribute('text-anchor', 'middle');
            txt.setAttribute('fill', '#ffffff');
            txt.setAttribute('font-size', '11.5');
            txt.setAttribute('font-weight', '700');
            txt.textContent = m.distMm.toFixed(1) + ' mm';

            svg.append(line, rect, txt);
        });

        // 2. Update 3D Callout Leader Lines & Pin Positions
        if (st.calloutRenderer) return;                                         // <-- The interactive annotation editor draws its own leaders
        if (!st.calloutsHost) return;
        const pins = st.calloutsHost.querySelectorAll('[data-callout-id]');
        pins.forEach((pinEl) => {
            const ax = Number(pinEl.dataset.anchorX);
            const ay = Number(pinEl.dataset.anchorY);
            const az = Number(pinEl.dataset.anchorZ);
            const px = Number(pinEl.dataset.pinX);
            const py = Number(pinEl.dataset.pinY);
            const pz = Number(pinEl.dataset.pinZ);

            const anchorScr = Na__DlTools3d__ProjectToScreen(new THREE.Vector3(ax, ay, az));
            const pinScr    = Na__DlTools3d__ProjectToScreen(new THREE.Vector3(px, py, pz));

            if (!anchorScr || !pinScr || !st.calloutsVisible) {
                pinEl.hidden = true;
                return;
            }
            pinEl.hidden = false;

            const cw     = (Na__DlEngine__State.canvas && Na__DlEngine__State.canvas.clientWidth) || 800;
            const ch     = (Na__DlEngine__State.canvas && Na__DlEngine__State.canvas.clientHeight) || 600;
            const halfW  = Math.min(cw * 0.46, Math.max(90, (pinEl.offsetWidth || 180) * 0.5 + 10));
            const halfH  = Math.max(20, (pinEl.offsetHeight || 28) * 0.5 + 8);
            const clampX = Math.max(halfW, Math.min(cw - halfW, pinScr.x));
            const clampY = Math.max(halfH, Math.min(ch - halfH, pinScr.y));

            pinEl.style.left = clampX + 'px';
            pinEl.style.top  = clampY + 'px';

            const leader = document.createElementNS(ns, 'line');
            leader.setAttribute('x1', String(anchorScr.x));
            leader.setAttribute('y1', String(anchorScr.y));
            leader.setAttribute('x2', String(clampX));
            leader.setAttribute('y2', String(clampY));
            leader.setAttribute('stroke', '#172b3a');
            leader.setAttribute('stroke-width', '1.5');
            leader.setAttribute('stroke-dasharray', '4 3');

            const dot = document.createElementNS(ns, 'circle');
            dot.setAttribute('cx', String(anchorScr.x));
            dot.setAttribute('cy', String(anchorScr.y));
            dot.setAttribute('r', '4');
            dot.setAttribute('fill', '#172b3a');

            svg.append(leader, dot);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Build Callout Pin Elements From Assembly Record
    // ------------------------------------------------------------
    function Na__DlTools3d__RebuildCalloutDom() {
        const st = Na__DlTools3d__State;
        if (st.calloutRenderer && typeof st.calloutRenderer.rebuild === 'function') {
            if (st.calloutsHost) st.calloutsHost.innerHTML = '';                // <-- No old pins under the new bubbles
            st.calloutRenderer.rebuild(st.sceneCtx);
            Na__DlEngine__RequestRender();
            return;
        }
        if (!st.calloutsHost) return;
        st.calloutsHost.innerHTML = '';

        const asmDoc = st.sceneCtx ? st.sceneCtx.assemblyDoc : null;
        const list   = (asmDoc && asmDoc.DetailAssembly__Record__Callouts) || [];
        const isClient = document.documentElement.classList.contains('na-client-mode');

        list.forEach((c) => {
            if (isClient && c.Callout__ClientVisible === false) return;

            const anchorM = Na__DlCoords__SuMmToThreeMetres(c.Callout__AnchorSuMm || [0, 0, 0]);
            const offsetM = Na__DlCoords__SuMmToThreeMetres(c.Callout__OffsetSuMm || [0, 0, 120]);
            const pinPosM = anchorM.clone().add(offsetM);

            const pin = document.createElement('button');
            pin.type               = 'button';
            pin.className          = 'na-dl-callout-pin';
            pin.dataset.calloutId  = c.Callout__Id;
            pin.dataset.anchorX    = String(anchorM.x);
            pin.dataset.anchorY    = String(anchorM.y);
            pin.dataset.anchorZ    = String(anchorM.z);
            pin.dataset.pinX       = String(pinPosM.x);
            pin.dataset.pinY       = String(pinPosM.y);
            pin.dataset.pinZ       = String(pinPosM.z);

            const num = document.createElement('span');
            num.className   = 'na-dl-callout-pin__num';
            num.textContent = String(c.Callout__Number || 1);

            const lbl = document.createElement('span');
            lbl.textContent = c.Callout__Title || 'Detail Note';

            pin.append(num, lbl);
            st.calloutsHost.appendChild(pin);
        });

        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Overlay Layers & Measure Click Handler
    // ------------------------------------------------------------
    function Na__DlTools3d__Initialize(canvasEl, svgOverlayEl, calloutsHostEl, _unusedCalloutCardEl, onMeasureStateChanged) {
        Na__DlTools3d__State.svgOverlay    = svgOverlayEl;
        Na__DlTools3d__State.calloutsHost  = calloutsHostEl;

        Na__DlSectCapHost__LoadStyle().then(() => {                            // <-- ValeVision 3D's own section fill and line style
            Na__DlTools3d__ApplySectionStyle();
        });

        Na__DlEngine__State.frameCallbacks.add(Na__DlTools3d__LiveRecutFrame);  // <-- After Na__DlKinematics (Main initialises it first): cuts in step

        Na__DlEngine__State.afterDrawHooks.add(() => {
            Na__DlTools3d__RedrawOverlays();
        });

        canvasEl.addEventListener('click', (ev) => {
            const st = Na__DlTools3d__State;
            if (!st.measureActive) return;
            if (!st.sceneCtx || !st.sceneCtx.meshNodes.length) return;

            const rect = canvasEl.getBoundingClientRect();
            Na__DlTools3d__Pointer.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
            Na__DlTools3d__Pointer.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

            Na__DlTools3d__Raycaster.setFromCamera(Na__DlTools3d__Pointer, Na__DlEngine__State.camera);
            const hits = Na__DlTools3d__Raycaster.intersectObjects(st.sceneCtx.meshNodes, false);
            if (!hits.length) return;

            // Snap to nearest triangle vertex within 14px screen radius when close, else exact surface point
            const hit = hits[0];
            let pickedPt = hit.point.clone();
            if (hit.face && hit.object.geometry && hit.object.geometry.attributes.position) {
                const pos = hit.object.geometry.attributes.position;
                const candidates = [hit.face.a, hit.face.b, hit.face.c];
                let bestDistPx = 14;
                candidates.forEach((vi) => {
                    const worldV = new THREE.Vector3().fromBufferAttribute(pos, vi).applyMatrix4(hit.object.matrixWorld);
                    const scr    = Na__DlTools3d__ProjectToScreen(worldV);
                    if (scr) {
                        const d = Math.hypot(scr.x - (ev.clientX - rect.left), scr.y - (ev.clientY - rect.top));
                        if (d < bestDistPx) {
                            bestDistPx = d;
                            pickedPt   = worldV;
                        }
                    }
                });
            }

            if (!st.measurePendingPt) {
                st.measurePendingPt = pickedPt;
            } else {
                const distMm = st.measurePendingPt.distanceTo(pickedPt) * 1000.0;
                st.measurements.push({ a : st.measurePendingPt, b : pickedPt, distMm : distMm });
                st.measurePendingPt = null;
                Na__DlEngine__RequestRender();
            }

            if (typeof onMeasureStateChanged === 'function') {
                onMeasureStateChanged(st);
            }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Bind New Scene Context Into Section, Measure & Callouts
    // ------------------------------------------------------------
    function Na__DlTools3d__BindScene(sceneCtx) {
        Na__DlTools3d__State.sceneCtx         = sceneCtx;
        Na__DlTools3d__State.measurements     = [];
        Na__DlTools3d__State.measurePendingPt = null;
        Na__DlTools3d__UpdateSection();
        Na__DlTools3d__RebuildCalloutDom();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlTools3d__State,
        Na__DlTools3d__Initialize,
        Na__DlTools3d__BindScene,
        Na__DlTools3d__UpdateSection,
        Na__DlTools3d__RebuildCalloutDom
    };

// endregion -------------------------------------------------------------------
