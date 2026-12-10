/* =============================================================================
   VGHLANTERN - 3D ENVIRONMENT | ROOF VENT INTERACTION & HOVER VISUALS
   =============================================================================

   FILE       : VghLantern__Env3d__RoofVentInteract__.mjs
   NAMESPACE  : VghLantern
   MODULE     : Env3d - RoofVentInteract
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Let users open and shut roof vents directly in the Lantern
                Editor 3D viewport with ValeVision3D's exact door hover visuals
   CREATED    : 09-Dec-2026

   DESCRIPTION:
   - Resting the pointer on a visible roof vent brings up the ValeVision3D
     floating interaction card beside the cursor (white frosted card, pale blue
     30x30 badge with a navy roof-vent icon, bold vent title and "Click to open"
     or "Click to close") together with a blue SVG convex-hull outline around
     the vent's moving sash leaf (GRP-03-VENTSASHLEAF).
   - Clicking any part of the vent (sash, glass, opener, kerb or flashing)
     without dragging past ClickMoveTolerancePx toggles the vent open or shut
     through the Detail Library runtime's kinematics rig, pulses the blue
     outline once, and flips the card's hint text immediately.
   - The SVG outline sits in the DOM straight after the canvas (never in the
     Three.js scene), so snapshots for drawing sheets and client packs can never
     photograph it. Chaining onto surface.OnAfterDraw keeps the outline locked
     onto the sash leaf frame for frame as it swings or as the camera orbits.

   ---------------------------------------------------------------------------

   WHY CONFIG IS AWAITED BEFORE BINDING:
   ViewportHost3d attaches this module immediately after Mount, before the first
   async Render has fetched Na__Env3d__RoofVents__Config.json. Calling
   RoofVentsHost__Require synchronously at Mount time would fire before the JSON
   loaded and see an empty config root. LoadConfig is awaited once (idempotent),
   while Detach and Clear work at any point in that window through the state's
   Disposed flag.

   ============================================================================= */

import * as THREE from 'three';

import {
    VghLantern__Env3d__PickIndex__RaycastRoots,
    VghLantern__Env3d__PickIndex__IsVisible
} from './VghLantern__Env3d__PickIndex__.mjs';

import {
    VghLantern__CrossSection__IsPointClipped
} from '../26__System__CrossSectionView/VghLantern__CrossSection__SystemLogic__.mjs';

import {
    VghLantern__Env3d__RoofVentsHost__LoadConfig,
    VghLantern__Env3d__RoofVentsHost__IsConfigLoaded,
    VghLantern__Env3d__RoofVentsHost__Require
} from './VghLantern__Env3d__RoofVents__HostAdapter__.mjs';

import {
    VghLantern__Env3d__RoofVents__Count,
    VghLantern__Env3d__RoofVents__ChangedEventName,
    VghLantern__Env3d__RoofVents__GetInteractTarget,
    VghLantern__Env3d__RoofVents__ToggleVentAt
} from './VghLantern__Env3d__MeshBuilder__RoofVents__.mjs';

