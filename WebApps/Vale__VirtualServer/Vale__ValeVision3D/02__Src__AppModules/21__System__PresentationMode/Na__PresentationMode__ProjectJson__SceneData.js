// =============================================================================
// VALEVISION3D - PRESENTATION MODE - PROJECT JSON SCENE DATA
// =============================================================================
//
// FILE       : Na__PresentationMode__ProjectJson__SceneData.js
// NAMESPACE  : Na__PresentationMode
// MODULE     : PresentationMode - Project JSON Scene Data
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Read, validate, normalise and expose saved camera scenes from
//              the per-project PresentationMode__SavedCameraScenes JSON block
// CREATED    : 11-Jun-2026
//
// DESCRIPTION:
// - Reads and validates the PresentationMode__SavedCameraScenes block from a
//   loaded project.json data object.
// - Provides helpers to check whether a project has valid saved scenes, sort
//   scenes by their Order field, retrieve the default scene, get a scene by id,
//   and resolve thumbnail URLs relative to the project base path.
// - Holds module-level state for the currently active project's scene config
//   and the currently selected scene id.
// - Does not modify the DOM or perform any camera operations — pure data layer.
//
// INTEGRATION:
// - Called from Na__AppFlow__LoadingSequence.js after projectData is fetched.
// - Consumed by Na__PresentationMode__UI__SceneCarousel.js and
//   Na__PresentationMode__Camera__SceneTransition.js.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 11-Jun-2026 - Version 1.0.0
// - Initial implementation for Presentation Mode system.
//
// 10-Jul-2026 - Version 1.1.0
// - Added Na__PresentationMode__ProjectJson__ShouldTrustSceneOrbitTarget: lets
//   callers tell whether the active config's per-scene orbit target was
//   deliberately human-authored or is just raw SketchUp camera.target data
//   (Source === 'SketchUpCameraData'), so scene navigation can decide whether
//   to trust it as an orbit pivot. See Na__PresentationMode__Camera__SceneTransition.js.
//
// 21-Aug-2026 - Version 1.1.1
// - Fix: thumbnail resolution is now self-healing against re-synced editions.
//   Cloud Sync date-stamps every image export and purges the one before it,
//   but the baked-once PresentationMode__Scene__ThumbnailUrl was never
//   re-pointed, so every Views-bar thumbnail 404'd after an image re-sync
//   (found on 2026/3047__Doous). ResolveThumbnailUrlPair now validates the
//   stored filename against the live project.json "images" array and, when it
//   is stale, re-derives the current name from the matching IMG## slot.
//   Register the array via Na__PresentationMode__ProjectJson__SetActiveImageList.
//   Same matching contract as Na__SketchUp__LoadSceneData__.js, so the
//   explicit-scene and auto-built-scene paths resolve identically.
//
// 09-Sep-2026 - Version 1.2.0
// - Scene groups (port Phase 1): GetSortedScenes and GetDefaultScene now use
//   the group-aware playback order (Group Order, then Scene Order) through
//   Na__PresentationMode__SceneGroups__Data__; an ungrouped project sorts
//   exactly as before. Added GetActiveProjectCode and BroadcastScenesChanged
//   (ported from TrueVision) for systems that change the scene set from
//   outside the Presentation Scenes editor.
//
// 22-Oct-2026 - Version 1.3.0 (v2.76.4)
// - ResolveThumbnailUrlPair puts the scene's PresentationMode__Scene__ThumbnailVersion
//   on the URL as ?v=. A re-rendered thumbnail keeps its file name, so the
//   4-hour browser cache went on showing the old picture, or a 404 it had
//   cached before the file existed (Falla Scheme-02, Full Context). The
//   thumbnail renderer's ApplyToScene writes the version with every upload.
//
// 09-Dec-2026 - Version 1.4.0 (v2.99.31)
// - Added PresentationMode__Scene__ManualDoorsOnly constant and helper
//   (Na__PresentationMode__ProjectJson__MANUAL_DOORS_ONLY_KEY and
//   Na__PresentationMode__ProjectJson__IsManualDoorsOnlyScene) for per-scene
//   manual-only door control in Fly and Walk modes (absent key means false).
//
// 10-Dec-2026 - Version 1.4.1 (v2.99.33)
// - Opening scene per project. Adam, 10-Dec-2026: "allocating a particular
//   scene as the first scene to load when the model loads on a particular
//   projkect". A scene may carry PresentationMode__Scene__OpeningScene (true;
//   absent means false), ticked in its Advanced section, one per project.
//   GetDefaultScene honours it first, so the boot camera, the highlighted
//   card, the opening group and Reset View all follow it; with no scene
//   ticked every project opens exactly where it did before. Added
//   Na__PresentationMode__ProjectJson__OPENING_SCENE_KEY and
//   Na__PresentationMode__ProjectJson__IsOpeningScene.
//
// 11-Dec-2026 - Version 1.4.2 (v2.99.36)
// - Annotations per scene. Adam, 11-Dec-2026: "a toggle so you can select
//   which scenes you do and don't see the annotations and drawn objects in".
//   A scene may carry PresentationMode__Scene__HideAnnotations (true; absent
//   means its notes and drawn volumes show), unticked in its Advanced
//   section. Added Na__PresentationMode__ProjectJson__HIDE_ANNOTATIONS_KEY,
//   Na__PresentationMode__ProjectJson__HidesAnnotations and
//   Na__PresentationMode__ProjectJson__SceneHidesAnnotations (the scene on
//   show, or one by id), which 18__System__Annotations reads.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Project URL Utilities
    // ------------------------------------------------------------
    import {
        Na__AppUtils__NormalizeProjectFolderId,
        Na__AppUtils__ResolveAssetUrl
    } from '../03__AppUtils/Na__AppUtils__ProjectLoader.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Scene Group Data Layer (pure; it never imports back into this module)
    // @delegate: ./Na__PresentationMode__SceneGroups__Data__.js
    // ------------------------------------------------------------
    import {
        Na__PresentationMode__SceneGroups__IsEnabled,
        Na__PresentationMode__SceneGroups__SortScenesForPlayback
    } from './Na__PresentationMode__SceneGroups__Data__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | JSON Section and Scene Key Names
    // ------------------------------------------------------------
    const Na__PresentationMode__SECTION_KEY      = 'PresentationMode__SavedCameraScenes';          // <-- Root block key in project.json
    const Na__PresentationMode__ENABLED_KEY       = 'PresentationMode__SavedCameraScenes__Enabled'; // <-- Enabled flag key
    const Na__PresentationMode__SCENES_KEY        = 'PresentationMode__SavedCameraScenes__Scenes';  // <-- Scenes array key
    const Na__PresentationMode__DEFAULT_SCENE_KEY = 'PresentationMode__SavedCameraScenes__DefaultSceneId'; // <-- Default scene id key
    const Na__PresentationMode__LAYOUT_ONLY_KEY       = 'PresentationMode__Scene__LayoutEditorOnly';    // <-- Per-scene viewer-hidden flag (absent means false)
    const Na__PresentationMode__MANUAL_DOORS_ONLY_KEY = 'PresentationMode__Scene__ManualDoorsOnly';     // <-- Per-scene manual-doors-only flag in Fly/Walk (absent means false)
    const Na__PresentationMode__OPENING_SCENE_KEY     = 'PresentationMode__Scene__OpeningScene';        // <-- The scene the model opens on, one per project (absent means false)
    const Na__PresentationMode__HIDE_ANNOTATIONS_KEY  = 'PresentationMode__Scene__HideAnnotations';     // <-- Per-scene: notes and drawn volumes are not shown in this scene (absent means shown)
    const Na__PresentationMode__SOURCE_KEY        = 'PresentationMode__SavedCameraScenes__Source';  // <-- Provenance marker key ('SketchUpCameraData' or explicit/authored)
    const Na__PresentationMode__SKETCHUP_SOURCE   = 'SketchUpCameraData';                           // <-- Source value stamped by the SketchUp auto-conversion path
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Thumbnail Filename Contract (matches the 524p generator)
    // ------------------------------------------------------------
    const Na__PresentationMode__THUMBNAIL_TOKEN   = '__Thumbnail__524p__';                          // <-- Suffix appended to the source image base name
    const Na__PresentationMode__THUMBNAIL_EXT     = '.webp';                                        // <-- Primary thumbnail extension
    const Na__PresentationMode__IMAGE_EXT         = '.png';                                         // <-- Full resolution scene image extension
    const Na__PresentationMode__SLOT_PATTERN      = /^(IMG\d{2,3}(?:_ART\d{2})?)/i;                 // <-- Scene slot token at the head of a filename
    const Na__PresentationMode__THUMB_VERSION_KEY = 'PresentationMode__Scene__ThumbnailVersion';    // <-- Upload time (ms) of the scene's current thumbnail, absent on older records
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Active Project Scene Config and Selection
    // ------------------------------------------------------------
    let Na__PresentationMode__ActiveConfig      = null;   // <-- Full PresentationMode__SavedCameraScenes block for current project
    let Na__PresentationMode__ActiveProjectCode = null;   // <-- Project code used to resolve thumbnail URLs
    let Na__PresentationMode__ActiveSceneId     = null;   // <-- Currently displayed/selected scene id
    let Na__PresentationMode__ActiveImageList   = [];     // <-- Live project.json "images" array used to re-point stale thumbnail filenames
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Validation Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Validate a Single Scene Object Has Minimum Required Fields
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__IsValidScene(scene) {
        if (!scene || typeof scene !== 'object') return false;

        const id   = scene.PresentationMode__Scene__Id;
        const name = scene.PresentationMode__Scene__Name;
        const cam  = scene.PresentationMode__Scene__CameraPosition;

        if (!id || typeof id !== 'string')   return false;  // <-- Id must exist
        if (!name || typeof name !== 'string') return false; // <-- Name must exist
        if (!cam || typeof cam !== 'object')  return false;  // <-- Camera block must exist

        const pos = cam.Camera__DefaultPos;
        if (!pos) return false;

        const x = pos.Camera__DefaultPos__PosX;
        const y = pos.Camera__DefaultPos__PosY;
        const z = pos.Camera__DefaultPos__PosZ;

        return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z); // <-- Position values must be numeric
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Filter Raw Scenes Array to Valid Scenes Only
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__FilterValidScenes(scenes) {
        if (!Array.isArray(scenes)) return [];
        return scenes.filter(Na__PresentationMode__ProjectJson__IsValidScene); // <-- Discard any malformed entries
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Scene Authored for the Layout Editor Only?
    // ------------------------------------------------------------
    // True ONLY for an explicit true, so a legacy string, a 0 or a stray null
    // reads as "a normal viewer scene" rather than silently vanishing a card.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__IsLayoutEditorOnlyScene(scene) {
        return Boolean(scene) && scene[Na__PresentationMode__LAYOUT_ONLY_KEY] === true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does This Scene Require Manual Door Presses in Fly or Walk Mode?
    // ------------------------------------------------------------
    // True ONLY for an explicit true, so older scenes and absent keys keep the
    // default proximity auto-opening behaviour in Fly and Walk modes.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__IsManualDoorsOnlyScene(scene) {
        return Boolean(scene) && scene[Na__PresentationMode__MANUAL_DOORS_ONLY_KEY] === true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is This Scene the One the Model Opens On?
    // ------------------------------------------------------------
    // True ONLY for an explicit true, so every record written before the
    // option existed keeps opening where it always did. Ticked in a scene's
    // Advanced section (Opening scene), one scene per project: the editor
    // clears it from every other scene in the same save.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__IsOpeningScene(scene) {
        return Boolean(scene) && scene[Na__PresentationMode__OPENING_SCENE_KEY] === true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does This Scene Go Without the Annotations?
    // ------------------------------------------------------------
    // True ONLY for an explicit true, so every scene saved before the option
    // existed shows its project's notes and drawn volumes as it always did.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__HidesAnnotations(scene) {
        return Boolean(scene) && scene[Na__PresentationMode__HIDE_ANNOTATIONS_KEY] === true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Does the Scene on Show (or the One Named) Go Without the Annotations?
    // ------------------------------------------------------------
    // sceneId: a scene being applied now; without one, the scene on show, and
    // before any has been picked the scene the model opens on. False with no
    // scenes at all.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SceneHidesAnnotations(sceneId) {
        const config = Na__PresentationMode__ActiveConfig;
        if (!config) return false;
        const id = sceneId || Na__PresentationMode__ActiveSceneId;
        const scene = id ? Na__PresentationMode__ProjectJson__GetSceneById(config, id) : Na__PresentationMode__ProjectJson__GetDefaultScene(config);
        return Na__PresentationMode__ProjectJson__HidesAnnotations(scene);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is This Scene a Floor Plan or Elevation Card?
    // ------------------------------------------------------------
    // A drawing card's camera belongs to its drawing and it opens its own
    // drawing mode, so it is never honoured as the opening scene.
    // ------------------------------------------------------------
    function na_is_drawing_scene(scene) {
        return Boolean(scene) && Boolean(scene.PresentationMode__Scene__FloorPlanId || scene.PresentationMode__Scene__ElevationId);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Drop the Layout-Editor-Only Scenes From a List
    // ------------------------------------------------------------
    // The one place the viewer's scene set narrows. Everything the VIEWER
    // walks - the carousel strip, the chevrons, the number hotkeys, the group
    // counts, the opening scene - goes through the accessors below and so
    // through here. Everything that AUTHORS scenes - the Dev menu, the Layout
    // Editor's viewport picker - reads the raw config array and is
    // deliberately untouched by it.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__FilterViewerScenes(scenes) {
        if (!Array.isArray(scenes)) return [];
        return scenes.filter(scene => !Na__PresentationMode__ProjectJson__IsLayoutEditorOnlyScene(scene));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Scene Data Accessors
// -----------------------------------------------------------------------------

    // FUNCTION | Get Raw PresentationMode Block from project.json Data
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetSavedCameraScenes(projectData) {
        if (!projectData || typeof projectData !== 'object') return null;
        return projectData[Na__PresentationMode__SECTION_KEY] || null; // <-- Return the block or null if absent
    }
    // ------------------------------------------------------------


    // FUNCTION | Check Whether projectData Contains Valid Saved Scenes
    // ------------------------------------------------------------
    // "Valid" here means valid TO THE VIEWER, because this is the gate that
    // decides whether the carousel is built at all. A project whose every
    // scene is layout-editor-only has plenty of scenes and nothing to show,
    // and must get the plain layout rather than an empty strip.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__HasValidSavedScenes(projectData) {
        const config = Na__PresentationMode__ProjectJson__GetSavedCameraScenes(projectData);
        if (!config) return false;                                           // <-- No section at all

        if (config[Na__PresentationMode__ENABLED_KEY] !== true) return false; // <-- Explicitly disabled

        const scenes = Na__PresentationMode__ProjectJson__FilterViewerScenes(
            Na__PresentationMode__ProjectJson__FilterValidScenes(config[Na__PresentationMode__SCENES_KEY])
        );
        return scenes.length > 0;                                            // <-- At least one viewer-visible scene required
    }
    // ------------------------------------------------------------


    // FUNCTION | Check Whether a Scene Config's Per-Scene Orbit Target Is Trustworthy
    // ------------------------------------------------------------
    // SketchUp Cloud Sync scenes stash each shot's raw camera.target under the
    // PresentationMode__Scene__OrbitHelperCubePosition field label, but it is
    // NOT the resolved OrbitHelperCube GLB centre — just that one shot's
    // look-at point, which can land far from the model's true orbit pivot on
    // wide/establishing shots (see Na__SketchUp__ConvertSceneData__.js). Only
    // explicitly human-authored scenes (dev menu "Update From Camera") place
    // that value on purpose, so only those are trusted as an orbit pivot.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__ShouldTrustSceneOrbitTarget(config) {
        return !!config && config[Na__PresentationMode__SOURCE_KEY] !== Na__PresentationMode__SKETCHUP_SOURCE;
    }
    // ------------------------------------------------------------


    // FUNCTION | Sort Scenes Array by Order Field (ascending)
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SortScenesByOrder(scenes) {
        if (!Array.isArray(scenes)) return [];
        return [...scenes].sort((a, b) => {
            const orderA = Number.isFinite(a.PresentationMode__Scene__Order) ? a.PresentationMode__Scene__Order : 999;
            const orderB = Number.isFinite(b.PresentationMode__Scene__Order) ? b.PresentationMode__Scene__Order : 999;
            return orderA - orderB;                                          // <-- Ascending order
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Sort Scenes Into Playback Order (group-aware)
    // ------------------------------------------------------------
    // With scene groups defined the order is (Group Order, Scene Order); the
    // group data layer falls back to a plain Scene Order sort on an ungrouped
    // project, so a pre-grouping project sorts exactly as it always did.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SortScenesForPlayback(scenes, config) {
        if (!Array.isArray(scenes)) return [];
        if (!Na__PresentationMode__SceneGroups__IsEnabled() || !config) {
            return Na__PresentationMode__ProjectJson__SortScenesByOrder(scenes); // <-- Grouping unavailable: legacy sort
        }
        return Na__PresentationMode__SceneGroups__SortScenesForPlayback(scenes, config);
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Default Scene from the Active Config
    // ------------------------------------------------------------
    // A layout-editor-only scene is never the opening view, even when it is
    // named as the default: the project would load looking at a framing the
    // viewer has no card for and no way back to.
    //
    // THE OPENING SCENE COMES FIRST (v2.99.33). A scene ticked as the
    // Opening scene wins over DefaultSceneId, which the editor only ever
    // points at the first scene it was given. It is honoured only on a scene
    // the viewer has a card for: one hidden as layout editor only, a drawing
    // card or one without a valid camera is passed over, and the project
    // opens where it did before. A scene whose group is switched off still
    // opens: it falls back into the first group that is on, card and all
    // (SceneGroups__ResolveSceneGroupId). Every load path reads this one
    // function: the boot camera, the highlighted card, the opening group and
    // the Reset View pose.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetDefaultScene(config) {
        if (!config) return null;

        const sorted = Na__PresentationMode__ProjectJson__SortScenesForPlayback(
            Na__PresentationMode__ProjectJson__FilterViewerScenes(
                Na__PresentationMode__ProjectJson__FilterValidScenes(config[Na__PresentationMode__SCENES_KEY])
            ),
            config
        );
        if (sorted.length === 0) return null;

        const openingScene = sorted.find(s => Na__PresentationMode__ProjectJson__IsOpeningScene(s) && !na_is_drawing_scene(s));
        if (openingScene) return openingScene;                               // <-- The scene ticked as the Opening scene

        const defaultId = config[Na__PresentationMode__DEFAULT_SCENE_KEY];
        if (defaultId) {
            const match = sorted.find(s => s.PresentationMode__Scene__Id === defaultId);
            if (match) return match;                                         // <-- Use configured default
        }

        return sorted[0];                                                    // <-- Fallback to first sorted scene
    }
    // ------------------------------------------------------------


    // FUNCTION | Get a Specific Scene by Id
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetSceneById(config, sceneId) {
        if (!config || !sceneId) return null;

        const scenes = Na__PresentationMode__ProjectJson__FilterValidScenes(config[Na__PresentationMode__SCENES_KEY]);
        return scenes.find(s => s.PresentationMode__Scene__Id === sceneId) || null; // <-- Return matching scene or null
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Derive the 524p Thumbnail Filename From a Source Image
    // ------------------------------------------------------------
    // "IMG01__...__WhitecardImage__21-Aug-2026.png"
    //   -> "IMG01__...__WhitecardImage__21-Aug-2026__Thumbnail__524p__.webp"
    // Mirrors AutomationUtil__GenerateGalleryThumbnails__524p__Main__.py.
    // ------------------------------------------------------------
    function na_derive_thumbnail_filename(imageName) {
        const stem = imageName.replace(/\.png$/i, '');                       // <-- Strip the source extension
        return `${stem}${Na__PresentationMode__THUMBNAIL_TOKEN}${Na__PresentationMode__THUMBNAIL_EXT}`;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Recover the Source Image a Thumbnail Filename Came From
    // ------------------------------------------------------------
    function na_source_image_from_thumbnail(thumbName) {
        const tokenIndex = thumbName.indexOf(Na__PresentationMode__THUMBNAIL_TOKEN);
        if (tokenIndex === -1) return thumbName;                             // <-- Not a derived thumbnail name, use as-is
        return `${thumbName.slice(0, tokenIndex)}${Na__PresentationMode__IMAGE_EXT}`;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find the Current Source Image for a Scene Slot
    // ------------------------------------------------------------
    // Slot token is the leading "IMG##" (or "IMG##_ART##") of a filename. The
    // trailing double underscore keeps IMG01 from matching IMG01_ART20.
    // ------------------------------------------------------------
    function na_current_image_for_slot(slotToken, images) {
        const token = `${slotToken.toUpperCase()}__`;

        return images.find(name =>
            typeof name === 'string' &&
            name.toLowerCase().endsWith(Na__PresentationMode__IMAGE_EXT) &&
            name.indexOf(Na__PresentationMode__THUMBNAIL_TOKEN) === -1 &&    // <-- Never point a scene at a thumbnail
            name.toUpperCase().startsWith(token)
        ) || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Re-Point a Stale Thumbnail Filename at the Current Edition
    // ------------------------------------------------------------
    // ValeVision Cloud Sync date-stamps every export and purges the superseded
    // edition from both the ValeVision Gallery folder and R2, but nothing rewrites
    // the PresentationMode__Scene__ThumbnailUrl baked into project.json. That
    // leaves the Views bar pointing at deleted files after any image re-sync.
    // When the stored name is no longer backed by an entry in the live "images"
    // array, re-derive it from the matching IMG## slot. Returns the input
    // unchanged when no list is registered or no slot matches, so projects that
    // are already current behave exactly as before.
    // ------------------------------------------------------------
    function na_resolve_current_thumbnail_filename(rawUrl) {
        const images = Na__PresentationMode__ActiveImageList;
        if (!Array.isArray(images) || images.length === 0) return rawUrl;    // <-- No live list registered, trust the stored name

        const sourceName = na_source_image_from_thumbnail(rawUrl);
        if (images.indexOf(sourceName) !== -1) return rawUrl;                // <-- Stored name still backed by a live image

        const slotMatch = rawUrl.match(Na__PresentationMode__SLOT_PATTERN);
        if (!slotMatch) return rawUrl;                                       // <-- Not a slot-named thumbnail, leave it alone

        const currentImage = na_current_image_for_slot(slotMatch[1], images);
        if (!currentImage) return rawUrl;                                    // <-- Slot no longer exported, leave it alone

        const repointed = na_derive_thumbnail_filename(currentImage);
        console.warn(`[ValeVision3D] Stale scene thumbnail re-pointed: ${rawUrl} -> ${repointed}`); // <-- Surfaces a project.json that needs re-syncing
        return repointed;
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve Thumbnail URL for a Scene
    // ------------------------------------------------------------
    // Thumbnail URL from JSON is a relative path like:
    //   "PresentationMode/Thumbnails/Scene_001.webp"
    // Resolved against the project base path depending on environment.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__ResolveThumbnailUrl(scene, projectCode) {
        const pair = Na__PresentationMode__ProjectJson__ResolveThumbnailUrlPair(scene, projectCode);
        return pair ? pair.primary : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put the Scene's Thumbnail Version on a URL (?v=)
    // ------------------------------------------------------------
    // A re-render keeps the file name, so without this the browser serves
    // what it cached before - the old picture, or a 404 from before the
    // file existed - for up to four hours. Records without a version (the
    // SketchUp IMG## thumbnails, anything older) pass through unchanged.
    // ------------------------------------------------------------
    function na_with_thumbnail_version(url, scene) {
        const version = Number(scene && scene[Na__PresentationMode__THUMB_VERSION_KEY]);
        if (!url || !Number.isFinite(version) || version <= 0) return url;
        return url + (url.indexOf('?') === -1 ? '?' : '&') + 'v=' + Math.round(version);
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve Thumbnail URL Pair
    // ------------------------------------------------------------
    // Returns { primary, fallback } - the same URL twice now there is one
    // store: the project's Content__AnimationScenes__Thumbnails folder on the
    // server (Na__AppUtils__ResolveAssetUrl). The pair shape is kept for the
    // carousel's callers. Both carry the thumbnail's version (?v=).
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__ResolveThumbnailUrlPair(scene, projectCode) {
        const rawUrl = scene && scene.PresentationMode__Scene__ThumbnailUrl;
        if (!rawUrl) return null;

        if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://') || rawUrl.startsWith('/')) {
            const absolute = na_with_thumbnail_version(rawUrl, scene);
            return { primary: absolute, fallback: absolute };                // <-- Already absolute, pass through
        }

        const code = projectCode || Na__PresentationMode__ActiveProjectCode;
        if (!code) return null;

        const folderId = Na__AppUtils__NormalizeProjectFolderId(code);
        const fileName = na_resolve_current_thumbnail_filename(rawUrl);      // <-- Self-heal a filename left behind by an image re-sync

        const pair = Na__AppUtils__ResolveAssetUrl(folderId, fileName);      // <-- The project's scene thumbnails on the server
        if (!pair) return null;
        return {
            primary  : na_with_thumbnail_version(pair.primary, scene),
            fallback : na_with_thumbnail_version(pair.fallback, scene)
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State Management
// -----------------------------------------------------------------------------

    // FUNCTION | Store Active Project Scene Config (called by loading sequence)
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SetActiveConfig(config, projectCode) {
        Na__PresentationMode__ActiveConfig      = config || null;      // <-- Persist config for this session
        Na__PresentationMode__ActiveProjectCode = projectCode || null; // <-- Persist project code for URL resolution
        Na__PresentationMode__ActiveSceneId     = null;                // <-- Reset selection on new project load
    }
    // ------------------------------------------------------------


    // FUNCTION | Register the Live project.json Image List (called by loading sequence)
    // ------------------------------------------------------------
    // Supplies the current date-stamped source image filenames so thumbnail
    // paths baked into PresentationMode__SavedCameraScenes can be re-pointed at
    // render time. Call with undefined to clear.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SetActiveImageList(images) {
        Na__PresentationMode__ActiveImageList = Array.isArray(images) ? images.slice() : []; // <-- Snapshot so later mutation cannot surprise the resolver
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Stored Active Config
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetActiveConfig() {
        return Na__PresentationMode__ActiveConfig; // <-- Return currently loaded project config block
    }
    // ------------------------------------------------------------


    // FUNCTION | Set Currently Active Scene Id
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__SetActiveSceneId(sceneId) {
        Na__PresentationMode__ActiveSceneId = sceneId || null; // <-- Track which scene is currently showing
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Currently Active Scene Id
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetActiveSceneId() {
        return Na__PresentationMode__ActiveSceneId; // <-- Return current selection
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Sorted Viewer Scenes from Active Config
    // ------------------------------------------------------------
    // Returns every valid VIEWER scene in playback order - layout-editor-only
    // scenes are already gone.
    //
    // This is the viewer's whole scene set: the strip, the chevrons, the
    // number hotkeys and the group counts are all built from it, so one filter
    // here is what makes a hidden scene hidden everywhere rather than a flag
    // five call sites each have to remember. Authoring surfaces read the raw
    // config array instead and keep seeing everything.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetSortedScenes() {
        if (!Na__PresentationMode__ActiveConfig) return [];

        const scenes = Na__PresentationMode__ProjectJson__FilterViewerScenes(
            Na__PresentationMode__ProjectJson__FilterValidScenes(
                Na__PresentationMode__ActiveConfig[Na__PresentationMode__SCENES_KEY]
            )
        );
        return Na__PresentationMode__ProjectJson__SortScenesForPlayback(scenes, Na__PresentationMode__ActiveConfig); // <-- Playback order: groups first when defined
    }
    // ------------------------------------------------------------


    // FUNCTION | Get Every Authored Scene from Active Config, Hidden Ones Included
    // ------------------------------------------------------------
    // What the AUTHORING surfaces want: the Dev menu's batch operations walk
    // this, because a scene being hidden from the carousel is no reason for it
    // to miss a thumbnail refresh or an image export.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetAllAuthoredScenes() {
        if (!Na__PresentationMode__ActiveConfig) return [];

        const scenes = Na__PresentationMode__ProjectJson__FilterValidScenes(
            Na__PresentationMode__ActiveConfig[Na__PresentationMode__SCENES_KEY]
        );
        return Na__PresentationMode__ProjectJson__SortScenesForPlayback(scenes, Na__PresentationMode__ActiveConfig);
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Project Code Registered With the Active Config
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__GetActiveProjectCode() {
        return Na__PresentationMode__ActiveProjectCode;
    }
    // ------------------------------------------------------------


    // FUNCTION | Re-Broadcast the Active Scene Set Without Moving the Camera
    // ------------------------------------------------------------
    // For anything that changes the scene set from OUTSIDE the Presentation
    // Scenes editor (the drawing panels add, delete and rename scenes). The
    // carousel keeps showing the strip it built on load, so a scene created
    // elsewhere would otherwise stay invisible for the rest of the session.
    // ------------------------------------------------------------
    function Na__PresentationMode__ProjectJson__BroadcastScenesChanged() {
        const config = Na__PresentationMode__ActiveConfig;
        if (!config) return;

        const scenes = Na__PresentationMode__ProjectJson__FilterValidScenes(config[Na__PresentationMode__SCENES_KEY]);
        if (scenes.length === 0) {
            window.dispatchEvent(new CustomEvent('na-presentation-mode-scenes-cleared'));
            return;
        }

        window.dispatchEvent(new CustomEvent('na-presentation-mode-scenes-loaded', {
            detail : {
                sceneConfig     : config,
                projectCode     : Na__PresentationMode__ActiveProjectCode,
                skipCameraApply : true                                       // <-- Refresh the strip, leave the camera alone
            }
        }));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Presentation Mode Scene Data API
    // ------------------------------------------------------------
    export {
        Na__PresentationMode__ProjectJson__GetSavedCameraScenes,
        Na__PresentationMode__ProjectJson__HasValidSavedScenes,
        Na__PresentationMode__ProjectJson__ShouldTrustSceneOrbitTarget,
        Na__PresentationMode__ProjectJson__SortScenesByOrder,
        Na__PresentationMode__ProjectJson__SortScenesForPlayback,
        Na__PresentationMode__ProjectJson__GetDefaultScene,
        Na__PresentationMode__ProjectJson__GetSceneById,
        Na__PresentationMode__ProjectJson__ResolveThumbnailUrl,
        Na__PresentationMode__ProjectJson__ResolveThumbnailUrlPair,
        Na__PresentationMode__ProjectJson__SetActiveConfig,
        Na__PresentationMode__ProjectJson__SetActiveImageList,
        Na__PresentationMode__ProjectJson__GetActiveConfig,
        Na__PresentationMode__ProjectJson__SetActiveSceneId,
        Na__PresentationMode__ProjectJson__GetActiveSceneId,
        Na__PresentationMode__ProjectJson__GetSortedScenes,
        Na__PresentationMode__ProjectJson__GetActiveProjectCode,
        Na__PresentationMode__ProjectJson__BroadcastScenesChanged,
        Na__PresentationMode__ProjectJson__GetAllAuthoredScenes,
        Na__PresentationMode__ProjectJson__IsLayoutEditorOnlyScene,
        Na__PresentationMode__LAYOUT_ONLY_KEY as Na__PresentationMode__ProjectJson__LAYOUT_ONLY_KEY,
        Na__PresentationMode__ProjectJson__IsManualDoorsOnlyScene,
        Na__PresentationMode__MANUAL_DOORS_ONLY_KEY as Na__PresentationMode__ProjectJson__MANUAL_DOORS_ONLY_KEY,
        Na__PresentationMode__ProjectJson__IsOpeningScene,
        Na__PresentationMode__OPENING_SCENE_KEY as Na__PresentationMode__ProjectJson__OPENING_SCENE_KEY,
        Na__PresentationMode__ProjectJson__HidesAnnotations,
        Na__PresentationMode__ProjectJson__SceneHidesAnnotations,
        Na__PresentationMode__HIDE_ANNOTATIONS_KEY as Na__PresentationMode__ProjectJson__HIDE_ANNOTATIONS_KEY
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
