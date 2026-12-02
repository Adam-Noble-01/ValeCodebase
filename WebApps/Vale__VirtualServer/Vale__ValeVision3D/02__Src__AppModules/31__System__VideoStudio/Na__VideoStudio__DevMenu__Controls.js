// =============================================================================
// VALEVISION3D - VIDEO STUDIO - DEV MENU CONTROLS
// =============================================================================
//
// FILE       : Na__VideoStudio__DevMenu__Controls.js
// NAMESPACE  : Na__VideoStudio
// MODULE     : VideoStudio - Dev Menu Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Localhost-only Dev Tools panel for authoring, previewing,
//              exporting and saving camera walkthrough videos
// CREATED    : 12-Aug-2026
//
// DESCRIPTION:
// - Builds the whole Video Studio panel into the Dev Tools menu at runtime.
// - Create New Video Path adds a video; each video gets its own collapsible
//   block holding its keyframe list, playback settings, export settings and
//   its own Export MP4 button.
// - Expanding a video block makes it the active video: the viewport overlay
//   draws that path, and Capture Keyframe appends to it.  Only one path is
//   ever shown at a time, which keeps a project with several walkthroughs
//   readable in the viewport.
// - Capture Keyframe records the live camera wherever you are, in Orbit, Walk
//   or Fly mode, so the natural workflow is to fly the route and stamp
//   waypoints as you go.  Press K for the same thing without reaching for the
//   menu.
// - Save Video Settings writes the VideoStudio__Config block into project.json
//   through the shared R2-first two-phase save, exactly as every other Dev
//   menu save does.
// - VALEVISION THEIA: each path has a Title and Description for clients, a
//   Theia scheme, and Publish to Theia, which renders it at its own export
//   settings (what Export MP4 makes) and streams the one file into Theia
//   (Na__VideoStudio__Publish__Theia.js) - nothing is downloaded. A path set
//   below 2K cannot be published. Publish & Sync All renders only the paths that
//   changed since they were published, syncs every title and the order, and
//   offers to remove Theia videos whose path is gone. A title or description
//   edited in Theia comes back here (newer wins); Save also syncs them up.
//
// PANEL REBUILD STRATEGY:
// - Structural changes (add, delete, reorder) rebuild the panel.  Value edits
//   (sliders, number fields, dropdowns) mutate the data and refresh only the
//   readouts, so typing into a field never loses focus mid-edit.
//
// INTEGRATION:
// - Call Na__VideoStudio__DevMenu__Initialize after the loading sequence has
//   started, passing the renderer, scene, camera, controls, pipeline getter
//   and the toast callback.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 12-Aug-2026 - Version 1.0.0
// - Initial implementation for the Video Studio system.
//
// 01-Sep-2026 - Version 1.1.0
// - Added the Model Layers section, with its collapsible Advanced Layer State
//   list, so each path pins its own model layer visibility. Ticking a row
//   writes the path's saved state and switches the live viewport at the same
//   time, because composing a shot means seeing what you are hiding.
//
// 02-Sep-2026 - Version 1.2.0
// - Removed the in-panel Play / Stop / scrubber row. The transport now lives on
//   the bottom timeline (Na__VideoStudio__Timeline__Controls.js), which shows
//   the keyframes as the shots they are rather than as unlabelled ticks on a
//   slider. This panel keeps the authoring controls and hands the strip its
//   active path; the strip owns playback.
//
// 11-Sep-2026 - Version 1.2.1
// - Capture Keyframe, Update and the Space hotkey guard read the navigation
//   mode from Na__NavigationModes__Switcher (the walk and fly systems
//   themselves) rather than the toolbar highlight. Go To now lands in the
//   keyframe's saved mode; see the preview controller.
//
// 11-Sep-2026 - Version 1.2.2
// - The Animations switch is now the master over per-keyframe Door Animation
//   ticks, and says so. Closing the panel or opening another path releases
//   any door hold left by the last keyframe landed on.
//
// 11-Sep-2026 - Version 1.3.0
// - Added the Anti-Aliasing section between Model Layers and Export: an
//   Enabled tick and, while it is on, a 4x | 8x | 16x Samples switch (8x by
//   default). The export confirmation says how much longer it will take.
//
// 07-Oct-2026 - Version 1.4.0 (ValeVision Theia)
// - The ValeVision Theia section per path (Title, Description, Scheme, a status
//   line that says whether it is published and whether it has changed since,
//   Publish to Theia, Open in Theia) and, beside Save Video Settings, Publish &
//   Sync All to Theia and Open Theia.
// - Opening the panel reads Theia's list and brings newer titles in; Save sends
//   titles and descriptions to Theia after the record is saved.
// - The same day, on Adam's call: one file per path at its own export settings
//   (not 4K and 2K); the note under the status says what will be made, and a
//   path below 2K has Publish switched off with the reason.
//
// 07-Oct-2026 - Version 1.5.0 (keyframe <-> Presentation scene, v2.74.0)
// - Initializes Na__VideoStudio__Convert__PresentationScenes with this
//   panel's keyframe refresh and the path it has open, which registers
//   Presentation Scene To Keyframe with the Presentation Scenes editor.
//
// 02-Dec-2026 - Version 1.5.1 (ValeVision3D v2.99.24)
// - THE KEYS COME FROM THE 3D MODEL TAB'S HOTKEY FILE (Adam, 02-Dec-2026):
//   undo and redo, Delete / Backspace, Space (play or pause, Orbit only) and
//   K (capture a waypoint, with or without Shift) are its Undo, Redo, Delete,
//   PlayPreview and CaptureKeyframe tool keys (Na__AppUtils__ModelTabKeys__);
//   the last two are ValeVision's own, in its file alone. Same keys. The arrow
//   step of a number box stays here (a field's key).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Project Loader Utilities
    // ------------------------------------------------------------
    import {
        Na__AppUtils__GetProjectCodeFromUrl } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Save Utility
    // @delegate: ../03__AppUtils/Na__AppUtils__SaveProjectJson__.js
    // ------------------------------------------------------------
    import { Na__AppUtils__SaveProjectJson, Na__AppUtils__ProjectRecordUrl } from '../03__AppUtils/Na__AppUtils__SaveProjectJson__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Confirm Dialog
    // ------------------------------------------------------------
    import { Na__AppUtils__ConfirmDialog__Show } from '../03__AppUtils/Na__AppUtils__ConfirmDialog.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Shared Loading Overlay + Paint Yield
    // @delegate: ../03__AppUtils/Na__AppUtils__LoadingOverlay__.js
    // ------------------------------------------------------------
    import { Na__AppUtils__LoadingOverlay__Create } from '../03__AppUtils/Na__AppUtils__LoadingOverlay__.js';
    import { Na__ExportYield__NextPaint } from '../30__System__ImageExport/Na__ImageExport__AsyncYield__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Video Data Layer
    // @delegate: ./Na__VideoStudio__ProjectJson__VideoData.js
    // ------------------------------------------------------------
    import {
        Na__VideoStudio__SECTION_KEY,
        Na__VideoStudio__MIN_SEGMENT_MS,
        Na__VideoStudio__MAX_SEGMENT_MS,
        Na__VideoStudio__MIN_HOLD_MS,
        Na__VideoStudio__MAX_HOLD_MS,
        Na__VideoStudio__MIN_SPEED,
        Na__VideoStudio__MAX_SPEED,
        Na__VideoStudio__MIN_LENS_MM,
        Na__VideoStudio__MAX_LENS_MM,
        Na__VideoStudio__MIN_DOOR_SECONDS,
        Na__VideoStudio__MAX_DOOR_SECONDS,
        Na__VideoStudio__MIN_DOOR_DISTANCE_M,
        Na__VideoStudio__MAX_DOOR_DISTANCE_M,
        Na__VideoStudio__ASPECT_RATIOS,
        Na__VideoStudio__HEIGHT_STANDARDS,
        Na__VideoStudio__ANTIALIAS_SAMPLE_COUNTS,
        Na__VideoStudio__ProjectJson__SetExportFraming,
        Na__VideoStudio__ClampDoorSeconds,
        Na__VideoStudio__ClampDoorDistanceM,
        Na__VideoStudio__ClampSegmentMs,
        Na__VideoStudio__ClampHoldMs,
        Na__VideoStudio__ClampSpeed,
        Na__VideoStudio__ProjectJson__GetConfigBlock,
        Na__VideoStudio__ProjectJson__GetSortedVideos,
        Na__VideoStudio__ProjectJson__GetSortedKeyframes,
        Na__VideoStudio__ProjectJson__GetVideoById,
        Na__VideoStudio__ProjectJson__GetExportOptions,
        Na__VideoStudio__ProjectJson__GetPlaybackOptions,
        Na__VideoStudio__ProjectJson__GetModelLayerOptions,
        Na__VideoStudio__ProjectJson__SetModelLayersEnabled,
        Na__VideoStudio__ProjectJson__SetModelLayerVisibility,
        Na__VideoStudio__ProjectJson__ReplaceModelLayerVisibility,
        Na__VideoStudio__ProjectJson__AddVideo,
        Na__VideoStudio__ProjectJson__DeleteVideo,
        Na__VideoStudio__ProjectJson__AddKeyframe,
        Na__VideoStudio__ProjectJson__DeleteKeyframe,
        Na__VideoStudio__ProjectJson__MoveKeyframe,
        Na__VideoStudio__ProjectJson__GetKeyframeLensMm,
        Na__VideoStudio__ProjectJson__SetKeyframeLens,
        Na__VideoStudio__ProjectJson__SetExportOption,
        Na__VideoStudio__ProjectJson__SetPlaybackOption,
        Na__VideoStudio__ProjectJson__SetActiveConfig,
        Na__VideoStudio__ProjectJson__GetActiveConfig,
        Na__VideoStudio__ProjectJson__SetActiveVideoId,
        Na__VideoStudio__ProjectJson__GetActiveVideoId,
        Na__VideoStudio__ProjectJson__SetActiveKeyframeId,
        Na__VideoStudio__ProjectJson__GetActiveKeyframeId,
        Na__VideoStudio__ProjectJson__MergeIntoProjectData,
        Na__VideoStudio__THEIA_SCHEMES,
        Na__VideoStudio__ProjectJson__GetTheiaMeta,
        Na__VideoStudio__ProjectJson__SetTheiaMeta,
        Na__VideoStudio__ProjectJson__SetTheiaScheme,
        Na__VideoStudio__ProjectJson__GetTheiaPublish,
        Na__VideoStudio__ProjectJson__Fingerprint,
        Na__VideoStudio__ProjectJson__ReconcileWithTheia
    } from './Na__VideoStudio__ProjectJson__VideoData.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Path Sampler
    // @delegate: ./Na__VideoStudio__Camera__PathSampler.js
    // ------------------------------------------------------------
    import {
        Na__VideoStudio__PathSampler__EASING_OPTIONS,
        Na__VideoStudio__PathSampler__SetSensorHeightMm,
        Na__VideoStudio__PathSampler__FovToFocalMm,
        Na__VideoStudio__PathSampler__FocalMmToFov,
        Na__VideoStudio__PathSampler__BuildTimeline,
        Na__VideoStudio__PathSampler__FormatDuration,
        Na__VideoStudio__Camera__CaptureCurrentCameraState
    } from './Na__VideoStudio__Camera__PathSampler.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Keyframe Dragger
    // @delegate: ./Na__VideoStudio__Viewport__KeyframeDragger.js
    // ------------------------------------------------------------
    import { Na__VsDrag__MOVED_EVENT, Na__VsDrag__INSERTED_EVENT } from './Na__VideoStudio__Viewport__KeyframeDragger.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Waypoint Edit Undo History
    // @delegate: ./Na__VideoStudio__Edit__UndoHistory.js
    // ------------------------------------------------------------
    import {
        Na__VideoStudio__UndoHistory__SnapshotKeyframe,
        Na__VideoStudio__UndoHistory__SnapshotKeyframes,
        Na__VideoStudio__UndoHistory__Record,
        Na__VideoStudio__UndoHistory__RecordStructure,
        Na__VideoStudio__UndoHistory__Undo,
        Na__VideoStudio__UndoHistory__Redo,
        Na__VideoStudio__UndoHistory__Clear,
        Na__VideoStudio__UndoHistory__GetDepth
    } from './Na__VideoStudio__Edit__UndoHistory.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Scene Animations Session
    // @delegate: ./Na__VideoStudio__Playback__SceneAnimations.js
    // ------------------------------------------------------------
    import {
        Na__VideoStudio__SceneAnimations__SetConfig,
        Na__VideoStudio__SceneAnimations__GetThresholdMm,
        Na__VideoStudio__SceneAnimations__ReleaseLandingDoors
    } from './Na__VideoStudio__Playback__SceneAnimations.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Model Category Toggle Controls
    // The Advanced Layer State list is the same set of categories the Tools
    // menu draws buttons for, read from the one module that owns them.
    // @delegate: ../26__System__ToggleModelElements/Na__UiFeature__ModelToggle__Controls.js
    // ------------------------------------------------------------
    import {
        Na__ModelToggle__GetCategories,
        Na__ModelToggle__CaptureVisibilityMap,
        Na__ModelToggle__ApplySceneLayerVisibility
    } from '../26__System__ToggleModelElements/Na__UiFeature__ModelToggle__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Render Loop Invalidation
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Shared Viewport Framing Overlays
    // @delegate: ../30__System__ImageExport/Na__UiFeature__ImageExport__ViewportOverlays.js
    // ------------------------------------------------------------
    import {
        Na__UiFeature__UpdateViewportOverlays,
        Na__UiFeature__SetViewportOverlayThirds
    } from '../30__System__ImageExport/Na__UiFeature__ImageExport__ViewportOverlays.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Viewport Path Visualizer
    // @delegate: ./Na__VideoStudio__Viewport__PathVisualizer.js
    // ------------------------------------------------------------
    import {
        Na__VideoStudio__PathVisualizer__Toggle,
        Na__VideoStudio__PathVisualizer__IsVisible,
        Na__VideoStudio__PathVisualizer__Rebuild
    } from './Na__VideoStudio__Viewport__PathVisualizer.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Preview Controller
    // @delegate: ./Na__VideoStudio__Playback__PreviewController.js
    // ------------------------------------------------------------
    import {
        Na__VideoStudio__Preview__Play,
        Na__VideoStudio__Preview__Pause,
        Na__VideoStudio__Preview__Stop,
        Na__VideoStudio__Preview__JumpToKeyframe,
        Na__VideoStudio__Preview__IsPlaying,
        Na__VideoStudio__Preview__InvalidateTimeline,
        Na__VideoStudio__Preview__ReleaseModelLayers
    } from './Na__VideoStudio__Playback__PreviewController.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Bottom Timeline
    // The transport and the keyframe strip live there now, not in this panel.
    // @delegate: ./Na__VideoStudio__Timeline__Controls.js
    // ------------------------------------------------------------
    import {
        Na__VideoStudio__Timeline__SetActiveVideo,
        Na__VideoStudio__Timeline__Refresh,
        Na__VideoStudio__Timeline__SyncTransport
    } from './Na__VideoStudio__Timeline__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Timeline Keyframe Context Menu
    // @delegate: ./Na__VideoStudio__Timeline__ContextMenu.js
    // ------------------------------------------------------------
    import { Na__VideoStudio__Timeline__ContextMenu__Initialize } from './Na__VideoStudio__Timeline__ContextMenu.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Keyframe <-> Presentation Scene Conversions
    // @delegate: ./Na__VideoStudio__Convert__PresentationScenes.js
    // ------------------------------------------------------------
    import { Na__VideoStudio__Convert__Initialize } from './Na__VideoStudio__Convert__PresentationScenes.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Timeline Keyframe Thumbnails
    // @delegate: ./Na__VideoStudio__Timeline__Thumbnails.js
    // ------------------------------------------------------------
    import {
        Na__VideoStudio__Thumbnails__SetRenderContext,
        Na__VideoStudio__Thumbnails__SetSuspended
    } from './Na__VideoStudio__Timeline__Thumbnails.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Video Encoder
    // @delegate: ./Na__VideoStudio__Export__VideoEncoder.js
    // ------------------------------------------------------------
    import {
        Na__VideoStudio__Encoder__QUALITY_STOPS,
        Na__VideoStudio__Encoder__IsSupported,
        Na__VideoStudio__Encoder__GetUnsupportedReason,
        Na__VideoStudio__Encoder__ComputeBitrateMbps,
        Na__VideoStudio__Encoder__ResolveQualityIndex,
        Na__VideoStudio__Encoder__DownloadBlob,
        Na__VideoStudio__Encoder__ExportVideo
    } from './Na__VideoStudio__Export__VideoEncoder.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Navigation Mode Reporting
    // @delegate: ../10__NavigationAndCameras/Na__NavigationModes__Switcher.js
    // ------------------------------------------------------------
    import {
        Na__NavigationModes__GetActiveMode,
        Na__NavigationModes__GetModeLabel
    } from '../10__NavigationAndCameras/Na__NavigationModes__Switcher.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Walk and Fly Look Mode
    // ------------------------------------------------------------
    import { Na__FlyModeDesktop__SetDragLookEnabled  } from '../10__NavigationAndCameras/Na__Navmode__FlyMode__DesktopControls.js';
    import { Na__WalkModeDesktop__SetDragLookEnabled } from '../10__NavigationAndCameras/Na__Navmode__WalkMode__DesktopControls.js';
    // ------------------------------------------------------------

    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';

    // MODULE IMPORTS | Publish to ValeVision Theia
    // @delegate: ./Na__VideoStudio__Publish__Theia.js
    // ------------------------------------------------------------
    import { Na__AppUtils__GetProjectFolderFromUrl } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    import {
        Na__VsTheia__IsAvailable,
        Na__VsTheia__Spec,
        Na__VsTheia__Videos,
        Na__VsTheia__Sync,
        Na__VsTheia__AppUrl,
        Na__VsTheia__PlanFor,
        Na__VsTheia__PublishVideo,
        Na__VsTheia__SyncPayload
    } from './Na__VideoStudio__Publish__Theia.js';
    // @delegate: ../03__AppUtils/Na__AppUtils__ModelTabKeys__.js (the tool keys, from the 3D Model tab's hotkey file)
    import { Na__ModelKeys__TOOL, Na__ModelKeys__Matches } from '../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Element IDs
    // ------------------------------------------------------------
    const Na__VsDev__ItemId   = 'naVideoStudioItem';     // <-- Dev menu list item container
    const Na__VsDev__ToggleId = 'naVideoStudioToggle';   // <-- Submenu open/close button
    const Na__VsDev__PanelId  = 'naVideoStudioPanel';    // <-- Collapsible submenu panel
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Export Resolution Presets
    // ------------------------------------------------------------
    // MODULE CONSTANTS | Heavy Export Threshold
    // ------------------------------------------------------------
    // Above 4K the effect chain's render targets get large enough to be worth
    // warning about before someone commits to a long render.
    // ------------------------------------------------------------
    const Na__VsDev__HEAVY_EXPORT_PIXELS = 3840 * 2160;
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Keyboard Step for Travel Time Fields
    // ------------------------------------------------------------
    // Travel is dialled in whole seconds far more often than tenths, so the
    // arrow keys move a second at a time. Hold keeps the browser's own tenth
    // step, because a pause is usually a fraction of a second.
    // ------------------------------------------------------------
    const Na__VsDev__TRAVEL_ARROW_STEP_S = 1;
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Export Frame Rate Presets
    // ------------------------------------------------------------
    const Na__VsDev__FRAME_RATES = [24, 25, 30, 60];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Capture Keyframe Hotkey
    // ------------------------------------------------------------
    // Both hotkeys are active only while the Video Studio panel is open.
    // Space additionally requires Orbit mode: Fly binds Space to Ascend, and
    // flying around with the panel open to stamp waypoints is the core
    // workflow, so stealing it there would break the main use of the tool.
    // The keys themselves are tool keys of the 3D Model tab's hotkey file:
    // CaptureKeyframe (K, with or without Shift) and PlayPreview (Space).
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Runtime References
    // ------------------------------------------------------------
    let Na__VsDev__Renderer      = null;   // <-- Live WebGLRenderer
    let Na__VsDev__Scene         = null;   // <-- Three.js scene
    let Na__VsDev__Camera        = null;   // <-- Live perspective camera
    let Na__VsDev__Controls      = null;   // <-- OrbitControls instance
    let Na__VsDev__GetPipeline   = null;   // <-- Render pipeline state getter
    let Na__VsDev__ShowToast     = null;   // <-- Toast callback
    let Na__VsDev__ProjectCode   = null;   // <-- Project code resolved from the URL
    // ------------------------------------------------------------


    // MODULE VARIABLES | Panel State
    // ------------------------------------------------------------
    let Na__VsDev__PanelElement    = null;    // <-- Panel container being rendered into
    let Na__VsDev__ExpandedVideoId = null;    // <-- Video block currently expanded
    let Na__VsDev__IsExporting     = false;   // <-- Export in flight, locks conflicting controls
    let Na__VsDev__CancelRequested = false;   // <-- Cancel button pressed during an export
    // ------------------------------------------------------------


    // MODULE VARIABLES | Framing Overlay State
    // ------------------------------------------------------------
    // Viewing aids, not video data, so they live for the session rather than
    // being written into project.json.
    // ------------------------------------------------------------
    // Both default on: the export aspect is narrower than the viewport, so
    // without the mask you would be composing against a frame wider than the
    // video you are actually making.
    let Na__VsDev__SafeFrameOn = true;    // <-- Mask to the export aspect ratio
    let Na__VsDev__ThirdsOn    = true;    // <-- Rule of thirds grid inside the safe frame
    // ------------------------------------------------------------


    // MODULE VARIABLES | Sub-Section Expansion
    // ------------------------------------------------------------
    let Na__VsDev__AdvancedAnimOpen   = false;   // <-- Survives panel rebuilds
    let Na__VsDev__AdvancedLayersOpen = false;   // <-- Advanced Layer State list, same lifetime
    // ------------------------------------------------------------


    // MODULE VARIABLES | ValeVision Theia
    // ------------------------------------------------------------
    // What Theia said when the panel last opened: whether it is here, what it
    // wants rendered, and the videos it has. Fingerprints are worked out in the
    // background and say whether a published path has changed since.
    // ------------------------------------------------------------
    const Na__VsDev__Theia = { available: null, spec: null, videos: [] };
    const Na__VsDev__Fingerprints = new Map();   // <-- videoId -> 'sha256:...'
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small DOM Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Create an Element with Class, Text and Attributes
    // ------------------------------------------------------------
    function Na__VsDev__El(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined && text !== null) element.textContent = text;
        return element;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Labelled Row Wrapper
    // ------------------------------------------------------------
    function Na__VsDev__Row(labelText) {
        const row = Na__VsDev__El('div', 'na-vs-dev__row');
        if (labelText) row.appendChild(Na__VsDev__El('span', 'na-vs-dev__label', labelText));
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Select Input from Option Descriptors
    // ------------------------------------------------------------
    function Na__VsDev__Select(options, selectedValue) {
        const select = Na__VsDev__El('select', 'na-vs-dev__select');

        options.forEach((option) => {
            const element   = Na__VsDev__El('option', null, option.label);
            element.value   = String(option.value);
            if (String(option.value) === String(selectedValue)) element.selected = true;
            select.appendChild(element);
        });

        return select;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Range Slider
    // ------------------------------------------------------------
    function Na__VsDev__Slider(min, max, step, value) {
        const slider = Na__VsDev__El('input', 'na-vs-dev__slider');
        slider.type  = 'range';
        slider.min   = String(min);
        slider.max   = String(max);
        slider.step  = String(step);
        slider.value = String(value);
        return slider;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Number Input
    // ------------------------------------------------------------
    function Na__VsDev__NumberInput(value, min, max, step) {
        const input = Na__VsDev__El('input', 'na-vs-dev__input na-vs-dev__input--short');
        input.type  = 'number';
        input.min   = String(min);
        input.max   = String(max);
        input.step  = String(step);
        input.value = String(value);
        return input;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make Arrow Keys Step a Number Input by a Set Amount
    // ------------------------------------------------------------
    // Travel times are usually dialled in whole seconds, so holding the arrow
    // key should cover ground rather than crawl in tenths.  The input keeps
    // step="any" so a typed 0.1 stays perfectly valid; only the keyboard
    // increment is overridden, and it is handled here rather than left to the
    // browser so the amount is the same in every one.
    // ------------------------------------------------------------
    function Na__VsDev__AttachArrowStep(input, stepAmount, min, max, onCommit) {
        input.addEventListener('keydown', (event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;

            event.preventDefault();                                          // <-- Replace the browser's own step

            const direction = (event.key === 'ArrowUp') ? 1 : -1;
            const current   = parseFloat(input.value);
            const base      = Number.isFinite(current) ? current : min;

            // Snap to the step grid first, so nudging up from a typed 2.3 lands
            // on 3 rather than 3.3 and every later press stays on whole numbers.
            const snapped = (direction > 0)
                ? Math.floor(base / stepAmount + 1e-9) + 1
                : Math.ceil(base / stepAmount - 1e-9) - 1;

            const next = Math.min(max, Math.max(min, snapped * stepAmount));

            input.value = Number(next.toFixed(2)).toString();
            if (typeof onCommit === 'function') onCommit();
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Button
    // ------------------------------------------------------------
    function Na__VsDev__Button(label, modifier, title) {
        const button = Na__VsDev__El('button', `na-vs-dev__btn${modifier ? ` na-vs-dev__btn--${modifier}` : ''}`, label);
        button.type  = 'button';
        if (title) button.title = title;
        return button;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Derived Readout Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Summarise a Video's Duration, Frames and File Size
    // ------------------------------------------------------------
    function Na__VsDev__BuildVideoSummary(video) {
        const timeline = Na__VideoStudio__PathSampler__BuildTimeline(video);
        const keyCount = Na__VideoStudio__ProjectJson__GetSortedKeyframes(video).length;

        if (!timeline) {
            return { keyCount, durationMs: 0, frameCount: 0, megabytes: 0, text: `${keyCount} keyframes` };
        }

        const exportOptions = Na__VideoStudio__ProjectJson__GetExportOptions(video);
        const frameCount    = Math.max(1, Math.round((timeline.totalDurationMs / 1000) * exportOptions.fps));
        const seconds       = timeline.totalDurationMs / 1000;
        const megabytes     = (seconds * exportOptions.bitrateMbps) / 8;

        return {
            keyCount,
            durationMs : timeline.totalDurationMs,
            frameCount,
            megabytes,
            text : `${keyCount} keyframes  |  ${Na__VideoStudio__PathSampler__FormatDuration(timeline.totalDurationMs)}  |  ${frameCount} frames  |  ~${megabytes.toFixed(0)} MB`
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Refresh Every Summary Line Currently on Screen
    // ------------------------------------------------------------
    // Called after a value edit so the readouts stay honest without a full
    // panel rebuild stealing focus from the field being typed into.
    // ------------------------------------------------------------
    function Na__VsDev__RefreshSummaries() {
        if (!Na__VsDev__PanelElement) return;

        Na__VsDev__PanelElement.querySelectorAll('[data-vs-summary-for]').forEach((element) => {
            const video = Na__VideoStudio__ProjectJson__GetVideoById(element.dataset.vsSummaryFor);
            if (video) element.textContent = Na__VsDev__BuildVideoSummary(video).text;
        });
        Na__VsDev__QueueTheiaStatuses();                                     // <-- A published path may have just changed
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Drive the Framing Overlays from Current State
    // ------------------------------------------------------------
    // Reuses the Image Export safe frame and thirds grid rather than drawing a
    // second one, so the framing you judge in Video Studio is the same overlay
    // the still export uses.  The aspect string is passed as raw pixel
    // dimensions, e.g. '3240:2160', because the overlay only ever divides the
    // two numbers and that keeps the ratio exact for any resolution.
    //
    // This is the ONE place the overlay is decided.  It was previously applied
    // from the checkbox handler and from two of the ten paths that rebuild the
    // panel, so unfolding the menu, creating a video, or loading a saved one
    // left the toggles reading on with nothing drawn.  Making the overlay a
    // consequence of rendering rather than something each call site has to
    // remember removes that whole class of bug.
    //
    // Requires a video, because without one there is no aspect to frame, and
    // requires the panel to be open, so folding the menu does not leave
    // letterbox bars on screen with no visible way to clear them.
    // ------------------------------------------------------------
    function Na__VsDev__RefreshFramingOverlays() {
        const video = Na__VideoStudio__ProjectJson__GetVideoById(
            Na__VideoStudio__ProjectJson__GetActiveVideoId()
        );

        const shouldShow = Na__VsDev__IsPanelOpen()
                        && Na__VsDev__SafeFrameOn
                        && !!video;

        if (!shouldShow) {
            Na__UiFeature__UpdateViewportOverlays(null, false);
            return;
        }

        const exportOptions = Na__VideoStudio__ProjectJson__GetExportOptions(video);
        Na__UiFeature__UpdateViewportOverlays(`${exportOptions.width}:${exportOptions.height}`, true);
        Na__UiFeature__SetViewportOverlayThirds(Na__VsDev__ThirdsOn);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Push a Toast, When One Is Wired
    // ------------------------------------------------------------
    function Na__VsDev__Toast(message, isError) {
        if (typeof Na__VsDev__ShowToast === 'function') Na__VsDev__ShowToast(message, !!isError);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Mark the Data Dirty and Refresh Dependent Views
    // ------------------------------------------------------------
    function Na__VsDev__OnDataChanged(videoId) {
        Na__VideoStudio__Preview__InvalidateTimeline(videoId || null);        // <-- Cached timeline is now stale
        Na__VideoStudio__PathVisualizer__Rebuild();
        Na__VsDev__RefreshSummaries();
        Na__VideoStudio__Timeline__Refresh();                                // <-- Tile positions and the ruler both moved
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Keyframe Row Construction
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build One Keyframe Row
    // ------------------------------------------------------------
    function Na__VsDev__BuildKeyframeRow(video, keyframe, index, total) {
        const videoId    = video.VideoStudio__Video__Id;
        const keyframeId = keyframe.VideoStudio__Keyframe__Id;

        const row = Na__VsDev__El('div', 'na-vs-dev__key-row');

        // HEADER | Index badge, captured mode, and row actions
        const header = Na__VsDev__El('div', 'na-vs-dev__key-header');
        header.appendChild(Na__VsDev__El('span', 'na-vs-dev__key-index', String(index + 1)));
        // A waypoint inserted along the path carries its own name; everything
        // else is identified by the mode it is viewed in, which Go To lands in.
        const rowLabel = keyframe.VideoStudio__Keyframe__Label
                      || keyframe.VideoStudio__Keyframe__CapturedInMode
                      || 'Orbit';
        const labelSpan = Na__VsDev__El('span', 'na-vs-dev__key-mode', rowLabel);
        labelSpan.title = keyframe.VideoStudio__Keyframe__Label
            ? 'Inserted along the path, aim interpolated from its neighbours'
            : `Viewed in ${rowLabel} mode. Go To lands here in ${rowLabel}; change it from the timeline menu.`;
        header.appendChild(labelSpan);

        const goButton = Na__VsDev__Button('Go To', null, 'Snap the camera to this keyframe');
        goButton.addEventListener('click', () => {
            Na__VideoStudio__ProjectJson__SetActiveKeyframeId(keyframeId);
            Na__VideoStudio__Preview__JumpToKeyframe(keyframe);
            Na__VideoStudio__PathVisualizer__Rebuild();                      // <-- Highlight moves to this marker
        });
        header.appendChild(goButton);

        // UPDATE | Overwrite this shot with the current camera. The other half
        // of Go To: jump to a waypoint, nudge the view until it reads right,
        // then commit it without having to delete and recapture.
        const updateButton = Na__VsDev__Button('Update', null,
            'Overwrite this keyframe with the current camera view, including its lens');
        updateButton.addEventListener('click', () => {
            const before = Na__VideoStudio__UndoHistory__SnapshotKeyframe(keyframe);

            const captureFov     = Na__VsDev__ResolveCaptureFov();
            const cameraPosition = Na__VideoStudio__Camera__CaptureCurrentCameraState(Na__VsDev__Camera, captureFov);
            if (!cameraPosition) {
                Na__VsDev__Toast('Could not read the camera state.', true);
                return;
            }

            keyframe.VideoStudio__Keyframe__CameraPosition = cameraPosition;
            keyframe.VideoStudio__Keyframe__LensMm         = Math.round(Na__VideoStudio__PathSampler__FovToFocalMm(captureFov));
            keyframe.VideoStudio__Keyframe__CapturedInMode = Na__NavigationModes__GetModeLabel(Na__NavigationModes__GetActiveMode());

            Na__VideoStudio__UndoHistory__Record({
                videoId,
                keyframeId,
                before,
                after : Na__VideoStudio__UndoHistory__SnapshotKeyframe(keyframe),
                label : `Update waypoint ${index + 1}`
            });

            Na__VideoStudio__ProjectJson__SetActiveKeyframeId(keyframeId);
            Na__VsDev__OnDataChanged(videoId);
            Na__VsDev__RenderPanel();                                        // <-- Lens and mode labels both moved

            Na__VsDev__Toast(`Waypoint ${index + 1} updated to the current view.`);
        });
        header.appendChild(updateButton);

        const upButton = Na__VsDev__Button('▲', null, 'Move earlier');
        upButton.disabled = (index === 0);
        upButton.addEventListener('click', () => {
            if (Na__VideoStudio__ProjectJson__MoveKeyframe(videoId, keyframeId, -1)) {
                Na__VsDev__OnDataChanged(videoId);
                Na__VsDev__RenderPanel();
            }
        });
        header.appendChild(upButton);

        const downButton = Na__VsDev__Button('▼', null, 'Move later');
        downButton.disabled = (index === total - 1);
        downButton.addEventListener('click', () => {
            if (Na__VideoStudio__ProjectJson__MoveKeyframe(videoId, keyframeId, 1)) {
                Na__VsDev__OnDataChanged(videoId);
                Na__VsDev__RenderPanel();
            }
        });
        header.appendChild(downButton);

        const deleteButton = Na__VsDev__Button('Delete', 'danger', 'Remove this keyframe');
        deleteButton.addEventListener('click', async () => {
            const confirmed = await Na__AppUtils__ConfirmDialog__Show({
                title         : 'Delete Keyframe?',
                message       : `Keyframe ${index + 1} will be removed from "${video.VideoStudio__Video__Name}".`,
                confirmLabel  : 'Delete',
                isDestructive : true
            });
            if (!confirmed) return;

            Na__VideoStudio__ProjectJson__DeleteKeyframe(videoId, keyframeId);
            Na__VsDev__OnDataChanged(videoId);
            Na__VsDev__RenderPanel();
        });
        header.appendChild(deleteButton);

        row.appendChild(header);

        // FIELDS | Travel, Hold and Lens share one compact row. Three short
        // numbers on one line halves the height of a keyframe entry, which
        // matters a great deal on a ten-waypoint path.
        const isLast     = (index === total - 1);
        const travelRow  = Na__VsDev__El('div', 'na-vs-dev__key-fields');
        travelRow.appendChild(Na__VsDev__El('span', 'na-vs-dev__label', 'Travel'));
        const travelInput = Na__VsDev__NumberInput(
            (keyframe.VideoStudio__Keyframe__SegmentMs / 1000).toFixed(1),
            Na__VideoStudio__MIN_SEGMENT_MS / 1000,
            Na__VideoStudio__MAX_SEGMENT_MS / 1000,
            'any'                                                            // <-- Typed tenths stay valid
        );
        travelInput.disabled = isLast && !Na__VideoStudio__ProjectJson__GetPlaybackOptions(video).closedLoop;
        travelInput.title    = travelInput.disabled
            ? 'The final keyframe has nowhere to travel to on an open path'
            : 'Seconds to fly from this keyframe to the next. Arrow keys step whole seconds; type for tenths.';

        const commitTravel = () => {
            keyframe.VideoStudio__Keyframe__SegmentMs = Na__VideoStudio__ClampSegmentMs(parseFloat(travelInput.value) * 1000);
            travelInput.value = (keyframe.VideoStudio__Keyframe__SegmentMs / 1000).toFixed(1);
            Na__VsDev__OnDataChanged(videoId);
        };

        travelInput.addEventListener('change', commitTravel);
        Na__VsDev__AttachArrowStep(
            travelInput,
            Na__VsDev__TRAVEL_ARROW_STEP_S,
            Na__VideoStudio__MIN_SEGMENT_MS / 1000,
            Na__VideoStudio__MAX_SEGMENT_MS / 1000,
            commitTravel
        );
        travelRow.appendChild(travelInput);
        travelRow.appendChild(Na__VsDev__El('span', 'na-vs-dev__unit', 's'));

        // HOLD TIME | Seconds parked at this keyframe before moving on
        travelRow.appendChild(Na__VsDev__El('span', 'na-vs-dev__label', 'Hold'));
        const holdInput = Na__VsDev__NumberInput(
            (keyframe.VideoStudio__Keyframe__HoldMs / 1000).toFixed(1),
            Na__VideoStudio__MIN_HOLD_MS / 1000,
            Na__VideoStudio__MAX_HOLD_MS / 1000,
            0.1
        );
        holdInput.title = 'Seconds the camera sits still at this keyframe';
        holdInput.addEventListener('change', () => {
            keyframe.VideoStudio__Keyframe__HoldMs = Na__VideoStudio__ClampHoldMs(parseFloat(holdInput.value) * 1000);
            holdInput.value = (keyframe.VideoStudio__Keyframe__HoldMs / 1000).toFixed(1);
            Na__VsDev__OnDataChanged(videoId);
        });
        travelRow.appendChild(holdInput);
        travelRow.appendChild(Na__VsDev__El('span', 'na-vs-dev__unit', 's'));

        // LENS | Per-shot focal length, sharing the row with Travel and Hold.
        // Editing it rewrites the keyframe's stored FOV too, which is what the
        // sampler interpolates, so a pair of keyframes with different lenses
        // gives a dolly zoom for free.
        travelRow.appendChild(Na__VsDev__El('span', 'na-vs-dev__label', 'Lens'));

        const lensInput = Na__VsDev__NumberInput(
            Na__VideoStudio__ProjectJson__GetKeyframeLensMm(keyframe),
            Na__VideoStudio__MIN_LENS_MM,
            Na__VideoStudio__MAX_LENS_MM,
            1
        );
        lensInput.title = `Focal length for this shot, ${Na__VideoStudio__MIN_LENS_MM} to ${Na__VideoStudio__MAX_LENS_MM}mm on full frame. `
                        + 'Differing lenses between two keyframes produce a dolly zoom.';

        lensInput.addEventListener('change', () => {
            const raw     = parseFloat(lensInput.value);
            const fov     = Na__VideoStudio__PathSampler__FocalMmToFov(raw);
            const clamped = Na__VideoStudio__ProjectJson__SetKeyframeLens(videoId, keyframeId, raw, fov);
            if (clamped === null) return;

            lensInput.value = String(clamped);

            // LIVE PREVIEW | Only when the camera is actually sitting on this
            // keyframe, so editing a lens never yanks the view somewhere else.
            if (Na__VsDev__Camera && Na__VideoStudio__ProjectJson__GetActiveKeyframeId() === keyframeId) {
                Na__VsDev__Camera.fov = Na__VideoStudio__PathSampler__FocalMmToFov(clamped);
                Na__VsDev__Camera.updateProjectionMatrix();
                Na__RenderLoop__RequestRender();
            }

            Na__VsDev__OnDataChanged(videoId);
        });

        travelRow.appendChild(lensInput);
        travelRow.appendChild(Na__VsDev__El('span', 'na-vs-dev__unit', 'mm'));

        row.appendChild(travelRow);
        return row;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Playback and Export Section Construction
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Playback Settings Section for a Video
    // ------------------------------------------------------------
    function Na__VsDev__BuildPlaybackSection(video) {
        const videoId  = video.VideoStudio__Video__Id;
        const playback = Na__VideoStudio__ProjectJson__GetPlaybackOptions(video);
        const section  = Na__VsDev__El('div', 'na-vs-dev__section');

        section.appendChild(Na__VsDev__El('div', 'na-vs-dev__section-title', 'Playback'));

        // TRAVEL SPEED | Scales travel time only; holds stay as authored
        const speedRow    = Na__VsDev__Row('Speed');
        const speedSlider = Na__VsDev__Slider(Na__VideoStudio__MIN_SPEED, Na__VideoStudio__MAX_SPEED, 0.05, playback.speedMultiplier);
        const speedValue  = Na__VsDev__El('span', 'na-vs-dev__value', `${playback.speedMultiplier.toFixed(2)}x`);
        speedSlider.title = 'Scales travel time between keyframes. Hold times are absolute and are not affected.';

        speedSlider.addEventListener('input', () => {
            const speed = Na__VideoStudio__ClampSpeed(parseFloat(speedSlider.value));
            Na__VideoStudio__ProjectJson__SetPlaybackOption(videoId, 'VideoStudio__Playback__SpeedMultiplier', speed);
            speedValue.textContent = `${speed.toFixed(2)}x`;
            Na__VsDev__OnDataChanged(videoId);
        });
        speedRow.appendChild(speedSlider);
        speedRow.appendChild(speedValue);
        section.appendChild(speedRow);

        // DEFAULTS | Applied to newly captured keyframes
        const defaultsRow = Na__VsDev__Row('New key');

        const defaultTravel = Na__VsDev__NumberInput(
            (playback.defaultSegmentMs / 1000).toFixed(1),
            Na__VideoStudio__MIN_SEGMENT_MS / 1000, Na__VideoStudio__MAX_SEGMENT_MS / 1000,
            'any'                                                            // <-- Typed tenths stay valid
        );
        defaultTravel.title = 'Default travel time given to each newly captured keyframe. '
                            + 'Arrow keys step whole seconds; type for tenths.';

        const commitDefaultTravel = () => {
            const value = Na__VideoStudio__ClampSegmentMs(parseFloat(defaultTravel.value) * 1000);
            Na__VideoStudio__ProjectJson__SetPlaybackOption(videoId, 'VideoStudio__Playback__DefaultSegmentMs', value);
            defaultTravel.value = (value / 1000).toFixed(1);
        };

        defaultTravel.addEventListener('change', commitDefaultTravel);
        Na__VsDev__AttachArrowStep(
            defaultTravel,
            Na__VsDev__TRAVEL_ARROW_STEP_S,
            Na__VideoStudio__MIN_SEGMENT_MS / 1000,
            Na__VideoStudio__MAX_SEGMENT_MS / 1000,
            commitDefaultTravel
        );
        defaultsRow.appendChild(defaultTravel);
        defaultsRow.appendChild(Na__VsDev__El('span', 'na-vs-dev__unit', 's travel'));

        const defaultHold = Na__VsDev__NumberInput(
            (playback.defaultHoldMs / 1000).toFixed(1),
            Na__VideoStudio__MIN_HOLD_MS / 1000, Na__VideoStudio__MAX_HOLD_MS / 1000, 0.1
        );
        defaultHold.title = 'Default hold time given to each newly captured keyframe';
        defaultHold.addEventListener('change', () => {
            const value = Na__VideoStudio__ClampHoldMs(parseFloat(defaultHold.value) * 1000);
            Na__VideoStudio__ProjectJson__SetPlaybackOption(videoId, 'VideoStudio__Playback__DefaultHoldMs', value);
            defaultHold.value = (value / 1000).toFixed(1);
        });
        defaultsRow.appendChild(defaultHold);
        defaultsRow.appendChild(Na__VsDev__El('span', 'na-vs-dev__unit', 's hold'));

        section.appendChild(defaultsRow);

        // EASING | Applied across each leg, not each segment
        const easingRow    = Na__VsDev__Row('Easing');
        const easingSelect = Na__VsDev__Select(
            Na__VideoStudio__PathSampler__EASING_OPTIONS.map(o => ({ value: o.value, label: o.label })),
            playback.easing
        );
        easingSelect.title = 'Applied once across each run of keyframes between holds, so the camera does not stop at every waypoint';
        easingSelect.addEventListener('change', () => {
            Na__VideoStudio__ProjectJson__SetPlaybackOption(videoId, 'VideoStudio__Playback__Easing', easingSelect.value);
            Na__VsDev__OnDataChanged(videoId);
        });
        easingRow.appendChild(easingSelect);
        section.appendChild(easingRow);

        // CLOSED LOOP | Return to the first keyframe at the end
        const loopRow      = Na__VsDev__Row('Closed loop');
        const loopCheckbox = Na__VsDev__El('input', 'na-vs-dev__checkbox');
        loopCheckbox.type    = 'checkbox';
        loopCheckbox.checked = playback.closedLoop;
        loopCheckbox.title   = 'Fly back to the first keyframe at the end. Needs at least three keyframes.';
        loopCheckbox.addEventListener('change', () => {
            Na__VideoStudio__ProjectJson__SetPlaybackOption(videoId, 'VideoStudio__Playback__ClosedLoop', loopCheckbox.checked);
            Na__VsDev__OnDataChanged(videoId);
            Na__VsDev__RenderPanel();                                        // <-- The last row's travel field enables or disables
        });
        loopRow.appendChild(loopCheckbox);
        section.appendChild(loopRow);

        return section;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Animations Section for a Video
    // ------------------------------------------------------------
    // Whole-video settings. Proximity doors are owned by Walk and Fly, so
    // Video Studio has to switch them on for the run; this section decides
    // whether it does, and at what pace. Which stretches of the path actually
    // open doors is per keyframe: the Door Animation tick in the timeline
    // menu's Advanced Object Animation section.
    // ------------------------------------------------------------
    function Na__VsDev__BuildAnimationsSection(video) {
        const videoId  = video.VideoStudio__Video__Id;
        const playback = Na__VideoStudio__ProjectJson__GetPlaybackOptions(video);
        const section  = Na__VsDev__El('div', 'na-vs-dev__section');

        section.appendChild(Na__VsDev__El('div', 'na-vs-dev__section-title', 'Animations'));

        // ENABLED | Master switch for the whole video
        const animRow      = Na__VsDev__Row('Enabled');
        const animCheckbox = Na__VsDev__El('input', 'na-vs-dev__checkbox');
        animCheckbox.type    = 'checkbox';
        animCheckbox.checked = playback.animationsEnabled;
        animCheckbox.title   = 'Master switch for door animation in this video, preview and export. Doors only open '
                             + 'on keyframes ticked for Door Animation (right click a keyframe tile, Advanced Object '
                             + 'Animation); everywhere else they stay shut.';
        animCheckbox.addEventListener('change', () => {
            Na__VideoStudio__ProjectJson__SetPlaybackOption(videoId, 'VideoStudio__Playback__AnimationsEnabled', animCheckbox.checked);
            Na__VideoStudio__Preview__InvalidateTimeline(videoId);            // <-- Reload so preview picks the new setting up
        });
        animRow.appendChild(animCheckbox);
        section.appendChild(animRow);

        // WHERE DOORS OPEN | Said here as well as in the menu, because the
        // master switch alone no longer opens anything
        section.appendChild(Na__VsDev__El('div', 'na-vs-dev__note',
            'Doors only open on keyframes ticked for Door Animation: right click a keyframe on the timeline, '
          + 'Advanced Object Animation. A tick covers that keyframe and the travel on to the next.'));

        // ADVANCED | Collapsible, so the common case stays a single checkbox
        const advancedToggle = Na__VsDev__Button(
            `${Na__VsDev__AdvancedAnimOpen ? '▾' : '▸'}  Advanced Animation Settings`,
            null,
            'Fine control over how scene animations play during a video'
        );
        advancedToggle.classList.add('na-vs-dev__subsection-toggle');

        const advancedPanel = Na__VsDev__El('div', 'na-vs-dev__subsection');
        advancedPanel.style.display = Na__VsDev__AdvancedAnimOpen ? '' : 'none';

        advancedToggle.addEventListener('click', () => {
            Na__VsDev__AdvancedAnimOpen = !Na__VsDev__AdvancedAnimOpen;       // <-- Survives panel rebuilds
            advancedPanel.style.display = Na__VsDev__AdvancedAnimOpen ? '' : 'none';
            advancedToggle.textContent  = `${Na__VsDev__AdvancedAnimOpen ? '▾' : '▸'}  Advanced Animation Settings`;
        });

        section.appendChild(advancedToggle);

        // DOOR OPEN TIME | Seconds for a standard single-leaf door to swing.
        // Scales the animation clock, so every door slows together and a bifold
        // keeps its three-to-one relationship with a single leaf.
        const timeRow    = Na__VsDev__Row('Door time');
        const timeSlider = Na__VsDev__Slider(
            Na__VideoStudio__MIN_DOOR_SECONDS,
            Na__VideoStudio__MAX_DOOR_SECONDS,
            0.1,
            playback.doorOpenSeconds
        );
        const timeValue = Na__VsDev__El('span', 'na-vs-dev__value', `${playback.doorOpenSeconds.toFixed(1)}s`);
        timeSlider.title = 'Seconds for a single-leaf door to swing fully open. Double and bifold doors take '
                         + 'proportionally longer. Interactive Walk and Fly are unaffected.';

        timeSlider.addEventListener('input', () => {
            const seconds = Na__VideoStudio__ClampDoorSeconds(parseFloat(timeSlider.value));
            Na__VideoStudio__ProjectJson__SetPlaybackOption(videoId, 'VideoStudio__Playback__DoorOpenSeconds', seconds);
            timeValue.textContent = `${seconds.toFixed(1)}s`;
            Na__VideoStudio__Preview__InvalidateTimeline(videoId);            // <-- Next preview uses the new pace
        });

        timeRow.appendChild(timeSlider);
        timeRow.appendChild(timeValue);
        advancedPanel.appendChild(timeRow);

        // DETECTION DISTANCE | How close the camera gets before a door starts
        // opening. Wider means the door is already moving as you approach,
        // which reads better on a slow dolly than a door snapping open on top
        // of the camera.
        const configuredMm  = Na__VideoStudio__SceneAnimations__GetThresholdMm();
        const startDistance = Number.isFinite(playback.doorDistanceM)
            ? playback.doorDistanceM
            : Math.round((configuredMm / 1000) * 10) / 10;                    // <-- Falls back to the app config value

        const distRow    = Na__VsDev__Row('Detection');
        const distSlider = Na__VsDev__Slider(
            Na__VideoStudio__MIN_DOOR_DISTANCE_M,
            Na__VideoStudio__MAX_DOOR_DISTANCE_M,
            0.5,
            startDistance
        );
        const distValue = Na__VsDev__El('span', 'na-vs-dev__value', `${startDistance.toFixed(1)}m`);
        distSlider.title = 'How close the camera comes before a door begins to open. Untouched, this follows the '
                         + 'same distance Walk and Fly use.';

        distSlider.addEventListener('input', () => {
            const metres = Na__VideoStudio__ClampDoorDistanceM(parseFloat(distSlider.value));
            Na__VideoStudio__ProjectJson__SetPlaybackOption(videoId, 'VideoStudio__Playback__DoorDistanceM', metres);
            distValue.textContent = `${metres.toFixed(1)}m`;
            Na__VideoStudio__Preview__InvalidateTimeline(videoId);            // <-- Next preview uses the new distance
        });

        distRow.appendChild(distSlider);
        distRow.appendChild(distValue);
        advancedPanel.appendChild(distRow);

        advancedPanel.appendChild(Na__VsDev__El('div', 'na-vs-dev__note',
            'Doors are authored at 0.6s to suit clicking one open by hand, which is quick when a camera '
          + 'walks through. Opening earlier and slower reads better on a moving shot.'));

        section.appendChild(advancedPanel);
        return section;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Category Row in the Advanced Layer State List
    // ------------------------------------------------------------
    // Ticking a row does two things at once, deliberately: it writes the state
    // into this path's saved map AND switches the category in the live
    // viewport. Composing a shot means seeing what you are hiding, so the two
    // cannot sensibly be separated into a toggle and an apply step.
    // ------------------------------------------------------------
    function Na__VsDev__BuildLayerRow(videoId, category, savedVisibility, isLocked) {
        const hasOverride = Object.prototype.hasOwnProperty.call(savedVisibility, category.key);
        const isVisible   = hasOverride ? savedVisibility[category.key] : category.visible;

        const row = Na__VsDev__Row(category.label);
        row.classList.add('na-vs-dev__row--layer');                          // <-- Category names are long enough to need wrapping

        const checkbox = Na__VsDev__El('input', 'na-vs-dev__checkbox');
        checkbox.type     = 'checkbox';
        checkbox.checked  = isVisible;
        checkbox.disabled = isLocked;
        checkbox.title    = isLocked
            ? 'Switch this path\'s layer state on to edit it'
            : `Show ${category.label} in this path's preview and export`;

        checkbox.addEventListener('change', () => {
            Na__VideoStudio__ProjectJson__SetModelLayerVisibility(videoId, category.key, checkbox.checked);
            Na__ModelToggle__ApplySceneLayerVisibility({ [category.key]: checkbox.checked });  // <-- Viewport and Tools buttons follow
        });

        row.appendChild(checkbox);
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Model Layers Section for a Video
    // ------------------------------------------------------------
    // Layer visibility is otherwise global state owned by the Tools menu, which
    // makes it a property of the moment rather than of the path. A boundary or
    // a foreground building sitting across the lens on one route is wanted on
    // the next, and an export would happily render it because the exporter
    // borrows the live scene. This section pins a layer state to the path and
    // the preview and the exporter both honour it.
    // ------------------------------------------------------------
    function Na__VsDev__BuildModelLayersSection(video) {
        const videoId    = video.VideoStudio__Video__Id;
        const layers     = Na__VideoStudio__ProjectJson__GetModelLayerOptions(video);
        const categories = Na__ModelToggle__GetCategories();
        const section    = Na__VsDev__El('div', 'na-vs-dev__section');

        section.appendChild(Na__VsDev__El('div', 'na-vs-dev__section-title', 'Model Layers'));

        // ENABLED | Master switch. Off means this path renders whatever the
        // Tools panel is showing, which is how every video behaved before.
        const enabledRow      = Na__VsDev__Row('Enabled');
        const enabledCheckbox = Na__VsDev__El('input', 'na-vs-dev__checkbox');
        enabledCheckbox.type    = 'checkbox';
        enabledCheckbox.checked = layers.enabled;
        enabledCheckbox.title   = 'Pin this path\'s own model layer state. Preview and export both use it, '
                                + 'and the viewport goes back to how you had it when playback stops.';
        enabledCheckbox.addEventListener('change', () => {
            Na__VideoStudio__ProjectJson__SetModelLayersEnabled(videoId, enabledCheckbox.checked);

            // SEEDING | Switching on with nothing saved captures the view as it
            // stands, so the path starts from what is on screen rather than
            // from an empty map that silently does nothing.
            if (enabledCheckbox.checked && Object.keys(layers.visibility).length === 0) {
                Na__VideoStudio__ProjectJson__ReplaceModelLayerVisibility(videoId, Na__ModelToggle__CaptureVisibilityMap());
            }

            // SWITCHING OFF | This path no longer has an opinion, so anything a
            // preview hid on its behalf goes straight back on screen.
            if (!enabledCheckbox.checked) Na__VideoStudio__Preview__ReleaseModelLayers();

            Na__VsDev__AdvancedLayersOpen = enabledCheckbox.checked || Na__VsDev__AdvancedLayersOpen;
            Na__VsDev__RenderPanel();                                         // <-- Rows enable or disable with the switch
        });
        enabledRow.appendChild(enabledCheckbox);
        section.appendChild(enabledRow);

        // ADVANCED | Collapsible, so a path that does not need this stays a
        // single checkbox, matching how the Animations section reads.
        const advancedToggle = Na__VsDev__Button(
            `${Na__VsDev__AdvancedLayersOpen ? '▾' : '▸'}  Advanced Layer State`,
            null,
            'Choose which model layers this path shows'
        );
        advancedToggle.classList.add('na-vs-dev__subsection-toggle');

        const advancedPanel = Na__VsDev__El('div', 'na-vs-dev__subsection');
        advancedPanel.style.display = Na__VsDev__AdvancedLayersOpen ? '' : 'none';

        advancedToggle.addEventListener('click', () => {
            Na__VsDev__AdvancedLayersOpen = !Na__VsDev__AdvancedLayersOpen;   // <-- Survives panel rebuilds
            advancedPanel.style.display = Na__VsDev__AdvancedLayersOpen ? '' : 'none';
            advancedToggle.textContent  = `${Na__VsDev__AdvancedLayersOpen ? '▾' : '▸'}  Advanced Layer State`;
        });

        section.appendChild(advancedToggle);

        if (categories.length === 0) {
            advancedPanel.appendChild(Na__VsDev__El('div', 'na-vs-dev__empty',
                'Model layers appear here once the model has finished loading.'));
            section.appendChild(advancedPanel);
            return section;
        }

        // BULK ACTIONS | Capture the Tools panel wholesale, or push this path's
        // saved state back onto the view after hopping between paths.
        const bulkRow = Na__VsDev__El('div', 'na-vs-dev__actions');

        const captureButton = Na__VsDev__Button('Capture Current View', null,
            'Save exactly what the Tools menu is showing right now as this path\'s layer state');
        captureButton.disabled = !layers.enabled;
        captureButton.addEventListener('click', () => {
            Na__VideoStudio__ProjectJson__ReplaceModelLayerVisibility(videoId, Na__ModelToggle__CaptureVisibilityMap());
            Na__VsDev__RenderPanel();
            Na__VsDev__Toast('Layer state captured for this path.');
        });
        bulkRow.appendChild(captureButton);

        const applyButton = Na__VsDev__Button('Apply To View', null,
            'Switch the viewport to this path\'s saved layer state');
        applyButton.disabled = !layers.enabled;
        applyButton.addEventListener('click', () => {
            // READ FRESH | The rows above write straight into the saved map
            // without a rebuild, so the map captured when this button was drawn
            // may already be behind what the path actually holds.
            const current = Na__VideoStudio__ProjectJson__GetModelLayerOptions(
                Na__VideoStudio__ProjectJson__GetVideoById(videoId)
            );
            Na__ModelToggle__ApplySceneLayerVisibility(current.visibility);
            Na__VsDev__RenderPanel();
        });
        bulkRow.appendChild(applyButton);

        advancedPanel.appendChild(bulkRow);

        // CATEGORY ROWS | One per loaded model group, same labels as the Tools menu
        categories.forEach((category) => {
            advancedPanel.appendChild(
                Na__VsDev__BuildLayerRow(videoId, category, layers.visibility, !layers.enabled)
            );
        });

        advancedPanel.appendChild(Na__VsDev__El('div', 'na-vs-dev__note',
            'Unticking a layer hides it in the viewport now, and in this path\'s preview and exported video. '
          + 'Other paths keep their own state, and the viewport returns to how you had it when playback stops.'));

        section.appendChild(advancedPanel);
        return section;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Anti-Aliasing Section for a Video
    // ------------------------------------------------------------
    // Exports only: the viewport and the preview keep their single FXAA pass.
    // Switched on, each exported frame is rendered several times with the
    // camera shifted by a fraction of a pixel and the results are averaged,
    // which is what takes the steps out of long shallow lines. The Samples
    // switch only shows while the section is on, and the count stays saved
    // while it is off, so switching back on returns to the same count.
    // ------------------------------------------------------------
    function Na__VsDev__BuildAntiAliasSection(video) {
        const videoId       = video.VideoStudio__Video__Id;
        const exportOptions = Na__VideoStudio__ProjectJson__GetExportOptions(video);
        const section       = Na__VsDev__El('div', 'na-vs-dev__section');

        section.appendChild(Na__VsDev__El('div', 'na-vs-dev__section-title', 'Anti-Aliasing'));

        // ENABLED | Off exports each frame once, smoothed by FXAA alone
        const enabledRow      = Na__VsDev__Row('Enabled');
        const enabledCheckbox = Na__VsDev__El('input', 'na-vs-dev__checkbox');
        enabledCheckbox.type    = 'checkbox';
        enabledCheckbox.checked = exportOptions.antiAliasEnabled;
        enabledCheckbox.title   = 'Supersample every exported frame so shallow linework comes out smooth rather than '
                                + 'stepped. Off exports each frame once with FXAA only, as the viewport draws it.';
        enabledRow.appendChild(enabledCheckbox);
        section.appendChild(enabledRow);

        // SAMPLES | 4x, 8x and 16x as one switch
        const samplesRow   = Na__VsDev__Row('Samples');
        const samplesGroup = Na__VsDev__El('div', 'na-vs-dev__segmented');
        samplesGroup.setAttribute('role', 'group');
        samplesGroup.setAttribute('aria-label', 'Anti-aliasing samples per frame');

        const note    = Na__VsDev__El('div', 'na-vs-dev__note');
        const buttons = [];

        // HELPER | Light the chosen count and say what it costs
        const showSamples = (count) => {
            buttons.forEach((button) => {
                const isActive = (Number(button.dataset.samples) === count);
                button.classList.toggle('is-active', isActive);
                button.setAttribute('aria-pressed', String(isActive));
            });
            note.textContent = `Each exported frame is rendered ${count} times with the camera shifted by a fraction `
                             + `of a pixel, then averaged. Allow roughly ${count} times as long to export. `
                             + 'The viewport and preview are unchanged.';
        };

        Na__VideoStudio__ANTIALIAS_SAMPLE_COUNTS.forEach((count) => {
            const button = Na__VsDev__El('button', 'na-vs-dev__segment', `${count}x`);
            button.type            = 'button';
            button.title           = `Render each exported frame ${count} times and average them`;
            button.dataset.samples = String(count);
            button.addEventListener('click', () => {
                if (button.classList.contains('is-active')) return;          // <-- Already this count
                Na__VideoStudio__ProjectJson__SetExportOption(videoId, 'VideoStudio__Export__AntiAliasSamples', count);
                showSamples(count);
            });
            buttons.push(button);
            samplesGroup.appendChild(button);
        });

        samplesRow.appendChild(samplesGroup);
        section.appendChild(samplesRow);
        section.appendChild(note);

        // HELPER | The switch and its note only mean anything while this is on
        const showEnabled = (enabled) => {
            samplesRow.style.display = enabled ? '' : 'none';
            note.style.display       = enabled ? '' : 'none';
        };

        enabledCheckbox.addEventListener('change', () => {
            Na__VideoStudio__ProjectJson__SetExportOption(videoId, 'VideoStudio__Export__AntiAliasEnabled', enabledCheckbox.checked);
            showEnabled(enabledCheckbox.checked);
        });

        showSamples(exportOptions.antiAliasSamples);
        showEnabled(exportOptions.antiAliasEnabled);

        return section;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Export Settings Section for a Video
    // ------------------------------------------------------------
    function Na__VsDev__BuildExportSection(video) {
        const videoId       = video.VideoStudio__Video__Id;
        const exportOptions = Na__VideoStudio__ProjectJson__GetExportOptions(video);
        const section       = Na__VsDev__El('div', 'na-vs-dev__section');

        section.appendChild(Na__VsDev__El('div', 'na-vs-dev__section-title', 'Export'));

        // QUALITY READOUT | Shared by the resolution, frame rate and quality controls
        const qualityValue = Na__VsDev__El('span', 'na-vs-dev__value');

        // HELPER | Recompute and store the bitrate for the current selections
        const applyQuality = (qualityIndex) => {
            const current = Na__VideoStudio__ProjectJson__GetExportOptions(video);
            const mbps    = Na__VideoStudio__Encoder__ComputeBitrateMbps(current.width, current.height, current.fps, qualityIndex);
            const stop    = Na__VideoStudio__Encoder__QUALITY_STOPS.find(s => s.index === qualityIndex);

            Na__VideoStudio__ProjectJson__SetExportOption(videoId, 'VideoStudio__Export__BitrateMbps', mbps);
            qualityValue.textContent = `${stop ? stop.label : 'High'} (${mbps} Mbps)`;
            Na__VsDev__RefreshSummaries();
        };

        // PIXEL READOUT | Shared by the aspect and height dropdowns
        const pixelValue = Na__VsDev__El('span', 'na-vs-dev__note');

        // HELPER | Push a framing change through and refresh everything it feeds
        const applyFraming = (change) => {
            const result = Na__VideoStudio__ProjectJson__SetExportFraming(videoId, change);
            if (!result) return;

            pixelValue.textContent = `Output ${result.width} x ${result.height} pixels`;
            applyQuality(Number(qualitySlider.value));                       // <-- Bitrate follows the pixel count
            Na__VsDev__RefreshFramingOverlays();                             // <-- Safe frame follows the new aspect
        };

        // ASPECT RATIO | Height stays put and the width follows, so switching
        // ratio crops the sides rather than squashing the picture.
        const aspectRow    = Na__VsDev__Row('Aspect ratio');
        const aspectSelect = Na__VsDev__Select(
            Na__VideoStudio__ASPECT_RATIOS.map(r => ({ value: r.value, label: r.label })),
            exportOptions.aspect
        );
        aspectSelect.title = 'Vertical framing is identical across every ratio. A narrower ratio shows less to '
                           + 'the left and right; nothing is ever stretched to fit.';
        aspectSelect.addEventListener('change', () => applyFraming({ aspect: aspectSelect.value }));
        aspectRow.appendChild(aspectSelect);
        section.appendChild(aspectRow);

        // RESOLUTION | A height standard; the aspect above supplies the width
        const heightRow    = Na__VsDev__Row('Resolution');
        const heightSelect = Na__VsDev__Select(
            Na__VideoStudio__HEIGHT_STANDARDS.map(h => ({ value: h.height, label: h.label })),
            exportOptions.height
        );
        heightSelect.title = 'Vertical resolution. The width comes from the aspect ratio.';
        heightSelect.addEventListener('change', () => applyFraming({ height: Number(heightSelect.value) }));
        heightRow.appendChild(heightSelect);
        section.appendChild(heightRow);

        // FRAME RATE
        const fpsRow    = Na__VsDev__Row('Frame rate');
        const fpsSelect = Na__VsDev__Select(
            Na__VsDev__FRAME_RATES.map(f => ({ value: f, label: `${f} fps` })),
            exportOptions.fps
        );
        fpsSelect.addEventListener('change', () => {
            Na__VideoStudio__ProjectJson__SetExportOption(videoId, 'VideoStudio__Export__Fps', Number(fpsSelect.value));
            applyQuality(Number(qualitySlider.value));                       // <-- Bitrate is frame-rate-relative
        });
        fpsRow.appendChild(fpsSelect);
        section.appendChild(fpsRow);

        // QUALITY
        const startingQuality = Na__VideoStudio__Encoder__ResolveQualityIndex(
            exportOptions.width, exportOptions.height, exportOptions.fps, exportOptions.bitrateMbps
        );
        const qualityRow    = Na__VsDev__Row('Quality');
        const qualitySlider = Na__VsDev__Slider(1, Na__VideoStudio__Encoder__QUALITY_STOPS.length, 1, startingQuality);
        qualitySlider.addEventListener('input', () => applyQuality(Number(qualitySlider.value)));
        qualityRow.appendChild(qualitySlider);
        qualityRow.appendChild(qualityValue);
        section.appendChild(qualityRow);

        const startingStop = Na__VideoStudio__Encoder__QUALITY_STOPS.find(s => s.index === startingQuality);
        qualityValue.textContent = `${startingStop ? startingStop.label : 'High'} (${exportOptions.bitrateMbps} Mbps)`;

        pixelValue.textContent = `Output ${exportOptions.width} x ${exportOptions.height} pixels`;
        section.appendChild(pixelValue);

        // FRAMING AIDS | Letterbox the viewport to the export aspect so shots
        // are composed against the frame the video will actually have.
        const safeFrameRow      = Na__VsDev__Row('Safe frame');
        const safeFrameCheckbox = Na__VsDev__El('input', 'na-vs-dev__checkbox');
        safeFrameCheckbox.type    = 'checkbox';
        safeFrameCheckbox.checked = Na__VsDev__SafeFrameOn;
        safeFrameCheckbox.title   = 'Mask the viewport down to the export aspect ratio, so what you frame is what gets rendered.';
        safeFrameCheckbox.addEventListener('change', () => {
            Na__VsDev__SafeFrameOn = safeFrameCheckbox.checked;
            Na__VsDev__RefreshFramingOverlays();
            thirdsCheckbox.disabled = !Na__VsDev__SafeFrameOn;               // <-- Grid lives inside the frame
        });
        safeFrameRow.appendChild(safeFrameCheckbox);
        section.appendChild(safeFrameRow);

        const thirdsRow      = Na__VsDev__Row('Rule of thirds');
        const thirdsCheckbox = Na__VsDev__El('input', 'na-vs-dev__checkbox');
        thirdsCheckbox.type     = 'checkbox';
        thirdsCheckbox.checked  = Na__VsDev__ThirdsOn;
        thirdsCheckbox.disabled = !Na__VsDev__SafeFrameOn;
        thirdsCheckbox.title    = 'Composition grid drawn inside the safe frame. Needs the safe frame switched on.';
        thirdsCheckbox.addEventListener('change', () => {
            Na__VsDev__ThirdsOn = thirdsCheckbox.checked;
            Na__VsDev__RefreshFramingOverlays();
        });
        thirdsRow.appendChild(thirdsCheckbox);
        section.appendChild(thirdsRow);

        // EXPORT ACTION | Progress line, button, cancel
        const progressLine = Na__VsDev__El('div', 'na-vs-dev__progress', '');
        progressLine.style.display = 'none';

        const exportButton = Na__VsDev__Button('Export MP4', 'primary');
        const cancelButton = Na__VsDev__Button('Cancel', 'danger');
        cancelButton.style.display = 'none';

        const supportReason = Na__VideoStudio__Encoder__GetUnsupportedReason();
        if (supportReason) {
            exportButton.disabled = true;
            exportButton.title    = supportReason;
        }

        exportButton.addEventListener('click', () => {
            Na__VsDev__RunExport(video, exportButton, cancelButton, progressLine);
        });
        cancelButton.addEventListener('click', () => {
            Na__VsDev__CancelRequested = true;
            cancelButton.disabled      = true;
            progressLine.textContent   = 'Cancelling...';
        });

        const actions = Na__VsDev__El('div', 'na-vs-dev__actions');
        actions.appendChild(exportButton);
        actions.appendChild(cancelButton);
        section.appendChild(actions);
        section.appendChild(progressLine);

        if (supportReason) {
            section.appendChild(Na__VsDev__El('div', 'na-vs-dev__warning', supportReason));
        }

        return section;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | ValeVision Theia Section
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Library Folder of This Project (Theia's project id)
    // ------------------------------------------------------------
    function Na__VsDev__ProjectFolder() {
        return Na__AppUtils__GetProjectFolderFromUrl() || Na__VsDev__ProjectCode || Na__AppUtils__GetProjectCodeFromUrl();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Vale Date From an ISO Stamp (07-Oct-2026)
    // ------------------------------------------------------------
    function Na__VsDev__Date(iso) {
        const d = new Date(iso || '');
        if (isNaN(d.getTime())) return '';
        return `${String(d.getDate()).padStart(2, '0')}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}-${d.getFullYear()}`;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Every Path's Theia Text and Stamp, to Tell Whether a Merge Changed Any
    // ------------------------------------------------------------
    function Na__VsDev__TheiaSnapshot() {
        return JSON.stringify(Na__VideoStudio__ProjectJson__GetSortedVideos(null).map((v) =>
            [Na__VideoStudio__ProjectJson__GetTheiaMeta(v), Na__VideoStudio__ProjectJson__GetTheiaPublish(v)]));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does a Published Path Need Rendering Again? (null while not known)
    // ------------------------------------------------------------
    function Na__VsDev__TheiaStale(video) {
        const stamp = Na__VideoStudio__ProjectJson__GetTheiaPublish(video);
        if (!stamp) return true;
        if (stamp.legacy) return true;                                       // <-- The first build's two sizes: publishing again makes one file
        const now = Na__VsDev__Fingerprints.get(video.VideoStudio__Video__Id);
        if (!now) return null;
        return now !== stamp.fingerprint;                                    // <-- The export settings are in it: a new size is a change
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Status Line of One Path
    // ------------------------------------------------------------
    function Na__VsDev__TheiaStatusText(video) {
        if (Na__VsDev__Theia.available === false) return 'ValeVision Theia is not available on this server yet.';
        const stamp = Na__VideoStudio__ProjectJson__GetTheiaPublish(video);
        if (!stamp) return 'Not in Theia yet.';
        const stale = Na__VsDev__TheiaStale(video);
        const minutes = Na__VideoStudio__PathSampler__FormatDuration(stamp.durationMs || 0);
        const what = stamp.width ? `${stamp.quality} (${stamp.width} x ${stamp.height})` : stamp.quality;
        return `In Theia since ${Na__VsDev__Date(stamp.publishedIso)}: ${what}, ${minutes}. `
             + (stamp.legacy ? 'Published in two sizes by the first build: publish again to replace them with one file.'
                : stale === null ? 'Checking for changes…' : stale ? 'Changed since: publish again to update it.' : 'Up to date.');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What Publish to Theia Will Make of a Path (the note under the status)
    // ------------------------------------------------------------
    function Na__VsDev__TheiaPlanText(video) {
        const plan = Na__VsTheia__PlanFor(video, Na__VsDev__Theia.spec);
        if (plan.tooSmall) {
            return `This path renders at ${plan.width} x ${plan.height}. Theia needs at least ${plan.minimumHeight}p (${plan.minimumQuality}): `
                 + `set Resolution to ${plan.minimumHeight}p or above to publish it.`;
        }
        return `Publishing renders this path at its export settings, ${plan.width} x ${plan.height} (${plan.quality}), ${plan.fps} fps, `
             + `${plan.qualityLabel} quality, and uploads the one file as it renders. Nothing is downloaded.`;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Refresh Every Theia Status Line on Screen (after fingerprints arrive)
    // ------------------------------------------------------------
    async function Na__VsDev__RefreshTheiaStatuses() {
        const videos = Na__VideoStudio__ProjectJson__GetSortedVideos(null);
        for (const video of videos) {
            try { Na__VsDev__Fingerprints.set(video.VideoStudio__Video__Id, await Na__VideoStudio__ProjectJson__Fingerprint(video)); }
            catch (error) { /* crypto.subtle needs https or localhost: the status says checking */ }
        }
        if (!Na__VsDev__PanelElement) return;
        Na__VsDev__PanelElement.querySelectorAll('[data-vs-theia-for]').forEach((element) => {
            const video = Na__VideoStudio__ProjectJson__GetVideoById(element.dataset.vsTheiaFor);
            if (!video) return;
            element.textContent = Na__VsDev__TheiaStatusText(video);
            element.classList.toggle('is-stale', Na__VsDev__TheiaStale(video) === true && !!Na__VideoStudio__ProjectJson__GetTheiaPublish(video));
        });
        Na__VsDev__PanelElement.querySelectorAll('[data-vs-theia-plan-for]').forEach((element) => {
            const video = Na__VideoStudio__ProjectJson__GetVideoById(element.dataset.vsTheiaPlanFor);
            if (!video) return;
            element.textContent = Na__VsDev__TheiaPlanText(video);
            element.className = Na__VsTheia__PlanFor(video, Na__VsDev__Theia.spec).tooSmall ? 'na-vs-dev__warning' : 'na-vs-dev__note';
        });
        Na__VsDev__PanelElement.querySelectorAll('[data-vs-theia-publish-for]').forEach((button) => {
            const video = Na__VideoStudio__ProjectJson__GetVideoById(button.dataset.vsTheiaPublishFor);
            if (!video) return;
            button.disabled = Na__VsDev__IsExporting || Na__VsDev__Theia.available === false
                           || Na__VsTheia__PlanFor(video, Na__VsDev__Theia.spec).tooSmall || !!Na__VideoStudio__Encoder__GetUnsupportedReason();
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Refresh the Status Lines Once Edits Settle (fingerprints are cheap, the panel is not rebuilt)
    // ------------------------------------------------------------
    let Na__VsDev__TheiaStatusTimer = null;
    function Na__VsDev__QueueTheiaStatuses() {
        if (!Na__VsDev__Theia.available) return;                             // <-- Nothing published can be stale yet
        clearTimeout(Na__VsDev__TheiaStatusTimer);
        Na__VsDev__TheiaStatusTimer = setTimeout(() => { Na__VsDev__RefreshTheiaStatuses(); }, 400);
    }
    // ------------------------------------------------------------


    // FUNCTION | Ask Theia What It Has (on panel open, and after publishing)
    // ------------------------------------------------------------
    // The panel is rebuilt only when something it shows has changed (or when
    // forced, after a publish), so opening it never steals focus for nothing.
    // ------------------------------------------------------------
    async function Na__VsDev__RefreshTheia(force) {
        const folder = Na__VsDev__ProjectFolder();
        const before = JSON.stringify([Na__VsDev__Theia.available, Na__VsDev__Theia.spec && Na__VsDev__Theia.spec.minimumHeight]);
        let changed = 0;
        Na__VsDev__Theia.available = await Na__VsTheia__IsAvailable();
        if (Na__VsDev__Theia.available && folder) {
            try {
                Na__VsDev__Theia.spec = await Na__VsTheia__Spec();
                const answer = await Na__VsTheia__Videos(folder);
                Na__VsDev__Theia.videos = answer.videos || [];
                if (answer.audience === 'manager') {                         // <-- Only the full list may take a stamp away
                    changed = Na__VideoStudio__ProjectJson__ReconcileWithTheia(Na__VsDev__Theia.videos);
                }
                if (changed) console.log(`[VideoStudio] ${changed} path(s) brought into step with Theia.`);
            } catch (error) {
                console.warn('[VideoStudio] Theia could not be read:', error.message);
            }
        }
        const after = JSON.stringify([Na__VsDev__Theia.available, Na__VsDev__Theia.spec && Na__VsDev__Theia.spec.minimumHeight]);
        if ((force || changed || before !== after) && Na__VsDev__PanelElement && !Na__VsDev__IsExporting) Na__VsDev__RenderPanel();
        Na__VsDev__RefreshTheiaStatuses();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the ValeVision Theia Section for a Video
    // ------------------------------------------------------------
    // Title and Description are what clients read in Theia; they are kept in
    // step with Theia both ways. Scheme is the Theia folder it publishes into.
    // ------------------------------------------------------------
    function Na__VsDev__BuildTheiaSection(video) {
        const videoId = video.VideoStudio__Video__Id;
        const meta    = Na__VideoStudio__ProjectJson__GetTheiaMeta(video);
        const section = Na__VsDev__El('div', 'na-vs-dev__section na-vs-dev__section--theia');
        section.appendChild(Na__VsDev__El('div', 'na-vs-dev__section-title', 'ValeVision Theia'));

        // TITLE | Clients see this; blank means the path's name
        const titleInput = Na__VsDev__El('input', 'na-vs-dev__input na-vs-dev__input--wide');
        titleInput.type        = 'text';
        titleInput.maxLength   = 140;
        titleInput.value       = meta.ownTitle;
        titleInput.placeholder = `Title for clients (blank: "${video.VideoStudio__Video__Name}")`;
        titleInput.title       = 'The title clients see in ValeVision Theia. Kept in step with Theia: an edit there comes back here.';
        titleInput.addEventListener('change', () => { Na__VideoStudio__ProjectJson__SetTheiaMeta(videoId, { title: titleInput.value }); });
        section.appendChild(titleInput);

        // DESCRIPTION | A sentence or two
        const textInput = Na__VsDev__El('textarea', 'na-vs-dev__input na-vs-dev__input--wide na-vs-dev__textarea');
        textInput.rows        = 3;
        textInput.maxLength   = 4000;
        textInput.value       = meta.description;
        textInput.placeholder = 'Description for clients: a sentence or two';
        textInput.addEventListener('change', () => { Na__VideoStudio__ProjectJson__SetTheiaMeta(videoId, { description: textInput.value }); });
        section.appendChild(textInput);

        // SCHEME | The Theia folder (Videos__Scheme-01 ...)
        const schemeRow = Na__VsDev__Row('Scheme');
        const schemes = Na__VideoStudio__THEIA_SCHEMES.includes(meta.scheme) ? Na__VideoStudio__THEIA_SCHEMES : [meta.scheme, ...Na__VideoStudio__THEIA_SCHEMES];
        const schemeSelect = Na__VsDev__Select(schemes.map((s) => ({ value: s, label: s.replace(/-/g, ' ') })), meta.scheme);
        schemeSelect.title = 'Theia groups a project\'s videos by scheme. Takes effect when the path is next published.';
        schemeSelect.addEventListener('change', () => Na__VideoStudio__ProjectJson__SetTheiaScheme(videoId, schemeSelect.value));
        schemeRow.appendChild(schemeSelect);
        section.appendChild(schemeRow);

        // STATUS | Published or not, changed since or not
        const status = Na__VsDev__El('div', 'na-vs-dev__theia-status', Na__VsDev__TheiaStatusText(video));
        status.dataset.vsTheiaFor = videoId;
        section.appendChild(status);

        // WHAT PUBLISHING MAKES | One file at the path's export settings; below 2K it cannot go
        const plan = Na__VsTheia__PlanFor(video, Na__VsDev__Theia.spec);
        const planNote = Na__VsDev__El('div', plan.tooSmall ? 'na-vs-dev__warning' : 'na-vs-dev__note', Na__VsDev__TheiaPlanText(video));
        planNote.dataset.vsTheiaPlanFor = videoId;
        section.appendChild(planNote);

        // ACTIONS
        const actions = Na__VsDev__El('div', 'na-vs-dev__actions');
        const publishButton = Na__VsDev__Button('Publish to Theia', 'primary', 'Render this path at its export settings and publish it to ValeVision Theia');
        publishButton.dataset.vsTheiaPublishFor = videoId;
        publishButton.disabled = Na__VsDev__Theia.available === false || plan.tooSmall || !!Na__VideoStudio__Encoder__GetUnsupportedReason();
        publishButton.addEventListener('click', () => Na__VsDev__RunPublish([video], { syncAfter: true }));
        actions.appendChild(publishButton);
        if (Na__VideoStudio__ProjectJson__GetTheiaPublish(video)) {
            const openButton = Na__VsDev__Button('Open in Theia', null, 'Open this video in ValeVision Theia (a new tab)');
            openButton.addEventListener('click', () => window.open(Na__VsTheia__AppUrl(Na__VsDev__ProjectFolder(), videoId), '_blank', 'noopener'));
            actions.appendChild(openButton);
        }
        section.appendChild(actions);
        return section;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Export Execution
// -----------------------------------------------------------------------------

    // FUNCTION | Run an Export End to End with Progress and Cancellation
    // ------------------------------------------------------------
    async function Na__VsDev__RunExport(video, exportButton, cancelButton, progressLine) {
        if (Na__VsDev__IsExporting) return;                                  // <-- One export at a time

        if (Na__VideoStudio__Preview__IsPlaying()) {
            Na__VideoStudio__Preview__Stop();                                // <-- Preview must not fight for the camera
        }

        const summary = Na__VsDev__BuildVideoSummary(video);
        if (summary.keyCount < 1) {
            Na__VsDev__Toast('Capture at least one keyframe before exporting.', true);
            return;
        }

        const exportOptions = Na__VideoStudio__ProjectJson__GetExportOptions(video);
        const isHeavy       = (exportOptions.width * exportOptions.height) > Na__VsDev__HEAVY_EXPORT_PIXELS;
        const samples       = exportOptions.antiAliasSamples;

        const confirmed = await Na__AppUtils__ConfirmDialog__Show({
            title         : 'Export MP4?',
            message       : `"${video.VideoStudio__Video__Name}" is ${Na__VideoStudio__PathSampler__FormatDuration(summary.durationMs)} `
                          + `and ${summary.frameCount} frames at ${exportOptions.width} x ${exportOptions.height}. `
                          + 'Rendering runs frame by frame, so it will take longer than the clip itself.'
                          + (exportOptions.antiAliasEnabled
                              ? ` With ${samples}x anti-aliasing every frame is rendered ${samples} times, so the export takes roughly ${samples} times as long.`
                              : '')
                          + (isHeavy
                              ? ' At this resolution the render targets are large and not every machine has an H.264 encoder '
                                + 'that goes above 4K, so drop to 4K if the export refuses to start.'
                              : ''),
            confirmLabel  : 'Export',
            isDestructive : false
        });
        if (!confirmed) return;

        Na__VsDev__IsExporting     = true;
        Na__VsDev__CancelRequested = false;

        // THUMBNAILS | The export is about to resize the renderer and drive the
        // camera itself. A timeline still burst landing in the middle of that
        // would capture an export frame and hand back the wrong camera, so the
        // strip stops asking for stills until the renderer is given back.
        Na__VideoStudio__Thumbnails__SetSuspended(true);

        exportButton.disabled      = true;
        cancelButton.disabled      = false;
        cancelButton.style.display = '';
        progressLine.style.display = '';
        progressLine.textContent   = 'Rendering. Watch the overlay for progress.';

        // OVERLAY | The same spinner the image export uses, in opaque mode. The
        // renderer is about to be resized and driven hundreds of times, which is
        // not something worth watching, so the viewport is covered for the
        // duration and every step is reported under the spinner instead.
        const overlay = Na__AppUtils__LoadingOverlay__Create({
            actionButton : exportButton,
            opaque       : true
        });
        overlay.show('Preparing export...');

        await Na__ExportYield__NextPaint();                                  // <-- Let the overlay paint before the heavy work

        try {
            const result = await Na__VideoStudio__Encoder__ExportVideo({
                video,
                renderer : Na__VsDev__Renderer,
                scene    : Na__VsDev__Scene,
                camera   : Na__VsDev__Camera,
                controls : Na__VsDev__Controls,
                getRenderPipelineState : Na__VsDev__GetPipeline,
                onProgress   : ({ percent, message, detail }) => {
                    overlay.setStatus(detail ? `${message}\n${detail}` : `${message}`);
                    progressLine.textContent = `${percent}%  ${message}`;
                },
                shouldCancel : () => Na__VsDev__CancelRequested
            });

            Na__VideoStudio__Encoder__DownloadBlob(result.blob, result.filename);

            const megabytes = (result.blob.size / (1024 * 1024)).toFixed(1);
            progressLine.textContent = `Saved ${result.filename} (${megabytes} MB)`;
            overlay.dismiss(`Saved ${result.filename}\n${megabytes} MB`, false, 2500, null);
            Na__VsDev__Toast(`Exported ${result.filename} (${megabytes} MB).`);

        } catch (error) {
            const wasCancelled = /cancelled/i.test(error.message || '');
            const summary      = wasCancelled ? 'Export cancelled.' : `Export failed: ${error.message}`;

            progressLine.textContent = summary;
            overlay.dismiss(summary, !wasCancelled, wasCancelled ? 1200 : 4000, null);
            Na__VsDev__Toast(summary, !wasCancelled);
            if (!wasCancelled) console.error('[VideoStudio] Export failed:', error);

        } finally {
            Na__VideoStudio__Thumbnails__SetSuspended(false);                // <-- Renderer is ours again; stale stills refresh

            Na__VsDev__IsExporting     = false;
            Na__VsDev__CancelRequested = false;
            exportButton.disabled      = !!Na__VideoStudio__Encoder__GetUnsupportedReason();
            cancelButton.style.display = 'none';
            cancelButton.disabled      = false;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Publish Paths to ValeVision Theia, With Progress and Cancellation
    // ------------------------------------------------------------
    // videos: the paths to render, in order. options: { syncAfter, applyOrder,
    // removeIds, confirmed }. Saves the Video Studio settings first, so the
    // record holds the paths and titles being published.
    // ------------------------------------------------------------
    async function Na__VsDev__RunPublish(videos, options) {
        const opts = options || {};
        if (Na__VsDev__IsExporting) return;
        const folder = Na__VsDev__ProjectFolder();
        if (!folder) { Na__VsDev__Toast('No project loaded.', true); return; }
        if (Na__VideoStudio__Preview__IsPlaying()) Na__VideoStudio__Preview__Stop();

        let spec;
        try {
            spec = await Na__VsTheia__Spec();
            Na__VsDev__Theia.spec = spec;
        } catch (error) {
            Na__VsDev__Toast(error.message, true);
            return;
        }
        const empty = videos.filter((v) => Na__VsDev__BuildVideoSummary(v).keyCount < 1);
        if (empty.length) {
            Na__VsDev__Toast(`"${empty[0].VideoStudio__Video__Name}" has no keyframes to render.`, true);
            return;
        }

        const small = videos.find((v) => Na__VsTheia__PlanFor(v, spec).tooSmall);
        if (small) {
            Na__VsDev__Toast(`"${Na__VideoStudio__ProjectJson__GetTheiaMeta(small).title}" is set below ${spec.minimumQuality || '2K'}: raise its Resolution to publish it.`, true);
            return;
        }

        if (!opts.confirmed && videos.length) {
            const first = videos[0];
            const plan = Na__VsTheia__PlanFor(first, spec);
            const frames = videos.reduce((sum, v) => sum + Na__VsDev__BuildVideoSummary(v).frameCount, 0);
            const antiAlias = videos.map((v) => Na__VideoStudio__ProjectJson__GetExportOptions(v)).filter((o) => o.antiAliasEnabled);
            const samples = antiAlias.length ? Math.max(...antiAlias.map((o) => o.antiAliasSamples)) : 1;
            const confirmed = await Na__AppUtils__ConfirmDialog__Show({
                title         : videos.length === 1 ? 'Publish to Theia?' : `Publish ${videos.length} paths to Theia?`,
                message       : `${videos.map((v) => `"${Na__VideoStudio__ProjectJson__GetTheiaMeta(v).title}"`).join(', ')} `
                              + (videos.length === 1
                                  ? `will be rendered at its export settings, ${plan.width} x ${plan.height} (${plan.quality}) at ${plan.fps} fps, `
                                  : 'will each be rendered at their own export settings, ')
                              + `${frames} frames in all, and uploaded to ValeVision Theia as it renders: one file per path. `
                              + (samples > 1 ? `With ${samples}x anti-aliasing every frame is rendered ${samples} times, so allow roughly ${samples} times as long. ` : '')
                              + 'It takes longer than the clips themselves: keep this tab open. A video already in Theia is replaced.',
                confirmLabel  : 'Publish',
                isDestructive : false
            });
            if (!confirmed) return;
        }

        // SAVE FIRST | The record should hold what is being published
        const saveButton = Na__VsDev__PanelElement ? Na__VsDev__PanelElement.querySelector('[data-vs-save]') : null;
        if (saveButton && !(await Na__VsDev__SaveToProject(saveButton, { quiet: true, noSync: true }))) return;

        Na__VsDev__IsExporting     = true;
        Na__VsDev__CancelRequested = false;
        Na__VideoStudio__Thumbnails__SetSuspended(true);
        const overlay = Na__AppUtils__LoadingOverlay__Create({ opaque: true });
        overlay.show('Preparing to publish to Theia...');
        await Na__ExportYield__NextPaint();

        const cancelBar = Na__VsDev__El('div', 'na-vs-dev__publish-cancel');
        const cancelButton = Na__VsDev__Button('Cancel publishing', 'danger');
        cancelButton.addEventListener('click', () => { Na__VsDev__CancelRequested = true; cancelButton.disabled = true; cancelButton.textContent = 'Cancelling…'; });
        cancelBar.appendChild(cancelButton);
        document.body.appendChild(cancelBar);

        const render = { renderer: Na__VsDev__Renderer, scene: Na__VsDev__Scene, camera: Na__VsDev__Camera,
                         controls: Na__VsDev__Controls, getRenderPipelineState: Na__VsDev__GetPipeline };
        let published = 0;
        try {
            for (let i = 0; i < videos.length; i++) {
                const video = videos[i];
                const label = videos.length > 1 ? ` (${i + 1} of ${videos.length})` : '';
                const title = Na__VideoStudio__ProjectJson__GetTheiaMeta(video).title;
                await Na__VsTheia__PublishVideo({
                    video, projectFolder: folder, spec, render,
                    shouldCancel : () => Na__VsDev__CancelRequested,
                    onProgress   : ({ percent, message, detail }) => {
                        overlay.setStatus(`Publishing "${title}" to Theia${label}: ${percent}%\n${message}${detail ? `\n${detail}` : ''}`);
                    }
                });
                published++;
            }
            if (opts.syncAfter || opts.applyOrder || (opts.removeIds && opts.removeIds.length)) {
                overlay.setStatus('Syncing titles and order with Theia...');
                await Na__VsTheia__Sync(folder, Na__VsTheia__SyncPayload(!!opts.applyOrder, opts.removeIds || []));
            }
            const done = published ? `Published ${published} video${published === 1 ? '' : 's'} to Theia.` : 'Theia is in step.';
            overlay.dismiss(done, false, 2500, null);
            Na__VsDev__Toast(done);
        } catch (error) {
            const cancelled = /cancelled/i.test(error.message || '');
            const summary = cancelled ? 'Publishing cancelled. Nothing was changed in Theia for the video in progress.'
                                      : `Publishing failed: ${error.message}`;
            overlay.dismiss(summary, !cancelled, cancelled ? 1500 : 6000, null);
            Na__VsDev__Toast(summary, !cancelled);
            if (!cancelled) console.error('[VideoStudio] Publish failed:', error);
        } finally {
            cancelBar.remove();
            Na__VideoStudio__Thumbnails__SetSuspended(false);
            Na__VsDev__IsExporting     = false;
            Na__VsDev__CancelRequested = false;
            Na__VsDev__RefreshTheia(true);                                   // <-- Stamps, titles and statuses as Theia now has them
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Publish & Sync All: render what changed, sync every title and the order
    // ------------------------------------------------------------
    async function Na__VsDev__PublishAll() {
        const withKeys = Na__VideoStudio__ProjectJson__GetSortedVideos(null).filter((v) => Na__VsDev__BuildVideoSummary(v).keyCount > 0);
        if (!withKeys.length) { Na__VsDev__Toast('No path has keyframes to publish yet.', true); return; }
        if (!Na__VsDev__Theia.spec) {
            try { Na__VsDev__Theia.spec = await Na__VsTheia__Spec(); }
            catch (error) { Na__VsDev__Toast(error.message, true); return; }
        }
        const tooSmall = withKeys.filter((v) => Na__VsTheia__PlanFor(v, Na__VsDev__Theia.spec).tooSmall);
        const videos = withKeys.filter((v) => !tooSmall.includes(v));
        if (!videos.length) { Na__VsDev__Toast(`Every path is set below ${Na__VsDev__Theia.spec.minimumQuality || '2K'}: raise their Resolution to publish them.`, true); return; }
        await Na__VsDev__RefreshTheiaStatuses();
        const stale = videos.filter((v) => Na__VsDev__TheiaStale(v) !== false);
        const fresh = videos.filter((v) => Na__VsDev__TheiaStale(v) === false);
        const pathIds = new Set(Na__VideoStudio__ProjectJson__GetSortedVideos(null).map((v) => v.VideoStudio__Video__Id));
        const orphans = (Na__VsDev__Theia.videos || []).filter((v) => v.source === 'ValeVision3D' && v.sourceVideoId && !pathIds.has(v.sourceVideoId));
        const name = (v) => `"${Na__VideoStudio__ProjectJson__GetTheiaMeta(v).title}"`;

        let toRender = stale;
        if (!stale.length) {
            const again = await Na__AppUtils__ConfirmDialog__Show({
                title         : 'Theia is up to date',
                message       : `Every path is already in Theia as it is now (${fresh.map(name).join(', ')}). Titles, descriptions and the order will be synced. `
                              + 'Render every path again anyway?',
                confirmLabel  : 'Render all again',
                isDestructive : false
            });
            toRender = again ? videos : [];
        } else {
            const go = await Na__AppUtils__ConfirmDialog__Show({
                title         : 'Publish & Sync All to Theia?',
                message       : `To render and publish (new or changed): ${stale.map(name).join(', ')}. `
                              + (fresh.length ? `Up to date, titles only: ${fresh.map(name).join(', ')}. ` : '')
                              + (tooSmall.length ? `Set below ${Na__VsDev__Theia.spec.minimumQuality || '2K'}, left out: ${tooSmall.map(name).join(', ')}. ` : '')
                              + 'Theia will then show the videos in the Video Studio\'s order. Rendering takes longer than the clips: keep this tab open.',
                confirmLabel  : 'Publish & Sync',
                isDestructive : false
            });
            if (!go) return;
        }

        let removeIds = [];
        if (orphans.length) {
            const remove = await Na__AppUtils__ConfirmDialog__Show({
                title         : 'Remove videos from Theia?',
                message       : `Theia still has ${orphans.length} video${orphans.length === 1 ? '' : 's'} from paths that no longer exist here: `
                              + `${orphans.map((v) => `"${v.title}"`).join(', ')}. Remove ${orphans.length === 1 ? 'it' : 'them'} from Theia? Their files are deleted from the server.`,
                confirmLabel  : 'Remove',
                isDestructive : true
            });
            if (remove) removeIds = orphans.map((v) => v.sourceVideoId);
        }
        await Na__VsDev__RunPublish(toRender, { confirmed: true, syncAfter: true, applyOrder: true, removeIds });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Video Block Construction
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build One Collapsible Video Block
    // ------------------------------------------------------------
    function Na__VsDev__BuildVideoBlock(video) {
        const videoId    = video.VideoStudio__Video__Id;
        const isExpanded = (Na__VsDev__ExpandedVideoId === videoId);

        const block = Na__VsDev__El('div', `na-vs-dev__video${isExpanded ? ' is-expanded' : ''}`);

        // HEADER | Expand toggle, name field, delete
        const header = Na__VsDev__El('div', 'na-vs-dev__video-header');

        const expandButton = Na__VsDev__Button(isExpanded ? '▾' : '▸', null, 'Show this video\'s controls');
        expandButton.classList.add('na-vs-dev__expand');
        expandButton.addEventListener('click', () => {
            Na__VideoStudio__Preview__ReleaseModelLayers();                  // <-- This path's hidden layers do not follow the next one
            Na__VideoStudio__SceneAnimations__ReleaseLandingDoors();         // <-- Nor does a door hold from one of its keyframes
            Na__VsDev__ExpandedVideoId = isExpanded ? null : videoId;
            Na__VideoStudio__ProjectJson__SetActiveVideoId(Na__VsDev__ExpandedVideoId);
            Na__VideoStudio__ProjectJson__SetActiveKeyframeId(null);
            Na__VideoStudio__UndoHistory__Clear('active video changed');     // <-- History belongs to one path
            Na__VideoStudio__PathVisualizer__Rebuild();                      // <-- Overlay follows the expanded video
            Na__VsDev__RefreshFramingOverlays();                             // <-- Safe frame follows its aspect too
            Na__VsDev__RenderPanel();
        });
        header.appendChild(expandButton);

        const nameInput = Na__VsDev__El('input', 'na-vs-dev__input');
        nameInput.type  = 'text';
        nameInput.value = video.VideoStudio__Video__Name;
        nameInput.title = 'Used in the exported filename';
        nameInput.addEventListener('change', () => {
            video.VideoStudio__Video__Name = nameInput.value.trim() || video.VideoStudio__Video__Name;
            nameInput.value = video.VideoStudio__Video__Name;
        });
        header.appendChild(nameInput);

        const deleteButton = Na__VsDev__Button('Delete', 'danger', 'Delete this video path');
        deleteButton.addEventListener('click', async () => {
            const confirmed = await Na__AppUtils__ConfirmDialog__Show({
                title         : 'Delete Video Path?',
                message       : `"${video.VideoStudio__Video__Name}" and all of its keyframes will be removed. `
                              + 'Nothing is written to project.json until you press Save Video Settings.',
                confirmLabel  : 'Delete',
                isDestructive : true
            });
            if (!confirmed) return;

            if (Na__VsDev__ExpandedVideoId === videoId) Na__VsDev__ExpandedVideoId = null;
            Na__VideoStudio__ProjectJson__DeleteVideo(videoId);
            Na__VsDev__OnDataChanged(videoId);
            Na__VsDev__RenderPanel();
        });
        header.appendChild(deleteButton);

        block.appendChild(header);

        // SUMMARY | Keyframe count, duration, frame count, estimated size
        const summary = Na__VsDev__El('div', 'na-vs-dev__summary', Na__VsDev__BuildVideoSummary(video).text);
        summary.dataset.vsSummaryFor = videoId;
        block.appendChild(summary);

        if (!isExpanded) return block;

        // BODY | Everything below only exists while the block is expanded.
        // There is no transport here any more: Play, Stop, the clock and the
        // playhead all live on the bottom timeline, which is up whenever this
        // block is expanded and shows the keyframes as pictures rather than as
        // an unlabelled slider.
        const captureButton = Na__VsDev__Button('Capture Keyframe  (K or Shift+K)', 'primary',
            'Record the current camera position and orientation as the next keyframe');
        captureButton.addEventListener('click', () => Na__VsDev__CaptureKeyframe());

        const captureRow = Na__VsDev__El('div', 'na-vs-dev__actions');
        captureRow.appendChild(captureButton);
        block.appendChild(captureRow);

        // KEYFRAME LIST
        const keyframes = Na__VideoStudio__ProjectJson__GetSortedKeyframes(video);
        const listTitle = Na__VsDev__El('div', 'na-vs-dev__section-title', `Keyframes (${keyframes.length})`);
        block.appendChild(listTitle);

        if (keyframes.length === 0) {
            block.appendChild(Na__VsDev__El('div', 'na-vs-dev__empty',
                'Fly or walk to your first shot, then press Capture Keyframe.'));
        } else {
            const list = Na__VsDev__El('div', 'na-vs-dev__key-list');
            keyframes.forEach((keyframe, index) => {
                list.appendChild(Na__VsDev__BuildKeyframeRow(video, keyframe, index, keyframes.length));
            });
            block.appendChild(list);
        }

        block.appendChild(Na__VsDev__BuildPlaybackSection(video));
        block.appendChild(Na__VsDev__BuildAnimationsSection(video));
        block.appendChild(Na__VsDev__BuildModelLayersSection(video));
        block.appendChild(Na__VsDev__BuildAntiAliasSection(video));
        block.appendChild(Na__VsDev__BuildExportSection(video));
        block.appendChild(Na__VsDev__BuildTheiaSection(video));

        return block;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Panel Rendering
// -----------------------------------------------------------------------------

    // FUNCTION | Rebuild the Entire Video Studio Panel
    // ------------------------------------------------------------
    function Na__VsDev__RenderPanel() {
        const panel = Na__VsDev__PanelElement;
        if (!panel) return;

        panel.textContent = '';                                              // <-- Clear previous render

        // GLOBAL ACTIONS | Create a path, toggle the viewport overlay
        const topActions = Na__VsDev__El('div', 'na-vs-dev__actions');

        const createButton = Na__VsDev__Button('Create New Video Path', 'primary');
        createButton.addEventListener('click', () => {
            const video = Na__VideoStudio__ProjectJson__AddVideo(null);
            Na__VsDev__ExpandedVideoId = video.VideoStudio__Video__Id;
            Na__VideoStudio__ProjectJson__SetActiveVideoId(video.VideoStudio__Video__Id);
            Na__VideoStudio__PathVisualizer__Rebuild();
            Na__VsDev__RenderPanel();
        });
        topActions.appendChild(createButton);
        panel.appendChild(topActions);

        const overlayRow      = Na__VsDev__Row('Show paths + keyframes');
        const overlayCheckbox = Na__VsDev__El('input', 'na-vs-dev__checkbox');
        overlayCheckbox.type    = 'checkbox';
        overlayCheckbox.checked = Na__VideoStudio__PathVisualizer__IsVisible();
        overlayCheckbox.title   = 'Draw the active path and its keyframe markers into the viewport. '
                                + 'Waypoints can only be dragged while this is on.';
        overlayCheckbox.addEventListener('change', () => {
            Na__VideoStudio__PathVisualizer__Toggle(overlayCheckbox.checked);
        });
        overlayRow.appendChild(overlayCheckbox);
        panel.appendChild(overlayRow);

        // VIDEO BLOCKS
        const videos = Na__VideoStudio__ProjectJson__GetSortedVideos(null);

        if (videos.length === 0) {
            panel.appendChild(Na__VsDev__El('div', 'na-vs-dev__empty',
                'No video paths yet. Create one, then fly the route and capture keyframes as you go.'));
        } else {
            videos.forEach((video) => panel.appendChild(Na__VsDev__BuildVideoBlock(video)));
        }

        // SAVE | Write the whole block to project.json via the R2-first save
        const saveActions = Na__VsDev__El('div', 'na-vs-dev__global-actions');

        const saveButton = Na__VsDev__Button('Save Video Settings', 'primary',
            'Write VideoStudio__Config into the project record on the server, and send titles to Theia');
        saveButton.dataset.vsSave = '1';
        saveButton.disabled = (videos.length === 0 && !Na__VideoStudio__ProjectJson__GetActiveConfig());
        saveButton.addEventListener('click', () => Na__VsDev__SaveToProject(saveButton));
        saveActions.appendChild(saveButton);

        panel.appendChild(saveActions);

        // THEIA | Publish & Sync All, and the project's page in Theia
        const theiaActions = Na__VsDev__El('div', 'na-vs-dev__global-actions na-vs-dev__global-actions--theia');
        const publishAll = Na__VsDev__Button('Publish & Sync All to Theia', 'primary',
            'Render and publish every path that is new or changed since it was published, and sync every title and the order');
        publishAll.disabled = videos.length === 0 || Na__VsDev__Theia.available === false || !!Na__VideoStudio__Encoder__GetUnsupportedReason();
        publishAll.addEventListener('click', () => Na__VsDev__PublishAll());
        theiaActions.appendChild(publishAll);
        const openTheia = Na__VsDev__Button('Open Theia', null, 'This project\'s videos in ValeVision Theia (a new tab)');
        openTheia.disabled = Na__VsDev__Theia.available === false;
        openTheia.addEventListener('click', () => window.open(Na__VsTheia__AppUrl(Na__VsDev__ProjectFolder(), null), '_blank', 'noopener'));
        theiaActions.appendChild(openTheia);
        panel.appendChild(theiaActions);
        if (Na__VsDev__Theia.available === false) {
            panel.appendChild(Na__VsDev__El('div', 'na-vs-dev__note', 'ValeVision Theia is not available on this server yet, so videos can be exported but not published.'));
        }

        // FRAMING OVERLAYS | Driven from here rather than from each caller, so
        // every route that rebuilds the panel leaves the viewport agreeing with
        // the checkboxes it just drew.
        Na__VsDev__RefreshFramingOverlays();

        // BOTTOM TIMELINE | Same reasoning: every route that expands a block,
        // collapses one, or deletes the expanded path ends up here, so the
        // strip follows from one place instead of from all of them.
        Na__VsDev__SyncTimeline();

        // THEIA | Whether each published path has changed since, worked out after the edit settles
        Na__VsDev__QueueTheiaStatuses();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Keyframe Capture
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Switch Walk and Fly Look Between Pointer Lock and Drag
    // ------------------------------------------------------------
    // INERT AS OF 14-Aug-2026 - Adam Noble
    //
    // This was written to give Walk and Fly left-click drag look for as long as
    // the Video Studio panel was open, and hand them back to pointer lock on
    // fold. Trialling it that way made the case for drag look being better
    // everywhere, not just here, so it is now the app-wide default set in
    // Na__Navmode__FlyMode__DesktopControls.js and its Walk counterpart.
    //
    // Leaving this function in place, doing nothing, rather than deleting it:
    // if the app-wide default is reverted to pointer lock, uncommenting the
    // body below restores the panel-scoped behaviour with no other changes.
    // Calling it as things stand would switch drag look OFF whenever the panel
    // was folded, which is the opposite of what is now wanted.
    // ------------------------------------------------------------
    function Na__VsDev__ApplyLookMode(panelIsOpen) {
        // if (typeof Na__FlyModeDesktop__SetDragLookEnabled === 'function') {
        //     Na__FlyModeDesktop__SetDragLookEnabled(panelIsOpen);
        // }
        // if (typeof Na__WalkModeDesktop__SetDragLookEnabled === 'function') {
        //     Na__WalkModeDesktop__SetDragLookEnabled(panelIsOpen);
        // }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve the Field of View a Capture Should Record
    // ------------------------------------------------------------
    // The lens of the camera you are actually looking through, whichever mode
    // that is. What you framed is what gets recorded.
    //
    // Changed 14-Aug-2026. This briefly read the pre-mode FOV that Walk and Fly
    // stash on entry, on the reasoning that their wide navigation lens was a
    // travelling convenience rather than a chosen shot. That was wrong in
    // practice: the viewport genuinely renders at the mode's lens, so the
    // composition you judge while flying is that lens, and capturing the orbit
    // one instead recorded a frame nobody had seen. Reading the live camera
    // makes the panel, the viewport and the keyframe agree.
    // ------------------------------------------------------------
    function Na__VsDev__ResolveCaptureFov() {
        return Na__VsDev__Camera ? Na__VsDev__Camera.fov : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Capture the Live Camera as a Keyframe on the Active Video
    // ------------------------------------------------------------
    function Na__VsDev__CaptureKeyframe() {
        const videoId = Na__VideoStudio__ProjectJson__GetActiveVideoId();
        const video   = Na__VideoStudio__ProjectJson__GetVideoById(videoId);

        if (!video) {
            Na__VsDev__Toast('Open a video path first, then capture keyframes into it.', true);
            return;
        }
        if (!Na__VsDev__Camera) return;

        const captureFov     = Na__VsDev__ResolveCaptureFov();
        const cameraPosition = Na__VideoStudio__Camera__CaptureCurrentCameraState(Na__VsDev__Camera, captureFov);
        if (!cameraPosition) {
            Na__VsDev__Toast('Could not read the camera state.', true);
            return;
        }

        const keyframe = Na__VideoStudio__ProjectJson__AddKeyframe(videoId, cameraPosition, {
            lensMm         : Math.round(Na__VideoStudio__PathSampler__FovToFocalMm(captureFov)),
            capturedInMode : Na__NavigationModes__GetModeLabel(Na__NavigationModes__GetActiveMode())
        });
        if (!keyframe) return;

        Na__VideoStudio__ProjectJson__SetActiveKeyframeId(keyframe.VideoStudio__Keyframe__Id);
        Na__VsDev__OnDataChanged(videoId);
        Na__VsDev__RenderPanel();

        const total = Na__VideoStudio__ProjectJson__GetSortedKeyframes(video).length;
        Na__VsDev__Toast(`Keyframe ${total} captured for "${video.VideoStudio__Video__Name}".`);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Video Studio Panel Currently Open?
    // ------------------------------------------------------------
    // Read from the DOM rather than a tracked flag: a flag can fall out of step
    // with the panel if anything else ever opens or closes it, and a hotkey
    // that silently stops working is a miserable thing to debug.
    // ------------------------------------------------------------
    function Na__VsDev__IsPanelOpen() {
        return !!(Na__VsDev__PanelElement && Na__VsDev__PanelElement.classList.contains('is-open'));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Handle the Video Studio Hotkeys
    // ------------------------------------------------------------
    // Both K and Shift+K capture, so the chord works whether or not Shift is
    // already down from another interaction.  Ctrl+Z and Ctrl+Y step the
    // waypoint edit history.  Delete removes the selected waypoint.
    //
    // Every branch bails out while a field has focus, so typing a video name
    // never triggers an action and Ctrl+Z stays the browser's own text undo
    // inside an input, which is what anyone would expect it to be there.
    // ------------------------------------------------------------
    function Na__VsDev__HandleHotkey(event) {
        if (!Na__VsDev__IsPanelOpen()) return;                               // <-- Only while the Video Studio panel is open
        if (Na__VsDev__IsExporting)    return;                               // <-- Never mid-export
        if (!event.key) return;

        const target = event.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
            return;                                                          // <-- Fields keep their native behaviour
        }

        // UNDO AND REDO | Ctrl+Z, Ctrl+Y, and Ctrl+Shift+Z as the usual alias.
        // Handled ahead of the plain hotkeys because those exclude Ctrl.
        if ((event.ctrlKey || event.metaKey) && !event.altKey) {
            const redo = Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Redo);                       // <-- The 3D Model tab file's Redo keys

            if (!redo && Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Undo)) {
                event.preventDefault();
                Na__VsDev__StepHistory(false);
                return;
            }
            if (redo) {
                event.preventDefault();
                Na__VsDev__StepHistory(true);
                return;
            }
            return;                                                          // <-- Leave every other Ctrl chord alone
        }

        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.repeat) return;                                            // <-- Holding a key must not spray actions

        // DELETE | Remove the selected waypoint. Backspace too, because half
        // the world reaches for that instead on a laptop.
        if (Na__ModelKeys__Matches(event, Na__ModelKeys__TOOL.Delete)) {
            event.preventDefault();
            Na__VsDev__DeleteSelectedKeyframe();
            return;
        }

        // SPACE | Play or pause the preview. Blocked outside Orbit because Fly
        // uses Space to ascend, and a button that already has focus will be
        // activated by the browser, which would otherwise toggle twice.
        if (Na__ModelKeys__Matches(event, 'PlayPreview')) {                                // <-- Space, ValeVision's own tool key
            if (target && target.tagName === 'BUTTON') return;
            if (Na__NavigationModes__GetActiveMode() !== 'orbit') return;

            event.preventDefault();
            Na__VsDev__TogglePreviewPlayback();
            return;
        }

        if (!Na__ModelKeys__Matches(event, 'CaptureKeyframe')) return;                      // <-- K or Shift + K, ValeVision's own tool key

        event.preventDefault();
        Na__VsDev__CaptureKeyframe();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Step the Waypoint Edit History
    // ------------------------------------------------------------
    // Undo and redo write straight into the keyframe records, so everything
    // downstream of that data has to be told: the viewport path, the cached
    // preview timeline, and the panel readouts.
    // ------------------------------------------------------------
    function Na__VsDev__StepHistory(isRedo) {
        const result = isRedo
            ? Na__VideoStudio__UndoHistory__Redo()
            : Na__VideoStudio__UndoHistory__Undo();

        if (!result) {
            Na__VsDev__Toast(isRedo ? 'Nothing to redo.' : 'Nothing to undo.');
            return;
        }

        const videoId = Na__VideoStudio__ProjectJson__GetActiveVideoId();

        if (result.keyframeId) {
            Na__VideoStudio__ProjectJson__SetActiveKeyframeId(result.keyframeId);   // <-- Highlight what just changed
        }

        Na__VsDev__OnDataChanged(videoId);

        // A structural step changes the keyframe list itself, so the rows have
        // to be rebuilt rather than just refreshed.
        if (result.kind === 'structure') Na__VsDev__RenderPanel();

        const depth = Na__VideoStudio__UndoHistory__GetDepth();
        Na__VsDev__Toast(`${isRedo ? 'Redo' : 'Undo'}: ${result.label} (${depth.undo} back, ${depth.redo} forward)`);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Delete the Selected Waypoint
    // ------------------------------------------------------------
    // Recorded as a structural history entry before the removal, so Ctrl+Z puts
    // the waypoint back in its original place in the running order. Without
    // that, a stray Delete would be unrecoverable, which is exactly the kind of
    // unforgiving edit this history exists to stop.
    // ------------------------------------------------------------
    function Na__VsDev__DeleteSelectedKeyframe() {
        const videoId    = Na__VideoStudio__ProjectJson__GetActiveVideoId();
        const video      = Na__VideoStudio__ProjectJson__GetVideoById(videoId);
        const keyframeId = Na__VideoStudio__ProjectJson__GetActiveKeyframeId();

        if (!video || !keyframeId) {
            Na__VsDev__Toast('Click a waypoint in the viewport first, then press Delete.');
            return;
        }

        const keyframes = Na__VideoStudio__ProjectJson__GetSortedKeyframes(video);
        const index     = keyframes.findIndex(k => k.VideoStudio__Keyframe__Id === keyframeId);
        if (index === -1) return;

        const before = Na__VideoStudio__UndoHistory__SnapshotKeyframes(video);

        if (!Na__VideoStudio__ProjectJson__DeleteKeyframe(videoId, keyframeId)) return;

        Na__VideoStudio__UndoHistory__RecordStructure({
            videoId,
            before,
            after : Na__VideoStudio__UndoHistory__SnapshotKeyframes(video),
            label : `Delete waypoint ${index + 1}`
        });

        Na__VsDev__OnDataChanged(videoId);
        Na__VsDev__RenderPanel();
        Na__VsDev__Toast(`Waypoint ${index + 1} deleted. Ctrl+Z puts it back.`);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Toggle Preview Playback for the Active Video
    // ------------------------------------------------------------
    // Drives the same path the Play button does, then syncs the button label so
    // the panel and the hotkey never disagree about the transport state.
    // ------------------------------------------------------------
    function Na__VsDev__TogglePreviewPlayback() {
        const video = Na__VideoStudio__ProjectJson__GetVideoById(
            Na__VideoStudio__ProjectJson__GetActiveVideoId()
        );
        if (!video) {
            Na__VsDev__Toast('Open a video path first.', true);
            return;
        }

        if (Na__VideoStudio__Preview__IsPlaying()) {
            Na__VideoStudio__Preview__Pause();
        } else {
            const error = Na__VideoStudio__Preview__Play(video);
            if (error) {
                Na__VsDev__Toast(error, true);
                return;
            }
        }

        Na__VsDev__SyncTransportButtons();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sync the Transport Button to the Playback State
    // ------------------------------------------------------------
    // The button lives on the bottom timeline now, so this is a one-line
    // forward.  Kept as a named function because the spacebar handler calls it
    // and the hotkey has no business knowing where the button ended up.
    // ------------------------------------------------------------
    function Na__VsDev__SyncTransportButtons() {
        Na__VideoStudio__Timeline__SyncTransport();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Save Logic
// -----------------------------------------------------------------------------

    // FUNCTION | Save the VideoStudio Block to project.json — R2-First
    // ------------------------------------------------------------
    async function Na__VsDev__SaveToProject(saveButton, options) {
        const opts = options || {};
        const projectCode = Na__VsDev__ProjectCode || Na__AppUtils__GetProjectCodeFromUrl();
        if (!projectCode) {
            Na__VsDev__Toast('No project loaded, so there is nothing to save to.', true);
            return false;
        }

        const originalLabel = saveButton.textContent;
        saveButton.disabled    = true;
        saveButton.textContent = 'Saving...';

        try {
            // FETCH EXISTING PROJECT DATA FOR MERGE
            const response = await fetch(Na__AppUtils__ProjectRecordUrl(projectCode));
            if (!response.ok) throw new Error(`Failed to fetch project: ${response.status}`);
            const projectData = await response.json();

            // MERGE VIDEO STUDIO CONFIG | Takes titles edited in Theia, and publish stamps, from the server's copy
            const theiaBefore = Na__VsDev__TheiaSnapshot();
            Na__VideoStudio__ProjectJson__MergeIntoProjectData(projectData);

            // SAVE | The whole record to the server (one write, a revision kept)
            await Na__AppUtils__SaveProjectJson(projectData, projectCode, Na__VsDev__ShowToast);

            const videoCount = Na__VideoStudio__ProjectJson__GetSortedVideos(null).length;
            console.log(`[VideoStudio] Saved ${videoCount} video path(s) to ${projectCode}.`);
            if (!opts.quiet) Na__VsDev__Toast(`Saved ${videoCount} video path${videoCount === 1 ? '' : 's'} to ${projectCode}.`);

            // THEIA | Titles and descriptions of published paths go up too (newer wins there)
            const published = Na__VideoStudio__ProjectJson__GetSortedVideos(null).some((v) => Na__VideoStudio__ProjectJson__GetTheiaPublish(v));
            if (!opts.noSync && published && Na__VsDev__Theia.available !== false) {
                Na__VsTheia__Sync(Na__VsDev__ProjectFolder(), Na__VsTheia__SyncPayload(false, []))
                    .then((answer) => { if (answer.updated) Na__VsDev__Toast(`Theia updated: ${answer.updated} title${answer.updated === 1 ? '' : 's'}.`); })
                    .catch((error) => console.warn('[VideoStudio] Theia sync failed:', error.message));
            }
            if (Na__VsDev__TheiaSnapshot() !== theiaBefore && Na__VsDev__PanelElement && !Na__VsDev__IsExporting) {
                Na__VsDev__RenderPanel();                                    // <-- Titles merged from the server show
            }
            return true;

        } catch (error) {
            console.error('[VideoStudio] Save failed:', error);
            Na__VsDev__Toast(`Save failed: ${error.message}`, true);
            return false;

        } finally {
            saveButton.disabled    = false;
            saveButton.textContent = originalLabel;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Timeline Hand-Off
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Point the Bottom Timeline at the Right Path
    // ------------------------------------------------------------
    // The timeline is up exactly when this panel is open with a path expanded,
    // and down otherwise.  Deciding that here, from the panel's own state,
    // rather than at each of the call sites that can change it, is what stops
    // the strip being left behind after a delete or a fold.
    //
    // Passing null stands the timeline down and hands the bottom of the screen
    // back to the Presentation Mode scene carousel.
    // ------------------------------------------------------------
    function Na__VsDev__SyncTimeline() {
        const shouldShow = Na__VsDev__IsPanelOpen() && !!Na__VsDev__ExpandedVideoId;
        Na__VideoStudio__Timeline__SetActiveVideo(shouldShow ? Na__VsDev__ExpandedVideoId : null);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Load the VideoStudio Block from Fetched Project Data
    // ------------------------------------------------------------
    // Called by the loading sequence, or internally on first panel open.
    // ------------------------------------------------------------
    function Na__VideoStudio__DevMenu__LoadFromProjectData(projectData, projectCode) {
        const block = Na__VideoStudio__ProjectJson__GetConfigBlock(projectData);
        Na__VideoStudio__ProjectJson__SetActiveConfig(block, projectCode);
        Na__VsDev__ProjectCode = projectCode || Na__VsDev__ProjectCode;

        if (Na__VsDev__PanelElement) Na__VsDev__RenderPanel();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fetch the Project's Existing Video Block on First Open
    // ------------------------------------------------------------
    async function Na__VsDev__LoadExistingConfig() {
        if (Na__VideoStudio__ProjectJson__GetActiveConfig()) { Na__VsDev__RefreshTheia(); return; }   // <-- Loaded already: Theia may have moved on

        const projectCode = Na__VsDev__ProjectCode || Na__AppUtils__GetProjectCodeFromUrl();
        if (!projectCode) return;

        try {
            const response = await fetch(Na__AppUtils__ProjectRecordUrl(projectCode));
            if (!response.ok) return;

            const projectData = await response.json();
            const block       = projectData[Na__VideoStudio__SECTION_KEY];
            if (!block) return;                                              // <-- Nothing authored for this project yet

            Na__VideoStudio__ProjectJson__SetActiveConfig(block, projectCode);
            Na__VsDev__RenderPanel();

        } catch (error) {
            console.warn('[VideoStudio] Could not load existing video config:', error.message);
        } finally {
            Na__VsDev__RefreshTheia();                                       // <-- Theia's titles, stamps and statuses
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize the Localhost-Only Video Studio Dev Controls
    // ------------------------------------------------------------
    // options: { renderer, scene, camera, controls, getRenderPipelineState,
    //            showToast, cameraLensConfig, navmodeSettings }
    // ------------------------------------------------------------
    function Na__VideoStudio__DevMenu__Initialize(options) {
        if (!Na__DevGate__IsAuthoringEnabled()) return;                   // <-- Dev menu only on localhost

        const menuItem  = document.getElementById(Na__VsDev__ItemId);
        const toggleBtn = document.getElementById(Na__VsDev__ToggleId);
        const panel     = document.getElementById(Na__VsDev__PanelId);

        if (!menuItem || !panel) return;                                     // <-- Guard: DOM not ready

        Na__VsDev__Renderer    = options.renderer;
        Na__VsDev__Scene       = options.scene;
        Na__VsDev__Camera      = options.camera;
        Na__VsDev__Controls    = options.controls;
        Na__VsDev__GetPipeline = options.getRenderPipelineState;
        Na__VsDev__ShowToast   = options.showToast;
        Na__VsDev__ProjectCode = Na__AppUtils__GetProjectCodeFromUrl();
        Na__VsDev__PanelElement = panel;

        // LENS CONVERSION | Share the Tools menu's sensor height so the focal
        // lengths shown here and there can never disagree for one camera.
        if (options.cameraLensConfig && Number.isFinite(options.cameraLensConfig.sensorHeightMM)) {
            Na__VideoStudio__PathSampler__SetSensorHeightMm(options.cameraLensConfig.sensorHeightMM);
        }

        // ANIMATIONS | Reuse the Walk and Fly door proximity threshold
        if (options.navmodeSettings) {
            Na__VideoStudio__SceneAnimations__SetConfig(options.navmodeSettings);
        }

        menuItem.style.display = '';                                         // <-- Reveal the dev section

        // WIRE SUBMENU OPEN/CLOSE TOGGLE
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => {
                const isOpen = panel.classList.contains('is-open');
                panel.classList.toggle('is-open', !isOpen);
                toggleBtn.setAttribute('aria-expanded', String(!isOpen));    // <-- The hotkey reads the class, not a flag

                Na__VsDev__ApplyLookMode(!isOpen);                           // <-- Drag to look while authoring
                Na__VsDev__RefreshFramingOverlays();                         // <-- Safe frame follows the panel

                if (isOpen) {
                    Na__VideoStudio__UndoHistory__Clear('panel closed');      // <-- Editing session ended
                    Na__VideoStudio__Preview__ReleaseModelLayers();           // <-- Never leave the viewport missing a model
                    Na__VideoStudio__SceneAnimations__ReleaseLandingDoors();  // <-- Doors back to walk and fly proximity
                }

                Na__VsDev__SyncTimeline();                                   // <-- Bottom strip follows the panel up and down

                if (!isOpen) Na__VsDev__LoadExistingConfig();                // <-- Pull saved videos on first open
            });
        }

        // CONTEXT MENU | The right-click editor on a timeline tile writes
        // straight into the keyframe records, so it is given the same refresh
        // routine every other edit in this panel goes through. Rebuilding the
        // panel as well keeps its keyframe rows agreeing with the menu.
        Na__VideoStudio__Timeline__ContextMenu__Initialize({
            camera    : options.camera,
            showToast : options.showToast,
            onChanged : (videoId) => {
                Na__VsDev__OnDataChanged(videoId);
                Na__VsDev__RenderPanel();
            }
        });

        // CONVERSIONS | Presentation Scene To Keyframe adds to the path open
        // here, through the same refresh. Registering puts the button on the
        // Presentation Scenes rows; Keyframe To Presentation Scene is the
        // timeline menu's last item.
        Na__VideoStudio__Convert__Initialize({
            showToast      : options.showToast,
            getOpenVideoId : () => (Na__VsDev__IsPanelOpen() ? Na__VsDev__ExpandedVideoId : null),
            onChanged      : (videoId) => {
                Na__VsDev__OnDataChanged(videoId);
                Na__VsDev__RenderPanel();
            }
        });

        // THUMBNAILS | The timeline renders a still per waypoint through the
        // live pipeline, and this is the one place already holding every
        // reference that needs.
        Na__VideoStudio__Thumbnails__SetRenderContext({
            renderer               : options.renderer,
            scene                  : options.scene,
            camera                 : options.camera,
            controls               : options.controls,
            getRenderPipelineState : options.getRenderPipelineState
        });

        // WIRE WAYPOINT DRAG COMMITS | A drag rewrites a keyframe position, so
        // the panel's duration and frame count readouts need refreshing.
        window.addEventListener(Na__VsDrag__MOVED_EVENT, (event) => {
            const videoId = event.detail && event.detail.videoId;
            Na__VideoStudio__Preview__InvalidateTimeline(videoId || null);
            Na__VsDev__RefreshSummaries();
        });

        // WIRE PATH INSERTIONS | Ctrl+click on the line adds a waypoint, which
        // changes the keyframe list, so the rows have to be rebuilt.
        window.addEventListener(Na__VsDrag__INSERTED_EVENT, (event) => {
            const detail = event.detail || {};
            Na__VsDev__OnDataChanged(detail.videoId || null);
            Na__VsDev__RenderPanel();
            Na__VsDev__Toast(`${detail.label || 'Waypoint'} inserted along the path.`);
        });

        // WIRE CAPTURE HOTKEY
        window.addEventListener('keydown', Na__VsDev__HandleHotkey);

        if (!Na__VideoStudio__Encoder__IsSupported()) {
            console.warn('[VideoStudio] WebCodecs VideoEncoder unavailable — authoring works, MP4 export does not.');
        }

        Na__VsDev__RenderPanel();

        console.log('[ValeVision3D] Video Studio dev controls initialized.');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Video Studio Dev Menu API
    // ------------------------------------------------------------
    export {
        Na__VideoStudio__DevMenu__Initialize,
        Na__VideoStudio__DevMenu__LoadFromProjectData
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
