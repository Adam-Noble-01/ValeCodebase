// =============================================================================
// VALEVISION3D - PRESENTATION MODE - DEV MENU SCENE EDITOR
// =============================================================================
//
// FILE       : Na__PresentationMode__DevMenu__SceneEditor.js
// NAMESPACE  : Na__PresentationMode
// MODULE     : PresentationMode - Dev Menu Scene Editor
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Localhost-only scene editor inside the Dev Tools menu for
//              creating, editing, grouping, reordering and saving Presentation
//              Mode saved scenes
// CREATED    : 11-Jun-2026
//
// DESCRIPTION:
// - Gated behind Na__DevGate__IsAuthoringEnabled(); completely invisible
//   on production/hosted builds.
// - Renders inside the static #naPmDevEditorPanel container (declared in
//   index.html Dev Tools section), which Initialize moves into a panel of its
//   own docked on the left (Na__PresentationMode__DevMenu__SceneManagerShell__):
//   Add Scene From Camera and the save state in the panel's bar, one tab per
//   scene group, that group's scene rows, then two folds - Scene Groups (the
//   group editor module) and All Scenes (the cross-section capture toggle,
//   the batch walks, Export JSON and Clear All Scenes).
// - Per-scene controls are built by Na__PresentationMode__DevMenu__SceneRowBuilders__:
//   drag handle, picture, position title, move up/down, Name, Group, Nav Mode
//   (Orbit | Fly | Walk), FOV with live lens-mm readout, Move Speed, then
//   Advanced (Position, Easing, layout only, manual doors only, opening
//   scene, Lighting), Go To Scene, Update Scene, Add As Video Keyframe and
//   Delete.
// - ONE OPENING SCENE PER PROJECT. The 'opening' row action takes the flag
//   off every other scene in the same save, and its toast reads back, through
//   the same GetDefaultScene a page load uses, where the model now opens.
// - EVERY CHANGE SAVES ITSELF. A field is written a moment after it settles,
//   without a rebuild; the Nav Mode switch is written at once and, on the
//   scene on screen, switches the view as well. Save All To Project is gone:
//   nothing waits for it.
// - Update Scene and Add Scene From Camera record the live navigation mode
//   with the camera, so a view framed in fly is shown in fly, and Update
//   Scene's question says which mode it is about to keep.
// - They record the live lighting too (Na__Scene__PerSceneLighting__), as the
//   smallest override that reproduces it, or none when it is the default. The
//   Lighting subsection's Save Lighting raises the 'lighting' row action,
//   which commits and writes like the layout-only flag does.
// - Reordering (arrows, drag handle, Position field) is confined to a scene's
//   own group; the Group dropdown is the only way to move a scene between
//   groups. Scene Order restarts at 1 inside every group and is renumbered
//   before every save.
// - Global controls: Add Scene From Camera (filed into the group the
//   carousel is showing), Update All Thumbnails, Download All Images, Export
//   JSON, Clear All Scenes. Every save is R2-first and two-phase, one at a
//   time in the order they were made.
// - Video Studio conversions, both one-off copies that are never kept in
//   step: a keyframe made into a scene arrives through AddSceneFromRecord and
//   is filed like Add Scene From Camera; a row's Presentation Scene To
//   Keyframe hands a copy of the scene to the handler the Video Studio
//   registered. This module never imports the Video Studio.
// - The group editor never saves for itself: it raises
//   'na-presentation-groups-changed' and this module answers with the one
//   normalise -> commit -> write path, so groups and scenes, which live in the
//   same project JSON block, can never disagree about what was written.
// - Saving and thumbnail upload are delegated to
//   Na__PresentationMode__DevMenu__ScenePersistence__ (R2-first project.json
//   write, R2-first thumbnail upload); per-group array moves and
//   drag-and-drop wiring to Na__PresentationMode__DevMenu__SceneReorder__.
//
// INTEGRATION:
// - Called from index.html after Na__UiFeature__InitializeLocalhostDevMenu.
// - Requires camera, controls, and showToast references from index.html scope.
// - Scene data state is owned by Na__PresentationMode__ProjectJson__SceneData;
//   group data by Na__PresentationMode__SceneGroups__Data__.
// - Carousel/layout refresh via re-dispatched 'na-presentation-mode-scenes-loaded'.
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/21__System__PresentationMode/Na__PresentationMode__DevMenu__SceneEditor.js
//                   (group section, grouped headings, per-group ordering, reorder arrows, drag and drop,
//                   Position field, group filing on add, groups-changed persistence)
// - Source version: TrueVision v2.19.0 scene editor (07-Sep-2026)
// - Ported on     : 09-Sep-2026 for ValeVision3D v2.17.0
// - Parity        : adapted
// - Divergences   :
//   - Save path is ValeVision's GET-merge then Na__AppUtils__R2SaveProjectJson (the whole project.json),
//     which also carries the CrossSection__SceneData block; TrueVision merges one key through its worker.
//   - Thumbnails go to R2 first through the shared asset route, then mirror to the local project
//     folder through Flask; TrueVision uploads to R2 directly.
//   - Row builders, reorder helpers and persistence live in their own modules
//     (SceneRowBuilders__, SceneReorder__, ScenePersistence__) to keep this file in budget.
//     TrueVision withdrew its copies of that split in v2.68.2, so it is ValeVision's alone.
//   - Destructive prompts use Na__AppUtils__ConfirmDialog__Show rather than window.confirm.
// - Back-port     : none for the split (withdrawn by TrueVision in v2.68.2). The confirm
//                   dialog is half there: TrueVision has the module but no markup or
//                   styles, so it still falls back to window.confirm; its markup and CSS
//                   are the TrueVision-lane package WT-05 (held, DR-36).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 10-Dec-2026 - Version 1.5.4 (opening scene per project, v2.99.33)
// - New row action 'opening' from the Advanced section's Opening scene tick
//   box. Ticked, it takes PresentationMode__Scene__OpeningScene off every
//   other scene in the working array, so the record holds one; then the one
//   normalise, commit, write, rebuild tail, quiet, with its own toast
//   (DescribeOpeningScene) naming the scene the model now opens on, or
//   saying when a ticked scene cannot be opened on (no name or camera).
//   Adam, 10-Dec-2026: "flick a toggle to overide and make this the init scene".
//
// 09-Dec-2026 - Version 1.5.3 (manual doors only per scene, v2.99.31)
// - Syncs live door proximity manual-only state (Na__DoorProximity__SetManualOnly
//   and CloseAutoOpenedDoors) immediately when toggling Manual doors only on
//   the scene currently on screen, and preserves it when switching Nav Mode on
//   that scene. Update Scene preserves PresentationMode__Scene__ManualDoorsOnly.
//
// 26-Nov-2026 - Version 1.5.2 (the panel in its own window, v2.99.5)
// - The panel can live in a window of its own on another screen (the shell's
//   Pop Out). The editor never looks it up by id (GetPanel), gives every
//   dialog the panel's document (Confirm, ConfirmTyped, OpenProgress), and
//   repeats each toast in the panel's bar (Say). The Dev Tools row brings an
//   open window forward instead of shutting it.
//
// 26-Nov-2026 - Version 1.5.1 (Presentation Mode Scenes panel, v2.99.4)
// - THE NAV MODE FIX. Adam: "Updating scenes navigation mode does not do
//   anything, it reverts back to orbit mode and fails despiite showing a fake
//   update toast". The switch wrote only the working copy; the one press that
//   seemed to save it, Update Scene, captured the viewport's own mode (orbit)
//   over it, saved that and said "saved". The switch now saves on the press
//   (SaveNavigationMode) and, on the scene on screen, enters that mode in
//   place, so the toolbar's Orbit | Walk | Fly changes with it. Update
//   Scene's question names the mode it will keep.
// - Its own panel (SceneManagerShell__ 0.0.1), group tabs in place of the
//   fold-down group headings, the batch tools folded under All Scenes, the
//   row of the scene on screen marked.
// - Field edits save themselves (QueueEditSave, no rebuild); every write goes
//   through one queue (SaveToFlask) and paints the save state in the bar.
//   Save All To Project and the square + are gone.
// - A commit of its own no longer rebuilds the panel through the
//   scenes-loaded event (detail.source); each action rebuilds when it needs to.
// - A commit keeps the carousel's scene (CommitWorkingScenes carries the
//   active id across SetActiveConfig; the carousel 1.4.1 keeps it), so a save
//   no longer moves the highlight to the default card.
//
// 07-Oct-2026 - Version 1.5.0 (keyframe <-> Presentation scene, v2.74.0)
// - AddSceneFromRecord: the Video Studio's Keyframe To Presentation Scene
//   files its scene here, through the tail Add Scene From Camera now shares
//   (FileNewScene): next free id, the group on show, the cross section when
//   the toggle is on, the picture, the save. A shut panel's working array is
//   read fresh first.
// - SetSceneToKeyframeHandler: the Video Studio registers what a scene is
//   handed to, and rows offer Presentation Scene To Keyframe only once it has.
//   The row's working copy goes, as a copy: nothing is kept in step after.
//
// 01-Oct-2026 - Version 1.4.1 (records hygiene, v2.71.1)
// - Comments only. The PORT NOTE no longer asks TrueVision to take the
//   row-builder split, which TrueVision withdrew in v2.68.2, and says the
//   confirm dialog is half there. Two Divergences lines that had stopped
//   being true are gone: the three buttons became one Update Scene in
//   SceneRowBuilders 1.2.0 (19-Sep), and the Add Scene guard arrived in 1.3.1.
//   This log now reads newest first.
//
// 28-Sep-2026 - Version 1.4.0 (per-scene lighting, v2.71.0)
// - Update Scene and Add Scene From Camera capture the live lighting into
//   PresentationMode__Scene__Lighting (removed when the viewport shows the
//   default), and the overwrite confirmation says so.
// - New row action 'lighting' from the Advanced > Lighting subsection's Save
//   Lighting: hold focus, then the one normalise, commit, write, rebuild tail.
//
// 11-Sep-2026 - Version 1.3.2
// - Update Camera and Add Scene From Camera record the live navigation mode
//   (PresentationMode__Scene__NavigationMode; orbit is the absent key), and
//   a fly or walk capture stores a target along the camera's own axis rather
//   than orbit's leftover one. Rows gain the Nav Mode switch.
//
// 09-Sep-2026 - Version 1.3.1 (port Phase 2)
// - Add Scene From Camera refuses while a 2D drawing owns the viewport.
//
// 09-Sep-2026 - Version 1.3.0
// - Scene groups (port Phase 1): group editor section, rows clustered under
//   fold-down group headings, per-group ordering with arrows, drag handle and
//   Position field, Group dropdown, new scenes filed into the active group,
//   and the groups-changed listener that persists group edits. Row builders,
//   reorder helpers and the save/thumbnail code moved to their own modules.
//
// 15-Jul-2026 - Version 1.2.0
// - Save Scene / Save All now capture cross-section geometry + style when
//   the Capture Cross Sections toggle is ON (was Update Camera / Add only).
//
// 26-Jun-2026 - Version 1.1.0
// - Replaced GET-merge-POST-to-Flask with R2-first two-phase save via
//   Na__AppUtils__R2SaveProjectJson (R2 SSOT write, then Flask mirror).
//
// 11-Jun-2026 - Version 1.0.0
// - Initial implementation for Presentation Mode system.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Scene Data Helpers
    // @delegate: ./Na__PresentationMode__ProjectJson__SceneData.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__ProjectJson__GetActiveConfig,
        Na__PresentationMode__ProjectJson__SetActiveConfig,
        Na__PresentationMode__ProjectJson__GetActiveSceneId,
        Na__PresentationMode__ProjectJson__SetActiveSceneId,
        Na__PresentationMode__ProjectJson__GetSceneById,
        Na__PresentationMode__ProjectJson__IsManualDoorsOnlyScene,
        Na__PresentationMode__ProjectJson__GetDefaultScene,
        Na__PresentationMode__ProjectJson__IsOpeningScene,
        Na__PresentationMode__ProjectJson__OPENING_SCENE_KEY
    } from './Na__PresentationMode__ProjectJson__SceneData.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Scene Group Data Layer
    // @delegate: ./Na__PresentationMode__SceneGroups__Data__.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__SceneGroups__IsEnabled,
        Na__PresentationMode__SceneGroups__GetEnabledGroups,
        Na__PresentationMode__SceneGroups__GetFallbackGroupId,
        Na__PresentationMode__SceneGroups__ResolveSceneGroupId,
        Na__PresentationMode__SceneGroups__SortScenesForPlayback,
        Na__PresentationMode__SceneGroups__NormaliseOrderWithinGroups,
        Na__PresentationMode__SceneGroups__GetActiveGroupId,
        Na__PresentationMode__SceneGroups__FormatViewCount
    } from './Na__PresentationMode__SceneGroups__Data__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Dev Menu Group Editor (rendered at the top of this panel)
    // @delegate: ./Na__PresentationMode__DevMenu__GroupEditor__.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__DevMenu__RenderGroupEditor,
        Na__PresentationMode__DevMenu__GROUPS_CHANGED_EVENT
    } from './Na__PresentationMode__DevMenu__GroupEditor__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Scene Row Builders (presentation only)
    // @delegate: ./Na__PresentationMode__DevMenu__SceneRowBuilders__.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__DevMenu__BuildSceneRow,
        Na__PresentationMode__DevMenu__FovToFocalMm,
        Na__PresentationMode__DevMenu__TRANSITION_DEFAULT_MS
    } from './Na__PresentationMode__DevMenu__SceneRowBuilders__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Camera Scene Transition (capture + build)
    // @delegate: ./Na__PresentationMode__Camera__SceneTransition.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__KEY__NAVIGATION_MODE,
        Na__PresentationMode__Camera__BuildSceneCameraJson,
        Na__PresentationMode__Camera__ResolveSceneNavigationMode,
        Na__PresentationMode__Camera__IsTransitioning
    } from './Na__PresentationMode__Camera__SceneTransition.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Live Navigation Mode (captured with the camera, switched by the Nav Mode row)
    // @delegate: ../10__NavigationAndCameras/Na__NavigationModes__Switcher.js
    // ------------------------------------------------------------
    import {
        Na__NavigationModes__GetActiveMode,
        Na__NavigationModes__IsFreeLookMode,
        Na__NavigationModes__GetModeLabel,
        Na__NavigationModes__ReleaseToOrbit,
        Na__NavigationModes__EnterModeAtPose
    } from '../10__NavigationAndCameras/Na__NavigationModes__Switcher.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | The Panel of Its Own, Docked on the Left
    // @delegate: ./Na__PresentationMode__DevMenu__SceneManagerShell__.js
    // ------------------------------------------------------------
    import {
        Na__PmShell__Initialize,
        Na__PmShell__Open,
        Na__PmShell__Close,
        Na__PmShell__IsOpen,
        Na__PmShell__IsInWindow,
        Na__PmShell__Focus,
        Na__PmShell__SetCount,
        Na__PmShell__SetStatus,
        Na__PmShell__Say,
        Na__PmShell__GetPanel,
        Na__PmShell__GetDocument
    } from './Na__PresentationMode__DevMenu__SceneManagerShell__.js';
    // ------------------------------------------------------------

    // NOTE | Carousel refresh happens via the 'na-presentation-mode-scenes-loaded'
    //        event re-dispatched by Na__PmDev__CommitWorkingScenes, no direct import.
    // @delegate: ./Na__PresentationMode__UI__SceneCarousel.js

    // MODULE IMPORTS | Scene Reorder Helpers (per-group moves, drag and drop)
    // @delegate: ./Na__PresentationMode__DevMenu__SceneReorder__.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__DevMenu__GetGroupSliceBounds,
        Na__PresentationMode__DevMenu__AreScenesInSameGroup,
        Na__PresentationMode__DevMenu__MoveSceneToIndex,
        Na__PresentationMode__DevMenu__ResolveDropIndex,
        Na__PresentationMode__DevMenu__AttachSceneRowDragHandlers
    } from './Na__PresentationMode__DevMenu__SceneReorder__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Scene Persistence (R2-first save, thumbnail upload, section capture)
    // @delegate: ./Na__PresentationMode__DevMenu__ScenePersistence__.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__DevMenu__CaptureCrossSectionIfEnabled,
        Na__PresentationMode__DevMenu__RegenerateThumbnail,
        Na__PresentationMode__DevMenu__UploadThumbnailBlob,
        Na__PresentationMode__DevMenu__SaveScenesToProject
    } from './Na__PresentationMode__DevMenu__ScenePersistence__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Cross Section Capture Toggle State
    // @delegate: ../41__System__CrossSectionView/Na__CrossSectionView__SceneData.js
    // ------------------------------------------------------------
    import {
        Na__SectSceneData__SetCaptureEnabled,
        Na__SectSceneData__IsCaptureEnabled
    } from '../41__System__CrossSectionView/Na__CrossSectionView__SceneData.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Project Utilities
    // ------------------------------------------------------------
    import {
        Na__AppUtils__GetProjectCodeFromUrl
    } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Confirm Dialog (shared, used by the group editor path)
    // ------------------------------------------------------------
    import { Na__AppUtils__ConfirmDialog__Show } from '../03__AppUtils/Na__AppUtils__ConfirmDialog.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Dev Menu Modal (confirm, type-to-confirm, progress)
    // ------------------------------------------------------------
    // The shared dialog above cannot ask for a typed word or report progress,
    // and it is used across the Layout Editor and the drawing panels, so it is
    // left alone. This one is Dev-menu scoped and builds its own DOM.
    // @delegate: ./Na__PresentationMode__DevMenu__Modal__.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__DevMenu__Confirm,
        Na__PresentationMode__DevMenu__ConfirmTyped,
        Na__PresentationMode__DevMenu__OpenProgress
    } from './Na__PresentationMode__DevMenu__Modal__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Dev Menu Batch Operations
    // ------------------------------------------------------------
    // @delegate: ./Na__PresentationMode__DevMenu__BatchOps__.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__DevMenu__SetBatchContext,
        Na__PresentationMode__DevMenu__IsBatchBusy,
        Na__PresentationMode__DevMenu__PartitionBatchScenes,
        Na__PresentationMode__DevMenu__UpdateAllThumbnails,
        Na__PresentationMode__DevMenu__DownloadAllImages
    } from './Na__PresentationMode__DevMenu__BatchOps__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Carousel (scene-selected signal + preview navigation)
    // ------------------------------------------------------------
    // One-directional: the carousel never imports this module. It announces
    // which scene is selected and offers a way to travel to one; this panel
    // listens and drives. Preview goes through the carousel rather than
    // straight to the camera so a drawing scene still reaches its own drawing
    // mode via the registered navigation routers.
    // @delegate: ./Na__PresentationMode__UI__SceneCarousel.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__UI__SCENE_SELECTED_EVENT,
        Na__PresentationMode__UI__GoToSceneById
    } from './Na__PresentationMode__UI__SceneCarousel.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Model Layer Visibility Capture (Update Scene)
    // ------------------------------------------------------------
    // @delegate: ../26__System__ToggleModelElements/Na__UiFeature__ModelToggle__Controls.js
    // ------------------------------------------------------------
    import { Na__ModelToggle__CaptureVisibilityMap } from '../26__System__ToggleModelElements/Na__UiFeature__ModelToggle__Controls.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Drawing View Broker (is a 2D drawing on screen?)
    // @delegate: ../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js
    // ------------------------------------------------------------
    import { Na__DrawView__IsActive } from '../40__System__DrawingViewCore/Na__DrawView__ActiveView__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Per-Scene Lighting Capture (Update Scene, Add Scene From Camera)
    // @delegate: ../06__Scene__LightingEffects/Na__Scene__PerSceneLighting__.js
    // ------------------------------------------------------------
    import { Na__SceneLighting__CaptureIntoScene } from '../06__Scene__LightingEffects/Na__Scene__PerSceneLighting__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Door Proximity Manual-Only Sync (Live Toggle on Active Scene)
    // @delegate: ../25__System__3dObject__InteractionSystem/3dObjectInteraction__Animation__WalkMode__ProximityToOpenDoors__.js
    // ------------------------------------------------------------
    import {
        Na__DoorProximity__SetManualOnly,
        Na__DoorProximity__CloseAutoOpenedDoors
    } from '../25__System__3dObject__InteractionSystem/3dObjectInteraction__Animation__WalkMode__ProximityToOpenDoors__.js';
    // ------------------------------------------------------------

    import { Na__DevGate__IsAuthoringEnabled } from '../03__AppUtils/Na__AppUtils__DevGate__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Identifiers
    // ------------------------------------------------------------
    const Na__PmDev__PANEL_ID  = 'naPmDevEditorPanel';    // <-- Content container (static in index.html, moved into its own panel)
    const Na__PmDev__ITEM_ID   = 'naPmDevEditorItem';     // <-- Dev menu wrapper li
    const Na__PmDev__TOGGLE_ID = 'naPmDevEditorToggle';   // <-- Open/close button
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Panel's Words, and How Saves Are Made
    // ------------------------------------------------------------
    const Na__PmDev__PANEL_TITLE        = 'Presentation Mode Scenes';
    const Na__PmDev__COMMIT_SOURCE      = 'presentation-scenes-editor';      // <-- detail.source on its own scenes-loaded: no rebuild from the event
    const Na__PmDev__EDIT_SAVE_DELAY_MS = 600;                               // <-- A field is written this long after it settles
    const Na__PmDev__HOW_TO             = 'Pick a card in the carousel, or a scene here, to open it. Every change saves as you make it. '
                                        + 'Nav Mode is how the carousel shows the scene; on the scene you are looking at it switches the view as well. '
                                        + 'Update Scene puts the live view into the scene: camera, FOV, model layers, navigation mode, lighting and thumbnail. '
                                        + 'Drag the handle or use the arrows to reorder a group.';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Editor Runtime References
    // ------------------------------------------------------------
    let Na__PmDev__Camera        = null;   // <-- Live camera reference from index.html
    let Na__PmDev__Controls      = null;   // <-- Live controls reference
    let Na__PmDev__ShowToast     = null;   // <-- Toast notification helper
    let Na__PmDev__ProjectCode   = null;   // <-- Project code from the URL, re-read on every scenes-loaded event
    let Na__PmDev__WorkingScenes = [];     // <-- Single shared editable scenes array (rows mutate these objects)
    // ------------------------------------------------------------


    // MODULE VARIABLES | Panel UI State
    // ------------------------------------------------------------
    let   Na__PmDev__ShownGroupId    = null;        // <-- The group tab on show; survives rebuilds (null: the carousel's group, else the first)
    let   Na__PmDev__AllScenesOpen   = false;       // <-- The All Scenes fold; survives rebuilds
    const Na__PmDev__AdvancedOpenIds = new Set();   // <-- Scene ids whose Advanced section is expanded; survives rebuilds
    // ------------------------------------------------------------


    // MODULE VARIABLES | The Save Queue
    // ------------------------------------------------------------
    // ONE WRITE AT A TIME. Each save sends the whole scenes block, so two in
    // flight could land in the wrong order and the older one would win. They
    // are chained, and the bar shows Saving... until the last one is back.
    // ------------------------------------------------------------
    let Na__PmDev__SaveChain      = Promise.resolve();
    let Na__PmDev__SavesInFlight  = 0;
    let Na__PmDev__LastSaveFailed = false;
    let Na__PmDev__EditSaveTimer  = 0;              // <-- A settled field waiting to be written
    // ------------------------------------------------------------


    // MODULE VARIABLES | Single-Scene Focus
    // ------------------------------------------------------------
    // ONE id, deliberately not a Set. Two open rows is one row too many: the
    // whole reason this panel folds is that a screen showing several sets of
    // Update Scene and Delete buttons is a screen where the wrong pair gets
    // pressed. Null means every row is folded, which is how the panel opens.
    // ------------------------------------------------------------
    let Na__PmDev__FocusedSceneId = null;
    // ------------------------------------------------------------


    // MODULE VARIABLES | Scene To Keyframe Handler
    // ------------------------------------------------------------
    // Registered by the Video Studio, which owns keyframes, so this panel
    // never imports it. Null until then, and a row only offers Presentation
    // Scene To Keyframe while there is something to hand the scene to.
    // ------------------------------------------------------------
    let Na__PmDev__SceneToKeyframe = null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Working Data (in-memory editable copy)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Deep Clone the Active Config's Scenes Array
    // ------------------------------------------------------------
    function Na__PmDev__GetWorkingScenes() {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        if (!config) return [];
        const scenes = config.PresentationMode__SavedCameraScenes__Scenes;
        return Array.isArray(scenes) ? JSON.parse(JSON.stringify(scenes)) : []; // <-- Deep clone so edits don't corrupt live state
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Fresh Default Config Block (first scene added)
    // ------------------------------------------------------------
    function Na__PmDev__BuildDefaultConfig(scenes) {
        return {
            PresentationMode__SavedCameraScenes__Description : 'Optional per-project saved camera scenes for Presentation Mode. Camera position and orbit target values are integer millimetres; rotations and FOV use the same format as Camera__DefaultPosition.',
            PresentationMode__SavedCameraScenes__Enabled                 : true,
            PresentationMode__SavedCameraScenes__ShowCarouselByDefault   : true,
            PresentationMode__SavedCameraScenes__AutoPlayEnabledByDefault: false,
            PresentationMode__SavedCameraScenes__DefaultSceneId          : scenes[0]?.PresentationMode__Scene__Id || null,
            PresentationMode__SavedCameraScenes__Scenes                  : scenes
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Merge Working Scenes Back Into Active Config + Live Refresh
    // ------------------------------------------------------------
    // Creates a fresh default config block when the project has no existing
    // PresentationMode section (first scene added via dev menu), then
    // re-dispatches the scenes-loaded event so the carousel, the group bar,
    // the adaptive top-toolbar layout and the Views button all update live
    // without a reload.
    // ------------------------------------------------------------
    function Na__PmDev__CommitWorkingScenes(updatedScenes) {
        let config = Na__PresentationMode__ProjectJson__GetActiveConfig();

        if (!config) {
            config = Na__PmDev__BuildDefaultConfig(updatedScenes);          // <-- First scene: create the section from scratch
        }

        config.PresentationMode__SavedCameraScenes__Scenes = updatedScenes;  // <-- Write back in-place

        // KEEP DEFAULT SCENE ID VALID
        const defaultId = config.PresentationMode__SavedCameraScenes__DefaultSceneId;
        const defaultStillExists = updatedScenes.some(s => s.PresentationMode__Scene__Id === defaultId);
        if (!defaultStillExists) {
            config.PresentationMode__SavedCameraScenes__DefaultSceneId = updatedScenes[0]?.PresentationMode__Scene__Id || null;
        }

        // THE SCENE ON SHOW SURVIVES THE COMMIT | SetActiveConfig clears it, and
        // the carousel keeps a still-valid one only if it is still there to read
        const activeId = Na__PresentationMode__ProjectJson__GetActiveSceneId();
        Na__PresentationMode__ProjectJson__SetActiveConfig(config, Na__PmDev__ProjectCode); // <-- Re-register updated config
        if (activeId && updatedScenes.some(s => s.PresentationMode__Scene__Id === activeId)) {
            Na__PresentationMode__ProjectJson__SetActiveSceneId(activeId);
        }

        // LIVE UI REFRESH | Re-dispatch the scenes event (or cleared event when empty)
        // ------------------------------------------------------------
        // source marks it as this editor's own, so its listener below does not
        // rebuild the panel: a field that saves itself must keep its caret,
        // and every action that changes the rows rebuilds them itself.
        // ------------------------------------------------------------
        if (updatedScenes.length > 0) {
            window.dispatchEvent(new CustomEvent('na-presentation-mode-scenes-loaded', {
                detail : { sceneConfig: config, projectCode: Na__PmDev__ProjectCode, skipCameraApply: true, source: Na__PmDev__COMMIT_SOURCE }  // <-- skipCameraApply: don't jump camera mid-edit
            }));
        } else {
            window.dispatchEvent(new CustomEvent('na-presentation-mode-scenes-cleared')); // <-- Restore legacy bottom-toolbar layout
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Ordering and Reordering (per-group)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Sort a Scenes Array Into Playback Order
    // ------------------------------------------------------------
    // Groups first, then Scene Order within each group, so the panel's row
    // sequence matches the carousel's exactly and array position stays a
    // meaningful thing to reorder against. Falls back to a plain Scene Order
    // sort on an ungrouped project.
    // ------------------------------------------------------------
    function Na__PmDev__SortScenesByOrder(scenes) {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        return Na__PresentationMode__SceneGroups__SortScenesForPlayback(scenes, config);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Rewrite Order Fields to a Clean 1..N Within Each Group
    // ------------------------------------------------------------
    // Scene Order restarts at 1 inside every group, so the carousel's per-group
    // strip reads 1..N and cross-group cycling walks (Group Order, Scene Order).
    // Also writes an explicit GroupId onto every scene, so what reaches the
    // project JSON is fully resolved rather than depending on the runtime
    // fallback. Tidies legacy projects that used sparse orders like 10/20/30.
    // ------------------------------------------------------------
    function Na__PmDev__NormaliseSceneOrder(scenes) {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        return Na__PresentationMode__SceneGroups__NormaliseOrderWithinGroups(scenes, config);
    }
    // ------------------------------------------------------------


    // FUNCTION | Persist a Reorder to the Live Config, the Panel and R2
    // ------------------------------------------------------------
    async function Na__PmDev__CommitReorder() {
        const ordered = Na__PmDev__NormaliseSceneOrder(Na__PmDev__WorkingScenes); // <-- Renumber before anything reads Order

        Na__PmDev__CommitWorkingScenes(ordered);                             // <-- Update config + refresh the carousel
        Na__PmDev__RenderEditorPanel();                                      // <-- Rebuild rows in the new order
        await Na__PmDev__SaveToFlask(ordered);                               // <-- Auto-persist, matching every other row action
    }
    // ------------------------------------------------------------


    // FUNCTION | Move a Scene Up or Down by One Position
    // ------------------------------------------------------------
    async function Na__PmDev__MoveSceneByOffset(sceneId, offset) {
        const fromIndex = Na__PmDev__WorkingScenes.findIndex(s => s.PresentationMode__Scene__Id === sceneId);
        if (fromIndex === -1) return;

        const targetIndex = fromIndex + offset;
        if (targetIndex < 0 || targetIndex > Na__PmDev__WorkingScenes.length - 1) return; // <-- Already at an end

        if (!Na__PmDev__MoveSceneToIndex(sceneId, targetIndex)) return;
        await Na__PmDev__CommitReorder();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Move a Scene Within the Working Array (group-confined)
    // ------------------------------------------------------------
    // @delegate: ./Na__PresentationMode__DevMenu__SceneReorder__.js
    // ------------------------------------------------------------
    function Na__PmDev__MoveSceneToIndex(sceneId, targetIndex) {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        return Na__PresentationMode__DevMenu__MoveSceneToIndex(Na__PmDev__WorkingScenes, config, sceneId, targetIndex);
    }
    // ------------------------------------------------------------


    // FUNCTION | Move a Scene to an Explicit 1-Based Position Within Its Group
    // ------------------------------------------------------------
    // The Position field counts from 1 inside the scene's own group, matching
    // the #N in the row header and the Order written to the project JSON, so it
    // is offset by where that group's run starts in the working array.
    // ------------------------------------------------------------
    async function Na__PmDev__MoveSceneToPosition(sceneId, position) {
        const config      = Na__PresentationMode__ProjectJson__GetActiveConfig();
        const slice       = Na__PresentationMode__DevMenu__GetGroupSliceBounds(Na__PmDev__WorkingScenes, config, sceneId);
        const groupOffset = slice ? slice.start : 0;                         // <-- Where this group's run begins
        if (!Na__PmDev__MoveSceneToIndex(sceneId, groupOffset + position - 1)) return; // <-- Convert to zero-based index
        await Na__PmDev__CommitReorder();
    }
    // ------------------------------------------------------------


// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Drag and Drop Reordering
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | May the Dragged Row Land on This Row?
    // ------------------------------------------------------------
    // Dragging is a within-group reorder; the Group dropdown is the way to
    // move a scene between groups. Without this guard the clamp in
    // MoveSceneToIndex would silently pin the row to its own group edge,
    // which reads as a broken drag rather than a refused one.
    // ------------------------------------------------------------
    function Na__PmDev__CanDropOn(dragSceneId, targetSceneId) {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        return Na__PresentationMode__DevMenu__AreScenesInSameGroup(Na__PmDev__WorkingScenes, config, dragSceneId, targetSceneId);
    }
    // ------------------------------------------------------------


    // FUNCTION | Reorder via Drag and Drop Between Two Scene Rows
    // ------------------------------------------------------------
    async function Na__PmDev__HandleSceneDrop(dragSceneId, targetSceneId, placeAfter) {
        if (!Na__PmDev__CanDropOn(dragSceneId, targetSceneId)) return;       // <-- Cross-group drop refused

        const finalIndex = Na__PresentationMode__DevMenu__ResolveDropIndex(
            Na__PmDev__WorkingScenes, dragSceneId, targetSceneId, placeAfter
        );
        if (finalIndex < 0) return;                                          // <-- Dropped on itself or unknown row

        if (!Na__PmDev__MoveSceneToIndex(dragSceneId, finalIndex)) return;
        await Na__PmDev__CommitReorder();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Persistence Wrappers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Editor's Own Element, Wherever It Is
    // ------------------------------------------------------------
    // NEVER LOOKED UP BY ID IN THIS PAGE: in its own window (v2.99.5) the
    // panel is in that window's document, where this page's getElementById
    // cannot see it. The shell holds the element itself.
    // @delegate: ./Na__PresentationMode__DevMenu__SceneManagerShell__.js
    // ------------------------------------------------------------
    function Na__PmDev__GetPanel() {
        return Na__PmShell__GetPanel() || document.getElementById(Na__PmDev__PANEL_ID);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Panel's Dialogs Open Where the Panel Is
    // ------------------------------------------------------------
    // In its own window a dialog built into this page would appear on the
    // other screen, with the window it came from waiting on it unseen, so
    // every dialog this editor asks for is given the panel's document.
    // @delegate: ./Na__PresentationMode__DevMenu__Modal__.js
    // ------------------------------------------------------------
    function Na__PmDev__Confirm(options) {
        return Na__PresentationMode__DevMenu__Confirm({ ...options, hostDocument : Na__PmShell__GetDocument() });
    }

    function Na__PmDev__ConfirmTyped(options) {
        return Na__PresentationMode__DevMenu__ConfirmTyped({ ...options, hostDocument : Na__PmShell__GetDocument() });
    }

    function Na__PmDev__OpenProgress(options) {
        return Na__PresentationMode__DevMenu__OpenProgress({ ...options, hostDocument : Na__PmShell__GetDocument() });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Toast for Problems Only
    // ------------------------------------------------------------
    // Handed to the persistence calls whose success the caller announces in
    // words of its own ('"Exterior 01" now opens in Fly. Saved.'), so one
    // press never stacks two or three toasts saying different things.
    // ------------------------------------------------------------
    function Na__PmDev__ToastProblemsOnly(message, isError) {
        if (isError === true && Na__PmDev__ShowToast) Na__PmDev__ShowToast(message, true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Save the Working Scenes to project.json (R2-First), One at a Time
    // ------------------------------------------------------------
    // Every write the panel makes comes through here: chained behind the one
    // before it, painting Saving... in the bar while any is out, and All
    // changes saved or Not saved when the last is back. quiet keeps the
    // success toast back for a caller that says something more exact.
    // Resolves true when this one saved.
    // @delegate: ./Na__PresentationMode__DevMenu__ScenePersistence__.js
    // ------------------------------------------------------------
    function Na__PmDev__SaveToFlask(updatedScenes, quiet) {
        const toast = (quiet === true) ? Na__PmDev__ToastProblemsOnly : Na__PmDev__ShowToast;
        const run   = () => Na__PresentationMode__DevMenu__SaveScenesToProject(updatedScenes, Na__PmDev__ProjectCode, toast);

        Na__PmDev__CancelQueuedSave();                                       // <-- Any write carries a field already committed
        Na__PmDev__SavesInFlight += 1;
        Na__PmShell__SetStatus('saving');

        const result = Na__PmDev__SaveChain.then(run, run);
        Na__PmDev__SaveChain = result.then(() => {}, () => {});              // <-- A failure never jams the queue

        return result.then(
            (saved) => saved === true,
            (error) => {
                console.error('[ValeVision3D] Presentation scenes save failed:', error);
                return false;
            }
        ).then((saved) => {
            Na__PmDev__SavesInFlight  = Math.max(0, Na__PmDev__SavesInFlight - 1);
            Na__PmDev__LastSaveFailed = !saved;
            if (Na__PmDev__SavesInFlight === 0 && !Na__PmDev__EditSaveTimer) {
                Na__PmShell__SetStatus(Na__PmDev__LastSaveFailed ? 'failed' : 'saved');
            }
            return saved;
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Scenes the Live Config Holds Now
    // ------------------------------------------------------------
    // What a delayed save writes. After this editor's commit it IS the
    // working array; if another module (a drawing's own panel) has put a new
    // array in since, that one already holds this editor's committed edits,
    // and writing the working array instead would undo its change.
    // ------------------------------------------------------------
    function Na__PmDev__GetLiveScenes() {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        const scenes = config && config.PresentationMode__SavedCameraScenes__Scenes;
        return Array.isArray(scenes) ? scenes : Na__PmDev__WorkingScenes;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Field Has Settled: Commit It Now, Write It in a Moment
    // ------------------------------------------------------------
    // THE FIELDS SAVE THEMSELVES (26-Nov-2026). Name, FOV, Move and Easing
    // edited only the working copy, which Save All To Project wrote, and any
    // rebuild before that press threw the edit away. The commit happens at
    // once (the carousel's card shows a new name straight away, and a rebuild
    // now reads the edit back from the config); the write waits a moment so a
    // run of nudges is one save. No rebuild, so the caret stays put.
    // ------------------------------------------------------------
    function Na__PmDev__QueueEditSave() {
        Na__PmDev__CommitWorkingScenes(Na__PmDev__WorkingScenes);
        window.clearTimeout(Na__PmDev__EditSaveTimer);
        Na__PmShell__SetStatus('pending');
        Na__PmDev__EditSaveTimer = window.setTimeout(() => {
            Na__PmDev__EditSaveTimer = 0;
            Na__PmDev__SaveToFlask(Na__PmDev__GetLiveScenes(), true);
        }, Na__PmDev__EDIT_SAVE_DELAY_MS);
    }
    // ------------------------------------------------------------


    // FUNCTION | Drop a Waiting Field Save (a fuller save is about to carry it)
    // ------------------------------------------------------------
    function Na__PmDev__CancelQueuedSave() {
        if (!Na__PmDev__EditSaveTimer) return;
        window.clearTimeout(Na__PmDev__EditSaveTimer);
        Na__PmDev__EditSaveTimer = 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | Write a Waiting Field Save Now (the panel is closing, the page is going)
    // ------------------------------------------------------------
    function Na__PmDev__FlushQueuedSave() {
        if (!Na__PmDev__EditSaveTimer) return Promise.resolve(true);
        Na__PmDev__CancelQueuedSave();
        return Na__PmDev__SaveToFlask(Na__PmDev__GetLiveScenes(), true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Render and Upload One Scene's Thumbnail
    // ------------------------------------------------------------
    // Quiet when it works: the press that asked for it says so in its own
    // words. A failed upload still says so.
    // @delegate: ./Na__PresentationMode__DevMenu__ScenePersistence__.js
    // ------------------------------------------------------------
    function Na__PmDev__RegenerateThumbnail(scene) {
        return Na__PresentationMode__DevMenu__RegenerateThumbnail(scene, Na__PmDev__ProjectCode, Na__PmDev__ToastProblemsOnly);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Bind the Live Cross Section to a Scene (toggle-gated)
    // ------------------------------------------------------------
    // @delegate: ./Na__PresentationMode__DevMenu__ScenePersistence__.js
    // ------------------------------------------------------------
    function Na__PmDev__CaptureCrossSectionIfEnabled(scene) {
        Na__PresentationMode__DevMenu__CaptureCrossSectionIfEnabled(scene);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Row Mutations
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Record the Live Navigation Mode Onto a Scene
    // ------------------------------------------------------------
    // A view framed in fly is a fly scene, so the carousel lands the camera
    // back in fly. Orbit is the absent-key default, so only walk and fly are
    // ever stored; deleting rather than writing 'orbit' keeps one meaning for
    // "no key" and keeps older scenes and new orbit scenes identical.
    // ------------------------------------------------------------
    function Na__PmDev__CaptureLiveNavigationMode(scene) {
        const liveMode = Na__NavigationModes__GetActiveMode();
        if (Na__NavigationModes__IsFreeLookMode(liveMode)) {
            scene[Na__PresentationMode__KEY__NAVIGATION_MODE] = liveMode;
        } else {
            delete scene[Na__PresentationMode__KEY__NAVIGATION_MODE];
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Capture Everything the Live Viewport Shows Into a Scene
    // ------------------------------------------------------------
    // The single definition of "what a scene is a snapshot of": camera pose
    // and FOV, the derived lens mm, the model layer visibility, the navigation
    // mode, the lighting, the cross-section binding and the thumbnail. Shared by Update
    // Scene and Add Scene From Camera so the two can never drift into
    // capturing different subsets - which is exactly what happened while
    // Update Camera, Regen Thumb and Save Scene each owned part of it.
    //
    // THE MODEL LAYERS ARE NEW HERE. This app has applied a scene's
    // PresentationMode__Scene__ModelLayerVisibility on arrival since v1.1.0,
    // but nothing in this panel ever WROTE it - the block could only be
    // authored by hand or through the Video Studio, so a scene framed with the
    // existing building switched off came back with whatever the viewer
    // happened to be showing.
    //
    // Does NOT commit or save; the caller owns persistence. Returns false when
    // there was nothing to capture, else { thumbnailSaved }, so the caller's
    // message can say when the picture did not make it.
    // ------------------------------------------------------------
    async function Na__PmDev__CaptureLiveViewIntoScene(scene) {
        if (!Na__PmDev__Camera) return false;
        const built = Na__PresentationMode__Camera__BuildSceneCameraJson(Na__PmDev__Camera, Na__PmDev__Controls);
        if (!built) return false;

        scene.PresentationMode__Scene__CameraPosition          = { ...built.cameraPosition };
        scene.PresentationMode__Scene__OrbitHelperCubePosition = { ...built.orbitHelperCubePosition };
        scene.PresentationMode__Scene__LensMm                  = Math.round(
            Na__PresentationMode__DevMenu__FovToFocalMm(Na__PmDev__Camera.fov)); // <-- Keep the lens readout in step with the captured FOV

        const visibility = Na__ModelToggle__CaptureVisibilityMap();          // <-- Live tag-driven model toggles
        if (visibility) scene.PresentationMode__Scene__ModelLayerVisibility = visibility;

        Na__PmDev__CaptureLiveNavigationMode(scene);                         // <-- Walk or fly travels with the camera it framed
        Na__SceneLighting__CaptureIntoScene(scene);                          // <-- The light the thumbnail is about to be rendered in; no block when it is the default
        Na__PmDev__CaptureCrossSectionIfEnabled(scene);                      // <-- Bind the live section state (toggle-gated, default OFF)

        const thumbnailSaved = await Na__PmDev__RegenerateThumbnail(scene);  // <-- Render + upload, sets ThumbnailUrl
        return { thumbnailSaved : thumbnailSaved === true };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sync Live Door Proximity Manual-Only State for the Active Scene
    // ------------------------------------------------------------
    // When an author toggles Manual doors only on the scene currently showing
    // in the viewport, update proximity immediately so the effect is visible
    // without having to click away and fly back.
    // ------------------------------------------------------------
    function Na__PmDev__SyncLiveManualDoorsOnly(scene) {
        if (!scene) return;
        if (Na__PresentationMode__ProjectJson__GetActiveSceneId() !== scene.PresentationMode__Scene__Id) return;
        if (Na__DrawView__IsActive() || Na__PresentationMode__Camera__IsTransitioning()) return;

        const manualDoorsOnly = Na__PresentationMode__ProjectJson__IsManualDoorsOnlyScene(scene);
        Na__DoorProximity__SetManualOnly(manualDoorsOnly);
        if (manualDoorsOnly) Na__DoorProximity__CloseAutoOpenedDoors();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show a Scene's Navigation Mode at Once, When It Is the One on Screen
    // ------------------------------------------------------------
    // "On screen" is the scene the carousel last went to. Entering fly or
    // walk happens exactly where the camera is, and orbit takes over in
    // place, so the toolbar's Orbit | Walk | Fly changes with the switch and
    // an Update Scene pressed next captures the mode the switch shows.
    //
    // Left alone while a drawing holds the view (its camera is the drawing's)
    // and during a flight (which lands in the mode it set off for).
    //
    // Returns true when the live view is in the scene's mode afterwards.
    // ------------------------------------------------------------
    function Na__PmDev__ApplyNavModeToViewport(scene) {
        if (!Na__PmDev__Camera || !scene) return false;
        if (Na__PresentationMode__ProjectJson__GetActiveSceneId() !== scene.PresentationMode__Scene__Id) return false;
        if (Na__DrawView__IsActive() || Na__PresentationMode__Camera__IsTransitioning()) return false;

        const mode = Na__PresentationMode__Camera__ResolveSceneNavigationMode(scene);
        if (mode === Na__NavigationModes__GetActiveMode()) return true;

        if (mode === 'orbit') {
            Na__NavigationModes__ReleaseToOrbit(Na__PmDev__Camera, Na__PmDev__Controls);
        } else {
            const manualDoorsOnly = Na__PresentationMode__ProjectJson__IsManualDoorsOnlyScene(scene);
            Na__DoorProximity__SetManualOnly(manualDoorsOnly);
            Na__NavigationModes__EnterModeAtPose(mode, Na__PmDev__Camera, Na__PmDev__Controls);
            Na__DoorProximity__SetManualOnly(manualDoorsOnly);
            if (manualDoorsOnly) Na__DoorProximity__CloseAutoOpenedDoors();
        }
        return Na__NavigationModes__GetActiveMode() === mode;
    }
    // ------------------------------------------------------------


    // FUNCTION | Keep a Scene's New Navigation Mode: Save It, and Show It
    // ------------------------------------------------------------
    // THE BUG THIS FIXES (Adam, 26-Nov-2026): "Updating scenes navigation
    // mode does not do anything, it reverts back to orbit mode and fails
    // despiite showing a fake update toast". The switch wrote the working
    // copy and nothing saved it, so the only press that seemed to was Update
    // Scene - which captures the viewport's own mode, orbit, over the
    // switch, saves that and says "saved". The switch's press is now the
    // save, and the toast says what was kept.
    // ------------------------------------------------------------
    async function Na__PmDev__SaveNavigationMode(scene) {
        const name  = scene.PresentationMode__Scene__Name || scene.PresentationMode__Scene__Id;
        const label = Na__NavigationModes__GetModeLabel(Na__PresentationMode__Camera__ResolveSceneNavigationMode(scene));

        Na__PmDev__ApplyNavModeToViewport(scene);                            // <-- The scene on screen switches with it

        Na__PmDev__CommitWorkingScenes(Na__PmDev__WorkingScenes);           // <-- The carousel lands in it from now on
        const saved = await Na__PmDev__SaveToFlask(Na__PmDev__WorkingScenes, true);

        if (saved && Na__PmDev__ShowToast) {
            Na__PmDev__ShowToast('"' + name + '" now opens in ' + label + '. Saved.');
        }
        return saved;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Words Update Scene's Question Adds About Mode and Place
    // ------------------------------------------------------------
    // Update Scene keeps the viewport's navigation mode, so when that is not
    // the mode the scene opens in now, the question says so before anything
    // is overwritten. It also says when the carousel is on another scene:
    // the commonest way to overwrite the wrong one.
    // ------------------------------------------------------------
    function Na__PmDev__DescribeUpdate(scene) {
        const liveMode  = Na__NavigationModes__GetActiveMode();
        const savedMode = Na__PresentationMode__Camera__ResolveSceneNavigationMode(scene);
        const liveLabel = Na__NavigationModes__GetModeLabel(liveMode);

        let words = (liveMode === savedMode)
            ? ' It will still open in ' + liveLabel + '.'
            : ' It will open in ' + liveLabel + ', not ' + Na__NavigationModes__GetModeLabel(savedMode) + ' as it does now.';

        const activeId = Na__PresentationMode__ProjectJson__GetActiveSceneId();
        if (activeId && activeId !== scene.PresentationMode__Scene__Id) {
            const active = Na__PresentationMode__ProjectJson__GetSceneById(Na__PresentationMode__ProjectJson__GetActiveConfig(), activeId);
            const activeName = (active && active.PresentationMode__Scene__Name) || activeId;
            words += ' The carousel is on "' + activeName + '", not this scene.';
        }
        return words;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Words the Opening Scene Tick Box Answers With
    // ------------------------------------------------------------
    // Read back through GetDefaultScene, the one function every page load
    // uses, so the toast can never name a scene the model will not open on.
    // A ticked scene the viewer cannot use (no name, no valid saved camera)
    // does not win, and then it says so. One whose group is switched off
    // does win: it falls back into the first group that is on.
    // Returns { message, isWarning }.
    // ------------------------------------------------------------
    function Na__PmDev__DescribeOpeningScene(scene) {
        const name    = scene.PresentationMode__Scene__Name || scene.PresentationMode__Scene__Id;
        const opening = Na__PresentationMode__ProjectJson__GetDefaultScene(Na__PresentationMode__ProjectJson__GetActiveConfig());
        const opensOn = opening ? (opening.PresentationMode__Scene__Name || opening.PresentationMode__Scene__Id) : '';

        if (!Na__PresentationMode__ProjectJson__IsOpeningScene(scene)) {
            return {
                message   : opensOn
                    ? 'No opening scene is ticked, so the model opens on "' + opensOn + '". Saved.'
                    : 'No opening scene is ticked. Saved.',
                isWarning : false
            };
        }
        if (opening && opening.PresentationMode__Scene__Id === scene.PresentationMode__Scene__Id) {
            return { message : 'The model now opens on "' + name + '" when it loads. Saved.', isWarning : false };
        }
        return {
            message   : '"' + name + '" is ticked, but the viewer cannot open on it (a scene needs a name and a saved '
                      + 'camera), so the model still opens on "' + (opensOn || 'its first scene') + '". Saved.',
            isWarning : true
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Handle One Row Action (the single mutation tail)
    // ------------------------------------------------------------
    // Every action ends the same way - renumber, commit, write to R2,
    // rebuild - so that tail lives in exactly one place. Only the mutation
    // itself differs. A field edit and the Nav Mode switch are the two that
    // end early: they save without a rebuild.
    // ------------------------------------------------------------
    async function Na__PmDev__HandleRowMutation(action, targetScene) {
        const sceneId   = targetScene.PresentationMode__Scene__Id;
        const sceneName = targetScene.PresentationMode__Scene__Name || sceneId;
        let   updatedMode    = null;                                         // <-- Set by an update: the mode it kept
        let   thumbnailSaved = true;
        let   openingChanged = false;                                        // <-- Set by the Opening scene tick box: it toasts in its own words

        if (action === 'edit') {
            Na__PmDev__FocusedSceneId = sceneId;
            Na__PmDev__QueueEditSave();                                      // <-- Committed now, written in a moment
            return;
        }

        if (action === 'navmode') {
            Na__PmDev__FocusedSceneId = sceneId;
            await Na__PmDev__SaveNavigationMode(targetScene);
            return;
        }

        if (action === 'delete') {
            const ok = await Na__PmDev__Confirm({
                title         : 'Delete "' + sceneName + '"?',
                message       : 'The scene is removed from the project and the change is saved. There is no undo.',
                confirmLabel  : 'Delete Scene',
                cancelLabel   : 'Cancel',
                isDestructive : true
            });
            if (!ok) return;
            Na__PmDev__WorkingScenes = Na__PmDev__WorkingScenes.filter(
                s => s.PresentationMode__Scene__Id !== sceneId
            );                                                               // <-- Normalise below closes the gap it leaves
            if (Na__PmDev__FocusedSceneId === sceneId) {
                Na__PmDev__FocusedSceneId = null;                            // <-- Never hold focus on a scene that no longer exists
            }
        } else if (action === 'update') {
            // IT ASKS FIRST. This button destroys a saved view and there is no
            // undo for it: the old pose is overwritten in memory, written to
            // the project and its thumbnail replaced in one press. Folding the
            // rows made the wrong-row version of that mistake much harder; the
            // confirmation is for the right row at the wrong moment, which
            // folding cannot help with - the camera is simply not where you
            // thought it was.
            const ok = await Na__PmDev__Confirm({
                title         : 'Overwrite "' + sceneName + '"?',
                message       : 'This replaces the scene\'s saved camera, field of view, model layers, navigation '
                              + 'mode, lighting and thumbnail with whatever the viewport is showing right now, and saves it.'
                              + Na__PmDev__DescribeUpdate(targetScene)
                              + ' There is no undo.',
                confirmLabel  : 'Overwrite Scene',
                cancelLabel   : 'Cancel',
                isDestructive : true
            });
            if (!ok) return;

            Na__PmDev__FocusedSceneId = sceneId;                             // <-- Come back to this row after the rebuild
            const captured = await Na__PmDev__CaptureLiveViewIntoScene(targetScene);
            if (!captured) return;
            updatedMode    = Na__PresentationMode__Camera__ResolveSceneNavigationMode(targetScene);
            thumbnailSaved = captured.thumbnailSaved;
        } else if (action === 'flag' || action === 'lighting') {
            // The row already wrote the change to its working copy (layout-only,
            // manual-doors-only, or the Lighting subsection's Save Lighting);
            // what is left is the same commit and write every action ends in.
            if (action === 'flag') Na__PmDev__SyncLiveManualDoorsOnly(targetScene);
            Na__PmDev__FocusedSceneId = sceneId;                             // <-- Hold focus across the rebuild the commit triggers
        } else if (action === 'opening') {
            // ONE OPENING SCENE PER PROJECT. The row has already written the
            // flag on its own scene, or taken it off. Ticked, it comes off
            // every other scene here, hidden groups included, in the same
            // save: the record never holds two, and the chip moves rather
            // than multiplies. Nothing moves the camera: it takes effect on
            // the next page load.
            if (Na__PresentationMode__ProjectJson__IsOpeningScene(targetScene)) {
                Na__PmDev__WorkingScenes.forEach((scene) => {
                    if (scene.PresentationMode__Scene__Id !== sceneId) {
                        delete scene[Na__PresentationMode__ProjectJson__OPENING_SCENE_KEY];
                    }
                });
            }
            openingChanged = true;
            Na__PmDev__FocusedSceneId = sceneId;                             // <-- Hold focus across the rebuild the commit triggers
        } else if (action !== 'regroup') {
            return;                                                          // <-- Unknown action, do nothing
        }

        Na__PmDev__NormaliseSceneOrder(Na__PmDev__WorkingScenes);            // <-- Renumber 1..N inside each affected group
        Na__PmDev__CommitWorkingScenes(Na__PmDev__WorkingScenes);            // <-- Refresh carousel + selector bar

        const isUpdate = (updatedMode !== null);
        const saved    = await Na__PmDev__SaveToFlask(Na__PmDev__WorkingScenes, isUpdate || openingChanged);   // <-- An update and the opening scene say it in their own words
        if (isUpdate && saved && Na__PmDev__ShowToast) {
            Na__PmDev__ShowToast('"' + sceneName + '" updated and saved. It opens in ' + Na__NavigationModes__GetModeLabel(updatedMode) + '.'
                + (thumbnailSaved ? '' : ' Its thumbnail did not upload, so its card keeps the old picture.'), !thumbnailSaved);
        }
        if (openingChanged && saved && Na__PmDev__ShowToast) {
            const opening = Na__PmDev__DescribeOpeningScene(targetScene);   // <-- Read back after the commit: where a page load now opens
            Na__PmDev__ShowToast(opening.message, opening.isWarning);
        }
        Na__PmDev__RenderEditorPanel();                                      // <-- Rows may have moved between group blocks
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Single-Scene Focus
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Which Group Does This Scene Id Sit In?
    // ------------------------------------------------------------
    function Na__PmDev__ResolveGroupIdForSceneId(sceneId) {
        if (!sceneId) return null;
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        const scene  = Na__PmDev__WorkingScenes.find(s => s.PresentationMode__Scene__Id === sceneId);
        if (!scene) return null;
        return Na__PresentationMode__SceneGroups__ResolveSceneGroupId(scene, config);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fold the Rendered Panel Down to the Focused Scene
    // ------------------------------------------------------------
    // A PURE DOM PASS over rows that already exist - it reads no data and
    // writes none. That is the whole point: this runs every time a scene
    // becomes selected, which on a card click is twice (once on the press,
    // once when the flight lands), and re-rendering the panel there would
    // throw away any half-typed name and re-fetch every thumbnail for the
    // privilege.
    //
    // Every group's rows ARE in the document already - a group whose tab is
    // not picked is a hidden container, not an absent one - so folding is
    // entirely a matter of which elements carry is-open.
    //
    // It also marks the row of the scene the carousel is on (is-on-screen),
    // so a row opened by hand that is NOT the view in front of you says so
    // before its Update Scene is pressed.
    // ------------------------------------------------------------
    function Na__PmDev__ApplyFocusToDom(shouldScroll) {
        const panel = Na__PmDev__GetPanel();
        if (!panel) return;

        const activeId = Na__PresentationMode__ProjectJson__GetActiveSceneId();
        let focusedRow = null;

        panel.querySelectorAll('.na-pm-dev__scene-row').forEach((row) => {
            const isFocused = row.dataset.sceneId === Na__PmDev__FocusedSceneId;
            row.classList.toggle('is-open', isFocused);
            row.classList.toggle('is-on-screen', Boolean(activeId) && row.dataset.sceneId === activeId);

            const header = row.querySelector('.na-pm-dev__scene-header');
            if (header) header.setAttribute('aria-expanded', String(isFocused));

            if (isFocused) focusedRow = row;
        });

        // ONE GROUP ON SHOW | Its tab lit, its rows shown
        const shownId = Na__PmDev__ResolveShownGroupId();
        panel.querySelectorAll('.na-pm-dev__group-scenes').forEach((body) => {
            body.classList.toggle('is-open', body.dataset.groupId === shownId);
        });
        panel.querySelectorAll('.na-pm-dev__tab').forEach((tab) => {
            const isShown = tab.dataset.groupId === shownId;
            tab.classList.toggle('is-active', isShown);
            tab.setAttribute('aria-selected', String(isShown));
        });

        if (focusedRow && shouldScroll !== false && focusedRow.offsetParent) {
            focusedRow.scrollIntoView({ block : 'nearest' });                // <-- Instant: this fires mid-flight, a smooth scroll would still be travelling
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Which Group's Tab Is on Show?
    // ------------------------------------------------------------
    // The one picked, while it is still an enabled group; else the group the
    // carousel is showing; else the first. Null on an ungrouped project.
    // ------------------------------------------------------------
    function Na__PmDev__ResolveShownGroupId() {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        const groups = Na__PresentationMode__SceneGroups__IsEnabled()
            ? Na__PresentationMode__SceneGroups__GetEnabledGroups(config)
            : [];
        if (groups.length === 0) return null;

        const ids = groups.map((group) => group.PresentationMode__Group__Id);
        if (Na__PmDev__ShownGroupId && ids.indexOf(Na__PmDev__ShownGroupId) !== -1) return Na__PmDev__ShownGroupId;

        const carouselGroupId = Na__PresentationMode__SceneGroups__GetActiveGroupId();
        if (carouselGroupId && ids.indexOf(carouselGroupId) !== -1) return carouselGroupId;

        return ids[0];
    }
    // ------------------------------------------------------------


    // FUNCTION | Show One Group's Tab
    // ------------------------------------------------------------
    // Only the panel's list changes: the camera and the carousel stay as they
    // are. The open row stays open, out of sight, until another is opened.
    // ------------------------------------------------------------
    function Na__PmDev__ShowGroup(groupId) {
        Na__PmDev__ShownGroupId = groupId || null;
        Na__PmDev__ApplyFocusToDom(false);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open Exactly One Scene and Fold Everything Else
    // ------------------------------------------------------------
    // Opening a scene also shows ITS group's tab, because a scene focused in
    // a group that is not on show would be a row nobody can see - which is
    // indistinguishable from the focus not having happened.
    // ------------------------------------------------------------
    function Na__PmDev__FocusScene(sceneId, shouldScroll) {
        Na__PmDev__FocusedSceneId = sceneId || null;

        const groupId = Na__PmDev__ResolveGroupIdForSceneId(sceneId);
        if (groupId) Na__PmDev__ShownGroupId = groupId;

        Na__PmDev__ApplyFocusToDom(shouldScroll);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Editor Panel Render
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build One Group Tab for the Scene List
    // ------------------------------------------------------------
    // ONE GROUP AT A TIME, AS THE CAROUSEL SHOWS THEM. The fold-down group
    // headings stacked every group's name, count and rows down one column, so
    // the scene you wanted sat under the scenes you did not. A tab shows one
    // group's rows; reordering and dragging never cross a group anyway, and
    // the Group dropdown still moves a scene between them.
    // ------------------------------------------------------------
    function Na__PmDev__BuildGroupTab(groupName, groupId, sceneCount) {
        const tab = document.createElement('button');
        tab.type            = 'button';
        tab.className       = 'na-pm-dev__tab';
        tab.dataset.groupId = groupId;
        tab.title           = groupName + ': ' + Na__PresentationMode__SceneGroups__FormatViewCount(sceneCount);
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', 'false');

        const nameEl = document.createElement('span');
        nameEl.className   = 'na-pm-dev__tab-name';
        nameEl.textContent = groupName;
        tab.appendChild(nameEl);

        const countEl = document.createElement('span');
        countEl.className   = 'na-pm-dev__tab-count';
        countEl.textContent = String(sceneCount);
        tab.appendChild(countEl);

        tab.addEventListener('click', () => Na__PmDev__ShowGroup(groupId));
        return tab;
    }
    // ------------------------------------------------------------


    // FUNCTION | Render the Scene Rows, Clustered Under Their Group Headings
    // ------------------------------------------------------------
    // The displayed #N is the scene's position WITHIN its group, matching the
    // per-group Order that is written to the project JSON and the position the
    // carousel shows. Reorder arrows disable at each group's own edges, since
    // reordering never crosses a group boundary.
    //
    // An ungrouped project falls through to one flat, unheaded list numbered
    // 1..N, exactly as the panel looked before this feature existed.
    // ------------------------------------------------------------
    function Na__PmDev__RenderSceneRowsGroupedByGroup(panel) {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        const groups = Na__PresentationMode__SceneGroups__IsEnabled()
            ? Na__PresentationMode__SceneGroups__GetEnabledGroups(config)
            : [];

        const handlers = {
            camera            : Na__PmDev__Camera,
            showToast         : Na__PmDev__ShowToast,                        // <-- A drawing card's rename saves and confirms on the spot
            focusedSceneId    : Na__PmDev__FocusedSceneId,                   // <-- The one row that is open
            onFocusToggle     : (sceneId) => Na__PmDev__FocusScene(sceneId, false),
            isAdvancedOpen    : (sceneId) => Na__PmDev__AdvancedOpenIds.has(sceneId),
            onAdvancedToggle  : (sceneId, willOpen) => {
                if (willOpen) { Na__PmDev__AdvancedOpenIds.add(sceneId); }
                else          { Na__PmDev__AdvancedOpenIds.delete(sceneId); }
            },
            onPreview         : (sceneId) => { Na__PresentationMode__UI__GoToSceneById(sceneId); },
            onMoveByOffset    : Na__PmDev__MoveSceneByOffset,
            onMoveToPosition  : Na__PmDev__MoveSceneToPosition,
            onMutate          : Na__PmDev__HandleRowMutation,
            onSceneToKeyframe : Na__PmDev__SceneToKeyframe ? Na__PmDev__SendSceneToKeyframe : null   // <-- No Video Studio, no button
        };

        const appendRow = (container, scene, indexInGroup, countInGroup) => {
            const row = Na__PresentationMode__DevMenu__BuildSceneRow(scene, indexInGroup, countInGroup, handlers);
            Na__PresentationMode__DevMenu__AttachSceneRowDragHandlers(row, {
                canDropOn : Na__PmDev__CanDropOn,                            // <-- Same group only
                onDrop    : Na__PmDev__HandleSceneDrop                       // <-- Reorder, renumber, save, rebuild
            });
            container.appendChild(row);
        };

        // UNGROUPED PROJECT | One flat list, legacy behaviour
        if (groups.length === 0) {
            const rowCount = Na__PmDev__WorkingScenes.length;
            Na__PmDev__WorkingScenes.forEach((scene, index) => appendRow(panel, scene, index, rowCount));
            return;
        }

        // GROUPED PROJECT | A tab per group, then each group's own run of rows
        // (only the shown group's run is visible; the focus pass decides which)
        const tabs = document.createElement('div');
        tabs.className = 'na-pm-dev__tabs';
        tabs.setAttribute('role', 'tablist');
        tabs.setAttribute('aria-label', 'Scene groups');
        panel.appendChild(tabs);

        groups.forEach((group) => {
            const groupId = group.PresentationMode__Group__Id;
            const inGroup = Na__PmDev__WorkingScenes.filter(scene =>
                Na__PresentationMode__SceneGroups__ResolveSceneGroupId(scene, config) === groupId
            );

            tabs.appendChild(Na__PmDev__BuildGroupTab(group.PresentationMode__Group__Name || groupId, groupId, inGroup.length));

            const body = document.createElement('div');
            body.className       = 'na-pm-dev__group-scenes';
            body.dataset.groupId = groupId;                                  // <-- The focus pass shows and hides by this
            body.setAttribute('role', 'tabpanel');

            if (inGroup.length === 0) {
                const empty = document.createElement('p');
                empty.className   = 'na-pm-dev__empty';
                empty.textContent = 'No scenes in this group yet.';
                body.appendChild(empty);
            }

            inGroup.forEach((scene, index) => appendRow(body, scene, index, inGroup.length));
            panel.appendChild(body);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Cross Section Capture Toggle Row
    // ------------------------------------------------------------
    // Default OFF every session; while ON, Update Scene and Add Scene From
    // Camera bind the live cross-section state (geometry + style) to that
    // scene for R2 / web playback.
    // ------------------------------------------------------------
    function Na__PmDev__BuildCaptureToggleRow() {
        const row = document.createElement('label');
        row.className = 'na-pm-dev__capture-row';

        const check = document.createElement('input');
        check.type      = 'checkbox';
        check.className = 'na-pm-dev__checkbox';
        check.checked   = Na__SectSceneData__IsCaptureEnabled();
        check.addEventListener('change', () => {
            Na__SectSceneData__SetCaptureEnabled(check.checked);
        });

        const text = document.createElement('span');
        text.textContent = 'Capture Cross Sections On Scene Update';
        text.title       = 'While ticked, Update Scene and Add Scene From Camera also save the current cross-section planes and style against that scene.';

        row.appendChild(check);
        row.appendChild(text);
        return row;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Add Scene From Camera Button for the Panel's Bar
    // ------------------------------------------------------------
    // THE MAIN ACTION, WHERE IT TAKES NO TRAVEL TO REACH. It used to be at the
    // foot of the list, three screens of scrolling from the view just framed
    // on a twenty-scene project, with an unlabelled square + at the top that
    // sat beside "Scene Groups" and read as "add a group". Now it is one
    // labelled button in the bar, which never scrolls away.
    // ------------------------------------------------------------
    function Na__PmDev__BuildAddSceneButton() {
        const addBtn = document.createElement('button');
        addBtn.type        = 'button';
        addBtn.className   = 'na-pm-dev__btn na-pm-dev__btn--primary na-pm-dev__btn--add';
        addBtn.textContent = '+ Add Scene From Camera';
        addBtn.title       = 'Capture the current camera, model layers, navigation mode and lighting as a new scene, '
                           + 'in the group the carousel is showing';
        addBtn.addEventListener('click', () => Na__PmDev__AddSceneFromCamera());
        return addBtn;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the All Scenes Fold (batch walks, export, clear)
    // ------------------------------------------------------------
    // FOLDED, BELOW THE LIST. Everything in it acts on every scene at once and
    // is used a few times a project, so none of it earns a place beside the
    // scene being edited. Its fold is remembered across rebuilds. Save All To
    // Project is gone: every change saves as it is made, and the bar says so.
    // ------------------------------------------------------------
    function Na__PmDev__BuildAllScenesSection() {
        const section = document.createElement('div');
        section.className = 'na-pm-dev__fold';

        const toggle = document.createElement('button');
        toggle.type      = 'button';
        toggle.className = 'na-pm-dev__fold-toggle';
        toggle.setAttribute('aria-expanded', String(Na__PmDev__AllScenesOpen));
        toggle.innerHTML = 'All Scenes <span class="na-pm-dev__advanced-arrow">&#9662;</span>';

        const body = document.createElement('div');
        body.className = 'na-pm-dev__fold-body';
        body.classList.toggle('is-open', Na__PmDev__AllScenesOpen);

        toggle.addEventListener('click', () => {
            Na__PmDev__AllScenesOpen = !body.classList.contains('is-open');
            body.classList.toggle('is-open', Na__PmDev__AllScenesOpen);
            toggle.setAttribute('aria-expanded', String(Na__PmDev__AllScenesOpen));
        });

        body.appendChild(Na__PmDev__BuildCaptureToggleRow());
        body.appendChild(Na__PmDev__BuildGlobalActions());
        body.appendChild(Na__PmDev__BuildDangerActions());

        section.appendChild(toggle);
        section.appendChild(body);
        return section;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the All Scenes Buttons
    // ------------------------------------------------------------
    // A TWO-COLUMN GRID, not a wrapping row, so the pairing is on purpose:
    // the two batch walks on the first line, export on its own.
    // ------------------------------------------------------------
    function Na__PmDev__BuildGlobalActions() {
        const globalActions = document.createElement('div');
        globalActions.className = 'na-pm-dev__global-actions';

        // UPDATE ALL THUMBNAILS
        const thumbsBtn = document.createElement('button');
        thumbsBtn.type        = 'button';
        thumbsBtn.className   = 'na-pm-dev__btn';
        thumbsBtn.textContent = 'Update All Thumbnails';
        thumbsBtn.title       = 'Walk every scene, re-render its thumbnail, upload them all and save once';
        thumbsBtn.addEventListener('click', () => Na__PmDev__UpdateAllThumbnails());
        globalActions.appendChild(thumbsBtn);

        // DOWNLOAD ALL IMAGES
        const imagesBtn = document.createElement('button');
        imagesBtn.type        = 'button';
        imagesBtn.className   = 'na-pm-dev__btn';
        imagesBtn.textContent = 'Download All Images';
        imagesBtn.title       = 'Walk every scene and export a full-size image of each, at the current Image Export settings';
        imagesBtn.addEventListener('click', () => Na__PmDev__DownloadAllImages());
        globalActions.appendChild(imagesBtn);

        // EXPORT JSON | On its own line: it changes nothing
        const exportBtn = document.createElement('button');
        exportBtn.type        = 'button';
        exportBtn.className   = 'na-pm-dev__btn na-pm-dev__btn--wide';
        exportBtn.textContent = 'Export JSON';
        exportBtn.title       = 'Download this project\'s PresentationMode block as a JSON file';
        exportBtn.addEventListener('click', () => Na__PmDev__ExportJson());
        globalActions.appendChild(exportBtn);

        return globalActions;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build the Danger Zone (Clear All, alone under a rule)
    // ------------------------------------------------------------
    // Kept below a rule, on its own, with nothing beside it. It used to share
    // a wrapping row with Export JSON, which meant the distance between
    // "download a backup" and "delete everything" was however the panel
    // happened to wrap that day. The rule is there to be crossed
    // deliberately; the section is deliberately not labelled, because a
    // heading reading DANGER over one button is noise - the isolation and the
    // typed word already say it.
    // ------------------------------------------------------------
    function Na__PmDev__BuildDangerActions() {
        const wrap = document.createElement('div');

        const rule = document.createElement('hr');
        rule.className = 'na-pm-dev__rule';
        wrap.appendChild(rule);

        const dangerActions = document.createElement('div');
        dangerActions.className = 'na-pm-dev__danger-actions';

        const clearBtn = document.createElement('button');
        clearBtn.type        = 'button';
        clearBtn.className   = 'na-pm-dev__btn na-pm-dev__btn--danger';
        clearBtn.textContent = 'Clear All Scenes';
        clearBtn.title       = 'Delete every Presentation Mode scene on this project. Asks you to type CLEAR first.';
        clearBtn.addEventListener('click', () => Na__PmDev__ClearAllScenes());
        dangerActions.appendChild(clearBtn);

        wrap.appendChild(dangerActions);
        return wrap;
    }
    // ------------------------------------------------------------


    // FUNCTION | Rebuild the Entire Scene Editor Panel
    // ------------------------------------------------------------
    function Na__PmDev__RenderEditorPanel() {
        const panel = Na__PmDev__GetPanel();
        if (!panel) return;

        panel.innerHTML = '';                                                // <-- Clear and rebuild

        // SCENE GROUPS SECTION | Rendered first, placed last
        // ------------------------------------------------------------
        // The group editor seeds the default groups into the live config on
        // its first render, and the tabs below read them, so it is drawn
        // before the list. It goes at the foot of the panel, folded: groups
        // are set up once a project and edited rarely after.
        //
        // The group editor owns everything inside this container. It mutates
        // the shared live config and raises its changed event, which this
        // module answers with the one normalise -> commit -> save path.
        // @delegate: ./Na__PresentationMode__DevMenu__GroupEditor__.js
        // ------------------------------------------------------------
        const groupContainer = document.createElement('div');
        groupContainer.className = 'na-pm-dev__group-container';
        Na__PresentationMode__DevMenu__RenderGroupEditor(groupContainer, Na__PmDev__ShowToast);

        // SORT ONCE INTO THE WORKING ARRAY so array index == displayed position.
        // Every reorder operation works on array position, so the array and
        // the panel must agree before any row is built. The sort is
        // group-aware, so a group's scenes always form one unbroken run.
        Na__PmDev__WorkingScenes = Na__PmDev__SortScenesByOrder(Na__PmDev__GetWorkingScenes());
        Na__PmDev__NormaliseSceneOrder(Na__PmDev__WorkingScenes);            // <-- Collapse to a clean 1..N inside each group
        Na__PmShell__SetCount(Na__PmDev__WorkingScenes.length);

        if (Na__PmDev__WorkingScenes.length === 0) {
            const empty = document.createElement('p');
            empty.className   = 'na-pm-dev__empty';
            empty.textContent = 'No scenes yet. Frame a view, then Add Scene From Camera.';
            panel.appendChild(empty);
        } else {
            Na__PmDev__RenderSceneRowsGroupedByGroup(panel);
        }

        // BELOW THE LIST | Two folds: the groups, and what acts on every scene
        panel.appendChild(groupContainer);
        panel.appendChild(Na__PmDev__BuildAllScenesSection());

        Na__PmDev__ApplyFocusToDom(false);                                   // <-- Restore the open row after any rebuild
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Scene Mutations
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Generate Next Unique Scene Id
    // ------------------------------------------------------------
    function Na__PmDev__GetNextSceneId(existingScenes) {
        const usedIds = new Set(existingScenes.map(s => s.PresentationMode__Scene__Id));
        let n = existingScenes.length + 1;
        let candidate = `Scene_${String(n).padStart(3, '0')}`;
        while (usedIds.has(candidate)) {                                    // <-- Avoid collisions after deletes
            n++;
            candidate = `Scene_${String(n).padStart(3, '0')}`;
        }
        return candidate;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Presentation Scenes Panel Open?
    // ------------------------------------------------------------
    // Read from the DOM, as the Video Studio panel reads its own, so it can
    // never fall out of step with the toggle.
    // ------------------------------------------------------------
    function Na__PmDev__IsPanelOpen() {
        const panel = Na__PmDev__GetPanel();
        return Boolean(panel && panel.classList.contains('is-open'));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | File a New Scene: Id, Group, Thumbnail, Save, Show
    // ------------------------------------------------------------
    // The one tail every new scene goes through, whichever door it came in
    // by: Add Scene From Camera, and a Video Studio keyframe made into a
    // scene. Two doors into one room, so the two can never number, file or
    // save a new scene differently.
    //
    // record holds the camera and everything else the scene is a snapshot
    // of. It is given the next free id, a name if it has none, the
    // placeholder thumbnail path, the group the carousel is showing and the
    // live cross section (toggle-gated). renderThumbnail(scene) then makes
    // and uploads its picture, setting ThumbnailUrl when the server takes it.
    //
    // Returns { scene, saved }.
    // ------------------------------------------------------------
    async function Na__PmDev__FileNewScene(record, renderThumbnail) {
        // WORKING ARRAY | The open panel keeps it, holding any in-row edit not
        // yet saved. A shut panel has not read the config since it last
        // closed, so the array is read fresh rather than filed into stale.
        if (!Na__PmDev__IsPanelOpen()) {
            Na__PmDev__WorkingScenes = Na__PmDev__SortScenesByOrder(Na__PmDev__GetWorkingScenes());
        }

        const existing = Na__PmDev__WorkingScenes;                          // <-- Shared array (preserves in-row edits)
        const sceneId  = Na__PmDev__GetNextSceneId(existing);               // <-- Auto Scene_001, Scene_002 ...

        // IDENTITY FIRST | Id, name and thumbnail lead the record in the
        // project JSON, as they always have; whatever else the record carries
        // follows in the order it was built.
        const {
            PresentationMode__Scene__Id           : _givenId,
            PresentationMode__Scene__Name         : givenName,
            PresentationMode__Scene__ThumbnailUrl : _givenThumb,
            ...snapshot
        } = record;

        const newScene = {
            PresentationMode__Scene__Id           : sceneId,
            PresentationMode__Scene__Name         : givenName || `Scene ${existing.length + 1}`,
            PresentationMode__Scene__ThumbnailUrl : `PresentationMode/Thumbnails/${sceneId}.webp`,
            ...snapshot
        };

        // GROUP | A new scene joins the group the carousel is currently showing
        // ------------------------------------------------------------
        // You frame a kitchen view while browsing Interior 3D Views and that is
        // where it lands, rather than dropping into Exterior and needing to be
        // moved. Falls back to the first enabled group when nothing is active.
        // ------------------------------------------------------------
        const Na__ActiveConfig  = Na__PresentationMode__ProjectJson__GetActiveConfig();
        const Na__NewSceneGroup = Na__PresentationMode__SceneGroups__GetActiveGroupId()
            || Na__PresentationMode__SceneGroups__GetFallbackGroupId(Na__ActiveConfig);
        if (Na__NewSceneGroup) newScene.PresentationMode__Scene__GroupId = Na__NewSceneGroup;

        // CROSS SECTION CAPTURE | Bind the live section state to the new scene (toggle-gated, default OFF)
        Na__PmDev__CaptureCrossSectionIfEnabled(newScene);

        // RENDER + UPLOAD THUMBNAIL FIRST so the carousel card has an image
        await renderThumbnail(newScene);                                    // <-- Sets ThumbnailUrl on success

        Na__PmDev__WorkingScenes = [...existing, newScene];                 // <-- Append to shared array
        Na__PmDev__NormaliseSceneOrder(Na__PmDev__WorkingScenes);           // <-- Give it a correct 1..N slot inside ITS group

        // FOCUS THE NEW SCENE | Set BEFORE the commit, because committing
        // re-dispatches the scenes-loaded event and that rebuilds this panel.
        // Focus is read during the rebuild, so a new scene arrives already
        // open with every other row folded behind it - the one row you want
        // to name is the one row on screen.
        Na__PmDev__FocusedSceneId = newScene.PresentationMode__Scene__Id;

        Na__PmDev__CommitWorkingScenes(Na__PmDev__WorkingScenes);           // <-- Updates config + live UI refresh

        const saved = await Na__PmDev__SaveToFlask(Na__PmDev__WorkingScenes); // <-- Auto-persist to project.json
        Na__PmDev__FocusScene(newScene.PresentationMode__Scene__Id, true);  // <-- Open it and scroll to it
        Na__PmDev__RenderEditorPanel();                                     // <-- Rebuild panel to show new row
        Na__PmDev__ApplyFocusToDom(true);                                   // <-- Scroll the freshly built row into view

        return { scene : newScene, saved : saved === true };
    }
    // ------------------------------------------------------------


    // FUNCTION | Add a New Scene From the Current Camera Position
    // ------------------------------------------------------------
    // Builds the scene from the live camera, files it into the group the
    // carousel is currently showing, renders + uploads the WebP thumbnail,
    // commits to the in-memory config (which refreshes the carousel and
    // layout), and auto-saves the project.json.
    // ------------------------------------------------------------
    async function Na__PmDev__AddSceneFromCamera() {
        if (!Na__PmDev__Camera) return;

        // A DRAWING IS NOT A CAMERA. Capturing here would file the perspective
        // camera's pose as an ordinary 3D scene sitting in the drawing's group;
        // a drawing card is created from the drawing's own panel instead.
        if (Na__DrawView__IsActive()) {
            Na__PmDev__ShowToast && Na__PmDev__ShowToast('Leave the drawing before adding a scene from the camera. A drawing card is created from its own panel.', true);
            return;
        }

        const built = Na__PresentationMode__Camera__BuildSceneCameraJson(Na__PmDev__Camera, Na__PmDev__Controls);
        if (!built) return;

        const currentFov = parseFloat(Na__PmDev__Camera.fov.toFixed(4));
        const lensMm     = Math.round(Na__PresentationMode__DevMenu__FovToFocalMm(currentFov));

        const record = {
            PresentationMode__Scene__LensMm                      : lensMm,
            PresentationMode__Scene__TransitionTimeToNextSceneMs : Na__PresentationMode__DevMenu__TRANSITION_DEFAULT_MS,
            PresentationMode__Scene__TransitionEasing            : 'easeInOutCubic',
            PresentationMode__Scene__CameraPosition              : built.cameraPosition,
            PresentationMode__Scene__OrbitHelperCubePosition     : built.orbitHelperCubePosition
        };

        Na__PmDev__CaptureLiveNavigationMode(record);                       // <-- Added while flying: a fly scene
        Na__SceneLighting__CaptureIntoScene(record);                        // <-- Lit as the viewport is, so the thumbnail and the scene agree

        const filed = await Na__PmDev__FileNewScene(record, Na__PmDev__RegenerateThumbnail);   // <-- The picture is the live viewport

        if (filed.saved) {
            Na__PmDev__ShowToast && Na__PmDev__ShowToast(`Scene "${filed.scene.PresentationMode__Scene__Name}" added and saved to ${Na__PmDev__ProjectCode}.`);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Hand One Scene to the Video Studio as a New Keyframe
    // ------------------------------------------------------------
    // The working copy goes across, so a name or a FOV changed in the row
    // and not yet saved goes as it is shown. A COPY, never the record: the
    // keyframe is a new thing made from the scene, and the two are never
    // kept in step afterwards. Changing either later leaves the other alone.
    // ------------------------------------------------------------
    function Na__PmDev__SendSceneToKeyframe(sceneId) {
        if (typeof Na__PmDev__SceneToKeyframe !== 'function') return;

        const scene = Na__PmDev__WorkingScenes.find(s => s.PresentationMode__Scene__Id === sceneId);
        if (!scene) return;

        Na__PmDev__SceneToKeyframe(JSON.parse(JSON.stringify(scene)));
    }
    // ------------------------------------------------------------


    // FUNCTION | Export PresentationMode JSON Block as Download
    // ------------------------------------------------------------
    function Na__PmDev__ExportJson() {
        const config = Na__PresentationMode__ProjectJson__GetActiveConfig();
        if (!config) return;

        const jsonStr = JSON.stringify({ PresentationMode__SavedCameraScenes: config }, null, 4);
        const blob    = new Blob([jsonStr], { type: 'application/json' });
        const a       = document.createElement('a');
        a.href        = URL.createObjectURL(blob);
        a.download    = `PresentationMode__SavedCameraScenes__${Na__PmDev__ProjectCode || 'export'}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
    }
    // ------------------------------------------------------------


    // FUNCTION | Clear All Presentation Scenes Behind a Typed Confirmation
    // ------------------------------------------------------------
    // THE WORD MUST BE TYPED BEFORE ANYTHING HAPPENS AT ALL. Nothing is
    // emptied, nothing is committed and nothing is saved until the dialog
    // comes back true - the order below is the point of this function.
    //
    // This is the one button in the panel that can undo weeks of work in a
    // press. Every scene in the project goes, and with them every drawing
    // sheet viewport that pointed at one, because a viewport whose scene no
    // longer exists has nothing to draw. A yes/no dialog is not enough: yes is
    // what you press to get a dialog out of the way. A word you have to read
    // and type in capitals is not something a hand does by itself.
    // ------------------------------------------------------------
    async function Na__PmDev__ClearAllScenes() {
        const sceneCount = Na__PmDev__WorkingScenes.length;

        const confirmed = await Na__PmDev__ConfirmTyped({
            title         : 'Delete all ' + sceneCount + ' scenes?',
            message       : 'Every Presentation Mode scene on this project is deleted and the empty block is saved. '
                          + 'Any drawing sheet viewport pointing at one of these scenes loses what it was drawing. '
                          + 'This cannot be undone.',
            requiredWord  : 'CLEAR',
            confirmLabel  : 'Delete All Scenes',
            cancelLabel   : 'Cancel',
            isDestructive : true
        });
        if (!confirmed) return;                                              // <-- Nothing has been touched at this point

        Na__PmDev__WorkingScenes  = [];                                      // <-- Empty the shared array
        Na__PmDev__FocusedSceneId = null;
        Na__PmDev__ShownGroupId   = null;
        Na__PmDev__CommitWorkingScenes(Na__PmDev__WorkingScenes);
        await Na__PmDev__SaveToFlask(Na__PmDev__WorkingScenes);
        Na__PmDev__RenderEditorPanel();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Batch Operations (drivers)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One-Line Summary of What a Batch Did
    // ------------------------------------------------------------
    // skippedCount comes from THIS function's caller, not from the batch
    // result. The caller hands the batch a list it has already filtered down
    // to the walkable scenes, so the batch re-partitions a list with nothing
    // left to skip and always reports zero.
    // ------------------------------------------------------------
    function Na__PmDev__SummariseBatch(verb, done, result, skippedCount) {
        const parts = [`${done} ${verb}`];
        if (result.failed)  parts.push(`${result.failed} failed`);
        if (skippedCount)   parts.push(`${skippedCount} drawing scene(s) skipped`);
        if (result.stopped && !result.noViewport) parts.push('stopped early');
        return parts.join(', ') + '.';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Did This Run Have Anything the User Must Read?
    // ------------------------------------------------------------
    // Skipped drawing scenes do NOT count: they were named in the confirmation
    // before the run started and are the expected outcome, not a problem.
    // ------------------------------------------------------------
    function Na__PmDev__BatchHadProblems(result) {
        return Boolean(result.failed) || Boolean(result.stopped) || Boolean(result.noViewport);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Describe What a Batch Is About to Walk
    // ------------------------------------------------------------
    function Na__PmDev__DescribeBatch() {
        const partition = Na__PresentationMode__DevMenu__PartitionBatchScenes(Na__PmDev__WorkingScenes);

        if (partition.eligible.length === 0) {
            if (Na__PmDev__ShowToast) {
                Na__PmDev__ShowToast('No 3D scenes to walk. Drawing scenes are handled by their own panels.', true);
            }
            return null;
        }
        return partition;
    }
    // ------------------------------------------------------------


    // FUNCTION | Re-Render Every Scene's Thumbnail and Save Once
    // ------------------------------------------------------------
    // The batch mutates the working scenes as it goes, and THIS function owns
    // the single commit and the single save at the end - twenty scenes cost
    // twenty small image writes and one project write, not twenty of each. A
    // run that is stopped part-way still saves what it finished, so the
    // thumbnails already uploaded are not orphaned from their records.
    // ------------------------------------------------------------
    async function Na__PmDev__UpdateAllThumbnails() {
        if (Na__PresentationMode__DevMenu__IsBatchBusy()) return;

        const partition = Na__PmDev__DescribeBatch();
        if (!partition) return;

        const total = partition.eligible.length;
        const confirmed = await Na__PmDev__Confirm({
            title         : 'Re-render ' + total + ' thumbnails?',
            message       : 'Every 3D scene is visited in turn, re-rendered at thumbnail size and uploaded, '
                          + 'replacing the thumbnail it has now. The viewport moves while this runs and returns to '
                          + 'where it is now when it finishes.'
                          + (partition.skipped.length
                              ? ' ' + partition.skipped.length + ' drawing scene(s) are skipped - their own panels own those.'
                              : ''),
            confirmLabel  : 'Re-render All',
            cancelLabel   : 'Cancel',
            isDestructive : true
        });
        if (!confirmed) return;

        const progress = Na__PmDev__OpenProgress({
            title         : 'Updating thumbnails',
            message       : 'Walking every scene in turn.',
            initialStatus : 'Starting...'
        });

        let result;
        try {
            result = await Na__PresentationMode__DevMenu__UpdateAllThumbnails(partition.eligible, progress);
        } catch (batchError) {
            console.error('[ValeVision3D] Thumbnail batch failed:', batchError);
            progress.Close();
            if (Na__PmDev__ShowToast) Na__PmDev__ShowToast('Thumbnail batch failed - see console.', true);
            return;
        }

        // SAVE WHAT WAS DONE, EVEN IF THE RUN ENDED EARLY. A stop or a
        // collapsed window still leaves real images already uploaded, and the
        // records that point at them are in memory only until this save.
        if (result.updated > 0) {
            Na__PmDev__CommitWorkingScenes(Na__PmDev__WorkingScenes);
            await Na__PmDev__SaveToFlask(Na__PmDev__WorkingScenes);
        }

        const summary = Na__PmDev__SummariseBatch('updated', result.updated, result, partition.skipped.length)
            + (result.noViewport ? ' The window lost its viewport, so the run stopped there.' : '');

        progress.Finish(summary, { hadProblems : Na__PmDev__BatchHadProblems(result) });
        Na__PmDev__RenderEditorPanel();                                      // <-- Rows re-read their thumbnails
        if (Na__PmDev__ShowToast) {
            Na__PmDev__ShowToast('Thumbnails: ' + summary, result.failed > 0 || result.noViewport);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Export a Full-Size Image of Every Scene
    // ------------------------------------------------------------
    // Renders nothing itself: it confirms, opens the progress dialog and hands
    // the walk to the batch module, which drives the Image Export panel's own
    // render path so the images match what that panel is set to.
    // ------------------------------------------------------------
    async function Na__PmDev__DownloadAllImages() {
        if (Na__PresentationMode__DevMenu__IsBatchBusy()) return;

        const partition = Na__PmDev__DescribeBatch();
        if (!partition) return;

        const total = partition.eligible.length;
        const confirmed = await Na__PmDev__Confirm({
            title         : 'Export ' + total + ' images?',
            message       : 'Every 3D scene is visited in turn and exported at the current Image Export settings, '
                          + 'arriving as ' + total + ' separate downloads. A large resolution makes this a long job. '
                          + 'The viewport returns to where it is now when it finishes.'
                          + (partition.skipped.length
                              ? ' ' + partition.skipped.length + ' drawing scene(s) are skipped.'
                              : ''),
            confirmLabel  : 'Export All',
            cancelLabel   : 'Cancel',
            isDestructive : false
        });
        if (!confirmed) return;

        const progress = Na__PmDev__OpenProgress({
            title         : 'Exporting images',
            message       : 'Rendering each scene at the current export settings.',
            initialStatus : 'Starting...'
        });

        let result;
        try {
            result = await Na__PresentationMode__DevMenu__DownloadAllImages(partition.eligible, progress);
        } catch (batchError) {
            console.error('[ValeVision3D] Image batch failed:', batchError);
            progress.Close();
            if (Na__PmDev__ShowToast) Na__PmDev__ShowToast('Image batch failed - see console.', true);
            return;
        }

        if (result.notReady) {
            progress.Close();
            if (Na__PmDev__ShowToast) {
                Na__PmDev__ShowToast('Image Export is not available on this build, so there are no settings to export at.', true);
            }
            return;
        }

        const summary = Na__PmDev__SummariseBatch('exported', result.exported, result, partition.skipped.length)
            + (result.noViewport ? ' The window lost its viewport, so the run stopped there.' : '');

        progress.Finish(summary, { hadProblems : Na__PmDev__BatchHadProblems(result) });
        if (Na__PmDev__ShowToast) {
            Na__PmDev__ShowToast('Images: ' + summary, result.failed > 0 || result.noViewport);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Localhost-Only Presentation Mode Scene Editor
    // ------------------------------------------------------------
    function Na__PresentationMode__DevMenu__InitializeSceneEditor(camera, controls, showToast) {
        if (!Na__DevGate__IsAuthoringEnabled()) return;                   // <-- Production guard: never shown hosted

        Na__PmDev__Camera      = camera;
        Na__PmDev__Controls    = controls;
        Na__PmDev__ShowToast   = (message, isError) => {                    // <-- In its own window the toast is on the other screen, so the bar says it too
            if (typeof showToast === 'function') showToast(message, isError);
            Na__PmShell__Say(message, isError === true);
        };
        Na__PmDev__ProjectCode = Na__AppUtils__GetProjectCodeFromUrl();

        Na__PresentationMode__DevMenu__SetBatchContext(camera, controls);     // <-- The batch walks with the same camera this panel edits

        const menuItem  = document.getElementById(Na__PmDev__ITEM_ID);       // <-- Dev menu wrapper li
        const toggleBtn = document.getElementById(Na__PmDev__TOGGLE_ID);     // <-- Open/close button
        const panel     = document.getElementById(Na__PmDev__PANEL_ID);      // <-- Content container

        if (!menuItem || !toggleBtn || !panel) return;

        menuItem.style.display = '';                                         // <-- Reveal the dev section

        // ITS OWN PANEL | Out of the Dev Tools list, docked on the left
        // ------------------------------------------------------------
        // The Dev Tools row stays as the switch. The panel stays open while
        // the carousel and the model are used, and closes with its own Close.
        // @delegate: ./Na__PresentationMode__DevMenu__SceneManagerShell__.js
        // ------------------------------------------------------------
        const shell = Na__PmShell__Initialize({
            panel,
            toggleButton : toggleBtn,
            title        : Na__PmDev__PANEL_TITLE,
            infoText     : Na__PmDev__HOW_TO,
            toast        : Na__PmDev__ShowToast,
            onClose      : () => { Na__PmDev__FlushQueuedSave(); }           // <-- A field still waiting is written now
        });
        if (shell && shell.barMain) shell.barMain.appendChild(Na__PmDev__BuildAddSceneButton());

        toggleBtn.addEventListener('click', () => {
            if (Na__PmShell__IsOpen()) {
                if (Na__PmShell__IsInWindow()) {
                    Na__PmShell__Focus();                                    // <-- On another screen: bring it forward, never shut it from here
                    return;
                }
                Na__PmShell__Close();
                return;
            }

            // OPEN ON THE SCENE THE VIEWPORT IS ALREADY SHOWING. Opening
            // the panel is almost always the second half of "this view
            // needs changing", so it starts pointed at that view rather
            // than at a list to search.
            Na__PmDev__ProjectCode    = Na__AppUtils__GetProjectCodeFromUrl();
            Na__PmDev__FocusedSceneId = Na__PresentationMode__ProjectJson__GetActiveSceneId();

            Na__PmShell__Open();                                             // <-- Docked, or in its own window when that is where it was last
            Na__PmDev__RenderEditorPanel();                                  // <-- Rebuild on each open so data is fresh
            Na__PmDev__FocusScene(Na__PmDev__FocusedSceneId, true);          // <-- Show that scene's group and scroll to it
        });

        // A FIELD STILL WAITING WHEN THE PAGE GOES | Best effort: write it now
        window.addEventListener('pagehide', () => { Na__PmDev__FlushQueuedSave(); });

        // RE-RENDER WHEN SCENES LOAD (project switch, a drawing's own card)
        // ------------------------------------------------------------
        // Not for this editor's own commits (detail.source): each of its
        // actions rebuilds when it needs to, and a field that saves itself
        // must keep its caret.
        // ------------------------------------------------------------
        window.addEventListener('na-presentation-mode-scenes-loaded', (event) => {
            const detail = event.detail || {};
            if (detail.projectCode) Na__PmDev__ProjectCode = detail.projectCode;
            if (detail.source === Na__PmDev__COMMIT_SOURCE) return;
            if (panel.classList.contains('is-open')) {
                Na__PmDev__RenderEditorPanel();                              // <-- Refresh if panel already open
            }
        });

        // FOLLOW THE CAROUSEL | Whichever scene is selected is the scene this panel opens
        // ------------------------------------------------------------
        // The fix for the failure this whole rebuild is about: editing the
        // wrong scene. Pick a card, step with the chevrons or press a number
        // key, and the panel folds down to that one scene with every other
        // group closed behind it, so the Update Scene button in front of you
        // always belongs to the view in front of you.
        //
        // A DOM FOLD, NEVER A REBUILD. This fires twice on a card click - once
        // on the press and once when the flight lands - and a rebuild there
        // would discard a half-typed name and re-fetch every thumbnail, twice,
        // for a change of which rows are visible.
        // @delegate: ./Na__PresentationMode__UI__SceneCarousel.js
        // ------------------------------------------------------------
        window.addEventListener(Na__PresentationMode__UI__SCENE_SELECTED_EVENT, (event) => {
            if (!panel.classList.contains('is-open')) return;                // <-- Nothing rendered to fold
            const sceneId = event.detail && event.detail.sceneId;
            if (!sceneId) return;
            if (sceneId === Na__PmDev__FocusedSceneId) {
                Na__PmDev__ApplyFocusToDom(false);                           // <-- Already there: only the on-screen mark moves, no re-scroll mid-flight
                return;
            }
            Na__PmDev__FocusScene(sceneId, true);
        });

        // PERSIST WHEN THE GROUP EDITOR CHANGES SOMETHING
        // ------------------------------------------------------------
        // The group editor mutates the shared live config and raises this
        // event rather than saving for itself. Groups and scenes live in the
        // same project JSON block, so routing both through this one path keeps
        // a single implementation of normalise -> commit -> write to R2 and
        // guarantees a group edit and a scene edit can never disagree about
        // what was written.
        // @delegate: ./Na__PresentationMode__DevMenu__GroupEditor__.js
        // ------------------------------------------------------------
        window.addEventListener(Na__PresentationMode__DevMenu__GROUPS_CHANGED_EVENT, async () => {
            Na__PmDev__WorkingScenes = Na__PmDev__SortScenesByOrder(Na__PmDev__GetWorkingScenes()); // <-- Re-read: groups may have moved scenes
            Na__PmDev__NormaliseSceneOrder(Na__PmDev__WorkingScenes);        // <-- Renumber inside each group
            Na__PmDev__CommitWorkingScenes(Na__PmDev__WorkingScenes);        // <-- Refresh carousel + selector bar
            await Na__PmDev__SaveToFlask(Na__PmDev__WorkingScenes);          // <-- Groups ride along inside the same config object
            Na__PmDev__RenderEditorPanel();                                  // <-- Rebuild rows under their new headings
        });

        console.log('[ValeVision3D] Presentation Mode Dev Editor initialized.');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Video Studio Conversions (Keyframe <-> Presentation Scene)
// -----------------------------------------------------------------------------

    // FUNCTION | Add a Scene Built Somewhere Else
    // ------------------------------------------------------------
    // For the Video Studio, which makes a scene from a keyframe. The record
    // carries the camera and everything else the scene is a snapshot of, and
    // is filed exactly as Add Scene From Camera files one, through the same
    // tail: next free id, the group on show, saved at once.
    //
    // options.thumbnailBlob is uploaded as the scene's picture. The viewport
    // is not looking at this scene, so it cannot be photographed for one;
    // without a blob the placeholder path stands until Update All Thumbnails.
    //
    // Returns { scene, saved }; scene is null when nothing was added.
    // ------------------------------------------------------------
    async function Na__PresentationMode__DevMenu__AddSceneFromRecord(record, options) {
        const refused = { scene : null, saved : false };
        if (!Na__DevGate__IsAuthoringEnabled()) return refused;              // <-- Same gate as the panel itself
        if (!record || !record.PresentationMode__Scene__CameraPosition) return refused;

        Na__PmDev__ProjectCode = Na__PmDev__ProjectCode || Na__AppUtils__GetProjectCodeFromUrl();

        const blob = options && options.thumbnailBlob;
        const renderThumbnail = blob
            ? (scene) => Na__PresentationMode__DevMenu__UploadThumbnailBlob(scene, blob, Na__PmDev__ProjectCode, Na__PmDev__ShowToast)
            : async () => false;

        return Na__PmDev__FileNewScene(JSON.parse(JSON.stringify(record)), renderThumbnail);
    }
    // ------------------------------------------------------------


    // FUNCTION | Register What Presentation Scene To Keyframe Hands a Scene To
    // ------------------------------------------------------------
    // handler(sceneCopy) is the Video Studio's. Registering it is what puts
    // the button on the rows: this panel has no business offering to make a
    // keyframe when nothing is there to make one. Pass null to withdraw it.
    // ------------------------------------------------------------
    function Na__PresentationMode__DevMenu__SetSceneToKeyframeHandler(handler) {
        Na__PmDev__SceneToKeyframe = (typeof handler === 'function') ? handler : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Dev Menu Scene Editor API
    // ------------------------------------------------------------
    export {
        Na__PresentationMode__DevMenu__InitializeSceneEditor,
        Na__PresentationMode__DevMenu__AddSceneFromRecord,
        Na__PresentationMode__DevMenu__SetSceneToKeyframeHandler
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
