/* =============================================================================
   VGHLANTERN - 3D ENVIRONMENT | RENDER PIPELINE
   =============================================================================

   FILE       : VghLantern__Env3d__RenderPipeline__.mjs
   NAMESPACE  : VghLantern
   MODULE     : Env3d - RenderPipeline
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : The single public entry point into the 3D environment
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - Mirrors Env2d__RenderPipeline: mount, render, dispose, plus view control and
     snapshot export.
   - This is the ONLY Env3d module the rest of the application talks to, and it is
     published to window by Bootstrap__.mjs so classic scripts can reach it.
   - Consumes SolvedSkeleton and GlazeBarSet from the geometry brain. Computes no
     geometry of its own and never touches the SVG environment.

   ---------------------------------------------------------------------------

   SURFACE LIFECYCLE:
       Mount(hostElement)              create renderer, camera, lights
       Render(surface, skeleton, ...)   rebuild the solid model AND the setting out
       ApplyPreset(surface, key)        isometric / front / side / plan
       SetDisplayMode(surface, key)     solid3d / both / setOut
       SetSectionMode(surface, key)     none / lateral / longitudinal
       SetSectionPosition(surface, mm)  slide the cut along its normal (v0.10.12)
       AttachInspector(surface, cb)     hover and pin model inspection
       AttachMeasure(surface, cb)       vertex and face measuring (the 3D View)
       Snapshot(surface, options)       PNG data URL for the drawing sheet
       OpenAllVents / ShutAllVents      the roof vents' Open All button (v0.10.17)
       GetVentOpening, ChooseVent, SetVentAngle, ApplyVentPreset, ToggleVentOpening,
       SettleVentAngle                  the 3D View's opening control (D33, v0.10.24)
       Dispose(surface)                 release the WebGL context

   ---------------------------------------------------------------------------

   TWO CLASSES OF GEOMETRY, BOTH ALWAYS BUILT

   A render builds the SOLID model and the SETTING OUT linework together, and the
   display mode then decides which is visible. Building both every time costs a
   few hundred line segments and makes switching instant; more importantly it
   means the setting out on screen can never be stale relative to the metal
   beside it, which is the whole basis of trusting it as a check.

   Setting out is never captured into a snapshot. See BeginCapture.

   Two surfaces can be alive at once - the Lantern Editor's toggleable 3D panel
   and the dedicated 3D View mode - each with its own camera state.

   THE ROOF VENTS (v0.10.17)

   The vents are Detail Library parts, built by its shared runtime into their
   own group, which a rebuild does not clear (D19): MeshBuilder__RoofVents keeps
   a vent whose inputs are unchanged and only places it again, so an open vent
   stays open through an unrelated edit. They are built LAST, after the rest of
   the model is drawn and shown, because the first build fetches the vent from
   the Detail Library; Render resolves only once they are in, so a capture that
   awaits Render includes them. Every capture shows them shut (R14).

   ============================================================================= */

import {
    VghLantern__Env3d__SceneManager__Create,
    VghLantern__Env3d__SceneManager__Destroy,
    VghLantern__Env3d__SceneManager__Resize,
    VghLantern__Env3d__SceneManager__Invalidate,
    VghLantern__Env3d__SceneManager__GetGroup,
    VghLantern__Env3d__SceneManager__ClearModelGroups,
    VghLantern__Env3d__SceneGroup
} from './VghLantern__Env3d__SceneManager__.mjs';

import {
    VghLantern__Env3d__CameraRig__Attach,
    VghLantern__Env3d__CameraRig__FrameBounds,
    VghLantern__Env3d__CameraRig__ApplyPreset,
    VghLantern__Env3d__CameraRig__ListPresets
} from './VghLantern__Env3d__CameraRig__.mjs';

import { VghLantern__Env3d__LightingRig__Attach } from './VghLantern__Env3d__LightingRig__.mjs';
import { VghLantern__Env3d__EnvironmentMap__Ready } from './VghLantern__Env3d__EnvironmentMap__.mjs';
import { VghLantern__Env3d__MeshBuilder__Skeleton__Build, VghLantern__Env3d__MeshBuilder__Skeleton__ActiveMode } from './VghLantern__Env3d__MeshBuilder__Skeleton__.mjs';
import { VghLantern__Env3d__MeshBuilder__BuildersUpstandBox__Build } from './VghLantern__Env3d__MeshBuilder__BuildersUpstandBox__.mjs';
import { VghLantern__Env3d__MeshBuilder__BaseFrameAssembly__Build } from './VghLantern__Env3d__MeshBuilder__BaseFrameAssembly__.mjs';
import { VghLantern__Env3d__MeshBuilder__InteriorJoineryAssembly__Build } from './VghLantern__Env3d__MeshBuilder__InteriorJoineryAssembly__.mjs';
import { VghLantern__Env3d__MeshBuilder__Glazing__Build } from './VghLantern__Env3d__MeshBuilder__Glazing__.mjs';
import { VghLantern__Env3d__MeshBuilder__GlazeBarComposite__Build } from './VghLantern__Env3d__MeshBuilder__GlazeBarComposite__.mjs';
import { VghLantern__Env3d__MeshBuilder__RidgeAssembly__Build } from './VghLantern__Env3d__MeshBuilder__RidgeAssembly__.mjs';
import { VghLantern__Env3d__MeshBuilder__HipAssembly__Build } from './VghLantern__Env3d__MeshBuilder__HipAssembly__.mjs';
import { VghLantern__Env3d__MeshBuilder__HipApexCowl__Build } from './VghLantern__Env3d__MeshBuilder__HipApexCowl__.mjs';
import { VghLantern__Env3d__MeshBuilder__RidgeBlock__Build, VghLantern__Env3d__MeshBuilder__RidgeBlock__ClearCache } from './VghLantern__Env3d__MeshBuilder__RidgeBlock__.mjs';
import { VghLantern__Env3d__MeshBuilder__RidgeEndCap__Build } from './VghLantern__Env3d__MeshBuilder__RidgeEndCap__.mjs';
import { VghLantern__Env3d__MeshBuilder__GlazeBarEndCap__Build } from './VghLantern__Env3d__MeshBuilder__GlazeBarEndCap__.mjs';
import {
    VghLantern__Env3d__ElementFilter__Apply,
    VghLantern__Env3d__ElementFilter__Current,
    VghLantern__Env3d__ElementFilter__Label,
    VghLantern__Env3d__ElementFilter__List
} from './VghLantern__Env3d__ElementFilter__.mjs';
import { VghLantern__Env3d__ComponentLoader__Glb__Build, VghLantern__Env3d__ComponentLoader__Glb__ClearCache } from './VghLantern__Env3d__ComponentLoader__Glb__.mjs';
import { VghLantern__Env3d__SnapshotExporter__Capture, VghLantern__Env3d__SnapshotExporter__CapturePreset } from './VghLantern__Env3d__SnapshotExporter__.mjs';
import { VghLantern__Env3d__MaterialLibrary__DisposeAll } from './VghLantern__Env3d__MaterialLibrary__.mjs';