// =============================================================================
// REGION | Roof Vent Interaction Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants and Shared Scratch State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Identifiers, CSS Classes and Namespaces
    // ------------------------------------------------------------
    const SURFACE_STATE_KEY    =  'VghLantern__RoofVentInteract__State';
    const SVG_NS               =  'http://www.w3.org/2000/svg';

    const DOM_TIP_ID           =  'VghLantern__Env3d__VentTip';
    const CSS_TIP              =  'VghLantern__Env3d__VentTip';
    const CSS_TIP_VISIBLE      =  'VghLantern__Env3d__VentTip--visible';
    const CSS_TIP_BADGE        =  'VghLantern__Env3d__VentTip__Badge';
    const CSS_TIP_ICON         =  'VghLantern__Env3d__VentTip__Icon';
    const CSS_TIP_BODY         =  'VghLantern__Env3d__VentTip__Body';
    const CSS_TIP_TITLE        =  'VghLantern__Env3d__VentTip__Title';
    const CSS_TIP_HINT         =  'VghLantern__Env3d__VentTip__Hint';

    const CSS_OUTLINE          =  'VghLantern__Env3d__VentOutline';
    const CSS_OUTLINE_VISIBLE  =  'VghLantern__Env3d__VentOutline--visible';
    const CSS_OUTLINE_PULSE    =  'VghLantern__Env3d__VentOutline--pulse';

    const CSS_CANVAS_HOVER     =  'VghLantern__Env3d__Canvas--ventHover';
    const CSS_HOST_HOVER       =  'VghLantern__Env3d__Host--ventHover';

    const USERDATA_ELEMENT_TYPE   =  'VghLantern__ElementType';
    const USERDATA_EDGE_LINE      =  'VghLantern__RoofVentEdgeLine';
    const ELEMENT_TYPE_GLAZING    =  'Glazing';

    const TIP_FALLBACK_WIDTH_PX   =  220;
    const TIP_FALLBACK_HEIGHT_PX  =  48;
    const MIN_NEAR_PLANE_M        =  0.01;
    // ------------------------------------------------------------


    // MODULE VARIABLES | Shared Tip Element and Pre-Allocated Projection Maths
    // ------------------------------------------------------------
    let VghLantern__RoofVentInteract__TipEl        =  null;
    let VghLantern__RoofVentInteract__TipTitleEl   =  null;
    let VghLantern__RoofVentInteract__TipHintEl    =  null;
    let VghLantern__RoofVentInteract__TipOwner     =  null;

    const VghLantern__RoofVentInteract__BoxesCache   =  new WeakMap();      // <-- SashRoot -> [{ Mesh, Corners }]
    const VghLantern__RoofVentInteract__EdgeCut      =  new THREE.Vector3();
    const VghLantern__RoofVentInteract__ProjScratch  =  new THREE.Vector3();
    const VghLantern__RoofVentInteract__ScreenPts    =  [];
    const VghLantern__RoofVentInteract__Corners      =  [
        new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(),
        new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()
    ];
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | DOM Elements (Tip Card and SVG Outline Layer)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Crisp Navy Roof-Vent Icon Inside the Badge
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__BuildIconSvg() {
        const svg  =  document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', CSS_TIP_ICON);
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', '#172b3a');
        svg.setAttribute('stroke-width', '1.75');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');

        // Pitched lantern rafter slope, kerb upstand seat, tilted top-hung sash
        // leaf, and actuator strut, accented by the top hinge pivot dot.
        const paths  =  [
            'M2.5 18.5 L21.5 10.5',
            'M6.2 16.9 L6.2 14.8 L17.8 9.9 L17.8 12.0',
            'M17.8 9.9 L4.8 8.4 L4.4 10.6',
            'M9.8 15.4 L8.6 8.9'
        ];
        for (let i = 0; i < paths.length; i++) {
            const p  =  document.createElementNS(SVG_NS, 'path');
            p.setAttribute('d', paths[i]);
            svg.appendChild(p);
        }

        const hingeDot  =  document.createElementNS(SVG_NS, 'circle');
        hingeDot.setAttribute('cx', '17.8');
        hingeDot.setAttribute('cy', '9.9');
        hingeDot.setAttribute('r', '1.35');
        hingeDot.setAttribute('fill', '#172b3a');
        hingeDot.setAttribute('stroke', 'none');
        svg.appendChild(hingeDot);

        return svg;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ensure the Shared Floating Tip Card Exists on document.body
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__EnsureTip() {
        if (VghLantern__RoofVentInteract__TipEl) return VghLantern__RoofVentInteract__TipEl;

        const existing  =  document.getElementById(DOM_TIP_ID);
        if (existing) {
            VghLantern__RoofVentInteract__TipEl       =  existing;
            VghLantern__RoofVentInteract__TipTitleEl  =  existing.querySelector('.' + CSS_TIP_TITLE);
            VghLantern__RoofVentInteract__TipHintEl   =  existing.querySelector('.' + CSS_TIP_HINT);
            return existing;
        }

        const tip  =  document.createElement('div');
        tip.id         =  DOM_TIP_ID;
        tip.className  =  CSS_TIP;
        tip.setAttribute('role', 'tooltip');
        tip.setAttribute('aria-hidden', 'true');

        const badge  =  document.createElement('div');
        badge.className  =  CSS_TIP_BADGE;
        badge.appendChild(VghLantern__Env3d__RoofVentInteract__BuildIconSvg());

        const body   =  document.createElement('div');
        body.className   =  CSS_TIP_BODY;
        const title  =  document.createElement('div');
        title.className  =  CSS_TIP_TITLE;
        const hint   =  document.createElement('div');
        hint.className   =  CSS_TIP_HINT;
        body.appendChild(title);
        body.appendChild(hint);

        tip.appendChild(badge);
        tip.appendChild(body);
        document.body.appendChild(tip);

        VghLantern__RoofVentInteract__TipEl       =  tip;
        VghLantern__RoofVentInteract__TipTitleEl  =  title;
        VghLantern__RoofVentInteract__TipHintEl   =  hint;
        return tip;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Ensure This Surface's SVG Outline Layer Sits Straight After Its Canvas
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__EnsureOutline(state) {
        if (state.OutlineSvg) return state.OutlineSvg;

        const svg   =  document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', CSS_OUTLINE);
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');

        const path  =  document.createElementNS(SVG_NS, 'path');
        svg.appendChild(path);

        if (state.Canvas && state.Canvas.parentNode) {
            state.Canvas.insertAdjacentElement('afterend', svg);
        } else if (document.body) {
            document.body.appendChild(svg);
        }

        state.OutlineSvg   =  svg;
        state.OutlinePath  =  path;
        return svg;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Tip Placement and Convex-Hull Sash Projection
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Position the Tip Card Beside the Pointer Within Window Bounds
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__PlaceTip(x, y, pointerType) {
        const tip  =  VghLantern__RoofVentInteract__TipEl;
        if (!tip || !VghLantern__Env3d__RoofVentsHost__IsConfigLoaded()) return;

        const width      =  tip.offsetWidth  || TIP_FALLBACK_WIDTH_PX;
        const height     =  tip.offsetHeight || TIP_FALLBACK_HEIGHT_PX;
        const viewW      =  window.innerWidth;
        const viewH      =  window.innerHeight;
        const edge       =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'TipEdgePaddingPx', 'number');
        const offX       =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'TipOffsetX', 'number');
        const offY       =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'TipOffsetY', 'number');
        const flipGap    =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'TipFlipTopGapPx', 'number');
        const touchLift  =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'TipTouchLiftPx', 'number');

        let left  =  0;
        let top   =  0;

        if (pointerType === 'touch') {
            left  =  x - width / 2;
            top   =  y - height - touchLift;
            if (top < edge) top  =  y + touchLift;
        } else {
            left  =  x + offX;
            top   =  y + offY;
            if (left + width  > viewW - edge) left  =  x - offX - width;
            if (top  + height > viewH - edge) top   =  y - flipGap - height;
        }

        left  =  Math.min(Math.max(left, edge), Math.max(edge, viewW - width  - edge));
        top   =  Math.min(Math.max(top,  edge), Math.max(edge, viewH - height - edge));
        tip.style.transform  =  'translate3d(' + Math.round(left) + 'px, ' + Math.round(top) + 'px, 0)';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cache the Local 8-Corner Mesh Bounding Boxes Under SashRoot
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__BoxesOf(sashRoot) {
        if (!sashRoot) return [];
        const known  =  VghLantern__RoofVentInteract__BoxesCache.get(sashRoot);
        if (known) return known;

        const boxes  =  [];
        if (typeof sashRoot.traverse === 'function') {
            sashRoot.traverse(function (child) {
                if (!child.isMesh || child.isLine || child.isLineSegments || child.isLine2 || child.isLineSegments2) return;
                if (child.userData && child.userData[USERDATA_EDGE_LINE]) return;

                const geometry  =  child.geometry;
                if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
                if (!geometry.boundingBox) geometry.computeBoundingBox();

                const box  =  geometry.boundingBox;
                if (!box || box.isEmpty()) return;

                const corners  =  [];
                for (let i = 0; i < 8; i++) {
                    corners.push(new THREE.Vector3(
                        (i & 1) ? box.max.x : box.min.x,
                        (i & 2) ? box.max.y : box.min.y,
                        (i & 4) ? box.max.z : box.min.z
                    ));
                }
                boxes.push({ Mesh : child, Corners : corners });
            });
        }

        VghLantern__RoofVentInteract__BoxesCache.set(sashRoot, boxes);
        return boxes;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Project One Camera-Space Point to Canvas CSS Pixels
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__PushScreenPoint(viewPoint, camera, width, height, out) {
        VghLantern__RoofVentInteract__ProjScratch.copy(viewPoint).applyMatrix4(camera.projectionMatrix);
        out.push([
            (VghLantern__RoofVentInteract__ProjScratch.x + 1) * 0.5 * width,
            (1 - VghLantern__RoofVentInteract__ProjScratch.y) * 0.5 * height
        ]);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Project All Visible Sash Mesh Boxes With Near-Plane Clipping
    // ------------------------------------------------------------
    // Matches ValeVision3D Na__DoorHints__ProjectPanel: each mesh's 8 local box
    // corners are transformed into camera space and clipped against -camera.near *
    // NearPlaneMarginFactor along its 12 edges so a close-up sash straddling the
    // near plane still projects a clean screen polygon.
    function VghLantern__Env3d__RoofVentInteract__ProjectSash(sashRoot, camera, width, height, out) {
        out.length  =  0;
        const boxes  =  VghLantern__Env3d__RoofVentInteract__BoxesOf(sashRoot);
        if (boxes.length === 0) return false;

        const nearFactor  =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'NearPlaneMarginFactor', 'number');
        const near        =  (isFinite(camera.near) && camera.near > 0) ? camera.near : MIN_NEAR_PLANE_M;
        const planeZ      =  -near * nearFactor;
        const corners     =  VghLantern__RoofVentInteract__Corners;

        for (let b = 0; b < boxes.length; b++) {
            const mesh  =  boxes[b].Mesh;
            if (!VghLantern__Env3d__PickIndex__IsVisible(mesh)) continue;

            mesh.updateWorldMatrix(true, false);
            const local  =  boxes[b].Corners;
            for (let c = 0; c < 8; c++) {
                corners[c].copy(local[c]).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
            }

            for (let c = 0; c < 8; c++) {
                if (corners[c].z <= planeZ) {
                    VghLantern__Env3d__RoofVentInteract__PushScreenPoint(corners[c], camera, width, height, out);
                }
            }

            // Twelve box edges: pairs of corners differing by one bit (1, 2, 4).
            for (let c = 0; c < 8; c++) {
                for (let bit = 1; bit <= 4; bit <<= 1) {
                    if (c & bit) continue;
                    const a       =  corners[c];
                    const e       =  corners[c | bit];
                    const aFront  =  a.z <= planeZ;
                    const eFront  =  e.z <= planeZ;
                    if (aFront === eFront) continue;

                    const t  =  (planeZ - a.z) / (e.z - a.z);
                    VghLantern__RoofVentInteract__EdgeCut.copy(a).lerp(e, t);
                    VghLantern__Env3d__RoofVentInteract__PushScreenPoint(
                        VghLantern__RoofVentInteract__EdgeCut, camera, width, height, out
                    );
                }
            }
        }
        return out.length >= 3;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | 2D Cross Product for Monotone Chain Convex Hull
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__Cross2d(o, a, b) {
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | 2D Monotone Chain Convex Hull of Projected Screen Points
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__Hull(points) {
        if (points.length < 3) return points.slice();

        const sorted  =  points.slice().sort(function (a, b) {
            return (a[0] - b[0]) || (a[1] - b[1]);
        });

        const lower  =  [];
        for (let i = 0; i < sorted.length; i++) {
            while (lower.length >= 2 &&
                   VghLantern__Env3d__RoofVentInteract__Cross2d(lower[lower.length - 2], lower[lower.length - 1], sorted[i]) <= 0) {
                lower.pop();
            }
            lower.push(sorted[i]);
        }

        const upper  =  [];
        for (let i = sorted.length - 1; i >= 0; i--) {
            while (upper.length >= 2 &&
                   VghLantern__Env3d__RoofVentInteract__Cross2d(upper[upper.length - 2], upper[upper.length - 1], sorted[i]) <= 0) {
                upper.pop();
            }
            upper.push(sorted[i]);
        }

        lower.pop();
        upper.pop();
        return lower.concat(upper);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Draw the Blue Convex-Hull Outline Around the Hovered Sash Leaf
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__DrawOutline(surface) {
        const state  =  surface ? surface[SURFACE_STATE_KEY] : null;
        if (!state || !state.Shown || !state.OutlineSvg || !state.OutlinePath || !surface.Camera || !state.Canvas) return;

        const svg   =  state.OutlineSvg;
        const path  =  state.OutlinePath;
        const rect  =  state.Canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            svg.classList.remove(CSS_OUTLINE_VISIBLE);
            return;
        }

        svg.style.left    =  rect.left + 'px';
        svg.style.top     =  rect.top + 'px';
        svg.style.width   =  rect.width + 'px';
        svg.style.height  =  rect.height + 'px';
        svg.setAttribute('viewBox', '0 0 ' + rect.width + ' ' + rect.height);

        surface.Camera.updateMatrixWorld();

        const sashRoot  =  state.Shown.Target ? state.Shown.Target.SashRoot : null;
        if (!sashRoot || !VghLantern__Env3d__RoofVentInteract__ProjectSash(
            sashRoot, surface.Camera, rect.width, rect.height, VghLantern__RoofVentInteract__ScreenPts
        )) {
            path.setAttribute('d', '');
            svg.classList.remove(CSS_OUTLINE_VISIBLE);
            return;
        }

        const hull  =  VghLantern__Env3d__RoofVentInteract__Hull(VghLantern__RoofVentInteract__ScreenPts);
        if (hull.length < 3) {
            path.setAttribute('d', '');
            svg.classList.remove(CSS_OUTLINE_VISIBLE);
            return;
        }

        let d  =  'M' + hull[0][0].toFixed(1) + ' ' + hull[0][1].toFixed(1);
        for (let i = 1; i < hull.length; i++) {
            d  +=  ' L' + hull[i][0].toFixed(1) + ' ' + hull[i][1].toFixed(1);
        }
        path.setAttribute('d', d + ' Z');
        svg.classList.add(CSS_OUTLINE_VISIBLE);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Pulse the Blue SVG Outline Once When a Click Toggles the Vent
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__Pulse(state) {
        const svg  =  state ? state.OutlineSvg : null;
        if (!svg) return;
        svg.classList.remove(CSS_OUTLINE_PULSE);
        void svg.getBoundingClientRect();                                   // <-- Force reflow so consecutive clicks re-trigger the keyframe
        svg.classList.add(CSS_OUTLINE_PULSE);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Showing, Refreshing and Hiding Visuals
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Hint Text for the Current Open / Shut Heading
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__HintFor(isOpen) {
        return VghLantern__Env3d__RoofVentsHost__Require(
            'EditorInteract',
            isOpen ? 'HintClickToClose' : 'HintClickToOpen',
            'string'
        );
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Update the Tip Card Words and Reposition
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__RefreshTipText(state) {
        if (!state || !state.Shown) return;
        if (VghLantern__RoofVentInteract__TipOwner !== state) return;
        if (!VghLantern__RoofVentInteract__TipTitleEl || !VghLantern__RoofVentInteract__TipHintEl) return;

        const target  =  state.Shown.Target;
        VghLantern__RoofVentInteract__TipTitleEl.textContent  =  target.Title;
        VghLantern__RoofVentInteract__TipHintEl.textContent   =  VghLantern__Env3d__RoofVentInteract__HintFor(target.IsOpen);
        VghLantern__Env3d__RoofVentInteract__PlaceTip(state.Shown.X, state.Shown.Y, state.Shown.PointerType);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Show or Update the Tip Card, Outline and Pointer Cursor
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__Show(surface, target, x, y, pointerType, options) {
        const state  =  surface ? surface[SURFACE_STATE_KEY] : null;
        if (!state || !target || !VghLantern__Env3d__RoofVentsHost__IsConfigLoaded()) return;

        const tip  =  VghLantern__Env3d__RoofVentInteract__EnsureTip();
        VghLantern__Env3d__RoofVentInteract__EnsureOutline(state);

        if (state.HoldTimer) {
            clearTimeout(state.HoldTimer);
            state.HoldTimer  =  0;
        }

        const pType  =  pointerType === 'touch' ? 'touch' : 'mouse';
        state.Shown  =  {
            VentId      : target.VentId,
            Target      : target,
            HitObject   : target.HitObject || (target.Entry ? target.Entry.Holder : null),
            PointerType : pType,
            X           : x,
            Y           : y
        };

        VghLantern__RoofVentInteract__TipOwner  =  state;
        tip.setAttribute('data-pointer', pType);
        VghLantern__Env3d__RoofVentInteract__RefreshTipText(state);
        tip.classList.add(CSS_TIP_VISIBLE);
        tip.setAttribute('aria-hidden', 'false');

        VghLantern__Env3d__RoofVentInteract__DrawOutline(surface);
        if (options && options.Pulse === true) {
            VghLantern__Env3d__RoofVentInteract__Pulse(state);
        }

        const useHand  =  pType !== 'touch';
        if (state.Canvas)        state.Canvas.classList.toggle(CSS_CANVAS_HOVER, useHand);
        if (surface.HostElement) surface.HostElement.classList.toggle(CSS_HOST_HOVER, useHand);

        const holdMs  =  (options && typeof options.HoldMs === 'number' && isFinite(options.HoldMs)) ? options.HoldMs : 0;
        if (holdMs > 0) {
            state.HoldTimer  =  setTimeout(function () {
                state.HoldTimer  =  0;
                VghLantern__Env3d__RoofVentInteract__Hide(surface);
            }, holdMs);
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Hide the Tip Card, Outline and Pointer Cursor on a Surface
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__Hide(surface) {
        const state  =  surface ? surface[SURFACE_STATE_KEY] : null;
        if (!state) return;

        if (state.HoldTimer) {
            clearTimeout(state.HoldTimer);
            state.HoldTimer  =  0;
        }

        state.Shown  =  null;

        if (VghLantern__RoofVentInteract__TipOwner === state && VghLantern__RoofVentInteract__TipEl) {
            VghLantern__RoofVentInteract__TipEl.classList.remove(CSS_TIP_VISIBLE);
            VghLantern__RoofVentInteract__TipEl.setAttribute('aria-hidden', 'true');
            VghLantern__RoofVentInteract__TipOwner  =  null;
        }

        if (state.OutlineSvg) {
            state.OutlineSvg.classList.remove(CSS_OUTLINE_VISIBLE);
            state.OutlineSvg.classList.remove(CSS_OUTLINE_PULSE);
        }
        if (state.OutlinePath) {
            state.OutlinePath.setAttribute('d', '');
        }
        if (state.Canvas)        state.Canvas.classList.remove(CSS_CANVAS_HOVER);
        if (surface.HostElement) surface.HostElement.classList.remove(CSS_HOST_HOVER);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Raycasting, Occlusion and Frame-Throttled Hover
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Raycast Front-to-Back for an Unoccluded Placed Roof Vent
    // ------------------------------------------------------------
    // Fast-exits in O(1) when the lantern has no placed roof vents. Walks hits
    // front-to-back: skips invisible or section-clipped geometry, returns the
    // vent target as soon as any vent mesh is struck, sees straight through
    // translucent lantern glazing, and stops if opaque solid roof framing sits in
    // front of the vent.
    function VghLantern__Env3d__RoofVentInteract__PickVentAt(surface, clientX, clientY) {
        const state  =  surface ? surface[SURFACE_STATE_KEY] : null;
        if (!state || surface.IsDestroyed || !surface.Camera || !state.Canvas) return null;
        if (!VghLantern__Env3d__RoofVentsHost__IsConfigLoaded()) return null;
        if (VghLantern__Env3d__RoofVents__Count(surface) <= 0) return null;

        const rect  =  state.Canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;

        state.PointerNdc.x  =   ((clientX - rect.left) / rect.width)  * 2 - 1;
        state.PointerNdc.y  =  -((clientY - rect.top)  / rect.height) * 2 + 1;

        state.Raycaster.setFromCamera(state.PointerNdc, surface.Camera);
        const hits  =  state.Raycaster.intersectObjects(VghLantern__Env3d__PickIndex__RaycastRoots(surface), true);

        for (let i = 0; i < hits.length; i++) {
            const hitObj  =  hits[i].object;
            if (!hitObj || !VghLantern__Env3d__PickIndex__IsVisible(hitObj)) continue;
            if (hitObj.isLine || hitObj.isLineSegments || hitObj.isLine2 || hitObj.isLineSegments2) continue;
            if (VghLantern__CrossSection__IsPointClipped(surface, hits[i].point)) continue;

            const target  =  VghLantern__Env3d__RoofVents__GetInteractTarget(surface, hitObj);
            if (target) {
                target.HitObject  =  hitObj;
                return target;
            }

            // Opaque non-glazing solid framing in front of the vent occludes it.
            const elementType  =  hitObj.userData ? hitObj.userData[USERDATA_ELEMENT_TYPE] : '';
            if (elementType !== ELEMENT_TYPE_GLAZING) return null;
        }
        return null;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Run One Coalesced Hover Pass for This Animation Frame
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__RunHover(surface) {
        const state  =  surface ? surface[SURFACE_STATE_KEY] : null;
        if (!state || state.Disposed || surface.IsDestroyed) return;

        state.FrameHandle  =  0;
        if (state.IsPointerDown || !state.IsPointerInside) return;

        const target  =  VghLantern__Env3d__RoofVentInteract__PickVentAt(
            surface, state.PointerClientX, state.PointerClientY
        );
        if (!target) {
            VghLantern__Env3d__RoofVentInteract__Hide(surface);
            return;
        }

        if (state.Shown && state.Shown.VentId === target.VentId) {
            state.Shown.Target     =  target;
            state.Shown.HitObject  =  target.HitObject;
            state.Shown.X          =  state.PointerClientX;
            state.Shown.Y          =  state.PointerClientY;
            VghLantern__Env3d__RoofVentInteract__RefreshTipText(state);
            VghLantern__Env3d__RoofVentInteract__DrawOutline(surface);
            return;
        }

        VghLantern__Env3d__RoofVentInteract__Show(
            surface, target, state.PointerClientX, state.PointerClientY, state.PointerType, null
        );
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Queue at Most One Hover Pick Per Animation Frame
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__ScheduleHover(surface) {
        const state  =  surface ? surface[SURFACE_STATE_KEY] : null;
        if (!state || state.Disposed || state.FrameHandle) return;

        state.FrameHandle  =  requestAnimationFrame(function () {
            VghLantern__Env3d__RoofVentInteract__RunHover(surface);
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pointer, Wheel, Window and Post-Draw Hooks
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Register a DOM Listener and Record It for Clean Detach
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__Listen(state, target, type, handler) {
        target.addEventListener(type, handler);
        state.Listeners.push({ Target : target, Type : type, Handler : handler });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Bind Canvas Pointer Events, Vents-Changed Sync and OnAfterDraw
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVentInteract__Bind(surface) {
        const state  =  surface ? surface[SURFACE_STATE_KEY] : null;
        if (!state || state.Bound || state.Disposed || surface.IsDestroyed) return;
        if (!VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'Enabled', 'boolean')) return;

        state.Bound  =  true;
        const canvas  =  state.Canvas;

        // Chain onto surface.OnAfterDraw so the blue SVG outline follows the sash
        // leaf on every rendered frame (orbit damping, zoom, or sash animation).
        state.PrevAfterDraw  =  surface.OnAfterDraw || null;
        state.AfterDrawHook  =  function (drawnSurface) {
            if (typeof state.PrevAfterDraw === 'function') state.PrevAfterDraw(drawnSurface);
            if (!state.Shown) return;

            if (state.Shown.HitObject) {
                const liveTarget  =  VghLantern__Env3d__RoofVents__GetInteractTarget(drawnSurface, state.Shown.HitObject);
                if (!liveTarget) {
                    VghLantern__Env3d__RoofVentInteract__Hide(drawnSurface);
                    return;
                }
                const openChanged   =  liveTarget.IsOpen !== state.Shown.Target.IsOpen;
                const titleChanged  =  liveTarget.Title !== state.Shown.Target.Title;
                state.Shown.Target  =  liveTarget;
                if (openChanged || titleChanged) VghLantern__Env3d__RoofVentInteract__RefreshTipText(state);
            }
            VghLantern__Env3d__RoofVentInteract__DrawOutline(drawnSurface);
        };
        surface.OnAfterDraw  =  state.AfterDrawHook;

        VghLantern__Env3d__RoofVentInteract__Listen(state, canvas, 'pointermove', function (ev) {
            state.IsPointerInside  =  true;
            state.PointerClientX   =  ev.clientX;
            state.PointerClientY   =  ev.clientY;
            state.PointerType      =  ev.pointerType || 'mouse';

            if (state.IsPointerDown) {
                const clickSlop  =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'ClickMoveTolerancePx', 'number');
                const distPx     =  Math.hypot(ev.clientX - state.DownClientX, ev.clientY - state.DownClientY);
                if (distPx > clickSlop && !state.IsDragging) {
                    state.IsDragging  =  true;
                    VghLantern__Env3d__RoofVentInteract__Hide(surface);
                }
                return;
            }

            if (state.Shown && state.Shown.PointerType !== 'touch') {
                state.Shown.X  =  ev.clientX;
                state.Shown.Y  =  ev.clientY;
                VghLantern__Env3d__RoofVentInteract__PlaceTip(ev.clientX, ev.clientY, state.Shown.PointerType);
            }
            VghLantern__Env3d__RoofVentInteract__ScheduleHover(surface);
        });

        VghLantern__Env3d__RoofVentInteract__Listen(state, canvas, 'pointerdown', function (ev) {
            state.IsPointerInside  =  true;
            state.IsPointerDown    =  true;
            state.IsDragging       =  false;
            state.DownClientX      =  ev.clientX;
            state.DownClientY      =  ev.clientY;
            state.PointerClientX   =  ev.clientX;
            state.PointerClientY   =  ev.clientY;
            state.PointerType      =  ev.pointerType || 'mouse';
        });

        VghLantern__Env3d__RoofVentInteract__Listen(state, canvas, 'pointerup', function (ev) {
            const clickSlop    =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'ClickMoveTolerancePx', 'number');
            const distPx       =  Math.hypot(ev.clientX - state.DownClientX, ev.clientY - state.DownClientY);
            const wasDragging  =  state.IsDragging || distPx > clickSlop;
            const pType        =  ev.pointerType || state.PointerType || 'mouse';

            state.IsPointerDown   =  false;
            state.IsDragging      =  false;
            state.PointerClientX  =  ev.clientX;
            state.PointerClientY  =  ev.clientY;
            state.PointerType     =  pType;

            if (wasDragging) {
                if (pType !== 'touch') VghLantern__Env3d__RoofVentInteract__ScheduleHover(surface);
                return;
            }
            if (ev.button !== 0) return;

            const target  =  VghLantern__Env3d__RoofVentInteract__PickVentAt(surface, ev.clientX, ev.clientY);
            if (!target) {
                VghLantern__Env3d__RoofVentInteract__Hide(surface);
                return;
            }

            const toggled  =  VghLantern__Env3d__RoofVents__ToggleVentAt(surface, target.HitObject);
            const fresh    =  VghLantern__Env3d__RoofVents__GetInteractTarget(surface, target.HitObject) || target;
            fresh.HitObject  =  target.HitObject;
            if (toggled) fresh.IsOpen  =  toggled.IsOpen;

            const touchHoldMs  =  pType === 'touch'
                ? VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'TouchHoldMs', 'number')
                : 0;

            VghLantern__Env3d__RoofVentInteract__Show(
                surface, fresh, ev.clientX, ev.clientY, pType,
                { Pulse : true, HoldMs : touchHoldMs }
            );
        });

        VghLantern__Env3d__RoofVentInteract__Listen(state, canvas, 'pointerleave', function () {
            state.IsPointerInside  =  false;
            state.IsPointerDown    =  false;
            state.IsDragging       =  false;
            if (state.FrameHandle) {
                cancelAnimationFrame(state.FrameHandle);
                state.FrameHandle  =  0;
            }
            VghLantern__Env3d__RoofVentInteract__Hide(surface);
        });

        VghLantern__Env3d__RoofVentInteract__Listen(state, canvas, 'pointercancel', function () {
            state.IsPointerInside  =  false;
            state.IsPointerDown    =  false;
            state.IsDragging       =  false;
            if (state.FrameHandle) {
                cancelAnimationFrame(state.FrameHandle);
                state.FrameHandle  =  0;
            }
            VghLantern__Env3d__RoofVentInteract__Hide(surface);
        });

        VghLantern__Env3d__RoofVentInteract__Listen(state, canvas, 'wheel', function () {
            if (state.IsPointerInside && !state.IsPointerDown) {
                VghLantern__Env3d__RoofVentInteract__ScheduleHover(surface);
            }
        });

        if (typeof window !== 'undefined') {
            VghLantern__Env3d__RoofVentInteract__Listen(
                state,
                window,
                VghLantern__Env3d__RoofVents__ChangedEventName(),
                function (ev) {
                    if (!ev || !ev.detail || ev.detail.Surface !== surface) return;
                    if (!state.Shown) return;
                    if (!ev.detail.VentCount || !state.Shown.HitObject) {
                        VghLantern__Env3d__RoofVentInteract__Hide(surface);
                        return;
                    }
                    const refreshed  =  VghLantern__Env3d__RoofVents__GetInteractTarget(surface, state.Shown.HitObject);
                    if (!refreshed) {
                        VghLantern__Env3d__RoofVentInteract__Hide(surface);
                        return;
                    }
                    state.Shown.Target  =  refreshed;
                    VghLantern__Env3d__RoofVentInteract__RefreshTipText(state);
                    VghLantern__Env3d__RoofVentInteract__DrawOutline(surface);
                }
            );
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Lifecycle (Attach, Clear, Detach)
// -----------------------------------------------------------------------------

    // FUNCTION | Attach ValeVision3D-Style Roof Vent Interaction to a 3D Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVentInteract__Attach(surface) {
        if (!surface || surface.IsDestroyed || !surface.Renderer) return false;
        if (surface[SURFACE_STATE_KEY]) return true;                        // <-- Idempotent per surface

        const state  =  {
            Canvas          : surface.Renderer.domElement,
            Raycaster       : new THREE.Raycaster(),
            PointerNdc      : new THREE.Vector2(),
            Listeners       : [],
            OutlineSvg      : null,
            OutlinePath     : null,
            PrevAfterDraw   : null,
            AfterDrawHook   : null,
            FrameHandle     : 0,
            HoldTimer       : 0,
            Bound           : false,
            Disposed        : false,
            IsPointerInside : false,
            IsPointerDown   : false,
            IsDragging      : false,
            PointerType     : 'mouse',
            PointerClientX  : 0,
            PointerClientY  : 0,
            DownClientX     : 0,
            DownClientY     : 0,
            Shown           : null
        };
        surface[SURFACE_STATE_KEY]  =  state;

        if (VghLantern__Env3d__RoofVentsHost__IsConfigLoaded()) {
            VghLantern__Env3d__RoofVentInteract__Bind(surface);
        } else {
            VghLantern__Env3d__RoofVentsHost__LoadConfig().then(function (root) {
                if (!root || state.Disposed || surface.IsDestroyed) return;
                VghLantern__Env3d__RoofVentInteract__Bind(surface);
            });
        }
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Clear Active Hover Tip, Outline and Pending Pick Without Detaching
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVentInteract__Clear(surface) {
        const state  =  surface ? surface[SURFACE_STATE_KEY] : null;
        if (!state) return;

        if (state.FrameHandle) {
            cancelAnimationFrame(state.FrameHandle);
            state.FrameHandle  =  0;
        }
        state.IsPointerDown  =  false;
        state.IsDragging     =  false;
        VghLantern__Env3d__RoofVentInteract__Hide(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Detach Roof Vent Interaction Listeners and Remove DOM Overlay
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVentInteract__Detach(surface) {
        const state  =  surface ? surface[SURFACE_STATE_KEY] : null;
        if (!state) return;

        state.Disposed  =  true;
        VghLantern__Env3d__RoofVentInteract__Clear(surface);

        for (let i = 0; i < state.Listeners.length; i++) {
            const item  =  state.Listeners[i];
            item.Target.removeEventListener(item.Type, item.Handler);
        }
        state.Listeners.length  =  0;

        if (state.AfterDrawHook && surface.OnAfterDraw === state.AfterDrawHook) {
            surface.OnAfterDraw  =  state.PrevAfterDraw || null;
        }
        state.AfterDrawHook  =  null;
        state.PrevAfterDraw  =  null;

        if (state.OutlineSvg && state.OutlineSvg.parentNode) {
            state.OutlineSvg.parentNode.removeChild(state.OutlineSvg);
        }
        state.OutlineSvg   =  null;
        state.OutlinePath  =  null;

        delete surface[SURFACE_STATE_KEY];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
