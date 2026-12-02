// =============================================================================
// VALEVISION DETAIL LIBRARY - CROSS-SECTION CUT, 3D MEASURE & CALLOUT PINS
// =============================================================================
//
// FILE       : Na__DetailLibrary__SectionMeasureCallouts__.js
// NAMESPACE  : Na__DlTools3d
// MODULE     : ViewerTools - Live Capped Cross-Section, 3D Measure & Callouts
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Provide (1) live X/Y/Z clipping planes with solid #f0f0f0 cut
//              caps and #323232 outlines, (2) Vertex-to-Vertex / Face-to-Face
//              3D measurement over an SVG overlay, and (3) 3D anchored leader
//              callout pins for both Staff and Client views
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Detail Library v0.7.4 (Interactive Annotations)
// - Callout drawing hands over to a registered renderer
//   (Na__DlTools3d__State.calloutRenderer, set by
//   42__Feature__InteractiveAnnotations): RebuildCalloutDom calls its
//   rebuild(sceneCtx), and RedrawOverlays skips the old pins. Without one,
//   the old read-only pins draw as before. Section Cut and Measure unchanged.
//   Adam, 02-Dec-2026: "make a more interactive annotation adding and
//   editing system".
//
// =============================================================================

import * as THREE from 'three';
import { Na__DlCoords__SuMmToThreeMetres, Na__DlCoords__ThreeMetresToSuMm } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import {
    Na__DlEngine__State,
    Na__DlEngine__SetGridSuppressed,
    Na__DlEngine__RequestRender
} from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';