import { VghLantern__Env3d__SetOut__Builder__Build } from './VghLantern__Env3d__SetOut__Builder__.mjs';
import { VghLantern__Env3d__SetOut__LineFactory__DisposeMaterials, VghLantern__Env3d__SetOut__LineFactory__SeedResolution } from './VghLantern__Env3d__SetOut__LineFactory__.mjs';

import {
    VghLantern__Env3d__DisplayMode__Apply,
    VghLantern__Env3d__DisplayMode__Current,
    VghLantern__Env3d__DisplayMode__Cycle,
    VghLantern__Env3d__DisplayMode__List,
    VghLantern__Env3d__DisplayMode__Label,
    VghLantern__Env3d__DisplayMode__Solid3d
} from './VghLantern__Env3d__DisplayMode__.mjs';

import {
    VghLantern__Env3d__HoverInspector__Attach,
    VghLantern__Env3d__HoverInspector__Detach,
    VghLantern__Env3d__HoverInspector__Clear,
    VghLantern__Env3d__HoverInspector__IsAttached,
    VghLantern__Env3d__HoverInspector__RevalidateTarget,
    VghLantern__Env3d__HoverInspector__Refresh
} from './VghLantern__Env3d__HoverInspector__.mjs';

import {
    VghLantern__CrossSection__Apply,
    VghLantern__CrossSection__Current,
    VghLantern__CrossSection__Cycle,
    VghLantern__CrossSection__List,
    VghLantern__CrossSection__Label,
    VghLantern__CrossSection__Refresh,
    VghLantern__CrossSection__SetPosition,
    VghLantern__CrossSection__GetPosition,
    VghLantern__CrossSection__Stats,
    VghLantern__CrossSection__None
} from '../26__System__CrossSectionView/VghLantern__CrossSection__SystemLogic__.mjs';

import { VghLantern__CrossSection__CapFactory__DisposeMaterials, VghLantern__CrossSection__CapFactory__SeedResolution } from '../26__System__CrossSectionView/VghLantern__CrossSection__CapFactory__.mjs';

import {
    VghLantern__Measure3d__Attach,
    VghLantern__Measure3d__Detach,
    VghLantern__Measure3d__ListTools,
    VghLantern__Measure3d__SetTool,
    VghLantern__Measure3d__CurrentTool,
    VghLantern__Measure3d__ListPrecisions,
    VghLantern__Measure3d__SetPrecision,
    VghLantern__Measure3d__CurrentPrecision,
    VghLantern__Measure3d__ClearIcon,
    VghLantern__Measure3d__ListMeasurements,
    VghLantern__Measure3d__Select,
    VghLantern__Measure3d__Delete,
    VghLantern__Measure3d__Clear,
    VghLantern__Measure3d__Undo,
    VghLantern__Measure3d__OnModelRebuilt,
    VghLantern__Measure3d__OnModelBuilt,
    VghLantern__Measure3d__OnViewChanged
} from '../28__System__MeasureTool3d/VghLantern__Measure3d__SystemLogic__.mjs';

import {
    VghLantern__Env3d__MeshBuilder__RoofVents__Build,
    VghLantern__Env3d__RoofVents__Clear,
    VghLantern__Env3d__RoofVents__DisposeSurface,
    VghLantern__Env3d__RoofVents__SetSettledHandler,
    VghLantern__Env3d__RoofVents__OpenAll,
    VghLantern__Env3d__RoofVents__ShutAll,
    VghLantern__Env3d__RoofVents__AnyOpen,
    VghLantern__Env3d__RoofVents__Count,
    VghLantern__Env3d__RoofVents__VersionStamp,
    VghLantern__Env3d__RoofVents__Notice,
    VghLantern__Env3d__RoofVents__ShutForCapture,
    VghLantern__Env3d__RoofVents__RestoreAfterCapture,
    VghLantern__Env3d__RoofVents__CreateHoverPrompt,
    VghLantern__Env3d__RoofVents__UpdateHoverPrompt,
    VghLantern__Env3d__RoofVents__ChangedEventName,
    VghLantern__Env3d__RoofVents__OpeningState,
    VghLantern__Env3d__RoofVents__ChooseVent,
    VghLantern__Env3d__RoofVents__SetOpeningAngle,
    VghLantern__Env3d__RoofVents__ApplyOpeningPreset,
    VghLantern__Env3d__RoofVents__ToggleOpening,
    VghLantern__Env3d__RoofVents__SettleOpening
} from './VghLantern__Env3d__MeshBuilder__RoofVents__.mjs';
import { VghLantern__Env3d__RoofVentsHost__DisposeAll } from './VghLantern__Env3d__RoofVents__HostAdapter__.mjs';
import {
    VghLantern__Env3d__RoofVentInteract__Attach,
    VghLantern__Env3d__RoofVentInteract__Clear,
    VghLantern__Env3d__RoofVentInteract__Detach
} from './VghLantern__Env3d__RoofVentInteract__.mjs';

