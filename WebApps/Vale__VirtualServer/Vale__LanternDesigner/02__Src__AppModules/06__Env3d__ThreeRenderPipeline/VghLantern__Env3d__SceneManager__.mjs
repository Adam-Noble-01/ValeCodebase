/* =============================================================================
   VGHLANTERN - 3D ENVIRONMENT | SCENE MANAGER
   =============================================================================

   FILE       : VghLantern__Env3d__SceneManager__.mjs
   NAMESPACE  : VghLantern
   MODULE     : Env3d - SceneManager
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Own the renderer, scene graph and draw loop for one 3D surface
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - Factory module. Each call to Create returns an independent 3D surface, so the
     Lantern Editor 3D panel and the dedicated 3D View mode can both be alive
     without sharing a renderer or fighting over the canvas.
   - Owns the fixed group stack, and publishes its vocabulary, so every builder
     writes into a known, clearable group rather than adding loose objects to the
     scene root - and so no consumer has to spell a group name as a literal.
   - Draws on demand only. Nothing renders until something calls Invalidate,
     which keeps an idle 3D panel at zero GPU cost.
   - After each draw an optional OnAfterDraw hook runs, so a DOM overlay over
     the canvas (the 3D View's measure tool) follows the camera frame for frame
     without ever being drawn into the scene a snapshot captures.

   ---------------------------------------------------------------------------

   GROUP STACK (drawn in scene-graph order, cleared independently):
       Helpers             ground plane, grid, debug aids
       Solid3d__Frame      swept or line-drawn structural members, and the base
                           prisms. SOLID GEOMETRY - what the user sees and what a
                           snapshot captures.
       Solid3d__GlazeBars  the three part glaze bar composite - cap, core and
                           trim, one merged mesh each. Held apart from the frame
                           because these are the meshes the element type filter
                           isolates and the cutting list is measured from.
       Solid3d__Glazing    translucent glass faces
       Solid3d__Components loaded GLB finials, bases, cresting
       Solid3d__RoofVents  the roof vents, built by the Detail Library runtime.
                           KEPT across solves (D19): a vent is rebuilt only when
                           its own inputs change, so it is not in the Rebuilt
                           set and its owner (MeshBuilder__RoofVents) clears it.
       SetOut__Lines       datum and construction linework, the setting-out view
       Overlay__Section    cross section cut face and its profile line, transient
       Overlay__Highlight  hover inspector instance overlay, transient

   ---------------------------------------------------------------------------

   WHY THE GROUP NAMES ARE EXPORTED RATHER THAN WRITTEN AS LITERALS

   Four separate lists used to name these groups as bare strings - the stack here,
   the rebuild clear, the hover picker's raycast roots and the highlight layer's
   ghosting sweep. Adding a group meant editing all four, and forgetting any one
   of them failed silently: a group that is never cleared leaks geometry, one that
   is never raycast is invisible to the cursor, one that is never ghosted stays
   bright while the model recedes around it.

   The names and the meaningful SETS of them are now published from this module,
   so there is one place to add a group and nowhere to forget it. The old name
   'skeleton' is gone deliberately: it held every solid mesh in the model and read
   as though it held setting-out linework, which is the exact confusion the
   SetOut__Lines group now resolves.

   ---------------------------------------------------------------------------

   RESOURCE OWNERSHIP:
   Geometries and materials created by the mesh builders are disposed here when a
   group is cleared. Materials owned by MaterialLibrary and by the setting-out
   LineFactory are shared and are NOT disposed on clear - only on surface Destroy.

   ============================================================================= */

import * as THREE from 'three';

import {
    VghLantern__Env3d__ConfigAccess__MmToWorld,
    VghLantern__Env3d__ConfigAccess__RequireNumber,
    VghLantern__Env3d__ConfigAccess__RequireString,
    VghLantern__Env3d__ConfigAccess__RequireBoolean
} from './VghLantern__Env3d__ConfigAccess__.mjs';