// -----------------------------------------------------------------------------
// REGION | State
// -----------------------------------------------------------------------------

    const Na__DlTools3d__Raycaster = new THREE.Raycaster();
    const Na__DlTools3d__Pointer   = new THREE.Vector2();

    const Na__DlTools3d__State = {
        sceneCtx          : null,
        svgOverlay        : null,
        calloutsHost      : null,
        calloutCardEl     : null,
        // Cross Section
        sectionEnabled    : false,
        sectionAxis       : 'X',                                                // <-- 'X' (vertical section), 'Y' (plan cut), 'Z' (depth cut)
        sectionFraction   : 0.5,                                                // <-- 0..1 across model bounds
        sectionFlipped    : false,
        clipPlane         : new THREE.Plane(new THREE.Vector3(1, 0, 0), 0),
        // 3D Measure
        measureActive     : false,
        measurePendingPt  : null,
        measurements      : [],                                                 // <-- [{ a: Vector3, b: Vector3, distMm }]
        // Callouts
        calloutsVisible   : true,
        activeCalloutId   : null,
        pickPointCallback : null,                                               // <-- Used by Authoring Studio to place new callout pin
        calloutRenderer   : null                                                // <-- { rebuild(sceneCtx) } from 42__Feature__InteractiveAnnotations
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Live Cross-Section Plane + Cap Outlines (#323232 & #f0f0f0)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Clear Section Cap Meshes
    // ------------------------------------------------------------
    function Na__DlTools3d__ClearSectionCaps() {
        const grp = Na__DlEngine__State.sectionCapGroup;
        if (!grp) return;
        while (grp.children.length > 0) {
            const c = grp.children[0];
            if (c.geometry) c.geometry.dispose();
            grp.remove(c);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Slice Triangle Against Plane to Collect Intersection Segment
    // ------------------------------------------------------------
    function Na__DlTools3d__SliceMeshSegments(mesh, plane) {
        const geom = mesh.geometry;
        if (!geom || !geom.attributes || !geom.attributes.position) return [];
        const pos   = geom.attributes.position;
        const index = geom.index;
        const mtx   = mesh.matrixWorld;

        const vA = new THREE.Vector3();
        const vB = new THREE.Vector3();
        const vC = new THREE.Vector3();
        const segCoords = [];

        const triCount = index ? (index.count / 3) : (pos.count / 3);
        for (let t = 0; t < triCount; t++) {
            const i0 = index ? index.getX(t * 3)     : (t * 3);
            const i1 = index ? index.getX(t * 3 + 1) : (t * 3 + 1);
            const i2 = index ? index.getX(t * 3 + 2) : (t * 3 + 2);

            vA.fromBufferAttribute(pos, i0).applyMatrix4(mtx);
            vB.fromBufferAttribute(pos, i1).applyMatrix4(mtx);
            vC.fromBufferAttribute(pos, i2).applyMatrix4(mtx);

            const dA = plane.distanceToPoint(vA);
            const dB = plane.distanceToPoint(vB);
            const dC = plane.distanceToPoint(vC);

            const pts = [];
            const checkEdge = (p1, p2, d1, d2) => {
                if ((d1 >= 0 && d2 < 0) || (d1 < 0 && d2 >= 0)) {
                    const frac = d1 / (d1 - d2);
                    pts.push(p1.clone().lerp(p2, frac));
                }
            };
            checkEdge(vA, vB, dA, dB);
            checkEdge(vB, vC, dB, dC);
            checkEdge(vC, vA, dC, dA);

            if (pts.length === 2) {
                segCoords.push(pts[0].x, pts[0].y, pts[0].z, pts[1].x, pts[1].y, pts[1].z);
            }
        }
        return segCoords;
    }
    // ------------------------------------------------------------


    // FUNCTION | Update Live Cross-Section Plane & Section Cap Geometry
    // ------------------------------------------------------------
    function Na__DlTools3d__UpdateSection() {
        const st  = Na__DlTools3d__State;
        const eng = Na__DlEngine__State;
        if (!eng.initialized || !eng.renderer) return;

        Na__DlTools3d__ClearSectionCaps();

        if (!st.sectionEnabled || !st.sceneCtx || !eng.modelRoot) {
            eng.renderer.clippingPlanes = [];
            Na__DlEngine__SetGridSuppressed('section', false);
            Na__DlEngine__RequestRender();
            return;
        }

        eng.modelRoot.updateMatrixWorld(true);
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
        eng.renderer.clippingPlanes = [st.clipPlane];
        Na__DlEngine__SetGridSuppressed('section', true);

        // Build crisp #323232 cut outline + #f0f0f0 centroid fan cap per sliced part mesh
        const outlineMat = new THREE.LineBasicMaterial({ color : 0x323232, toneMapped : false });
        const fillMat    = new THREE.MeshBasicMaterial({
            color      : 0xf0f0f0,
            side       : THREE.DoubleSide,
            toneMapped : false,
            polygonOffset       : true,
            polygonOffsetFactor : -1,
            polygonOffsetUnits  : -1
        });

        st.sceneCtx.meshNodes.forEach((mesh) => {
            if (!mesh.visible) return;
            const segs = Na__DlTools3d__SliceMeshSegments(mesh, st.clipPlane);
            if (segs.length < 6) return;

            const lineGeom = new THREE.BufferGeometry();
            lineGeom.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
            const lines = new THREE.LineSegments(lineGeom, outlineMat);
            lines.position.addScaledVector(normal, 0.0004);
            lines.layers.set(1);
            eng.sectionCapGroup.add(lines);

            // Build planar triangle cap from segment centroid per convex component piece
            let cx = 0, cy = 0, cz = 0;
            const vCount = segs.length / 3;
            for (let i = 0; i < segs.length; i += 3) {
                cx += segs[i]; cy += segs[i + 1]; cz += segs[i + 2];
            }
            cx /= vCount; cy /= vCount; cz /= vCount;

            const capTris = [];
            for (let i = 0; i < segs.length; i += 6) {
                capTris.push(
                    cx, cy, cz,
                    segs[i], segs[i + 1], segs[i + 2],
                    segs[i + 3], segs[i + 4], segs[i + 5]
                );
            }
            const capGeom = new THREE.BufferGeometry();
            capGeom.setAttribute('position', new THREE.Float32BufferAttribute(capTris, 3));
            const capMesh = new THREE.Mesh(capGeom, fillMat);
            capMesh.position.addScaledVector(normal, 0.0008);
            capMesh.layers.set(1);
            eng.sectionCapGroup.add(capMesh);
        });

        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------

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
            if (st.calloutCardEl) st.calloutCardEl.hidden = true;
            st.calloutRenderer.rebuild(st.sceneCtx);
            Na__DlEngine__RequestRender();
            return;
        }
        if (!st.calloutsHost) return;
        st.calloutsHost.innerHTML = '';
        if (st.calloutCardEl) st.calloutCardEl.hidden = true;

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
            pin.addEventListener('click', () => {
                Na__DlTools3d__ShowCalloutDetail(c);
            });
            st.calloutsHost.appendChild(pin);
        });

        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show Floating Callout Description Card
    // ------------------------------------------------------------
    function Na__DlTools3d__ShowCalloutDetail(calloutRec) {
        let card = Na__DlTools3d__State.calloutCardEl;
        if (!card) return;
        card.innerHTML = '';

        const top = document.createElement('div');
        top.style.display = 'flex';
        top.style.justifyContent = 'space-between';
        top.style.alignItems = 'center';
        top.style.marginBottom = '4px';

        const title = document.createElement('strong');
        title.style.fontSize = '13.5px';
        title.textContent    = calloutRec.Callout__Number + '. ' + (calloutRec.Callout__Title || '');

        const close = document.createElement('button');
        close.type        = 'button';
        close.className   = 'na-dl-btn';
        close.style.height = '24px';
        close.style.padding = '0 8px';
        close.textContent = 'x';
        close.addEventListener('click', () => { card.hidden = true; });

        top.append(title, close);

        const body = document.createElement('p');
        body.style.margin     = '0';
        body.style.fontSize   = '12.5px';
        body.style.lineHeight = '1.45';
        body.style.color      = '#334155';
        body.textContent      = calloutRec.Callout__Body || '';

        card.append(top, body);
        card.hidden = false;
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Overlay Layers & Measure Click Handler
    // ------------------------------------------------------------
    function Na__DlTools3d__Initialize(canvasEl, svgOverlayEl, calloutsHostEl, calloutCardEl, onMeasureStateChanged) {
        Na__DlTools3d__State.svgOverlay    = svgOverlayEl;
        Na__DlTools3d__State.calloutsHost  = calloutsHostEl;
        Na__DlTools3d__State.calloutCardEl = calloutCardEl;

        Na__DlEngine__State.afterDrawHooks.add(() => {
            Na__DlTools3d__RedrawOverlays();
        });

        canvasEl.addEventListener('click', (ev) => {
            const st = Na__DlTools3d__State;
            if (!st.measureActive && !st.pickPointCallback) return;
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

            if (st.pickPointCallback) {
                const cb = st.pickPointCallback;
                st.pickPointCallback = null;
                cb(Na__DlCoords__ThreeMetresToSuMm(pickedPt), hit.object.userData.na_detailNode || null);
                return;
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
