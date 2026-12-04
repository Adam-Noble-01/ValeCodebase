// =============================================================================
// VALEVISION3D - SCENE INSPECTOR - APP SEAMS
// =============================================================================
//
// FILE       : Na__SceneInspector__AppSeams__.js
// NAMESPACE  : Na__SiSeam
// MODULE     : System - Scene Inspector
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Everything about the Scene Inspector that differs between
//              TrueVision 3D and ValeVision 3D, in one file: the app's name and
//              console prefix, the storage prefix, the scene's category and
//              role patterns, the words that differ, and every app module one
//              app has and the other lacks
// CREATED    : 04-Dec-2026
//
// DESCRIPTION:
// - THE TWIN RULE: every other file in 72__System__SceneInspector is TrueVision's,
//   copied here by the job tool SiTwinSync (bar its banner word and DEVELOPMENT
//   LOG lines), and is never edited here by hand. THIS file is ValeVision's own:
//   the same exports as TrueVision's, with ValeVision's values.
// - Na__SiSeam__ResolveHit is null: ValeVision has no context-menu hit resolver,
//   so the inspector's own small raycaster picks (Na__SceneInspector__SceneLink__.js).
// - ValeVision's PhaseLibrary has no GetShortLabel; the short label (the last
//   " - " part of the phase's label) is made here from its GetLabel.
//
// INTEGRATION:
// - Read by the shell, the selection store, the snapshot and the 3D link.
// - Authoring only: the door (70__System__DevTools) loads none of it for a reader.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 04-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.26)
// - Initial build: ValeVision's values for TrueVision's seams; the export
//   file prefix; a model root's role and partner read from
//   userData.Na__ModelType (ValeVision's roots are unnamed); the live model
//   root, handed in by the door (the phase library is not initialised here),
//   and WORDS.model for it with no design phase; Heat in 3D's seams: the
//   render engine switch ('na-render-engine-switch'), one frame on request,
//   the 3D view's host, and SHELL_PATTERN (the shell by kind, as in
//   TrueVision: walls, roofs, floors, stairs, windows and doors, existing or
//   proposed, the existing building and the site; ruled 04-Dec-2026).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports (ValeVision's own modules live here and nowhere else)
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Design Phase in the 3D View (for the head's subtitle)
    // @delegate: ../26__System__ToggleModelElements/Na__ModelGroup__PhaseLibrary__.js
    // ------------------------------------------------------------
    import { Na__PhaseLib__GetLiveId, Na__PhaseLib__GetLabel, Na__PhaseLib__GetRoot, Na__PhaseLib__CHANGED_EVENT } from '../26__System__ToggleModelElements/Na__ModelGroup__PhaseLibrary__.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | One Frame on Request (Heat in 3D, after it paints or restores)
    // @delegate: ../05__RenderPipeline/Na__RenderLoop__Invalidation.js
    // ------------------------------------------------------------
    import { Na__RenderLoop__RequestRender } from '../05__RenderPipeline/Na__RenderLoop__Invalidation.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The App's Values
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Names
    // ------------------------------------------------------------
    const Na__SiSeam__APP_NAME       = 'ValeVision 3D';
    const Na__SiSeam__FILE_PREFIX    = 'ValeVision';                            // <-- Export files: ValeVision_SceneLog_<time>.txt
    const Na__SiSeam__LOG_PREFIX    = '[ValeVision3D] Scene Inspector:';
    const Na__SiSeam__STORAGE_PREFIX = 'ValeVision3D__SceneInspector__';   // <-- The pop-out window's own keys come from Na__DevWin__*
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The Scene's Naming
    // ------------------------------------------------------------
    // A category group is ValeVision__<Cat>__<Sub> or Storey__<Storey>__<Cat>
    // (15__ModelLoader), and the placed furnishings sit under one root,
    // Na__Furnishings__Root (19__System__Furnishings); its pieces are not
    // categories. ValeVision's loader does not rename a category's mesh and
    // linework roots, so the role suffixes below are TrueVision's names and
    // match nothing here (the pair is told by userData.Na__ModelType).
    // ------------------------------------------------------------
    const Na__SiSeam__CATEGORY_PATTERN = /^(?:ValeVision__\w+|Storey__\w+|Na__Furnishings__Root$)/;
    const Na__SiSeam__MESH_ROLE_SUFFIX = '__MeshRoot';                       // <-- A category's meshes ...
    const Na__SiSeam__LINE_ROLE_SUFFIX = '__LineworkRoot';                   // <-- ... and its linework, a pair
    // Heat in 3D's shell: the categories drawn as glass so the parts inside
    // show, by kind as in TrueVision (ruled 04-Dec-2026, board post 11): the
    // walls, roofs, floors, stairs, windows and doors, existing or proposed,
    // the existing building and the site. The orangery's own body
    // ("__Proposed") and its furniture ("__ProposedFurniture") take heat colours.
    const Na__SiSeam__SHELL_PATTERN    = /(?:Existing|Walls|Roofs|Floors|Stairs|Windows|Doors|LandscapeEnvironment|SiteBoundaries)/;
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Words That Differ Between the Apps
    // ------------------------------------------------------------
    const Na__SiSeam__WORDS = {
        reader : 'reader',
        client : 'client',
        model  : 'Model'                                                       // <-- The model's own root with no design phase (V2)
    };
    // ------------------------------------------------------------

    // MODULE CONSTANTS | The App's Own Hit Resolver, or Null
    // ------------------------------------------------------------
    // (clientX, clientY) -> { hitObject, point, ... } | null
    // ------------------------------------------------------------
    const Na__SiSeam__ResolveHit = null;                                       // <-- ValeVision has none: the inspector's raycaster picks
    // ------------------------------------------------------------

    // HELPER FUNCTION | A Phase's Short Label: the Last " - " Part of Its Label
    // ------------------------------------------------------------
    function Na__SiSeam__ShortLabel(groupId) {
        const label = Na__PhaseLib__GetLabel(groupId) || '';
        const parts = label.split(' - ').map((part) => part.trim()).filter((part) => part.length > 0);
        return parts.length > 0 ? parts[parts.length - 1] : label;
    }
    // ------------------------------------------------------------

    // FUNCTION | The Head's Subtitle: Project Code and Design Phase ("64135__Washington · Scheme-01")
    // ------------------------------------------------------------
    // Empty parts drop out; a project with no design phases shows its code alone.
    // ------------------------------------------------------------
    const Na__SiSeam__PHASE_EVENT = Na__PhaseLib__CHANGED_EVENT;               // <-- Repaint the subtitle when it fires
    const Na__SiSeam__ENGINE_EVENT = 'na-render-engine-switch';               // <-- PureEngine <-> MaxEngine (window, heard with capture: 01__AppCore/Na__AppFlow__LoadingSequence.js)
    function Na__SiSeam__PhaseLabel() {
        try { const id = Na__PhaseLib__GetLiveId(); return id ? Na__SiSeam__ShortLabel(id) : ''; } catch (error) { return ''; }
    }
    // ValeVision's phase library is never initialised (no design phases yet),
    // so its GetRoot answers null: the door hands the model's own root in
    // (Na__ModelGroup__Root) and that is the live root here.
    // ------------------------------------------------------------
    let Na__SiSeam__ModelRootRef = null;
    function Na__SiSeam__SetModelRoot(root) {                                 // <-- ValeVision only; called by the door on an authoring page
        Na__SiSeam__ModelRootRef = (root && root.isObject3D) ? root : null;
        return !!Na__SiSeam__ModelRootRef;
    }
    function Na__SiSeam__LiveRoot() {
        let root = null;
        try { root = Na__PhaseLib__GetRoot(Na__PhaseLib__GetLiveId()); } catch (error) { root = null; }
        return root || Na__SiSeam__ModelRootRef;
    }
    function Na__SiSeam__PhaseRootUuid() {
        const root = Na__SiSeam__LiveRoot();
        return root ? root.uuid : null;
    }
    function Na__SiSeam__ProjectLine() {
        let code = '';
        try { code = new URLSearchParams(window.location.search).get('project') || ''; } catch (error) { code = ''; }
        return [code, Na__SiSeam__PhaseLabel()].filter(Boolean).join(' · ');
    }
    // ------------------------------------------------------------


    // FUNCTION | A Model Root's Role in Its Category's Pair: { role : 'mesh' | 'line', key } or Null
    // ------------------------------------------------------------
    // ValeVision's loader leaves a category's two roots unnamed and marks them
    // userData.Na__ModelType = 'mesh' | 'linework' (15__ModelLoader), as direct
    // children of the category group; the key is that group's name. A root
    // named the TrueVision way is read too.
    // ------------------------------------------------------------
    function Na__SiSeam__ModelRoleOf(object) {
        if (!object) return null;
        const type = object.userData && object.userData.Na__ModelType;
        if ((type === 'mesh' || type === 'linework') && object.parent) {
            return { role : type === 'mesh' ? 'mesh' : 'line', key : object.parent.name || object.parent.uuid };
        }
        const name = object.name || '';
        if (name.endsWith(Na__SiSeam__MESH_ROLE_SUFFIX)) return { role : 'mesh', key : name.slice(0, -Na__SiSeam__MESH_ROLE_SUFFIX.length) };
        if (name.endsWith(Na__SiSeam__LINE_ROLE_SUFFIX)) return { role : 'line', key : name.slice(0, -Na__SiSeam__LINE_ROLE_SUFFIX.length) };
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Other Root of a Model Root's Pair (its linework for its meshes, and back), or Null
    // ------------------------------------------------------------
    function Na__SiSeam__PartnerRootOf(root) {
        const own = Na__SiSeam__ModelRoleOf(root);
        if (!own || !root.parent) return null;
        return root.parent.children.find((child) => {
            if (child === root) return false;
            const other = Na__SiSeam__ModelRoleOf(child);
            return !!other && other.key === own.key && other.role !== own.role;
        }) || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Model Root's Plain Word ("Meshes", "Linework"), or Null
    // ------------------------------------------------------------
    // By name, as TrueVision's: ValeVision's roots have none, so they read by
    // their type until the names module is given the object's role.
    // ------------------------------------------------------------
    function Na__SiSeam__RoleWordOfName(name) {
        const text = String(name || '');
        if (text.endsWith(Na__SiSeam__MESH_ROLE_SUFFIX)) return 'Meshes';
        if (text.endsWith(Na__SiSeam__LINE_ROLE_SUFFIX)) return 'Linework';
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Ask the App to Draw One Frame (Heat in 3D, after it paints or restores)
    // ------------------------------------------------------------
    function Na__SiSeam__RequestRender() {
        Na__RenderLoop__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | The Element That Holds the 3D View (Heat in 3D's legend card goes in it), or Null
    // ------------------------------------------------------------
    function Na__SiSeam__ViewHost() {
        const canvas = document.getElementById('renderCanvas');
        return canvas ? canvas.parentElement : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Seams API
    // ------------------------------------------------------------
    export {
        Na__SiSeam__APP_NAME,
        Na__SiSeam__FILE_PREFIX,
        Na__SiSeam__LOG_PREFIX,
        Na__SiSeam__STORAGE_PREFIX,
        Na__SiSeam__CATEGORY_PATTERN,
        Na__SiSeam__MESH_ROLE_SUFFIX,
        Na__SiSeam__LINE_ROLE_SUFFIX,
        Na__SiSeam__SHELL_PATTERN,                                             // <-- Heat in 3D's glass categories (ready before Heat reads it)
        Na__SiSeam__WORDS,
        Na__SiSeam__ResolveHit,
        Na__SiSeam__PHASE_EVENT,
        Na__SiSeam__ENGINE_EVENT,
        Na__SiSeam__PhaseLabel,
        Na__SiSeam__PhaseRootUuid,
        Na__SiSeam__ProjectLine,
        Na__SiSeam__ModelRoleOf,
        Na__SiSeam__PartnerRootOf,
        Na__SiSeam__RoleWordOfName,
        Na__SiSeam__RequestRender,
        Na__SiSeam__ViewHost,
        Na__SiSeam__LiveRoot,                                                  // <-- The model root in the 3D view (a phase's, else the app's)
        Na__SiSeam__SetModelRoot                                               // <-- ValeVision only: the door's hand-over
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