// =============================================================================
// REGION | 3D Render Pipeline Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Empty State Presentation
    // ------------------------------------------------------------
    const CSS_EMPTY_STATE   =  'VghLantern__Env3d__EmptyState';               // <-- Styled by Env3d Styles__Main__.css
    const MESSAGE_NO_MODEL  =  'No lantern selected';                         // <-- Nothing to build
    const MESSAGE_INVALID   =  'This roof form is not yet supported in 3D';    // <-- Solver returned a non-solvable form
    // ------------------------------------------------------------


    // MODULE VARIABLES | Live Surface Register
    // ------------------------------------------------------------
    let VghLantern__Env3d__RenderPipeline__Surfaces  =  [];                   // <-- Every mounted surface, for global teardown
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Empty State Handling
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Show or Clear the Host Empty State Message
    // ------------------------------------------------------------
    function VghLantern__Env3d__RenderPipeline__SetEmptyState(surface, message) {
        if (!surface) return;

        const existing  =  surface.HostElement.querySelector('.' + CSS_EMPTY_STATE);

        if (!message) {
            if (existing) existing.parentNode.removeChild(existing);
            return;
        }

        if (existing) {
            existing.textContent  =  message;
            return;
        }

        const banner        =  document.createElement('div');
        banner.className    =  CSS_EMPTY_STATE;
        banner.textContent  =  message;
        surface.HostElement.appendChild(banner);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Surface Lifecycle
// -----------------------------------------------------------------------------

    // FUNCTION | Mount a 3D Surface Inside a Host Element
    // ------------------------------------------------------------
    // options are passed straight to the scene builder and the camera rig. Drawing
    // sheet viewports pass { ShowGroundPlane : false } so the sheet's 3D view is
    // built without the grid; the full-screen 3D View passes
    // { AllowBelowGroundOrbit : true } so it can be orbited under the lantern.
    export function VghLantern__Env3d__RenderPipeline__Mount(hostElement, options) {
        if (!hostElement) return null;

        const surface  =  VghLantern__Env3d__SceneManager__Create(hostElement, options);
        if (!surface) return null;

        VghLantern__Env3d__CameraRig__Attach(surface, options);
        VghLantern__Env3d__LightingRig__Attach(surface);

        surface.HasFramedOnce  =  false;                                      // <-- First render fits, later renders keep the user's view
        VghLantern__Env3d__RenderPipeline__Surfaces.push(surface);
        return surface;
    }
    // ------------------------------------------------------------


    // FUNCTION | Dispose a Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__Dispose(surface) {
        if (!surface) return;

        VghLantern__Env3d__HoverInspector__Detach(surface);                   // <-- Listeners outlive the canvas otherwise
        VghLantern__Env3d__RoofVentInteract__Detach(surface);                 // <-- And the editor vent interaction overlay
        VghLantern__Measure3d__Detach(surface);                               // <-- And the measure tool's, and its overlay
        VghLantern__Env3d__RenderPipeline__SetEmptyState(surface, null);
        VghLantern__Env3d__RoofVents__DisposeSurface(surface);                // <-- Stops their ticker and rigs before the groups go
        VghLantern__Env3d__SceneManager__Destroy(surface);

        const index  =  VghLantern__Env3d__RenderPipeline__Surfaces.indexOf(surface);
        if (index !== -1) VghLantern__Env3d__RenderPipeline__Surfaces.splice(index, 1);
    }
    // ------------------------------------------------------------


    // FUNCTION | Dispose Every Surface and Free Shared Resources
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__DisposeAll() {
        const surfaces  =  VghLantern__Env3d__RenderPipeline__Surfaces.slice();

        for (let i = 0; i < surfaces.length; i++) {
            VghLantern__Env3d__RenderPipeline__Dispose(surfaces[i]);
        }
        VghLantern__Env3d__MaterialLibrary__DisposeAll();
        VghLantern__Env3d__RoofVentsHost__DisposeAll();                        // <-- The vents' DataLib material cache
        VghLantern__Env3d__SetOut__LineFactory__DisposeMaterials();
        VghLantern__CrossSection__CapFactory__DisposeMaterials();
        VghLantern__Env3d__ComponentLoader__Glb__ClearCache();
        VghLantern__Env3d__MeshBuilder__RidgeBlock__ClearCache();
    }
    // ------------------------------------------------------------


    // FUNCTION | Notify a Surface That Its Host Has Resized
    // ------------------------------------------------------------
    // The ResizeObserver covers most cases, but a panel becoming visible after
    // being display:none needs an explicit nudge.
    export function VghLantern__Env3d__RenderPipeline__Resize(surface) {
        VghLantern__Env3d__SceneManager__Resize(surface);
        VghLantern__Env3d__SetOut__LineFactory__SeedResolution(surface);      // <-- Fat line width is driven by viewport size
        VghLantern__CrossSection__CapFactory__SeedResolution(surface);        // <-- The section profile is fat linework too
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Model Rendering
// -----------------------------------------------------------------------------

    // FUNCTION | Rebuild the Model From Solved Geometry
    // ------------------------------------------------------------
    export async function VghLantern__Env3d__RenderPipeline__Render(surface, skeleton, barSet, lantern) {
        if (!surface || surface.IsDestroyed) return;

        // Lighting parity across every 3D surface. The sky loads asynchronously,
        // and a surface that is drawn once and captured - the drawing sheet's
        // offscreen viewport - would otherwise photograph itself before the sky
        // arrived and come out lit differently to the live viewport beside it.
        // Resolves in a microtask once the radiance map is cached.
        await VghLantern__Env3d__EnvironmentMap__Ready(surface);
        if (surface.IsDestroyed) return;

        // Any highlight in flight refers to meshes that are about to be disposed,
        // and any pinned target to a member index the rebuild may renumber.
        VghLantern__Env3d__HoverInspector__Clear(surface);
        VghLantern__Env3d__RoofVentInteract__Clear(surface);
        VghLantern__Measure3d__OnModelRebuilt(surface, lantern);              // <-- A point being placed refers to those meshes too; the dimensions go only if the lantern changed
        VghLantern__Env3d__SceneManager__ClearModelGroups(surface);

        // Held so the inspector can name what it picks without re-reading the
        // application state, which matters for a surface showing a lantern other
        // than the one currently selected.
        surface.LastSkeleton  =  skeleton || null;
        surface.LastLantern   =  lantern  || null;

        // Both empty-state exits run the cross section refresh on the way out. The
        // groups are already empty at this point, so a cut left over from the
        // lantern that was on screen drops itself rather than sitting as a clip
        // plane over nothing - which would take the ground grid with it and leave
        // the viewport looking broken rather than simply empty.
        if (!skeleton) {
            VghLantern__Env3d__RoofVents__Clear(surface);                     // <-- Kept group: cleared here, not by ClearModelGroups
            VghLantern__Env3d__RenderPipeline__SetEmptyState(surface, MESSAGE_NO_MODEL);
            VghLantern__CrossSection__Refresh(surface);
            return;
        }
        if (skeleton.Meta && skeleton.Meta.IsValid === false) {
            VghLantern__Env3d__RoofVents__Clear(surface);
            VghLantern__Env3d__RenderPipeline__SetEmptyState(surface, MESSAGE_INVALID);
            VghLantern__CrossSection__Refresh(surface);
            return;
        }
        VghLantern__Env3d__RenderPipeline__SetEmptyState(surface, null);

        const solidFrameGroup       =  VghLantern__Env3d__SceneManager__GetGroup(surface, VghLantern__Env3d__SceneGroup.Solid3d__Frame);
        const solidGlazeBarGroup    =  VghLantern__Env3d__SceneManager__GetGroup(surface, VghLantern__Env3d__SceneGroup.Solid3d__GlazeBars);
        const solidGlazingGroup     =  VghLantern__Env3d__SceneManager__GetGroup(surface, VghLantern__Env3d__SceneGroup.Solid3d__Glazing);
        const solidComponentsGroup  =  VghLantern__Env3d__SceneManager__GetGroup(surface, VghLantern__Env3d__SceneGroup.Solid3d__Components);

        // SOLID GEOMETRY | The finished model
        // The glass is cut into panels between the bars and hips, so it takes the
        // bar set too (v0.9.0), and is awaited because the cut reads system indexes.
        await VghLantern__Env3d__MeshBuilder__Glazing__Build(solidGlazingGroup, skeleton, barSet, lantern);
        if (surface.IsDestroyed) return;
        VghLantern__Env3d__MeshBuilder__BuildersUpstandBox__Build(solidFrameGroup, skeleton, lantern);

        // The Vale base frame: head beam, eaves extrusion and lead flashing
        // swept around the eaves datum ring.
        surface.LastBaseFrameSummary  =  await VghLantern__Env3d__MeshBuilder__BaseFrameAssembly__Build(solidFrameGroup, skeleton, lantern);

        // Interior joinery: cornice, packer and eaves trim on the same datum ring.
        surface.LastInteriorJoinerySummary  =  await VghLantern__Env3d__MeshBuilder__InteriorJoineryAssembly__Build(solidFrameGroup, skeleton, lantern);

        await VghLantern__Env3d__MeshBuilder__Skeleton__Build(solidFrameGroup, skeleton, barSet, lantern);

        // The glaze bars are built apart from the rest of the skeleton because
        // they are not one swept section but three, and the summary they return
        // is what the takeoff totals a cutting list from.
        surface.LastGlazeBarSummary  =  await VghLantern__Env3d__MeshBuilder__GlazeBarComposite__Build(solidGlazeBarGroup, barSet, lantern);

        // The ridge and the hips, for the same reason: a ridge is a stack of up
        // to six sections and a hip is four. The two are built by separate
        // modules because they are separate operations - a gable form will want
        // one without the other - and both land in the frame group alongside the
        // rest of the carcass.
        surface.LastRidgeSummary        =  await VghLantern__Env3d__MeshBuilder__RidgeAssembly__Build(solidFrameGroup, skeleton, lantern, barSet);
        surface.LastHipSummary          =  await VghLantern__Env3d__MeshBuilder__HipAssembly__Build(solidFrameGroup, skeleton, lantern);
        surface.LastHipApexCowlSummary  =  await VghLantern__Env3d__MeshBuilder__HipApexCowl__Build(solidFrameGroup, skeleton, barSet, lantern);

        // The octagonal block the ridge and both hips die into. A placed mesh
        // component rather than a swept section, so it goes in the components
        // group with the finials it sits between.
        surface.LastRidgeBlockSummary  =  await VghLantern__Env3d__MeshBuilder__RidgeBlock__Build(solidComponentsGroup, skeleton, lantern);

        // The cast cap closing each end of the ridge capping. A placed mesh like
        // the block, and it goes in the same group for the same reason - it sits
        // directly under the finial and the three read as one assembly.
        surface.LastRidgeEndCapSummary  =  await VghLantern__Env3d__MeshBuilder__RidgeEndCap__Build(solidComponentsGroup, skeleton, lantern);

        // The cast cap closing the cut end of every glaze bar cap at the eaves.
        // A placed mesh like the two above it, so it lands in the same group.
        surface.LastGlazeBarEndCapSummary  =  await VghLantern__Env3d__MeshBuilder__GlazeBarEndCap__Build(solidComponentsGroup, barSet, lantern);

        // A ridge or hip that could not be built the way it was specified says so
        // here rather than only in a summary object nobody has to read. The
        // loudest case is a lantern specified with a glaze bar hip, which is drawn
        // with hip beams until those profiles exist: silently substituting one
        // hip for another would be the worst of the three options available.
        VghLantern__Env3d__RenderPipeline__ReportBuildWarnings('Ridge', surface.LastRidgeSummary);
        VghLantern__Env3d__RenderPipeline__ReportBuildWarnings('Hip', surface.LastHipSummary);
        VghLantern__Env3d__RenderPipeline__ReportBuildWarnings('Hip apex cowl', surface.LastHipApexCowlSummary);
        VghLantern__Env3d__RenderPipeline__ReportBuildWarnings('Ridge block', surface.LastRidgeBlockSummary);
        VghLantern__Env3d__RenderPipeline__ReportBuildWarnings('Ridge end cap', surface.LastRidgeEndCapSummary);
        VghLantern__Env3d__RenderPipeline__ReportBuildWarnings('Glaze bar end cap', surface.LastGlazeBarEndCapSummary);

        await VghLantern__Env3d__ComponentLoader__Glb__Build(solidComponentsGroup, skeleton, lantern);

        // SETTING OUT GEOMETRY | The datums and construction triangles behind it
        VghLantern__Env3d__RenderPipeline__BuildSetOut(surface, skeleton, barSet, lantern);

        // Frame on the first render only. Reframing on every dimension edit would
        // fight the user every time they nudge a value while zoomed in.
        if (!surface.HasFramedOnce) {
            VghLantern__Env3d__CameraRig__FrameBounds(surface, skeleton.Bounds);
            surface.HasFramedOnce  =  true;
        }

        surface.LastBounds  =  skeleton.Bounds || null;                        // <-- Kept so presets and Zoom Extents can reframe

        // The display mode is a property of the surface, not of a build, so it is
        // re-applied after every rebuild. Without this a reviewer inspecting the
        // setting out would be thrown back to the solid model by any edit.
        VghLantern__Env3d__DisplayMode__Apply(surface, VghLantern__Env3d__DisplayMode__Current(surface));

        // The element view is a property of the surface for the same reason. The
        // two compose rather than compete: the display mode switches whole groups
        // and this switches the meshes inside them, and Three inherits visibility
        // down the graph, so a hidden group stays hidden whatever this decides.
        VghLantern__Env3d__ElementFilter__Apply(surface, VghLantern__Env3d__ElementFilter__Current(surface));

        // A cut is a property of the surface in exactly the way a display mode is,
        // and the section group was emptied with the model, so the cut face is
        // recomputed against the geometry that replaced it. An uncut surface
        // returns immediately and pays nothing.
        VghLantern__CrossSection__Refresh(surface);

        // Every part is in: the measure tool drops any mesh list a hover pass took
        // part way through the build, which awaits its parts one by one.
        VghLantern__Measure3d__OnModelBuilt(surface);

        VghLantern__Env3d__SceneManager__Invalidate(surface);

        // THE ROOF VENTS | Last, so the lantern above is on screen while the first
        // build fetches the vent from the Detail Library. The solve is given the
        // skeleton and bar set drawn here, so the vents sit on these bars (board
        // POST 09). The surface properties are applied again once they are in.
        const solidRoofVentsGroup  =  VghLantern__Env3d__SceneManager__GetGroup(surface, VghLantern__Env3d__SceneGroup.Solid3d__RoofVents);
        const hadRoofVents         =  !!(solidRoofVentsGroup && solidRoofVentsGroup.children.length > 0);
        surface.LastRoofVentSummary  =  await VghLantern__Env3d__MeshBuilder__RoofVents__Build(
            solidRoofVentsGroup, skeleton, barSet, lantern, { Surface : surface }
        );
        if (surface.IsDestroyed) return;
        VghLantern__Env3d__RoofVents__SetSettledHandler(surface, VghLantern__Env3d__RenderPipeline__OnVentsSettled);

        const hasRoofVents  =  !!(solidRoofVentsGroup && solidRoofVentsGroup.children.length > 0);
        if (hadRoofVents || hasRoofVents) VghLantern__Env3d__RenderPipeline__ReapplySurfaceState(surface);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Re-Apply the Surface Properties After the Vents Change
    // ------------------------------------------------------------
    // The same tail as a full render, for the vent group alone: the element view
    // switches meshes, the cut face is recomputed and the measure tool drops its
    // mesh list. Cheap when no cut is on.
    function VghLantern__Env3d__RenderPipeline__ReapplySurfaceState(surface) {
        if (!surface || surface.IsDestroyed) return;
        VghLantern__Env3d__DisplayMode__Apply(surface, VghLantern__Env3d__DisplayMode__Current(surface));
        VghLantern__Env3d__ElementFilter__Apply(surface, VghLantern__Env3d__ElementFilter__Current(surface));
        VghLantern__CrossSection__Refresh(surface);
        VghLantern__Measure3d__OnModelBuilt(surface);
        VghLantern__Env3d__SceneManager__Invalidate(surface);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Once Every Vent Has Stopped Moving
    // ------------------------------------------------------------
    // The cut face and the measure snaps were computed with the vents where they
    // were; they are recomputed once, when the motion ends, never per frame.
    function VghLantern__Env3d__RenderPipeline__OnVentsSettled(surface) {
        if (!surface || surface.IsDestroyed) return;
        VghLantern__CrossSection__Refresh(surface);
        VghLantern__Measure3d__OnModelBuilt(surface);
        VghLantern__Env3d__SceneManager__Invalidate(surface);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Setting Out Model and Draw It
    // ------------------------------------------------------------
    // The model is built by the geometry layer, not here, so the lines drawn and
    // the numbers checked come from one derivation. A missing SettingOutModel
    // module leaves the setting-out group empty rather than failing the render -
    // the solid model must never be held hostage to an inspection aid.
    function VghLantern__Env3d__RenderPipeline__BuildSetOut(surface, skeleton, barSet, lantern) {
        surface.SetOutModel     =  null;
        surface.SetOutManifest  =  [];

        const SettingOutModel  =  window.VghLantern__Geometry__SettingOutModel;
        if (!SettingOutModel) {
            console.warn('[VghLantern Env3d] SettingOutModel is not loaded, so no setting-out linework was built.');
            return;
        }

        const setOutGroup  =  VghLantern__Env3d__SceneManager__GetGroup(surface, VghLantern__Env3d__SceneGroup.SetOut__Lines);
        if (!setOutGroup) return;

        surface.SetOutModel     =  SettingOutModel.VghLantern__SettingOutModel__Build(skeleton, barSet, lantern);
        surface.SetOutManifest  =  VghLantern__Env3d__SetOut__Builder__Build(setOutGroup, surface.SetOutModel, surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Reframe the Camera on the Current Model
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ZoomExtents(surface) {
        if (!surface) return;
        VghLantern__Env3d__CameraRig__FrameBounds(surface, surface.LastBounds);
    }
    // ------------------------------------------------------------


    // FUNCTION | Apply a Named Preset View
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ApplyPreset(surface, presetKey) {
        if (!surface) return;
        VghLantern__Env3d__CameraRig__ApplyPreset(surface, presetKey, surface.LastBounds);
    }
    // ------------------------------------------------------------


    // FUNCTION | List the Available Preset Views
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ListPresets() {
        return VghLantern__Env3d__CameraRig__ListPresets();
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Camera Position and Orbit Target as Plain Data
    // ------------------------------------------------------------
    // Returned as plain objects so classic scripts can hold and replay a camera
    // without touching Three.js types. Used by the drawing sheet's camera edit.
    export function VghLantern__Env3d__RenderPipeline__GetCameraState(surface) {
        if (!surface || !surface.Camera) return null;

        return {
            Position : { x: surface.Camera.position.x, y: surface.Camera.position.y, z: surface.Camera.position.z },
            Target   : surface.Controls
                ? { x: surface.Controls.target.x, y: surface.Controls.target.y, z: surface.Controls.target.z }
                : null
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Restore a Previously Captured Camera State
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__SetCameraState(surface, state) {
        if (!surface || !surface.Camera || !state || !state.Position) return;

        surface.Camera.position.set(state.Position.x, state.Position.y, state.Position.z);
        if (surface.Controls && state.Target) {
            surface.Controls.target.set(state.Target.x, state.Target.y, state.Target.z);
        }
        if (surface.Controls) surface.Controls.update();
        surface.Camera.updateProjectionMatrix();

        VghLantern__Env3d__SceneManager__Invalidate(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Report the Active Skeleton Sweep Mode
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ActiveSkeletonMode() {
        return VghLantern__Env3d__MeshBuilder__Skeleton__ActiveMode();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Display Mode and Setting Out
// -----------------------------------------------------------------------------

    // FUNCTION | Set the Display Mode on a Surface
    // ------------------------------------------------------------
    // 'solid3d' the finished model, 'both' the model ghosted under the setting out,
    // 'setOut' the setting out alone.
    export function VghLantern__Env3d__RenderPipeline__SetDisplayMode(surface, modeKey) {
        VghLantern__Env3d__DisplayMode__Apply(surface, modeKey);
        VghLantern__Env3d__HoverInspector__RevalidateTarget(surface);
        VghLantern__Measure3d__OnViewChanged(surface);                        // <-- What can be measured is what is drawn
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Display Mode a Surface Is In
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__GetDisplayMode(surface) {
        return VghLantern__Env3d__DisplayMode__Current(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Advance a Surface to the Next Display Mode
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__CycleDisplayMode(surface) {
        return VghLantern__Env3d__DisplayMode__Cycle(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Set the Element View on a Surface
    // ------------------------------------------------------------
    // 'full' the finished lantern, 'structural' the carcass alone, 'aluminium' the
    // carcass with the timber beams taken out. Orthogonal to the display mode: a
    // reviewer can put the setting out over the structure.
    export function VghLantern__Env3d__RenderPipeline__SetElementView(surface, viewKey) {
        VghLantern__Env3d__ElementFilter__Apply(surface, viewKey);
        VghLantern__Env3d__HoverInspector__RevalidateTarget(surface);
        VghLantern__Measure3d__OnViewChanged(surface);                        // <-- What can be measured is what is drawn
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Element View a Surface Is In
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__GetElementView(surface) {
        return VghLantern__Env3d__ElementFilter__Current(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | List Every Element View With Its Label
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ListElementViews() {
        return VghLantern__Env3d__ElementFilter__List();
    }
    // ------------------------------------------------------------


    // FUNCTION | Human Readable Name for an Element View
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ElementViewLabel(viewKey) {
        return VghLantern__Env3d__ElementFilter__Label(viewKey);
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Glaze Bar Build Summary From the Last Render
    // ------------------------------------------------------------
    // One record per part actually built, each with its section area, element
    // type and specification material. The takeoff totals a cutting list from
    // this rather than re-deriving what the builder already measured.
    export function VghLantern__Env3d__RenderPipeline__GetGlazeBarSummary(surface) {
        return (surface && surface.LastGlazeBarSummary) ? surface.LastGlazeBarSummary : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Ridge, Hip and Ridge Block Build Summaries
    // ------------------------------------------------------------
    // The same shape the glaze bar summary answers in, and for the same reason:
    // one record per part actually built, each carrying its section area, element
    // type and specification material, so a takeoff totals what was measured
    // rather than re-deriving it.
    //
    // The ridge and hip summaries also carry the resolved depth pair and any
    // warnings the build raised - a clamped depth override, or a hip type that was
    // substituted because its geometry does not exist yet.
    export function VghLantern__Env3d__RenderPipeline__GetRidgeSummary(surface) {
        return (surface && surface.LastRidgeSummary) ? surface.LastRidgeSummary : null;
    }

    export function VghLantern__Env3d__RenderPipeline__GetHipSummary(surface) {
        return (surface && surface.LastHipSummary) ? surface.LastHipSummary : null;
    }

    export function VghLantern__Env3d__RenderPipeline__GetRidgeBlockSummary(surface) {
        return (surface && surface.LastRidgeBlockSummary) ? surface.LastRidgeBlockSummary : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Log Any Warnings a Sub Builder Raised
    // ------------------------------------------------------------
    // Console rather than the warning panel. The WarningSystem evaluates against
    // the lantern record on its own cadence and these are facts about a BUILD, so
    // routing them there would mean holding build state for it to read. Surfacing
    // them in the panel is worth doing and is a separate piece of work; leaving
    // them entirely unspoken while that waits is not.
    function VghLantern__Env3d__RenderPipeline__ReportBuildWarnings(label, summary) {
        if (!summary || !Array.isArray(summary.Warnings) || summary.Warnings.length === 0) return;

        for (let i = 0; i < summary.Warnings.length; i++) {
            console.warn('[VghLantern__Env3d__RenderPipeline] ' + label + ': ' + summary.Warnings[i]);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | List the Available Display Modes
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ListDisplayModes() {
        return VghLantern__Env3d__DisplayMode__List();
    }
    // ------------------------------------------------------------


    // FUNCTION | Human Readable Name for a Display Mode
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__DisplayModeLabel(modeKey) {
        return VghLantern__Env3d__DisplayMode__Label(modeKey);
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Setting Out Model a Surface Last Built
    // ------------------------------------------------------------
    // Plain data - datums, construction triangles, centrelines and the results of
    // every measured-against-reported check. Surfaced so the 3D overlay can list
    // the checks without recomputing any of them.
    export function VghLantern__Env3d__RenderPipeline__GetSetOutModel(surface) {
        return (surface && surface.SetOutModel) ? surface.SetOutModel : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Read What the Setting Out View Actually Drew
    // ------------------------------------------------------------
    // One entry per line class on screen, carrying its label, colour and line type.
    // The overlay legend is built from this rather than from a hardcoded list, so
    // it can never claim to show something that was not drawn.
    export function VghLantern__Env3d__RenderPipeline__GetSetOutLegend(surface) {
        return (surface && surface.SetOutManifest) ? surface.SetOutManifest : [];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cross Section View
// -----------------------------------------------------------------------------

    // FUNCTION | Set the Cut State on a Surface
    // ------------------------------------------------------------
    // 'none' the uncut model, 'lateral' cut along the long way of the lantern,
    // 'longitudinal' cut across the short way. The cut is per surface, so a section
    // set up in the 3D View never reaches the editor panel or a sheet viewport.
    export function VghLantern__Env3d__RenderPipeline__SetSectionMode(surface, modeKey) {
        VghLantern__CrossSection__Apply(surface, modeKey);
        VghLantern__Measure3d__OnViewChanged(surface);                        // <-- A cut changes which faces can be measured
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Cut State a Surface Is In
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__GetSectionMode(surface) {
        return VghLantern__CrossSection__Current(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Slide the Cut Along Its Own Normal (v0.10.12)
    // ------------------------------------------------------------
    // Millimetres from the lantern's centre, positive deeper into the kept half;
    // anything but a number returns the cut to its configured start. Redraws the
    // cut face at once, so a caller dragging a slider should coalesce to one call a
    // frame. Returns where the cut landed, or null when the surface is uncut.
    export function VghLantern__Env3d__RenderPipeline__SetSectionPosition(surface, positionMm) {
        const landedMm  =  VghLantern__CrossSection__SetPosition(surface, positionMm);
        VghLantern__Measure3d__OnViewChanged(surface);                        // <-- A moved cut changes which faces can be measured
        return landedMm;
    }
    // ------------------------------------------------------------


    // FUNCTION | Where the Cut Is and How Far It Can Slide
    // ------------------------------------------------------------
    // { Mode, PositionMm, MinMm, MaxMm, DefaultMm, StepMm }, or null when uncut.
    export function VghLantern__Env3d__RenderPipeline__GetSectionPosition(surface) {
        return VghLantern__CrossSection__GetPosition(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Last Cut's Counts and Time
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__GetSectionStats(surface) {
        return VghLantern__CrossSection__Stats(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Advance a Surface to the Next Cut State
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__CycleSectionMode(surface) {
        return VghLantern__CrossSection__Cycle(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | List the Available Cut States
    // ------------------------------------------------------------
    // Empty when the feature is switched off in config, which is what removes the
    // cluster from the 3D View overlay rather than leaving inert buttons on screen.
    export function VghLantern__Env3d__RenderPipeline__ListSectionModes() {
        return VghLantern__CrossSection__List();
    }
    // ------------------------------------------------------------


    // FUNCTION | Human Readable Name for a Cut State
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__SectionModeLabel(modeKey) {
        return VghLantern__CrossSection__Label(modeKey);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Hover Inspector
// -----------------------------------------------------------------------------

    // FUNCTION | Attach the Hover Inspector to a Surface
    // ------------------------------------------------------------
    // onTargetChanged receives a composed payload, or null when nothing is under
    // the cursor:
    //     { Pick, Description : { CategoryLabel, TypeLabel, InstanceLabel,
    //                             InstanceCount, Facts : [{ Label, Value }] },
    //       IsPinned, PointerX, PointerY }
    // Returns false when the feature is switched off in config, so a caller can
    // skip building its own panel rather than binding to something inert.
    export function VghLantern__Env3d__RenderPipeline__AttachInspector(surface, onTargetChanged) {
        return VghLantern__Env3d__HoverInspector__Attach(surface, onTargetChanged);
    }
    // ------------------------------------------------------------


    // FUNCTION | Detach the Hover Inspector From a Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__DetachInspector(surface) {
        VghLantern__Env3d__HoverInspector__Detach(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Drop the Active Inspector Target Without Detaching
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ClearInspector(surface) {
        VghLantern__Env3d__HoverInspector__Clear(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether a Surface Currently Has an Inspector Attached
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__HasInspector(surface) {
        return VghLantern__Env3d__HoverInspector__IsAttached(surface);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Measure Tool
// -----------------------------------------------------------------------------

    // FUNCTION | Attach the Measure Tool to a Surface
    // ------------------------------------------------------------
    // The 3D View's Vertex to Vertex and Face to Face (28__System__MeasureTool3d).
    // onChanged receives a composed payload on every change:
    //     { Tool, ToolLabel, ToolIcon, PrecisionKey, Instruction, IsFlash,
    //       LiveText, LiveState, LiveAxisKey, CanUndo, ListRevision,
    //       Rows : [{ Id, Number, Tool, AxisKey, AxisChip, ValueText, Between,
    //                 Parts, IsSelected }], SelectedId }
    // Returns false when the feature is switched off in config. Dimensions are
    // drawn in a DOM layer over the canvas, never into the scene, so a sheet
    // snapshot of this surface can never carry one.
    export function VghLantern__Env3d__RenderPipeline__AttachMeasure(surface, onChanged) {
        return VghLantern__Measure3d__Attach(surface, onChanged);
    }
    // ------------------------------------------------------------


    // FUNCTION | List the Measure Tools: [{ Key, Label, Icon, ... }]
    // ------------------------------------------------------------
    // Empty when the feature is switched off, which removes the Measure section
    // from the 3D View menu rather than leaving inert buttons on screen.
    export function VghLantern__Env3d__RenderPipeline__ListMeasureTools() {
        return VghLantern__Measure3d__ListTools();
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch a Measure Tool On, Change Tool, or Switch Off With ''
    // ------------------------------------------------------------
    // The hover inspector is suspended while a tool is on.
    export function VghLantern__Env3d__RenderPipeline__SetMeasureTool(surface, toolKey) {
        VghLantern__Measure3d__SetTool(surface, toolKey);
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the Measure Tool a Surface Has On ('' for none)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__GetMeasureTool(surface) {
        return VghLantern__Measure3d__CurrentTool(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | List the Precision Choices: [{ Key, Label, Decimals }]
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ListMeasurePrecisions() {
        return VghLantern__Measure3d__ListPrecisions();
    }
    // ------------------------------------------------------------


    // FUNCTION | Set and Read the Precision Dimensions Print At
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__SetMeasurePrecision(surface, precisionKey) {
        VghLantern__Measure3d__SetPrecision(surface, precisionKey);
    }

    export function VghLantern__Env3d__RenderPipeline__GetMeasurePrecision(surface) {
        return VghLantern__Measure3d__CurrentPrecision(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Clear All Icon's Address
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__MeasureClearIcon() {
        return VghLantern__Measure3d__ClearIcon();
    }
    // ------------------------------------------------------------


    // FUNCTION | The Dimensions Taken on a Surface, as Plain Rows
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ListMeasurements(surface) {
        return VghLantern__Measure3d__ListMeasurements(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Select, Delete, Clear and Undo Dimensions
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__SelectMeasurement(surface, measureId) {
        VghLantern__Measure3d__Select(surface, measureId);
    }

    export function VghLantern__Env3d__RenderPipeline__DeleteMeasurement(surface, measureId) {
        VghLantern__Measure3d__Delete(surface, measureId);
    }

    export function VghLantern__Env3d__RenderPipeline__ClearMeasurements(surface) {
        VghLantern__Measure3d__Clear(surface);
    }

    export function VghLantern__Env3d__RenderPipeline__UndoMeasurement(surface) {
        VghLantern__Measure3d__Undo(surface);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Roof Vents (v0.10.17)
// -----------------------------------------------------------------------------

    // FUNCTION | Open Every Roof Vent on a Surface (the 3D View's Open All Vents)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__OpenAllVents(surface) {
        VghLantern__Env3d__RoofVents__OpenAll(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Shut Every Roof Vent on a Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ShutAllVents(surface) {
        VghLantern__Env3d__RoofVents__ShutAll(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether Any Roof Vent Is Open (or Opening)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__AnyVentOpen(surface) {
        return VghLantern__Env3d__RoofVents__AnyOpen(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Number of Roof Vents Drawn on a Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__CountVents(surface) {
        return VghLantern__Env3d__RoofVents__Count(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Detail Library Version the Vents Were Built From (R16)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__GetRoofVentVersionStamp(surface) {
        return VghLantern__Env3d__RoofVents__VersionStamp(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Roof Vent Notice to Show ('' for none)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__GetRoofVentNotice(surface) {
        return VghLantern__Env3d__RoofVents__Notice(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Last Roof Vent Build Summary on a Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__GetRoofVentSummary(surface) {
        return surface ? (surface.LastRoofVentSummary || null) : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Window Event Fired When a Surface's Vents Change
    // ------------------------------------------------------------
    // detail: { Surface, VentCount, AnyOpen, Notice, VersionStamp }. The 3D View
    // listens for it to keep its Roof Vents group in step without polling.
    export function VghLantern__Env3d__RenderPipeline__RoofVentsChangedEvent() {
        return VghLantern__Env3d__RoofVents__ChangedEventName();
    }
    // ------------------------------------------------------------


    // FUNCTION | Make the Detail Library's Hover Chip for Vents (R12)
    // ------------------------------------------------------------
    // A promise of the runtime's own chip in containerEl, or null when the
    // runtime cannot be reached.
    export function VghLantern__Env3d__RenderPipeline__CreateVentHoverPrompt(containerEl) {
        return VghLantern__Env3d__RoofVents__CreateHoverPrompt(containerEl);
    }
    // ------------------------------------------------------------


    // FUNCTION | Show or Hide the Vent Hover Chip for an Inspector Payload
    // ------------------------------------------------------------
    // bounds: the 3D View's free area in client px (v0.10.24), the chip kept inside it.
    export function VghLantern__Env3d__RenderPipeline__UpdateVentHoverPrompt(chip, payload, bounds) {
        VghLantern__Env3d__RoofVents__UpdateHoverPrompt(chip, payload, bounds);
    }
    // ------------------------------------------------------------


    // FUNCTION | Tell the Inspector Panel About Its Target Again (v0.10.24)
    // ------------------------------------------------------------
    // After a vent opens or shuts with the pointer still, so the card's facts
    // never lag the model.
    export function VghLantern__Env3d__RenderPipeline__RefreshInspector(surface) {
        VghLantern__Env3d__HoverInspector__Refresh(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Opening Control's Picture of a Surface (D33, v0.10.24)
    // ------------------------------------------------------------
    // { Vents, ChosenVentId, AngleDeg, MaxDeg, AnyOpen, Presets, StepDeg,
    // Decimals }: see MeshBuilder__RoofVents__OpeningState.
    export function VghLantern__Env3d__RenderPipeline__GetVentOpening(surface) {
        return VghLantern__Env3d__RoofVents__OpeningState(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Choose the Vent the Opening Control Acts On ('' for every vent)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ChooseVent(surface, ventId) {
        VghLantern__Env3d__RoofVents__ChooseVent(surface, ventId);
    }
    // ------------------------------------------------------------


    // FUNCTION | Set the Opening Angle (live: a slider step; else animated)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__SetVentAngle(surface, angleDeg, live) {
        VghLantern__Env3d__RoofVents__SetOpeningAngle(surface, angleDeg, live);
    }
    // ------------------------------------------------------------


    // FUNCTION | Move the Target Vents to One of the Runtime's Presets
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ApplyVentPreset(surface, presetKey) {
        VghLantern__Env3d__RoofVents__ApplyOpeningPreset(surface, presetKey);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open or Shut the Target Vents
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ToggleVentOpening(surface) {
        VghLantern__Env3d__RoofVents__ToggleOpening(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Finish a Slider Drag (the cut and the snaps refresh once)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__SettleVentAngle(surface) {
        VghLantern__Env3d__RoofVents__SettleOpening(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Attach ValeVision3D-Style Roof Vent Interaction to an Editor Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__AttachVentInteract(surface) {
        return VghLantern__Env3d__RoofVentInteract__Attach(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Clear Active Roof Vent Hover Visuals Without Detaching
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__ClearVentInteract(surface) {
        VghLantern__Env3d__RoofVentInteract__Clear(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Detach Roof Vent Interaction From a Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__DetachVentInteract(surface) {
        VghLantern__Env3d__RoofVentInteract__Detach(surface);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Snapshot Export
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Put a Surface Into Issue Condition for a Capture
    // ------------------------------------------------------------
    // A sheet drawing shows the manufactured article whole: never the setting out
    // that derived it, never a reviewer's leftover hover highlight, and never a
    // cross section they happened to leave switched on. All three are forced off
    // for the duration of a capture and restored after, which matters because the
    // Drawing Editor prefers the live 3D View surface for its sheet viewports
    // rather than mounting one of its own.
    function VghLantern__Env3d__RenderPipeline__BeginCapture(surface) {
        VghLantern__Env3d__HoverInspector__Clear(surface);
        VghLantern__Env3d__RoofVentInteract__Clear(surface);

        const restore  =  {
            DisplayMode : VghLantern__Env3d__DisplayMode__Current(surface),
            SectionMode : VghLantern__CrossSection__Current(surface)
        };

        VghLantern__Env3d__DisplayMode__Apply(surface, VghLantern__Env3d__DisplayMode__Solid3d);
        VghLantern__CrossSection__Apply(surface, VghLantern__CrossSection__None);
        VghLantern__Env3d__RoofVents__ShutForCapture(surface);                // <-- R14: a document always shows the vents shut

        return restore;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Return a Surface to the Condition the Reviewer Left It In
    // ------------------------------------------------------------
    function VghLantern__Env3d__RenderPipeline__EndCapture(surface, restore) {
        VghLantern__Env3d__RoofVents__RestoreAfterCapture(surface);
        VghLantern__Env3d__DisplayMode__Apply(surface, restore.DisplayMode);
        VghLantern__CrossSection__Apply(surface, restore.SectionMode);
    }
    // ------------------------------------------------------------


    // FUNCTION | Capture the Current View as a PNG Data URL
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__Snapshot(surface, options) {
        const restore  =  VghLantern__Env3d__RenderPipeline__BeginCapture(surface);

        try {
            return VghLantern__Env3d__SnapshotExporter__Capture(surface, options);
        } finally {
            VghLantern__Env3d__RenderPipeline__EndCapture(surface, restore);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Capture a Preset View Without Disturbing the Live Camera
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RenderPipeline__SnapshotPreset(surface, presetKey, options) {
        if (!surface) return null;

        const restore  =  VghLantern__Env3d__RenderPipeline__BeginCapture(surface);

        try {
            return VghLantern__Env3d__SnapshotExporter__CapturePreset(
                surface, presetKey, surface.LastBounds, options,
                VghLantern__Env3d__CameraRig__ApplyPreset
            );
        } finally {
            VghLantern__Env3d__RenderPipeline__EndCapture(surface, restore);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