// =============================================================================
// REGION | 3D Scene Manager Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Scene Group Vocabulary
    // ------------------------------------------------------------
    // Two stage names: the geometry CLASS, then the part. Solid3d is mesh geometry
    // the user sees and a snapshot captures. SetOut is setting-out linework, which
    // is neither manufactured nor issued. Overlay is transient interaction state.
    export const VghLantern__Env3d__SceneGroup  =  {
        Helpers             : 'helpers',
        Solid3d__Frame      : 'solid3d__frame',
        Solid3d__GlazeBars  : 'solid3d__glazeBars',
        Solid3d__Glazing    : 'solid3d__glazing',
        Solid3d__Components : 'solid3d__components',
        Solid3d__RoofVents  : 'solid3d__roofVents',
        SetOut__Lines       : 'setOut__lines',
        Overlay__Section    : 'overlay__section',
        Overlay__Highlight  : 'overlay__highlight'
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Meaningful Sets of Groups
    // ------------------------------------------------------------
    // Every consumer that needs "the solid model" or "everything a rebuild
    // replaces" takes it from here rather than writing its own list.
    export const VghLantern__Env3d__SceneGroupOrder  =  [                    // <-- Creation and draw order
        VghLantern__Env3d__SceneGroup.Helpers,
        VghLantern__Env3d__SceneGroup.Solid3d__Frame,
        VghLantern__Env3d__SceneGroup.Solid3d__GlazeBars,
        VghLantern__Env3d__SceneGroup.Solid3d__Glazing,
        VghLantern__Env3d__SceneGroup.Solid3d__Components,
        VghLantern__Env3d__SceneGroup.Solid3d__RoofVents,
        VghLantern__Env3d__SceneGroup.SetOut__Lines,
        VghLantern__Env3d__SceneGroup.Overlay__Section,
        VghLantern__Env3d__SceneGroup.Overlay__Highlight
    ];

    export const VghLantern__Env3d__SceneGroupSet__Solid3d  =  [             // <-- The visible solid model
        VghLantern__Env3d__SceneGroup.Solid3d__Frame,
        VghLantern__Env3d__SceneGroup.Solid3d__GlazeBars,
        VghLantern__Env3d__SceneGroup.Solid3d__Glazing,
        VghLantern__Env3d__SceneGroup.Solid3d__Components,
        VghLantern__Env3d__SceneGroup.Solid3d__RoofVents                      // <-- Kept across solves (D19): never in the Rebuilt set
    ];

    export const VghLantern__Env3d__SceneGroupSet__Rebuilt  =  [             // <-- Cleared and rebuilt on every solve
        VghLantern__Env3d__SceneGroup.Overlay__Highlight,                    // <-- First: its geometry slices the buffers below
        VghLantern__Env3d__SceneGroup.Overlay__Section,                      // <-- Second, for the same reason: a cut face is derived from the meshes below it
        VghLantern__Env3d__SceneGroup.Solid3d__Frame,
        VghLantern__Env3d__SceneGroup.Solid3d__GlazeBars,
        VghLantern__Env3d__SceneGroup.Solid3d__Glazing,
        VghLantern__Env3d__SceneGroup.Solid3d__Components,
        VghLantern__Env3d__SceneGroup.SetOut__Lines
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Canvas Classes and Guards
    // ------------------------------------------------------------
    const CSS_CANVAS       =  'VghLantern__Env3d__Canvas';                   // <-- Styled by Env3d Styles__Main__.css
    const CSS_HOST_ACTIVE  =  'VghLantern__Env3d__Host--active';             // <-- Marks a host that owns a live surface
    const MIN_CANVAS_PX    =  2;                                             // <-- Below this the host is not laid out yet

    const GROUND_GRID_NAME =  'VghLantern__Env3d__GroundGrid';               // <-- The helpers group also holds the light rig, so the grid is addressed by name
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Ground Grid Suppression Reasons
    // ------------------------------------------------------------
    // Two independent systems need the grid gone and neither of them owns it: the
    // cross section hides it while a cut is live, and the camera hides it while the
    // eye is below the ground plane. A single visible flag let whichever spoke last
    // win - clearing a cut while orbiting underneath the lantern put the grid back
    // as a lid across the underside. Each reason is held separately instead.
    export const VghLantern__Env3d__GroundGridSuppressReason  =  {
        Section     : 'section',                                             // <-- A cross section cut is applied to this surface
        BelowGround : 'belowGround'                                          // <-- The camera has dropped under the ground plane
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Resource Disposal Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Dispose a Single Object's Owned Resources
    // ------------------------------------------------------------
    function VghLantern__Env3d__SceneManager__DisposeObject(object3d) {
        if (object3d.geometry && typeof object3d.geometry.dispose === 'function') {
            object3d.geometry.dispose();                                      // <-- Geometry is always builder-owned
        }

        if (!object3d.material) return;

        const materials  =  Array.isArray(object3d.material) ? object3d.material : [object3d.material];
        for (let i = 0; i < materials.length; i++) {
            const material  =  materials[i];
            if (!material) continue;
            if (material.userData && material.userData.VghLantern__Shared === true) continue; // <-- Library-owned, shared
            if (typeof material.dispose === 'function') material.dispose();
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Recursively Empty a Group and Free Its Resources
    // ------------------------------------------------------------
    function VghLantern__Env3d__SceneManager__EmptyGroup(group) {
        if (!group) return;

        for (let i = group.children.length - 1; i >= 0; i--) {
            const child  =  group.children[i];
            child.traverse(VghLantern__Env3d__SceneManager__DisposeObject);
            group.remove(child);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Ground Plane and Grid
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Build the Ground Grid Helper
    // ------------------------------------------------------------
    function VghLantern__Env3d__SceneManager__BuildGroundGrid() {
        if (!VghLantern__Env3d__ConfigAccess__RequireBoolean('GroundPlane', 'Enabled')) return null;
        if (!VghLantern__Env3d__ConfigAccess__RequireBoolean('GroundPlane', 'ShowGrid')) return null;

        const extentMm   =  VghLantern__Env3d__ConfigAccess__RequireNumber('GroundPlane', 'GridExtentMm');
        const spacingMm  =  VghLantern__Env3d__ConfigAccess__RequireNumber('GroundPlane', 'GridSpacingMm');
        const divisions  =  Math.max(2, Math.round(extentMm / spacingMm));
        const sizeWorld  =  VghLantern__Env3d__ConfigAccess__MmToWorld(extentMm);
        const colour     =  new THREE.Color(VghLantern__Env3d__ConfigAccess__RequireString('GroundPlane', 'GridColour'));

        const grid  =  new THREE.GridHelper(sizeWorld, divisions, colour, colour);
        grid.name                =  GROUND_GRID_NAME;
        grid.material.opacity    =  0.5;
        grid.material.transparent =  true;
        grid.material.depthWrite =  false;                                    // <-- Keeps the grid from biting into the model
        return grid;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Surface Factory
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve the Configured Tone Mapping Curve
    // ------------------------------------------------------------
    // Named in config rather than numbered, because THREE's tone mapping
    // constants are integers whose meaning is invisible in a JSON file. An
    // unrecognised name falls back to Neutral and says so, which is safer than
    // silently reverting to NoToneMapping and clipping every highlight.
    function VghLantern__Env3d__SceneManager__ToneMapping() {
        const curves  =  {
            'None'       : THREE.NoToneMapping,
            'Linear'     : THREE.LinearToneMapping,
            'Reinhard'   : THREE.ReinhardToneMapping,
            'Cineon'     : THREE.CineonToneMapping,
            'ACESFilmic' : THREE.ACESFilmicToneMapping,
            'AGX'        : THREE.AgXToneMapping,
            'Neutral'    : THREE.NeutralToneMapping
        };

        const name   =  VghLantern__Env3d__ConfigAccess__RequireString('Renderer', 'ToneMapping');
        const curve  =  curves[name];

        if (curve === undefined) {
            console.warn('[VghLantern Env3d] Unknown ToneMapping "' + name + '" in Na__Env3d__Config.json - using Neutral.');
            return THREE.NeutralToneMapping;
        }
        return curve;
    }
    // ------------------------------------------------------------


    // FUNCTION | Create an Independent 3D Surface Inside a Host Element
    // ------------------------------------------------------------
    // options.ShowGroundPlane set to false builds the surface without the ground
    // grid at all. Drawing sheet viewports use it: the grid is a modelling aid, and
    // on an issued drawing it reads as construction linework that is not part of the
    // lantern. Suppressed at build time rather than hidden at capture time, because
    // the light rig shares the helpers group and hiding that group would render the
    // lantern as an unlit black silhouette.
    export function VghLantern__Env3d__SceneManager__Create(hostElement, options) {
        if (!hostElement) return null;

        const surfaceOptions  =  options || {};

        // RENDERER
        const renderer  =  new THREE.WebGLRenderer({
            antialias             : VghLantern__Env3d__ConfigAccess__RequireBoolean('Renderer', 'Antialias'),
            preserveDrawingBuffer : VghLantern__Env3d__ConfigAccess__RequireBoolean('Renderer', 'PreserveDrawingBuffer'),
            alpha                 : true
        });
        renderer.domElement.className  =  CSS_CANVAS;
        renderer.setClearColor(new THREE.Color(VghLantern__Env3d__ConfigAccess__RequireString('Renderer', 'ClearColorFallback')), 1);
        renderer.toneMapping           =  VghLantern__Env3d__SceneManager__ToneMapping();
        renderer.toneMappingExposure   =  VghLantern__Env3d__ConfigAccess__RequireNumber('Renderer', 'ToneMappingExposure');
        hostElement.appendChild(renderer.domElement);
        hostElement.classList.add(CSS_HOST_ACTIVE);

        // SCENE AND GROUP STACK
        const scene   =  new THREE.Scene();
        const groups  =  {};
        for (let i = 0; i < VghLantern__Env3d__SceneGroupOrder.length; i++) {
            const group  =  new THREE.Group();
            group.name   =  'VghLantern__Env3d__Group__' + VghLantern__Env3d__SceneGroupOrder[i];
            scene.add(group);
            groups[VghLantern__Env3d__SceneGroupOrder[i]]  =  group;
        }

        const surface  =  {
            HostElement  : hostElement,
            Renderer     : renderer,
            Scene        : scene,
            Groups       : groups,
            Camera       : null,                                              // <-- Assigned by CameraRig
            Controls     : null,                                              // <-- Assigned by CameraRig
            NeedsDraw    : true,
            IsDestroyed  : false,
            FrameHandle  : 0,
            ResizeObs    : null,
            OnBeforeDraw : null,                                              // <-- Optional hook, used by CameraRig damping
            OnAfterDraw  : null,                                              // <-- Optional hook after each draw, used by the Measure3d overlay
            GroundGridSuppressedBy : {}                                       // <-- Reason set, see SetGroundGridSuppressed
        };

        if (surfaceOptions.ShowGroundPlane !== false) {
            VghLantern__Env3d__SceneManager__AttachGroundPlane(surface);
        }
        VghLantern__Env3d__SceneManager__AttachResizeObserver(surface);
        VghLantern__Env3d__SceneManager__Resize(surface);
        VghLantern__Env3d__SceneManager__StartLoop(surface);

        return surface;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Attach the Ground Grid to the Helpers Group
    // ------------------------------------------------------------
    function VghLantern__Env3d__SceneManager__AttachGroundPlane(surface) {
        const grid  =  VghLantern__Env3d__SceneManager__BuildGroundGrid();
        if (grid) surface.Groups[VghLantern__Env3d__SceneGroup.Helpers].add(grid);
    }
    // ------------------------------------------------------------


    // FUNCTION | Hold or Release One Reason for Hiding the Ground Grid
    // ------------------------------------------------------------
    // The grid is addressed by name rather than by group because the helpers group
    // also holds the light rig, and hiding that group would render the lantern as
    // an unlit black silhouette.
    //
    // Callers declare their own need rather than set visibility outright, and the
    // grid comes back only once every reason has been released. Two systems use it:
    //   Section     - the cut is applied at the renderer, so it takes the grid with
    //                 it and leaves a grid that stops dead along the section line,
    //                 which reads as a rendering fault rather than as a section.
    //   BelowGround - from underneath, the grid is drawn across the underside of the
    //                 lantern and hides the very thing the view was moved to see.
    //
    // Returns without invalidating when the resolved visibility has not moved, so
    // the per-frame camera caller cannot hold the on-demand draw loop awake.
    export function VghLantern__Env3d__SceneManager__SetGroundGridSuppressed(surface, reasonKey, isSuppressed) {
        if (!surface || surface.IsDestroyed || !surface.Groups) return;

        const helpers  =  surface.Groups[VghLantern__Env3d__SceneGroup.Helpers];
        if (!helpers) return;

        const grid  =  helpers.getObjectByName(GROUND_GRID_NAME);
        if (!grid) return;                                                    // <-- Surface was mounted without a grid at all

        if (!surface.GroundGridSuppressedBy) surface.GroundGridSuppressedBy  =  {};

        if (isSuppressed === true) surface.GroundGridSuppressedBy[reasonKey]  =  true;
        else                       delete surface.GroundGridSuppressedBy[reasonKey];

        const shouldBeVisible  =  Object.keys(surface.GroundGridSuppressedBy).length === 0;
        if (grid.visible === shouldBeVisible) return;                         // <-- Nothing moved: no redraw

        grid.visible  =  shouldBeVisible;
        VghLantern__Env3d__SceneManager__Invalidate(surface);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Sizing and Draw Loop
// -----------------------------------------------------------------------------

    // FUNCTION | Match Renderer and Camera to the Host Element Size
    // ------------------------------------------------------------
    export function VghLantern__Env3d__SceneManager__Resize(surface) {
        if (!surface || surface.IsDestroyed) return;

        const widthPx   =  surface.HostElement.clientWidth;
        const heightPx  =  surface.HostElement.clientHeight;
        if (widthPx < MIN_CANVAS_PX || heightPx < MIN_CANVAS_PX) return;      // <-- Host is hidden or not laid out yet

        const maxRatio  =  VghLantern__Env3d__ConfigAccess__RequireNumber('Renderer', 'MaxPixelRatio');
        const ratio     =  Math.min(window.devicePixelRatio || 1, maxRatio);

        surface.Renderer.setPixelRatio(ratio);
        surface.Renderer.setSize(widthPx, heightPx, false);

        if (surface.Camera && surface.Camera.isPerspectiveCamera) {
            surface.Camera.aspect  =  widthPx / heightPx;
            surface.Camera.updateProjectionMatrix();
        }

        VghLantern__Env3d__SceneManager__Invalidate(surface);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Observe Host Resizes
    // ------------------------------------------------------------
    function VghLantern__Env3d__SceneManager__AttachResizeObserver(surface) {
        if (typeof ResizeObserver !== 'function') return;                     // <-- Older browser: caller may resize manually

        surface.ResizeObs  =  new ResizeObserver(function() {
            VghLantern__Env3d__SceneManager__Resize(surface);
        });
        surface.ResizeObs.observe(surface.HostElement);
    }
    // ------------------------------------------------------------


    // FUNCTION | Request a Redraw on the Next Frame
    // ------------------------------------------------------------
    export function VghLantern__Env3d__SceneManager__Invalidate(surface) {
        if (surface && !surface.IsDestroyed) surface.NeedsDraw  =  true;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Run the On-Demand Draw Loop
    // ------------------------------------------------------------
    function VghLantern__Env3d__SceneManager__StartLoop(surface) {
        const onDemand  =  VghLantern__Env3d__ConfigAccess__RequireBoolean('Renderer', 'OnDemandRendering');

        function VghLantern__Env3d__SceneManager__Frame() {
            if (surface.IsDestroyed) return;
            surface.FrameHandle  =  requestAnimationFrame(VghLantern__Env3d__SceneManager__Frame);

            if (typeof surface.OnBeforeDraw === 'function') {
                surface.OnBeforeDraw(surface);                                 // <-- Controls damping may set NeedsDraw
            }

            if (onDemand && !surface.NeedsDraw) return;                        // <-- Idle: skip the draw entirely
            if (!surface.Camera) return;

            surface.NeedsDraw  =  false;
            surface.Renderer.render(surface.Scene, surface.Camera);

            if (typeof surface.OnAfterDraw === 'function') {
                surface.OnAfterDraw(surface);                                  // <-- An overlay over the canvas follows what was just drawn
            }
        }

        surface.FrameHandle  =  requestAnimationFrame(VghLantern__Env3d__SceneManager__Frame);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Group Access and Teardown
// -----------------------------------------------------------------------------

    // FUNCTION | Get a Named Group From the Fixed Stack
    // ------------------------------------------------------------
    export function VghLantern__Env3d__SceneManager__GetGroup(surface, groupName) {
        if (!surface || !surface.Groups) return null;
        return surface.Groups[groupName] || null;
    }
    // ------------------------------------------------------------




    // FUNCTION | Clear a Named Group and Free Its Owned Resources
    // ------------------------------------------------------------
    export function VghLantern__Env3d__SceneManager__ClearGroup(surface, groupName) {
        const group  =  VghLantern__Env3d__SceneManager__GetGroup(surface, groupName);
        VghLantern__Env3d__SceneManager__EmptyGroup(group);
        VghLantern__Env3d__SceneManager__Invalidate(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Clear Every Model Group, Leaving Helpers Intact
    // ------------------------------------------------------------
    // The highlight group is cleared with the model, not after it. Its contents are
    // slices of the very buffers about to be disposed, so leaving them a frame
    // longer would leave the overlay pointing at freed geometry.
    export function VghLantern__Env3d__SceneManager__ClearModelGroups(surface) {
        for (let i = 0; i < VghLantern__Env3d__SceneGroupSet__Rebuilt.length; i++) {
            VghLantern__Env3d__SceneManager__ClearGroup(surface, VghLantern__Env3d__SceneGroupSet__Rebuilt[i]);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Destroy a Surface and Release the WebGL Context
    // ------------------------------------------------------------
    export function VghLantern__Env3d__SceneManager__Destroy(surface) {
        if (!surface || surface.IsDestroyed) return;
        surface.IsDestroyed  =  true;

        if (surface.FrameHandle) cancelAnimationFrame(surface.FrameHandle);
        if (surface.ResizeObs)   surface.ResizeObs.disconnect();
        if (surface.Controls && typeof surface.Controls.dispose === 'function') surface.Controls.dispose();

        for (let i = 0; i < VghLantern__Env3d__SceneGroupOrder.length; i++) {
            VghLantern__Env3d__SceneManager__EmptyGroup(surface.Groups[VghLantern__Env3d__SceneGroupOrder[i]]);
        }

        surface.Renderer.dispose();
        if (typeof surface.Renderer.forceContextLoss === 'function') {
            surface.Renderer.forceContextLoss();                              // <-- Free the GL context now, not at GC - repeated mode entries would otherwise stack contexts toward the browser's hard cap
        }
        if (surface.Renderer.domElement.parentNode) {
            surface.Renderer.domElement.parentNode.removeChild(surface.Renderer.domElement);
        }
        surface.HostElement.classList.remove(CSS_HOST_ACTIVE);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
