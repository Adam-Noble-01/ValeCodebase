/* =============================================================================
   VGHLANTERN - 3D ENVIRONMENT | MESH BUILDER - ROOF VENTS
   =============================================================================

   FILE       : VghLantern__Env3d__MeshBuilder__RoofVents__.mjs
   NAMESPACE  : VghLantern
   MODULE     : Env3d - MeshBuilder RoofVents
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Place the Detail Library's roof vent at every vent the placement
                solve gives, each with its own kinematics rig, so a click opens
                or shuts it, Open All Vents opens them all, and the 3D View's
                opening control sets the angle of one vent or of every vent
   CREATED    : 08-Dec-2026

   DESCRIPTION:
   - The vent is never drawn by the Lantern. The placement solve
     (VghLantern__Geometry__RoofVentPlacement, placement contract v1.1) says
     where each vent sits and with which DetailParams; the Detail Library's
     shared runtime (runtime contract v1, loaded from /detail-library/ at
     runtime) builds it and moves it. This module joins the two: it builds,
     places, rigs, steps and disposes, and nothing else.
   - The host side of the runtime (materials, element stamps, the hover chip
     styles) is VghLantern__Env3d__RoofVents__HostAdapter__.mjs. Every value
     both read is in Na__Env3d__RoofVents__Config.json.

   ---------------------------------------------------------------------------

   THE FRAME RULE (DATUM section 4, Lantern lesson L021)

   MatrixDetailToModel takes the Detail Library vent frame (SketchUp mm, Z up)
   to the Lantern model frame (mm, Z up). The runtime's Root is already in
   three.js metres, Y up, built through the Detail Library's own converter,
   which is the same (x, z, -y) x 0.001 as the Lantern's PointToWorld. So the
   holder above Root is placed by

       H  =  S x M x S^-1

   where S is the Lantern's model-to-world map, built here by sampling
   PointToWorld (the one place the axis swap is written) at the origin and the
   three unit points, never typed again. S is a rotation and a scale, so H has
   the determinant of M: +1, a turn and never a mirror. A matrix that is not +1
   is refused (the ETR trunnions are not symmetric, so a mirrored vent would be
   built wrong, not merely look wrong).

   ONE BUILD PER DISTINCT PARAMS, ONE RIG PER VENT

   A vent's build is keyed by its DetailParams, the excluded parts, the two
   lantern finishes its slots read and the Detail Library content hash (D19). A rebuild of the lantern keeps every vent
   whose key is unchanged, with its rig and its opening angle, and only
   re-places it. A changed key rebuilds that vent and puts its sash back at the
   angle it had (D19, D33). A vent the solve no longer gives is disposed. Every vent has its own rig (D4). Vents that share
   a key (the Front and Back of a pair) share one build through the runtime's
   Na__DlSsot__CloneDetailObject3d, which gives the copy its own node entries
   for its own rig; geometry and materials are shared, so a vent's resources
   are disposed only when no other live vent still draws them. Without the
   clone each vent is its own build.

   WHY THE VENTS LIVE OUTSIDE THE REBUILT GROUPS

   SceneManager disposes the geometry of every rebuilt group on every render.
   A vent rebuilt on every unrelated slider move would lose its open state and
   cost a runtime build each time, so the 3D View hands this builder a group of
   its own that is never cleared, and this builder disposes what it replaces.

   THE RENDER LOOP

   The Lantern draws on demand. A moving vent needs frames, so this module
   steps its rigs on its own requestAnimationFrame ticker while any of them
   moves, invalidating the surface each frame, and stops when they all settle.
   The rigs see a clock that only runs while the ticker does (FirstFrameStepMs,
   MaxFrameStepMs), so a vent opened after an idle animates instead of jumping.
   When they settle, the surface's settled handler runs once (the cross section
   cap and the measure snaps).

   DRAWINGS (R14)

   With options.Purpose 'Drawing' a build is fresh, shut, unrigged and
   unpicked, never the 3D View's live vent, so Open All Vents can never reach a
   drawing. The seals and foam strips are left out (R14) through
   the config's DrawingExcludeValeIds, plus any in options.ExtraExcludeValeIds.
   A failure is reported in the summary, never a silently empty stage.
   Shut means the mechanisms too (v0.10.24): the runtime's own rig poses the
   build at each sash joint's stop, hides what its mechanisms hide (15 of the
   ETR's 16 push-chain links, which as authored run up to 94 mm behind the
   motor casing) and is disposed at once (PoseDrawingShut).

   THE OPENING ANGLE (D33, v0.10.24)

   The 3D View's opening control acts on the chosen vent, or on every vent
   when none is chosen. A click on a vent opens or shuts it as before and makes
   it the chosen vent. The angle runs from shut to the sash joint's own
   maximum, which the Detail Library's builder sets from the record's
   SetOut__MaxOpeningAngleDeg, so no angle is typed here. A slider drag sets
   the angle at once on every step, and the rig re-solves the opener's
   linkage with it, so the mechanism follows the hand; a typed angle, a preset
   and Open / Shut animate through the rig's own choreography. The presets,
   their words and their angles are the runtime's (D33: never retyped). A
   capture shuts the vents and puts each back at its own angle afterwards.

   THE HOST CONTEXT GROUP (D25)

   The Detail Library draws the vent in a piece of host roof (its ridge,
   bars, glass, lead, seals and foams) that the Lantern already has, so the
   whole group is left out by its node uid (the config's ExcludeNodeUids,
   each with its subtree), never by ValeId: the sash shares the foam ids. A
   configured uid the runtime did not skip is not in the record (a renamed
   node), and the summary's Errors names it rather than the group quietly
   coming back.

   ============================================================================= */

import * as THREE from 'three';

import {
    VghLantern__Env3d__ConfigAccess__PointToWorld
} from './VghLantern__Env3d__ConfigAccess__.mjs';

import {
    VghLantern__Env3d__SceneManager__Invalidate
} from './VghLantern__Env3d__SceneManager__.mjs';

import {
    VghLantern__Env3d__PickIndex__RegisterWhole
} from './VghLantern__Env3d__PickIndex__.mjs';

import {
    VghLantern__Env3d__RoofVentsHost__Prepare,
    VghLantern__Env3d__RoofVentsHost__EnsureStyles,
    VghLantern__Env3d__RoofVentsHost__Require,
    VghLantern__Env3d__RoofVentsHost__RuntimeFileUrl,
    VghLantern__Env3d__RoofVentsHost__Create,
    VghLantern__Env3d__RoofVentsHost__SlotFinish,
    VghLantern__Env3d__RoofVentsHost__StampBuiltDetail
} from './VghLantern__Env3d__RoofVents__HostAdapter__.mjs';

// =============================================================================
// REGION | Roof Vents Mesh Builder Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Purposes, Keys and the Runtime's Contract Names
    // ------------------------------------------------------------
    export const VghLantern__Env3d__RoofVents__PurposeView     =  'View';
    export const VghLantern__Env3d__RoofVents__PurposeDrawing  =  'Drawing';

    const SURFACE_STATE_KEY      =  'VghLantern__RoofVents__State';
    const USERDATA_VENT_ID       =  'VghLantern__VentId';
    const USERDATA_ELEMENT_TYPE  =  'VghLantern__ElementType';
    const USERDATA_PART_KEY      =  'VghLantern__PartKey';
    const USERDATA_PART_NAME     =  'VghLantern__PartName';
    const USERDATA_SHARED        =  'VghLantern__Shared';
    const PART_KEY_ROOF_VENT     =  'roofVent';
    const HOLDER_NAME_PREFIX     =  'VghLantern__RoofVent__';
    const EVENT_CHANGED          =  'VghLantern:RoofVents:Changed';
    const LOG_PREFIX             =  '[VghLantern__Env3d__RoofVents] ';

    // Export names from runtime contract v1, section 2 (and the optional clone).
    const RUNTIME_FETCH_BUNDLE   =  'Na__DlSsot__FetchBundle';
    const RUNTIME_READ_STAMP     =  'Na__DlSsot__ReadVersionStamp';
    const RUNTIME_BUILD          =  'Na__DlSsot__BuildDetailObject3d';
    const RUNTIME_CLONE          =  'Na__DlSsot__CloneDetailObject3d';
    const RUNTIME_CREATE_RIG     =  'Na__DlSsot__CreateKinematicsRig';
    const RUNTIME_HOVER_PROMPT   =  'Na__DlSsot__CreateHoverPrompt';
    const RUNTIME_ENSURE_STYLES  =  'Na__DlSsot__EnsureStyles';
    const RUNTIME_OPENING_PRESETS  =  'Na__DlSsot__RoofVentOpeningPresets';   // <-- D33, SsotSharedRuntime 0.7.18: the presets
    const RUNTIME_PRESET_IS_ON     =  'Na__DlSsot__RoofVentPresetIsOn';       // <-- D33: whether a preset reads as on
    const RUNTIME_PRESET_ANIM_MS   =  'Na__DlSsot__ROOF_VENT_PRESET_ANIM_MS';  // <-- D33: the preset move's pace

    const HTTP_UNAUTHORISED      =  401;
    const HTTP_FORBIDDEN         =  403;
    // ------------------------------------------------------------


    // MODULE VARIABLES | Loaded Once Per Page
    // ------------------------------------------------------------
    let VghLantern__Env3d__RoofVents__RuntimePromise  =  null;
    let VghLantern__Env3d__RoofVents__RuntimeFailed   =  '';
    const VghLantern__Env3d__RoofVents__BundlePromises  =  new Map();     // <-- opener -> Promise of bundle
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Loading the Runtime and the Bundle
// -----------------------------------------------------------------------------

    // FUNCTION | Load the Detail Library Runtime Once
    // ------------------------------------------------------------
    // One dynamic import of the runtime's Index (SsotSharedRuntime RELEASE 1),
    // with a catch, never a static import: a runtime that cannot be reached
    // costs the vents, never the 3D bootstrap. Resolves to null on failure and
    // remembers why, so a dead server is not asked again every render.
    export function VghLantern__Env3d__RoofVents__LoadRuntime() {
        if (VghLantern__Env3d__RoofVents__RuntimePromise) return VghLantern__Env3d__RoofVents__RuntimePromise;
        if (VghLantern__Env3d__RoofVents__RuntimeFailed)  return Promise.resolve(null);

        const url  =  VghLantern__Env3d__RoofVentsHost__RuntimeFileUrl('IndexModuleFile');

        VghLantern__Env3d__RoofVents__RuntimePromise  =  import(url)
            .then(function (module) {
                const runtime  =  {
                    FetchBundle       : module[RUNTIME_FETCH_BUNDLE],
                    ReadVersionStamp  : module[RUNTIME_READ_STAMP],
                    Build             : module[RUNTIME_BUILD],
                    Clone             : module[RUNTIME_CLONE] || null,
                    CreateRig         : module[RUNTIME_CREATE_RIG],
                    CreateHoverPrompt : module[RUNTIME_HOVER_PROMPT] || null,
                    EnsureStyles      : module[RUNTIME_ENSURE_STYLES] || null,
                    OpeningPresets    : module[RUNTIME_OPENING_PRESETS] || null,
                    PresetIsOn        : module[RUNTIME_PRESET_IS_ON] || null,
                    PresetAnimMs      : Number(module[RUNTIME_PRESET_ANIM_MS])
                };
                if (typeof runtime.FetchBundle !== 'function' || typeof runtime.Build !== 'function' ||
                    typeof runtime.CreateRig !== 'function') {
                    throw new Error('the runtime is missing a contract export');
                }
                return runtime;
            })
            .catch(function (error) {
                VghLantern__Env3d__RoofVents__RuntimeFailed   =  (error && error.message) || 'unknown error';
                VghLantern__Env3d__RoofVents__RuntimePromise  =  null;
                console.error(LOG_PREFIX + 'Detail Library runtime not loaded: ' + VghLantern__Env3d__RoofVents__RuntimeFailed);
                return null;
            });

        return VghLantern__Env3d__RoofVents__RuntimePromise;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether a Fetch Failure Was a Refusal
    // ------------------------------------------------------------
    // A 403 is a user who cannot see Under Review parts (seam map bite 5) and a
    // 401 a page not yet signed in; both want a different line from a server
    // that is simply unreachable. The runtime's loader puts the HTTP status on
    // the error it throws (error.status).
    function VghLantern__Env3d__RoofVents__IsForbidden(error) {
        if (!error) return false;
        const status  =  Number(error.status || error.Status || 0);
        return status === HTTP_FORBIDDEN || status === HTTP_UNAUTHORISED;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Exclusion List Sent With the Bundle Request
    // ------------------------------------------------------------
    // Runtime contract v1.3, section 10.2: the host passes ONE list twice, in
    // the bundle request (so excluded parts are never downloaded) and in
    // params.Exclude (so the build skips their nodes). It is the same prefixes
    // and ids BuildParams sends; a drawing's extra exclusions are never sent
    // here, because they cut a bundle the Lantern already holds.
    export function VghLantern__Env3d__RoofVents__BundleExcludeList() {
        return VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'ExcludeRefPrefixes', 'array')
            .concat(VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'ExcludeValeIds', 'array'));
    }
    // ------------------------------------------------------------


    // FUNCTION | Fetch the Vent Bundle for One Opener
    // ------------------------------------------------------------
    // One request per opener per page; a failure is forgotten so a later build
    // (after a sign-in, say) may try again. The runtime caches by content hash
    // as well; this cache only stops two surfaces asking at once.
    export function VghLantern__Env3d__RoofVents__FetchBundle(runtime, opener) {
        const exclude  =  VghLantern__Env3d__RoofVents__BundleExcludeList();
        const key      =  String(opener || '') + '|' + exclude.join(',');
        if (VghLantern__Env3d__RoofVents__BundlePromises.has(key)) return VghLantern__Env3d__RoofVents__BundlePromises.get(key);

        const promise  =  Promise.resolve(runtime.FetchBundle(
            VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'AssemblyValeId', 'string'),
            {
                baseUrl            : VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'DetailLibraryBaseUrl', 'string'),
                opener             : String(opener || ''),
                exclude            : exclude,
                lean               : VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'LeanBundle', 'boolean'),
                includeUnderReview : VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'IncludeUnderReview', 'boolean')
            }
        )).catch(function (error) {
            VghLantern__Env3d__RoofVents__BundlePromises.delete(key);
            throw error;
        });

        VghLantern__Env3d__RoofVents__BundlePromises.set(key, promise);
        return promise;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Placement Solve
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Find a Function on the Window by Object and Name
    // ------------------------------------------------------------
    // An empty object name means the function is a window global itself.
    function VghLantern__Env3d__RoofVents__GlobalFunction(objectName, functionName) {
        if (typeof window === 'undefined' || !functionName) return null;
        const owner  =  objectName ? window[objectName] : window;
        const fn     =  owner ? owner[functionName] : null;
        if (typeof fn === 'function') return fn;
        return (typeof window[functionName] === 'function') ? window[functionName] : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Wait for the Vent Rules
    // ------------------------------------------------------------
    // The rules loader fetches the Detail Library record once; its promise
    // never rejects (VentPlacement RELEASE 1). Without the loader the solve
    // still runs and reports its rules as unavailable.
    export function VghLantern__Env3d__RoofVents__EnsureRules() {
        const load  =  VghLantern__Env3d__RoofVents__GlobalFunction(
            VghLantern__Env3d__RoofVentsHost__Require('Placement', 'RulesGlobalObject', 'string'),
            VghLantern__Env3d__RoofVentsHost__Require('Placement', 'RulesLoadFunctionName', 'string'));
        if (!load) return Promise.resolve(null);
        try {
            return Promise.resolve(load()).catch(function () { return null; });
        } catch (error) {
            return Promise.resolve(null);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Solve the Vents for a Lantern
    // ------------------------------------------------------------
    // A caller may pass the solve result in (options.Solve). Next comes the
    // bar set's own VentPlacement: the solve the bars were cut for (VentPlacement
    // RELEASE 2), so the vents and the cut bars can never disagree and the solve
    // is not run twice. Only without either is the solve called here (placement
    // contract v1.1, section 6.5) with no rules argument, so it reads the
    // loader's rules itself. Never throws: a missing or failing solve means no
    // vents, with the reason in the console.
    export function VghLantern__Env3d__RoofVents__Solve(lantern, skeleton, barSet, options) {
        if (options && options.Solve) return options.Solve;
        if (barSet && barSet.VentPlacement) return barSet.VentPlacement;

        const solve  =  VghLantern__Env3d__RoofVents__GlobalFunction(
            VghLantern__Env3d__RoofVentsHost__Require('Placement', 'SolveGlobalObject', 'string'),
            VghLantern__Env3d__RoofVentsHost__Require('Placement', 'SolveFunctionName', 'string'));
        if (!solve) return null;

        try {
            return solve(lantern, skeleton, barSet);
        } catch (error) {
            console.error(LOG_PREFIX + 'The vent placement solve failed: ' + (error && error.message));
            return null;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Frame Rule
// -----------------------------------------------------------------------------

    // FUNCTION | The Lantern's Model-to-World Map as a Matrix
    // ------------------------------------------------------------
    // Sampled from PointToWorld at the origin and the three unit points, so the
    // axis swap and the mm-to-metres scale are read from their one definition.
    export function VghLantern__Env3d__RoofVents__ModelToWorldMatrix() {
        const o   =  VghLantern__Env3d__ConfigAccess__PointToWorld({ x : 0, y : 0, z : 0 });
        const px  =  VghLantern__Env3d__ConfigAccess__PointToWorld({ x : 1, y : 0, z : 0 });
        const py  =  VghLantern__Env3d__ConfigAccess__PointToWorld({ x : 0, y : 1, z : 0 });
        const pz  =  VghLantern__Env3d__ConfigAccess__PointToWorld({ x : 0, y : 0, z : 1 });

        const ex  =  new THREE.Vector3(px.x - o.x, px.y - o.y, px.z - o.z);
        const ey  =  new THREE.Vector3(py.x - o.x, py.y - o.y, py.z - o.z);
        const ez  =  new THREE.Vector3(pz.x - o.x, pz.y - o.y, pz.z - o.z);

        return new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(o.x, o.y, o.z);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Holder Matrix for One Vent: S x M x S^-1
    // ------------------------------------------------------------
    // matrixDetailToModel is the solve's 16 numbers, column-major (the order
    // Matrix4.fromArray reads). Returns { Matrix, Determinant } or null when the
    // matrix is missing or not a proper turn (determinant +1 within tolerance).
    export function VghLantern__Env3d__RoofVents__HolderMatrix(matrixDetailToModel) {
        if (!Array.isArray(matrixDetailToModel) || matrixDetailToModel.length !== 16) return null;

        const m            =  new THREE.Matrix4().fromArray(matrixDetailToModel);
        const determinant  =  m.determinant();
        const tolerance    =  VghLantern__Env3d__RoofVentsHost__Require('Placement', 'DeterminantTolerance', 'number');
        if (!(Math.abs(determinant - 1) <= tolerance)) return null;

        const s     =  VghLantern__Env3d__RoofVents__ModelToWorldMatrix();
        const sInv  =  s.clone().invert();
        const h     =  new THREE.Matrix4().multiplyMatrices(s, m).multiply(sInv);

        return { Matrix : h, Determinant : determinant };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Place a Holder by a Matrix
    // ------------------------------------------------------------
    // Decomposed rather than written to .matrix, so anything that calls
    // updateMatrix() on the holder keeps the same placement.
    function VghLantern__Env3d__RoofVents__ApplyHolderMatrix(holder, matrix) {
        matrix.decompose(holder.position, holder.quaternion, holder.scale);
        holder.updateMatrix();
        holder.updateMatrixWorld(true);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Build Keys and Params
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A JSON String With Sorted Keys
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__StableString(value) {
        if (Array.isArray(value)) {
            const parts  =  [];
            for (let i = 0; i < value.length; i++) parts.push(VghLantern__Env3d__RoofVents__StableString(value[i]));
            return '[' + parts.join(',') + ']';
        }
        if (value && typeof value === 'object') {
            const keys   =  Object.keys(value).sort();
            const parts  =  [];
            for (let k = 0; k < keys.length; k++) {
                parts.push(JSON.stringify(keys[k]) + ':' + VghLantern__Env3d__RoofVents__StableString(value[keys[k]]));
            }
            return '{' + parts.join(',') + '}';
        }
        return JSON.stringify(value === undefined ? null : value);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Lantern Finishes a Vent's Slots Read
    // ------------------------------------------------------------
    // Part of the build key: the slot materials are made at build time, so a
    // changed outside or inside colour must rebuild the vent. Reads exactly
    // what the host reads: the vent's HostFinishes, else the lantern fields.
    function VghLantern__Env3d__RoofVents__FinishKey(lantern, hostFinishes) {
        const slotMap   =  VghLantern__Env3d__RoofVentsHost__Require('Finishes', 'SlotMap', 'object');
        const slotKeys  =  Object.keys(slotMap).sort();
        const values    =  {};

        for (let s = 0; s < slotKeys.length; s++) {
            values[slotKeys[s]]  =  VghLantern__Env3d__RoofVentsHost__SlotFinish(lantern, slotMap[slotKeys[s]], hostFinishes);
        }
        return values;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Params One Runtime Build Receives
    // ------------------------------------------------------------
    // The solve's DetailParams, plus the exclusions (D2 and D3 always, and the
    // host context group by node uid, D25; for a drawing also the seals and
    // foam strips, R14; and any the caller adds) and whether the Detail
    // Library's edge lines are wanted.
    export function VghLantern__Env3d__RoofVents__BuildParams(vent, purpose, extraExcludeValeIds) {
        const params  =  {};
        const source  =  (vent && vent.DetailParams) || {};
        const keys    =  Object.keys(source);
        for (let i = 0; i < keys.length; i++) params[keys[i]]  =  source[keys[i]];

        const extra    =  Array.isArray(extraExcludeValeIds) ? extraExcludeValeIds : [];
        const drawing  =  (purpose === VghLantern__Env3d__RoofVents__PurposeDrawing)
            ? VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'DrawingExcludeValeIds', 'array')
            : [];
        params.Exclude  =  {
            RefPrefixes : VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'ExcludeRefPrefixes', 'array').slice(),
            ValeIds     : VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'ExcludeValeIds', 'array').concat(drawing, extra),
            NodeUids    : VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'ExcludeNodeUids', 'array').slice()
        };
        params.IncludeEdgeLines  =  VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'ShowDetailLibraryEdgeLines', 'boolean');
        return params;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Excluded Node Uids the Built Record Does Not Hold
    // ------------------------------------------------------------
    // The runtime lists every node it skipped (Resolved.Excluded), and a uid
    // is only listed when the record holds it, so a configured uid missing
    // from that list was renamed or removed in the Detail Library (D25,
    // board POST 34). A clone is checked through the build it was taken from.
    function VghLantern__Env3d__RoofVents__MissingExcludeNodes(built) {
        const wanted   =  VghLantern__Env3d__RoofVentsHost__Require('Runtime', 'ExcludeNodeUids', 'array');
        const skipped  =  (built && built.Resolved && Array.isArray(built.Resolved.Excluded)) ? built.Resolved.Excluded : [];
        const missing  =  [];
        for (let i = 0; i < wanted.length; i++) {
            if (skipped.indexOf(wanted[i]) < 0) missing.push(wanted[i]);
        }
        return missing;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Key That Decides Whether a Vent Can Be Kept
    // ------------------------------------------------------------
    // D19: a vent is rebuilt only when its inputs change: its params (from its
    // solve entry), the lantern finishes its slots read, and the Detail Library
    // content it was built from. Its placement alone never rebuilds it.
    function VghLantern__Env3d__RoofVents__BuildKey(params, lantern, hostFinishes, versionStamp) {
        return VghLantern__Env3d__RoofVents__StableString({
            Params   : params,
            Finishes : VghLantern__Env3d__RoofVents__FinishKey(lantern, hostFinishes),
            Content  : versionStamp ? (versionStamp.ContentSha256 || '') : ''
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Surface State
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Vent State Kept on a Surface
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__State(surface) {
        return (surface && surface[SURFACE_STATE_KEY]) || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Create the Vent State on a Surface
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__EnsureState(surface, group) {
        let state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (state) {
            state.Group  =  group || state.Group;
            return state;
        }
        state  =  {
            Group        : group,
            Vents        : new Map(),                                       // <-- vent id -> placed vent
            Generation   : 0,
            Notice       : '',
            VersionStamp : null,
            Solve        : null,
            Ticker       : { RafId : 0, Moving : false, ClockMs : 0, LastNowMs : null },
            OnSettled    : null,
            CapturePoses : null,                                            // <-- vent id -> sash pose, while a capture holds the vents shut
            ChosenVentId : '',                                              // <-- D33: the vent the opening control acts on ('' for every vent)
            Runtime      : null                                             // <-- The runtime the vents were built with (its presets)
        };
        surface[SURFACE_STATE_KEY]  =  state;
        return state;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Tell the Page the Vents Changed
    // ------------------------------------------------------------
    // The 3D View shows the notice and the Open All Vents button from this;
    // VentControls may read the version stamp from it.
    function VghLantern__Env3d__RoofVents__Publish(surface, state) {
        if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
        window.dispatchEvent(new CustomEvent(EVENT_CHANGED, {
            detail : {
                Surface      : surface,
                VentCount    : state.Vents.size,
                AnyOpen      : VghLantern__Env3d__RoofVents__AnyOpen(surface),
                Notice       : state.Notice,
                VersionStamp : state.VersionStamp,
                ChosenVentId : state.ChosenVentId
            }
        }));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Rig Ticker
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | One Frame of Rig Motion on a Surface
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__Tick(surface, nowMs) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return;

        const ticker     =  state.Ticker;
        const firstStep  =  VghLantern__Env3d__RoofVentsHost__Require('Interaction', 'FirstFrameStepMs', 'number');
        const maxStep    =  VghLantern__Env3d__RoofVentsHost__Require('Interaction', 'MaxFrameStepMs', 'number');
        const step       =  (ticker.LastNowMs === null) ? firstStep : Math.min(maxStep, Math.max(0, nowMs - ticker.LastNowMs));

        ticker.RafId      =  0;                                             // <-- This frame's request is spent; a rig that asks for a render during Update goes through Kick, which books the next one
        ticker.LastNowMs  =  nowMs;
        ticker.ClockMs   +=  step;

        let moving  =  false;
        state.Vents.forEach(function (vent) {
            if (vent.Rig && vent.Rig.Update(ticker.ClockMs)) moving  =  true;
        });

        VghLantern__Env3d__SceneManager__Invalidate(surface);

        // ONE frame pending, never two: the runtime's rig calls RequestRender
        // (so Kick) from inside Update on every moving frame, so the next frame
        // is usually booked already. Booking another here doubled the ticks every
        // frame and crashed the page within a second of a click (Run04, 17:38).
        if (moving) {
            ticker.Moving  =  true;
            if (!ticker.RafId) ticker.RafId  =  requestAnimationFrame(function (t) { VghLantern__Env3d__RoofVents__Tick(surface, t); });
            return;
        }

        ticker.LastNowMs  =  null;                                          // <-- The next movement starts from a fresh first step
        if (ticker.Moving) {
            ticker.Moving  =  false;
            VghLantern__Env3d__RoofVents__Publish(surface, state);
            if (typeof state.OnSettled === 'function' &&
                VghLantern__Env3d__RoofVentsHost__Require('Interaction', 'RefreshCrossSectionWhenSettled', 'boolean')) {
                state.OnSettled(surface);
            }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Make Sure the Ticker Runs on a Surface
    // ------------------------------------------------------------
    // Called for every rig request to render; one frame later the rigs say
    // whether they move, and the ticker carries on or stops.
    export function VghLantern__Env3d__RoofVents__Kick(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return;
        VghLantern__Env3d__SceneManager__Invalidate(surface);
        if (state.Ticker.RafId || typeof requestAnimationFrame !== 'function') return;
        state.Ticker.RafId  =  requestAnimationFrame(function (t) { VghLantern__Env3d__RoofVents__Tick(surface, t); });
    }
    // ------------------------------------------------------------


    // FUNCTION | Set What Runs Once When Every Vent Has Stopped
    // ------------------------------------------------------------
    // The pipeline wires this to the cross section refresh and the measure
    // snaps, so neither is recomputed during the motion.
    export function VghLantern__Env3d__RoofVents__SetSettledHandler(surface, handler) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (state) state.OnSettled  =  (typeof handler === 'function') ? handler : null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Building and Disposing One Vent
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Pick Record of a Placed Vent
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__PickRecord(vent, versionStamp) {
        const params  =  vent.DetailParams || {};
        return {
            VentId        : vent.Id,
            Side          : vent.Side,
            IndexOnSide   : vent.IndexOnSide,
            Bays          : vent.Bays,
            OpenerType    : params.OpenerType,
            WidthMm       : vent.WidthAcrossOuterBarCentresMm,
            PitchDeg      : params.PitchDeg,
            IntoEaves     : !!vent.IntoEaves,
            ValeId        : versionStamp ? versionStamp.ValeId : '',
            ContentSha256 : versionStamp ? versionStamp.ContentSha256 : ''
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Make the Holder a Vent Hangs Under
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__MakeHolder(ventId) {
        const holder  =  new THREE.Group();
        holder.name   =  HOLDER_NAME_PREFIX + ventId;
        holder.userData[USERDATA_VENT_ID]       =  ventId;
        holder.userData[USERDATA_PART_KEY]      =  PART_KEY_ROOF_VENT;
        holder.userData[USERDATA_PART_NAME]     =  'Roof Vent ' + ventId;
        holder.userData[USERDATA_ELEMENT_TYPE]  =  VghLantern__Env3d__RoofVentsHost__Require('Interaction', 'HolderElementType', 'string');
        return holder;
    }
    // ------------------------------------------------------------


    // FUNCTION | Pose a Drawing Build Shut Through the Runtime's Own Rig (v0.10.24)
    // ------------------------------------------------------------
    // A Drawing build is never rigged, so every mechanism part stood where it
    // was authored: all 16 ETR push-chain links were drawn, links 8 to 16 up to
    // 94 mm behind the motor casing, where the rig hides them at shut (MANAGER,
    // after Run24). Here the runtime's own rig poses the build shut (each sash
    // joint at its stop) and hides what its mechanisms hide; it is disposed at
    // once, so nothing animates and no march is copied into the Lantern. The
    // drawings' collectors read only a mesh's own visible flag, so the meshes
    // under a node the mechanism hides are hidden as well. Nothing else moves:
    // every other part's authored place is its shut place (Run26).
    // Returns the number of nodes hidden.
    export function VghLantern__Env3d__RoofVents__PoseDrawingShut(runtime, built) {
        if (!runtime || typeof runtime.CreateRig !== 'function' || !built || !built.NodesByUid) return 0;

        const rig  =  runtime.CreateRig(built, {});
        try {
            const joints  =  rig.Joints();
            const ids     =  rig.PrimaryJointIds();
            for (let i = 0; i < ids.length; i++) {
                const joint  =  joints.get(ids[i]);
                if (joint) rig.SetJointValue(ids[i], joint.minValue);
            }
        } finally {
            rig.StopAnimations();
            rig.Dispose();
        }

        let hidden  =  0;
        built.NodesByUid.forEach(function (node) {
            if (!node.hiddenByMechanism || !node.object3d) return;
            node.object3d.traverse(function (object3d) { if (object3d.isMesh) object3d.visible  =  false; });
            hidden++;
        });
        return hidden;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Vent
    // ------------------------------------------------------------
    // Resolves to { Id, Key, Holder, Built, Rig, Record, Host } or throws. A view
    // build is rigged and picked; a drawing build is neither. With options.Shared
    // (a vent of the same key already built) the runtime's clone is placed
    // instead of a second build: shared geometry and materials, its own node
    // entries, so its own rig. Its meshes are stamped through the host that made
    // those shared materials (the stamps are keyed by material).
    async function VghLantern__Env3d__RoofVents__BuildOne(runtime, bundle, vent, key, lantern, surface, options) {
        const isView     =  options.Purpose === VghLantern__Env3d__RoofVents__PurposeView;
        const placement  =  VghLantern__Env3d__RoofVents__HolderMatrix(vent.MatrixDetailToModel);
        if (!placement) throw new Error(vent.Id + ': MatrixDetailToModel is missing or not a proper turn (determinant +1)');

        const host    =  VghLantern__Env3d__RoofVentsHost__Create(lantern, vent.DetailParams,
                             isView ? function () { VghLantern__Env3d__RoofVents__Kick(surface); } : null,
                             vent.HostFinishes);
        // A Drawing build keeps each mesh's own SketchUp edge flags (soft, hidden,
        // shown) on userData.Na__DlSsot.AuthoredEdges, so the 2D drawings draw the
        // vent's edges as the Lantern's own MeshJson parts are drawn, not by the
        // angle rule (VentDrawings Request 2, 08-Dec-2026). Never for the 3D View:
        // about 73,000 edges and 1.7 MB it does not use.
        if (!isView) host.KeepAuthoredEdges  =  true;
        const shared  =  (options.Shared && options.Shared.Built && typeof runtime.Clone === 'function') ? options.Shared : null;

        let built  =  null;
        if (shared) {
            built  =  runtime.Clone(shared.Built);
        } else {
            const params  =  VghLantern__Env3d__RoofVents__BuildParams(vent, options.Purpose, options.ExtraExcludeValeIds);
            built  =  await Promise.resolve(runtime.Build(bundle, params, host));
        }
        if (!built || !built.Root) throw new Error(vent.Id + ': the runtime returned no Root');
        if (!isView) VghLantern__Env3d__RoofVents__PoseDrawingShut(runtime, built);   // <-- v0.10.24: the mechanisms as they stand shut, never as authored
        const missingNodes  =  shared ? [] : VghLantern__Env3d__RoofVents__MissingExcludeNodes(built);

        const stampHost  =  shared ? shared.Host : host;
        VghLantern__Env3d__RoofVentsHost__StampBuiltDetail(built.Root, stampHost, isView ? vent.Id : '');

        const holder  =  VghLantern__Env3d__RoofVents__MakeHolder(vent.Id);
        VghLantern__Env3d__RoofVents__ApplyHolderMatrix(holder, placement.Matrix);
        holder.add(built.Root);

        let rig  =  null;
        if (isView) {
            rig  =  runtime.CreateRig(built, host);
            VghLantern__Env3d__PickIndex__RegisterWhole(holder,
                VghLantern__Env3d__RoofVentsHost__Require('Interaction', 'PickCategoryKey', 'string'),
                VghLantern__Env3d__RoofVentsHost__Require('Interaction', 'PickRoleKey', 'string'),
                VghLantern__Env3d__RoofVents__PickRecord(vent, built.VersionStamp || null));
        }

        return { Id : vent.Id, Key : key, Holder : holder, Built : built, Rig : rig, Record : vent, Host : stampHost,
                 MissingExcludeNodes : missingNodes };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Every Geometry and Material Under an Object
    // ------------------------------------------------------------
    // Materials flagged VghLantern__Shared (the Lantern library's and the
    // DataLib ones the host adapter makes) are never collected: they are caches
    // the whole lantern draws with.
    function VghLantern__Env3d__RoofVents__Resources(object3d, into) {
        object3d.traverse(function (node) {
            if (node.geometry) into.add(node.geometry);
            const materials  =  Array.isArray(node.material) ? node.material : (node.material ? [node.material] : []);
            for (let i = 0; i < materials.length; i++) {
                if (materials[i] && !(materials[i].userData && materials[i].userData[USERDATA_SHARED])) into.add(materials[i]);
            }
        });
        return into;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Dispose One Placed Vent
    // ------------------------------------------------------------
    // D19: every replaced geometry and material is disposed, except one still
    // drawn by another live vent on this surface (vents built from one shared
    // build share it) and the shared material caches.
    function VghLantern__Env3d__RoofVents__DisposeOne(state, entry) {
        if (entry.Rig) {
            entry.Rig.StopAnimations();
            entry.Rig.Dispose();
        }
        if (entry.Holder.parent) entry.Holder.parent.remove(entry.Holder);

        const inUse  =  new Set();
        state.Vents.forEach(function (other) {
            if (other !== entry) VghLantern__Env3d__RoofVents__Resources(other.Holder, inUse);
        });

        const mine  =  VghLantern__Env3d__RoofVents__Resources(entry.Holder, new Set());
        mine.forEach(function (resource) {
            if (!inUse.has(resource) && typeof resource.dispose === 'function') resource.dispose();
        });
        state.Vents.delete(entry.Id);
    }
    // ------------------------------------------------------------


    // FUNCTION | Remove Every Vent From a Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVents__Clear(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return;

        const entries  =  [];
        state.Vents.forEach(function (entry) { entries.push(entry); });
        for (let i = 0; i < entries.length; i++) VghLantern__Env3d__RoofVents__DisposeOne(state, entries[i]);

        state.VersionStamp  =  null;
        VghLantern__Env3d__SceneManager__Invalidate(surface);
    }
    // ------------------------------------------------------------


    // FUNCTION | Tear the Vents Down for Good (Surface Destroyed)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVents__DisposeSurface(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return;
        state.Generation++;                                                 // <-- Any build still in flight finds itself superseded
        if (state.Ticker.RafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(state.Ticker.RafId);
        VghLantern__Env3d__RoofVents__Clear(surface);
        delete surface[SURFACE_STATE_KEY];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Build Entry Point
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Fresh Summary
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__Summary(purpose) {
        return {
            Purpose      : purpose,
            Enabled      : false,
            VentCount    : 0,
            BuiltCount   : 0,
            KeptCount    : 0,
            Superseded   : false,
            Notice       : '',
            VersionStamp : null,
            Errors       : [],
            Solve        : null
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Load Every Bundle the Vents Need
    // ------------------------------------------------------------
    // Resolves to a Map opener -> bundle, or throws the first failure.
    async function VghLantern__Env3d__RoofVents__LoadBundles(runtime, vents) {
        const bundles  =  new Map();
        for (let i = 0; i < vents.length; i++) {
            const opener  =  String((vents[i].DetailParams && vents[i].DetailParams.OpenerType) || '');
            if (!bundles.has(opener)) bundles.set(opener, await VghLantern__Env3d__RoofVents__FetchBundle(runtime, opener));
        }
        return bundles;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Notice for a Failure
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__NoticeFor(noticeKey) {
        return VghLantern__Env3d__RoofVentsHost__Require('Notices', noticeKey, 'string');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Error Carrying the Notice It Should Show
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__Failure(noticeKey, message) {
        const error  =  new Error(message || noticeKey);
        error.NoticeKey  =  noticeKey;
        return error;
    }
    // ------------------------------------------------------------


    // FUNCTION | Build, Place and Rig the Roof Vents
    // ------------------------------------------------------------
    // target   : the group the vents hang in. For the 3D View, the surface's
    //            own vent group that the rebuild never clears; for a drawing
    //            stage, the stage's group.
    // skeleton, barSet, lantern : as every other builder receives them.
    // options  : {
    //   Surface             the surface (3D View, editor panel, sheet viewport);
    //                       required for Purpose 'View'
    //   Purpose             'View' (default with a Surface) or 'Drawing'
    //   ExtraExcludeValeIds a drawing's own exclusions (seals, foam strips)
    //   Solve               the placement solve result, if the caller has it
    // }
    // Resolves to a summary; never throws.
    export async function VghLantern__Env3d__MeshBuilder__RoofVents__Build(target, skeleton, barSet, lantern, options) {
        const opts     =  options || {};
        const surface  =  opts.Surface || null;
        const purpose  =  opts.Purpose || (surface ? VghLantern__Env3d__RoofVents__PurposeView : VghLantern__Env3d__RoofVents__PurposeDrawing);
        const isView   =  purpose === VghLantern__Env3d__RoofVents__PurposeView;
        const summary  =  VghLantern__Env3d__RoofVents__Summary(purpose);

        if (isView && !surface) {
            summary.Errors.push('a View build needs options.Surface');
            return summary;
        }

        const state       =  isView ? VghLantern__Env3d__RoofVents__EnsureState(surface, target) : null;
        const generation  =  state ? ++state.Generation : 0;
        function IsSuperseded() { return !!state && state.Generation !== generation; }

        try {
            if (!(await VghLantern__Env3d__RoofVentsHost__Prepare())) {
                if (isView) VghLantern__Env3d__RoofVents__Clear(surface);
                return summary;
            }

            if (!opts.Solve) await VghLantern__Env3d__RoofVents__EnsureRules();
            if (IsSuperseded()) { summary.Superseded  =  true; return summary; }

            const solve  =  VghLantern__Env3d__RoofVents__Solve(lantern, skeleton, barSet, opts);
            summary.Solve  =  solve;
            const vents  =  (solve && solve.Enabled && Array.isArray(solve.Vents)) ? solve.Vents : [];
            summary.VentCount  =  vents.length;

            if (vents.length === 0) {
                if (isView && !IsSuperseded()) {
                    VghLantern__Env3d__RoofVents__Clear(surface);
                    state.Solve   =  solve;
                    state.Notice  =  '';
                    VghLantern__Env3d__RoofVents__Publish(surface, state);
                }
                return summary;
            }
            summary.Enabled  =  true;

            const runtime  =  await VghLantern__Env3d__RoofVents__LoadRuntime();
            if (!runtime) throw VghLantern__Env3d__RoofVents__Failure('RuntimeUnavailable', VghLantern__Env3d__RoofVents__RuntimeFailed);

            let bundles  =  null;
            try {
                bundles  =  await VghLantern__Env3d__RoofVents__LoadBundles(runtime, vents);
            } catch (error) {
                throw VghLantern__Env3d__RoofVents__Failure(
                    VghLantern__Env3d__RoofVents__IsForbidden(error) ? 'NoAccess' : 'RuntimeUnavailable',
                    (error && error.message) || 'bundle not loaded');
            }
            if (IsSuperseded()) { summary.Superseded  =  true; return summary; }

            if (state) state.Runtime  =  runtime;

            const firstBundle  =  bundles.values().next().value;
            summary.VersionStamp  =  (typeof runtime.ReadVersionStamp === 'function') ? runtime.ReadVersionStamp(firstBundle) : null;

            const kept         =  new Set();
            const sharedByKey  =  new Map();                                // <-- key -> a live entry whose build a same-key vent may clone
            for (let i = 0; i < vents.length; i++) {
                const vent    =  vents[i];
                const bundle  =  bundles.get(String((vent.DetailParams && vent.DetailParams.OpenerType) || ''));
                const params  =  VghLantern__Env3d__RoofVents__BuildParams(vent, purpose, opts.ExtraExcludeValeIds);
                const stamp   =  (typeof runtime.ReadVersionStamp === 'function') ? runtime.ReadVersionStamp(bundle) : null;
                const key     =  VghLantern__Env3d__RoofVents__BuildKey(params, lantern, vent.HostFinishes, stamp);

                // A view vent whose key is unchanged keeps its build, its rig and
                // its open state, and is only placed again.
                const existing  =  state ? state.Vents.get(vent.Id) : null;
                if (existing && existing.Key === key) {
                    const placement  =  VghLantern__Env3d__RoofVents__HolderMatrix(vent.MatrixDetailToModel);
                    if (placement) {
                        VghLantern__Env3d__RoofVents__ApplyHolderMatrix(existing.Holder, placement.Matrix);
                        existing.Record  =  vent;
                        kept.add(vent.Id);
                        if (!sharedByKey.has(key)) sharedByKey.set(key, existing);
                        summary.KeptCount++;
                        continue;
                    }
                }
                // D19, D33: a vent rebuilt for a changed key comes back at the
                // angle its sash had, not snapped shut.
                const carriedPose  =  existing ? VghLantern__Env3d__RoofVents__ReadPose(existing) : null;
                if (existing) VghLantern__Env3d__RoofVents__DisposeOne(state, existing);

                let entry  =  null;
                try {
                    entry  =  await VghLantern__Env3d__RoofVents__BuildOne(runtime, bundle, vent, key, lantern, surface,
                                  { Purpose : purpose, ExtraExcludeValeIds : opts.ExtraExcludeValeIds,
                                    Shared  : sharedByKey.get(key) || null });
                } catch (error) {
                    summary.Errors.push((error && error.message) || String(error));
                    summary.Notice  =  VghLantern__Env3d__RoofVents__NoticeFor('BuildFailed');
                    console.error(LOG_PREFIX + 'Vent ' + vent.Id + ' not built: ' + ((error && error.message) || error));
                    continue;
                }

                if (entry.MissingExcludeNodes.length > 0) {
                    const missingText  =  vent.Id + ': ExcludeNodeUids ' + entry.MissingExcludeNodes.join(', ') +
                                          ' not in the detail record, so the parts under it were built';
                    summary.Errors.push(missingText);
                    console.error(LOG_PREFIX + missingText);
                }

                if (IsSuperseded()) {
                    if (entry.Rig) entry.Rig.Dispose();
                    summary.Superseded  =  true;
                    return summary;
                }

                target.add(entry.Holder);
                if (state) {
                    state.Vents.set(entry.Id, entry);
                    kept.add(entry.Id);
                    if (carriedPose) VghLantern__Env3d__RoofVents__ApplyPose(entry, carriedPose);
                }
                if (!sharedByKey.has(key)) sharedByKey.set(key, entry);
                summary.BuiltCount++;
            }

            if (state) {
                const gone  =  [];
                state.Vents.forEach(function (entry) { if (!kept.has(entry.Id)) gone.push(entry); });
                for (let g = 0; g < gone.length; g++) VghLantern__Env3d__RoofVents__DisposeOne(state, gone[g]);
                if (state.ChosenVentId && !state.Vents.has(state.ChosenVentId)) state.ChosenVentId  =  '';

                state.Solve         =  solve;
                state.VersionStamp  =  summary.VersionStamp;
                state.Notice        =  summary.Notice;
                VghLantern__Env3d__SceneManager__Invalidate(surface);
                VghLantern__Env3d__RoofVents__Publish(surface, state);
            }
            return summary;

        } catch (failure) {
            const noticeKey  =  (failure && failure.NoticeKey) || 'BuildFailed';
            summary.Notice  =  VghLantern__Env3d__RoofVents__NoticeFor(noticeKey);
            summary.Errors.push((failure && failure.message) || String(failure));
            console.error(LOG_PREFIX + 'Roof vents not drawn: ' + ((failure && failure.message) || failure));

            if (isView && !IsSuperseded()) {
                VghLantern__Env3d__RoofVents__Clear(surface);
                state.Notice  =  summary.Notice;
                VghLantern__Env3d__RoofVents__Publish(surface, state);
            }
            return summary;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Interaction (Click, Hover, Open All Vents)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Placed Vent an Object Belongs To
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__VentOf(state, object3d) {
        let current  =  object3d;
        while (current) {
            const ventId  =  current.userData ? current.userData[USERDATA_VENT_ID] : '';
            if (ventId && current.name === HOLDER_NAME_PREFIX + ventId) return state.Vents.get(ventId) || null;
            current  =  current.parent;
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | What a Hover Over an Object Would Do
    // ------------------------------------------------------------
    // Resolves the hit mesh (the pick's HitObject, never its table owner) to
    // { VentId, PromptText, Action } for the hover chip, or null when the object
    // is not a moving part of a vent.
    export function VghLantern__Env3d__RoofVents__ResolvePick(surface, hitObject) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state || !hitObject) return null;

        const entry  =  VghLantern__Env3d__RoofVents__VentOf(state, hitObject);
        if (!entry || !entry.Rig) return null;

        const pick  =  entry.Rig.ResolvePick(hitObject);
        if (!pick) return null;
        return { VentId : entry.Id, PromptText : pick.PromptText || '', Action : pick.Action };
    }
    // ------------------------------------------------------------


    // FUNCTION | Act on a Click on an Object
    // ------------------------------------------------------------
    // Returns true when a vent took the click, in which case the inspector must
    // not pin (seam map: a click already means pin).
    export function VghLantern__Env3d__RoofVents__HandlePick(surface, hitObject) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state || !hitObject) return false;

        const entry  =  VghLantern__Env3d__RoofVents__VentOf(state, hitObject);
        if (!entry || !entry.Rig) return false;

        const consumed  =  entry.Rig.HandleClick(hitObject);
        if (consumed) {
            state.ChosenVentId  =  entry.Id;                                // <-- D33: the clicked vent is the one the opening control acts on
            VghLantern__Env3d__RoofVents__Kick(surface);
            VghLantern__Env3d__RoofVents__Publish(surface, state);
        }
        return consumed;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find the Moving Sash Subtree of a Placed Vent
    // ------------------------------------------------------------
    // Prefers the runtime's NodesByUid map (O(1) on both original and cloned
    // builds), then walks the holder for userData.Na__DlSsot.NodeUid or name
    // matching SashGroupUid, falling back to the holder itself.
    function VghLantern__Env3d__RoofVents__FindSashRoot(entry) {
        if (!entry) return null;
        const sashUid  =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'SashGroupUid', 'string');
        if (sashUid && entry.Built && entry.Built.NodesByUid && typeof entry.Built.NodesByUid.get === 'function') {
            const nodeEntry  =  entry.Built.NodesByUid.get(sashUid);
            if (nodeEntry && nodeEntry.object3d) return nodeEntry.object3d;
        }

        let found  =  null;
        if (sashUid && entry.Holder && typeof entry.Holder.traverse === 'function') {
            entry.Holder.traverse(function (child) {
                if (found) return;
                const ssot  =  child.userData ? child.userData.Na__DlSsot : null;
                if ((ssot && ssot.NodeUid === sashUid) || child.name === sashUid) found  =  child;
            });
        }
        return found || entry.Holder || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve a Hit Object to a Placed Roof Vent Interaction Target
    // ------------------------------------------------------------
    // Used by the Lantern Editor 3D viewport's ValeVision3D-style hover visuals:
    // hovering ANY part of a placed vent (sash, glass, kerb, flashing or opener)
    // names the vent, reports whether it is open or heading open, and returns its
    // SashRoot so the blue SVG convex-hull outline frames the moving leaf.
    export function VghLantern__Env3d__RoofVents__GetInteractTarget(surface, hitObject) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state || !hitObject) return null;

        const entry  =  VghLantern__Env3d__RoofVents__VentOf(state, hitObject);
        if (!entry || !entry.Rig) return null;

        const openers       =  VghLantern__Env3d__RoofVentsHost__Require('Describe', 'OpenerLabels', 'object');
        const defaultTitle  =  VghLantern__Env3d__RoofVentsHost__Require('EditorInteract', 'DefaultTitle', 'string');
        const record        =  entry.Record || {};
        const openerKey     =  String((record.DetailParams && record.DetailParams.OpenerType) || record.OpenerType || '');
        const title         =  (openerKey && openers[openerKey]) ? String(openers[openerKey]) : defaultTitle;

        return {
            VentId   : entry.Id,
            Entry    : entry,
            Holder   : entry.Holder,
            SashRoot : VghLantern__Env3d__RoofVents__FindSashRoot(entry),
            Title    : title,
            IsOpen   : VghLantern__Env3d__RoofVents__VentIsOpen(entry)
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Toggle a Placed Roof Vent Open or Shut From Any Hit Mesh
    // ------------------------------------------------------------
    // Tries the rig's own part click first (so clicking the sash, chain or winder
    // runs its exact interactive action); if the user clicked the vent's
    // stationary kerb or flashing, toggles the whole vent via Shut() or Open().
    export function VghLantern__Env3d__RoofVents__ToggleVentAt(surface, hitObject) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state || !hitObject) return null;

        const entry  =  VghLantern__Env3d__RoofVents__VentOf(state, hitObject);
        if (!entry || !entry.Rig) return null;

        let consumed  =  entry.Rig.HandleClick(hitObject);
        if (!consumed) {
            if (VghLantern__Env3d__RoofVents__VentIsOpen(entry)) entry.Rig.Shut();
            else                                                 entry.Rig.Open();
            consumed  =  true;
        }

        state.ChosenVentId  =  entry.Id;
        VghLantern__Env3d__RoofVents__Kick(surface);
        VghLantern__Env3d__RoofVents__Publish(surface, state);

        return {
            Consumed : consumed,
            VentId   : entry.Id,
            IsOpen   : VghLantern__Env3d__RoofVents__VentIsOpen(entry)
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Fill a Config Format Such as '{value} mm'
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__Format(format, values) {
        let text  =  String(format || '');
        const keys  =  Object.keys(values);
        for (let i = 0; i < keys.length; i++) text  =  text.split('{' + keys[i] + '}').join(String(values[keys[i]]));
        return text;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Inspector Panel's Description of a Vent Pick
    // ------------------------------------------------------------
    // The same shape as InspectStats__Describe ({ CategoryLabel, TypeLabel,
    // InstanceLabel, InstanceCount, Facts }), or null when the pick is not a vent.
    // InspectStats knows only the Lantern's own parts; every label is from the
    // config's Describe block. The open or shut state is the rig's, read now.
    export function VghLantern__Env3d__RoofVents__Describe(surface, pick) {
        if (!pick || pick.CategoryKey !== VghLantern__Env3d__RoofVentsHost__Require('Interaction', 'PickCategoryKey', 'string')) return null;

        const record    =  pick.Record || {};
        const state     =  VghLantern__Env3d__RoofVents__State(surface);
        const entry     =  state ? (state.Vents.get(record.VentId) || null) : null;
        const labels    =  VghLantern__Env3d__RoofVentsHost__Require('Describe', 'FactLabels', 'object');
        const openers   =  VghLantern__Env3d__RoofVentsHost__Require('Describe', 'OpenerLabels', 'object');
        const sides     =  VghLantern__Env3d__RoofVentsHost__Require('Describe', 'SideLabels', 'object');
        const yesNo     =  VghLantern__Env3d__RoofVentsHost__Require('Describe', 'YesNoLabels', 'object');
        const states    =  VghLantern__Env3d__RoofVentsHost__Require('Describe', 'StateLabels', 'object');
        const category  =  VghLantern__Env3d__RoofVentsHost__Require('Describe', 'CategoryLabel', 'string');
        const decimals  =  VghLantern__Env3d__RoofVentsHost__Require('Describe', 'PitchDecimals', 'number');
        const facts     =  [];

        function Push(label, value) {
            if (value === undefined || value === null || value === '') return;
            facts.push({ Label : label, Value : String(value) });
        }

        let onSide  =  0;
        if (state) state.Vents.forEach(function (other) { if (other.Record && other.Record.Side === record.Side) onSide++; });

        const width  =  Number(record.WidthMm);
        const pitch  =  Number(record.PitchDeg);
        const scale  =  Math.pow(10, decimals);

        Push(labels.Side, sides[record.Side] || record.Side);
        if (onSide > 1) {
            Push(labels.Position, VghLantern__Env3d__RoofVents__Format(
                VghLantern__Env3d__RoofVentsHost__Require('Describe', 'PositionLabel', 'string'),
                { n : record.IndexOnSide, count : onSide }));
        }
        Push(labels.Bays, record.Bays);
        if (isFinite(width)) {
            Push(labels.Width, VghLantern__Env3d__RoofVents__Format(
                VghLantern__Env3d__RoofVentsHost__Require('Describe', 'MmFormat', 'string'), { value : Math.round(width) }));
        }
        if (isFinite(pitch)) {
            Push(labels.Pitch, VghLantern__Env3d__RoofVents__Format(
                VghLantern__Env3d__RoofVentsHost__Require('Describe', 'DegreesFormat', 'string'), { value : Math.round(pitch * scale) / scale }));
        }
        Push(labels.IntoEaves, record.IntoEaves ? yesNo.Yes : yesNo.No);
        Push(labels.Item, record.ValeId);
        if (entry && entry.Rig) {
            // v0.10.24: the same open test and the same angle as the opening
            // control, so the card, the control and the sash always agree.
            const sash  =  VghLantern__Env3d__RoofVents__SashJoints(entry)[0];
            const open  =  VghLantern__Env3d__RoofVents__VentIsOpen(entry);
            Push(labels.State, !open ? states.Shut : (!sash ? states.Open : VghLantern__Env3d__RoofVents__Format(
                VghLantern__Env3d__RoofVentsHost__Require('Describe', 'StateOpenFormat', 'string'),
                { state : states.Open, value : VghLantern__Env3d__RoofVents__ShownAngle(sash) })));
        }

        // The instance label names the vent, so the panel (which repaints only
        // when its type or instance label changes) repaints between two vents.
        return {
            CategoryLabel : category,
            TypeLabel     : openers[record.OpenerType] || category,
            InstanceLabel : VghLantern__Env3d__RoofVents__Format(
                                VghLantern__Env3d__RoofVentsHost__Require('Describe', 'InstanceLabel', 'string'), { id : record.VentId }),
            InstanceCount : 1,
            Facts         : facts
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Show or Hide the Hover Chip for an Inspector Payload (R12)
    // ------------------------------------------------------------
    // chip is the runtime's own (CreateHoverPrompt). Shown at the pointer over a
    // vent's moving part, with the Detail Library's words; hidden otherwise and
    // while anything is pinned. The chip's stylesheet offsets it from the pointer.
    // bounds (v0.10.24): the 3D View's free area { Left, Top, Right, Bottom } in
    // client px, clear of its panels. The chip is kept inside it.
    export function VghLantern__Env3d__RoofVents__UpdateHoverPrompt(chip, payload, bounds) {
        if (!chip) return;
        const vent  =  payload ? payload.RoofVent : null;
        if (!vent || !vent.PromptText || payload.IsPinned) {
            chip.Hide();
            return;
        }
        chip.Show(payload.PointerX, payload.PointerY, vent.PromptText);
        VghLantern__Env3d__RoofVents__KeepChipInside(chip.Element, payload.PointerX, bounds);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep the Hover Chip Inside the 3D View's Free Area (v0.10.24)
    // ------------------------------------------------------------
    // The runtime's chip sits beside the pointer, offset by its own stylesheet.
    // Where it would run under the tools panel it goes to the pointer's other
    // side, the same offset away, and it is held inside the bounds both ways.
    // The offset is measured, never retyped: the chip is moved by the distance
    // it must travel, so the runtime's own transform still applies.
    function VghLantern__Env3d__RoofVents__KeepChipInside(el, pointerX, bounds) {
        if (!el || !bounds || el.hidden) return;

        const placedLeft  =  parseFloat(el.style.left);
        const placedTop   =  parseFloat(el.style.top);
        const rect        =  el.getBoundingClientRect();
        if (!isFinite(placedLeft) || !isFinite(placedTop) || rect.width <= 0) return;

        const offset  =  rect.left - pointerX;                              // <-- The runtime's own gap from the pointer
        let left  =  rect.left;
        if (rect.right > bounds.Right) left  =  pointerX - offset - rect.width;
        left  =  Math.max(bounds.Left, Math.min(left, bounds.Right - rect.width));
        const top  =  Math.max(bounds.Top, Math.min(rect.top, bounds.Bottom - rect.height));

        el.style.left  =  Math.round(placedLeft + (left - rect.left)) + 'px';
        el.style.top   =  Math.round(placedTop + (top - rect.top)) + 'px';
    }
    // ------------------------------------------------------------


    // FUNCTION | The Name of the Event the Builder Publishes on Every Change
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVents__ChangedEventName() {
        return EVENT_CHANGED;
    }
    // ------------------------------------------------------------


    // FUNCTION | Whether Any Vent on a Surface Is Open (or Opening)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVents__AnyOpen(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return false;
        let open  =  false;
        state.Vents.forEach(function (entry) { if (VghLantern__Env3d__RoofVents__VentIsOpen(entry)) open  =  true; });
        return open;
    }
    // ------------------------------------------------------------


    // FUNCTION | Open Every Vent on a Surface (R12)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVents__OpenAll(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return;
        state.Vents.forEach(function (entry) { if (entry.Rig) entry.Rig.Open(); });
        VghLantern__Env3d__RoofVents__Kick(surface);
        VghLantern__Env3d__RoofVents__Publish(surface, state);
    }
    // ------------------------------------------------------------


    // FUNCTION | Shut Every Vent on a Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVents__ShutAll(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return;
        state.Vents.forEach(function (entry) { if (entry.Rig) entry.Rig.Shut(); });
        VghLantern__Env3d__RoofVents__Kick(surface);
        VghLantern__Env3d__RoofVents__Publish(surface, state);
    }
    // ------------------------------------------------------------


    // FUNCTION | Number of Vents Placed on a Surface
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVents__Count(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        return state ? state.Vents.size : 0;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Detail Library Version Drawn on a Surface (R16)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVents__VersionStamp(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        return state ? state.VersionStamp : null;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Notice to Show on a Surface ('' for none)
    // ------------------------------------------------------------
    export function VghLantern__Env3d__RoofVents__Notice(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        return state ? state.Notice : '';
    }
    // ------------------------------------------------------------


    // FUNCTION | Make the Detail Library's Own Hover Chip (R12)
    // ------------------------------------------------------------
    // Resolves to the runtime's chip in containerEl, or null when the runtime
    // cannot be reached (the vents are not drawn then either).
    export function VghLantern__Env3d__RoofVents__CreateHoverPrompt(containerEl) {
        return VghLantern__Env3d__RoofVentsHost__Prepare()
            .then(function (ready) {
                return ready ? VghLantern__Env3d__RoofVents__LoadRuntime() : null;
            })
            .then(function (runtime) {
                const create  =  runtime ? runtime.CreateHoverPrompt : null;
                if (typeof create !== 'function') return null;
                // The runtime links its own chip styles (contract section 9); the
                // Lantern's link to the same file is only the fallback.
                if (typeof runtime.EnsureStyles === 'function') runtime.EnsureStyles(document);
                else VghLantern__Env3d__RoofVentsHost__EnsureStyles();
                return create(containerEl);
            })
            .catch(function (error) {
                console.error(LOG_PREFIX + 'Hover chip not loaded: ' + (error && error.message));
                return null;
            });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Opening Angle (D33, v0.10.24)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Sash Joints of a Placed Vent's Rig
    // ------------------------------------------------------------
    // The rig's primary joints: for a roof vent, the sash hinge, whose limits
    // the Detail Library's builder sets from the record (0 to
    // SetOut__MaxOpeningAngleDeg for the vent's opener).
    function VghLantern__Env3d__RoofVents__SashJoints(entry) {
        const rig  =  entry ? entry.Rig : null;
        if (!rig || typeof rig.PrimaryJointIds !== 'function' || typeof rig.Joints !== 'function') return [];

        const joints  =  rig.Joints();
        const ids     =  rig.PrimaryJointIds();
        const out     =  [];
        for (let i = 0; i < ids.length; i++) {
            const joint  =  joints.get(ids[i]);
            if (joint) out.push(joint);
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Angle a Joint Is At, or Heading For While It Moves
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__JointHeading(joint) {
        return joint.animating ? joint.targetValue : joint.currentValue;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Sash's Angle as the Opening Control Shows It (v0.10.24)
    // ------------------------------------------------------------
    // Where it is heading, to the control's own places (Opening -> AngleDecimals).
    function VghLantern__Env3d__RoofVents__ShownAngle(joint) {
        const scale  =  Math.pow(10, VghLantern__Env3d__RoofVentsHost__Require('Opening', 'AngleDecimals', 'number'));
        return Math.round(VghLantern__Env3d__RoofVents__JointHeading(joint) * scale) / scale;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether a Vent Reads as Open (v0.10.24)
    // ------------------------------------------------------------
    // ONE test for the hover card, the opening control, Open / Shut and Open All
    // Vents: the sash's shown angle is past its stop. (The rig's IsOpen allows
    // half a degree, so a sash at 0.5 read shut on the card and 0.5 on the
    // control.) A vent with no sash joint falls back to the rig's own test.
    function VghLantern__Env3d__RoofVents__VentIsOpen(entry) {
        if (!entry || !entry.Rig) return false;
        const joints  =  VghLantern__Env3d__RoofVents__SashJoints(entry);
        if (joints.length === 0) return entry.Rig.IsOpen();
        return VghLantern__Env3d__RoofVents__ShownAngle(joints[0]) > (Number(joints[0].minValue) || 0);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Vent's Sash Pose (Angle by Joint Id), or Null
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__ReadPose(entry) {
        const joints  =  VghLantern__Env3d__RoofVents__SashJoints(entry);
        if (joints.length === 0) return null;

        const pose  =  {};
        for (let i = 0; i < joints.length; i++) pose[joints[i].id]  =  VghLantern__Env3d__RoofVents__JointHeading(joints[i]);
        return pose;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put a Sash Pose on a Vent at Once
    // ------------------------------------------------------------
    // The rig clamps each angle to its joint's limits and re-solves the
    // opener's linkage, so the mechanism stands where the sash does. A joint
    // the pose does not name (a vent rebuilt with another opener) stays shut.
    function VghLantern__Env3d__RoofVents__ApplyPose(entry, pose) {
        if (!pose || !entry || !entry.Rig || typeof entry.Rig.SetJointValue !== 'function') return;

        const joints  =  VghLantern__Env3d__RoofVents__SashJoints(entry);
        entry.Rig.StopAnimations();
        for (let i = 0; i < joints.length; i++) {
            const angle  =  pose[joints[i].id];
            if (typeof angle === 'number' && isFinite(angle)) entry.Rig.SetJointValue(joints[i].id, angle);
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Placed Vents in the Solve's Order
    // ------------------------------------------------------------
    function VghLantern__Env3d__RoofVents__OrderedEntries(state) {
        const out   =  [];
        const seen  =  new Set();
        const solveVents  =  (state.Solve && Array.isArray(state.Solve.Vents)) ? state.Solve.Vents : [];
        for (let i = 0; i < solveVents.length; i++) {
            const entry  =  state.Vents.get(solveVents[i].Id);
            if (entry && !seen.has(entry.Id)) {
                out.push(entry);
                seen.add(entry.Id);
            }
        }
        state.Vents.forEach(function (entry) { if (!seen.has(entry.Id)) out.push(entry); });
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Vents the Opening Control Acts On
    // ------------------------------------------------------------
    // The chosen vent, or every rigged vent when none is chosen.
    function VghLantern__Env3d__RoofVents__TargetEntries(state) {
        if (!state) return [];
        if (state.ChosenVentId) {
            const chosen  =  state.Vents.get(state.ChosenVentId);
            return (chosen && chosen.Rig) ? [chosen] : [];
        }
        return VghLantern__Env3d__RoofVents__OrderedEntries(state).filter(function (entry) { return !!entry.Rig; });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Vent's Name in the Opening Control
    // ------------------------------------------------------------
    // "Front Vent", or "Front Vent 2" where a side has more than one.
    function VghLantern__Env3d__RoofVents__VentLabel(entry, countOnSide) {
        const record  =  entry.Record || {};
        const sides   =  VghLantern__Env3d__RoofVentsHost__Require('Describe', 'SideLabels', 'object');
        const side    =  sides[record.Side] || String(record.Side || '');
        const field   =  (countOnSide[record.Side] || 0) > 1 ? 'VentLabelNumbered' : 'VentLabel';
        return VghLantern__Env3d__RoofVents__Format(
            VghLantern__Env3d__RoofVentsHost__Require('Opening', field, 'string'),
            { side : side, n : record.IndexOnSide });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Runtime's Presets for One Sash Maximum
    // ------------------------------------------------------------
    // D33: the words and angles are the runtime's, never retyped here. Its
    // { Key, Label, Deg, Help, TipTitle } is read into { Key, Label, AngleDeg,
    // Help, TipTitle }; with no runtime presets the control shows none rather
    // than inventing them.
    function VghLantern__Env3d__RoofVents__PresetsFor(state, maxDeg) {
        const runtime  =  state ? state.Runtime : null;
        if (!runtime || typeof runtime.OpeningPresets !== 'function') return [];

        let raw  =  null;
        try {
            raw  =  runtime.OpeningPresets(maxDeg);
        } catch (error) {
            console.error(LOG_PREFIX + 'Opening presets not read: ' + ((error && error.message) || error));
            return [];
        }
        if (!Array.isArray(raw)) return [];

        const out  =  [];
        for (let i = 0; i < raw.length; i++) {
            const preset  =  raw[i] || {};
            const angle   =  Number(preset.Deg);
            if (!preset.Key || !preset.Label || !isFinite(angle)) continue;
            out.push({ Key : String(preset.Key), Label : String(preset.Label), AngleDeg : angle,
                       Help : String(preset.Help || ''), TipTitle : String(preset.TipTitle || preset.Label) });
        }
        return out;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Opening Control's Picture of a Surface
    // ------------------------------------------------------------
    // {
    //   Vents        [{ VentId, Label, AngleDeg, MaxDeg, IsOpen }] in solve order,
    //   ChosenVentId the vent the control acts on ('' for every vent),
    //   AngleDeg     the target's angle (the chosen vent's; for every vent, the
    //                largest, so a part-open set never reads as shut),
    //   MaxDeg       the target's maximum (for every vent, the smallest),
    //   AnyOpen      whether any vent of the target is open or opening,
    //   Presets      the runtime's presets for MaxDeg, each with On: true when
    //                every target vent is at it (the runtime's own test, read
    //                against each vent's own maximum)
    //   StepDeg, Decimals  the slider's step and the places it shows (config)
    // }
    // An angle is where the sash is heading while it moves.
    export function VghLantern__Env3d__RoofVents__OpeningState(surface) {
        const state   =  VghLantern__Env3d__RoofVents__State(surface);
        const result  =  { Vents : [], ChosenVentId : '', AngleDeg : 0, MaxDeg : 0, AnyOpen : false, Presets : [],
                           StepDeg  : VghLantern__Env3d__RoofVentsHost__Require('Opening', 'AngleStepDeg', 'number'),
                           Decimals : VghLantern__Env3d__RoofVentsHost__Require('Opening', 'AngleDecimals', 'number') };
        if (!state) return result;

        const entries      =  VghLantern__Env3d__RoofVents__OrderedEntries(state);
        const countOnSide  =  {};
        entries.forEach(function (entry) {
            const side  =  (entry.Record || {}).Side;
            countOnSide[side]  =  (countOnSide[side] || 0) + 1;
        });

        for (let i = 0; i < entries.length; i++) {
            const joints  =  VghLantern__Env3d__RoofVents__SashJoints(entries[i]);
            if (joints.length === 0) continue;
            result.Vents.push({
                VentId   : entries[i].Id,
                Label    : VghLantern__Env3d__RoofVents__VentLabel(entries[i], countOnSide),
                AngleDeg : VghLantern__Env3d__RoofVents__JointHeading(joints[0]),
                MaxDeg   : joints[0].maxValue,
                IsOpen   : VghLantern__Env3d__RoofVents__VentIsOpen(entries[i])
            });
        }

        result.ChosenVentId  =  (state.ChosenVentId && state.Vents.has(state.ChosenVentId)) ? state.ChosenVentId : '';

        const targets  =  result.Vents.filter(function (vent) { return !result.ChosenVentId || vent.VentId === result.ChosenVentId; });
        if (targets.length === 0) return result;

        result.AngleDeg  =  Math.max.apply(null, targets.map(function (vent) { return vent.AngleDeg; }));
        result.MaxDeg    =  Math.min.apply(null, targets.map(function (vent) { return vent.MaxDeg; }));
        result.AnyOpen   =  targets.some(function (vent) { return vent.IsOpen; });
        result.Presets   =  VghLantern__Env3d__RoofVents__PresetsFor(state, result.MaxDeg);

        const isOn  =  (state.Runtime && typeof state.Runtime.PresetIsOn === 'function') ? state.Runtime.PresetIsOn : null;
        result.Presets.forEach(function (preset) {
            preset.On  =  !!isOn && targets.every(function (vent) {
                const own  =  VghLantern__Env3d__RoofVents__PresetsFor(state, vent.MaxDeg).filter(function (p) { return p.Key === preset.Key; })[0];
                return !!own && isOn(vent.AngleDeg, own.AngleDeg);
            });
        });
        return result;
    }
    // ------------------------------------------------------------


    // FUNCTION | Choose the Vent the Opening Control Acts On
    // ------------------------------------------------------------
    // ventId '' (or one no longer placed) means every vent.
    export function VghLantern__Env3d__RoofVents__ChooseVent(surface, ventId) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return;

        const next  =  (ventId && state.Vents.has(ventId)) ? String(ventId) : '';
        if (next === state.ChosenVentId) return;
        state.ChosenVentId  =  next;
        VghLantern__Env3d__RoofVents__Publish(surface, state);
    }
    // ------------------------------------------------------------


    // FUNCTION | Set the Opening Angle of the Chosen Vent, or of Every Vent
    // ------------------------------------------------------------
    // live true (a slider drag): the angle at once, every step; the rig
    // re-solves the linkage each time, so the mechanism follows the hand. Call
    // SettleOpening when the drag ends. live false (a typed angle): the rig's
    // own choreography to the angle, at the runtime's preset pace.
    export function VghLantern__Env3d__RoofVents__SetOpeningAngle(surface, angleDeg, live) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        const angle  =  Number(angleDeg);
        if (!state || !isFinite(angle)) return;

        const entries  =  VghLantern__Env3d__RoofVents__TargetEntries(state);
        if (live) {
            for (let i = 0; i < entries.length; i++) {
                const joints  =  VghLantern__Env3d__RoofVents__SashJoints(entries[i]);
                entries[i].Rig.StopAnimations();
                for (let k = 0; k < joints.length; k++) entries[i].Rig.SetJointValue(joints[k].id, angle);
            }
            VghLantern__Env3d__SceneManager__Invalidate(surface);
            return;
        }

        VghLantern__Env3d__RoofVents__AnimateEntriesTo(state, entries, function () { return angle; });
        VghLantern__Env3d__RoofVents__Kick(surface);
        VghLantern__Env3d__RoofVents__Publish(surface, state);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Animate Each Vent's Sash to the Angle a Function Gives It
    // ------------------------------------------------------------
    // angleOf(entry, joint) returns that sash's angle. The pace is the
    // runtime's preset move (ROOF_VENT_PRESET_ANIM_MS), so every animated move
    // reads as the Detail Library viewer's does. A runtime without it, or a rig
    // without the choreography, moves the sash at once instead.
    function VghLantern__Env3d__RoofVents__AnimateEntriesTo(state, entries, angleOf) {
        const durationMs  =  (state.Runtime && isFinite(state.Runtime.PresetAnimMs)) ? state.Runtime.PresetAnimMs : NaN;
        for (let i = 0; i < entries.length; i++) {
            const rig      =  entries[i].Rig;
            const joints   =  VghLantern__Env3d__RoofVents__SashJoints(entries[i]);
            const animate  =  isFinite(durationMs) && typeof rig.ChoreographCasementTo === 'function';
            if (!animate) rig.StopAnimations();
            for (let k = 0; k < joints.length; k++) {
                const angle  =  angleOf(entries[i], joints[k]);
                if (typeof angle !== 'number' || !isFinite(angle)) continue;
                if (animate) rig.ChoreographCasementTo(joints[k].id, angle, durationMs);
                else         rig.SetJointValue(joints[k].id, angle);
            }
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Move the Chosen Vent, or Every Vent, to One of the Presets
    // ------------------------------------------------------------
    // By the preset's key, read again for each vent's own maximum, so Full
    // Open is each vent's own full travel.
    export function VghLantern__Env3d__RoofVents__ApplyOpeningPreset(surface, presetKey) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state || !presetKey) return;

        const entries  =  VghLantern__Env3d__RoofVents__TargetEntries(state);
        VghLantern__Env3d__RoofVents__AnimateEntriesTo(state, entries, function (entry, joint) {
            const presets  =  VghLantern__Env3d__RoofVents__PresetsFor(state, joint.maxValue);
            for (let i = 0; i < presets.length; i++) if (presets[i].Key === presetKey) return presets[i].AngleDeg;
            return null;
        });
        VghLantern__Env3d__RoofVents__Kick(surface);
        VghLantern__Env3d__RoofVents__Publish(surface, state);
    }
    // ------------------------------------------------------------


    // FUNCTION | Open or Shut the Chosen Vent, or Every Vent
    // ------------------------------------------------------------
    // Shuts them all while any of them is open or opening, otherwise opens
    // them all (the rig's own Open: the full travel of a roof vent).
    export function VghLantern__Env3d__RoofVents__ToggleOpening(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return;

        const entries  =  VghLantern__Env3d__RoofVents__TargetEntries(state);
        const anyOpen  =  entries.some(function (entry) { return VghLantern__Env3d__RoofVents__VentIsOpen(entry); });
        for (let i = 0; i < entries.length; i++) {
            if (anyOpen) entries[i].Rig.Shut();
            else         entries[i].Rig.Open();
        }
        VghLantern__Env3d__RoofVents__Kick(surface);
        VghLantern__Env3d__RoofVents__Publish(surface, state);
    }
    // ------------------------------------------------------------


    // FUNCTION | Finish a Slider Drag
    // ------------------------------------------------------------
    // What the ticker does when a movement settles: tell the page, then refresh
    // the cross section cap and the measure snaps once.
    export function VghLantern__Env3d__RoofVents__SettleOpening(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state) return;

        VghLantern__Env3d__SceneManager__Invalidate(surface);
        VghLantern__Env3d__RoofVents__Publish(surface, state);
        if (typeof state.OnSettled === 'function' &&
            VghLantern__Env3d__RoofVentsHost__Require('Interaction', 'RefreshCrossSectionWhenSettled', 'boolean')) {
            state.OnSettled(surface);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Captures (R14: Documents Always Show the Vents Shut)
// -----------------------------------------------------------------------------

    // FUNCTION | Shut Every Vent at Once for a Capture
    // ------------------------------------------------------------
    // Remembers each vent's sash angle (where it was heading, if it moved),
    // stops its motion and poses it shut without animating, so the captured
    // frame is shut. RestoreAfterCapture puts each back at its own angle (D33).
    export function VghLantern__Env3d__RoofVents__ShutForCapture(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state || state.CapturePoses) return;
        if (!VghLantern__Env3d__RoofVentsHost__Require('Interaction', 'ShutVentsForCapture', 'boolean')) return;

        state.CapturePoses  =  new Map();
        state.Vents.forEach(function (entry) {
            if (!entry.Rig) return;
            const pose  =  VghLantern__Env3d__RoofVents__ReadPose(entry);
            if (pose) state.CapturePoses.set(entry.Id, pose);
            entry.Rig.StopAnimations();
            entry.Rig.SetOpenFraction(0);
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Put the Vents Back After a Capture
    // ------------------------------------------------------------
    // Each vent comes back at the angle it had; one caught part way through a
    // movement comes back at the angle it was heading for.
    export function VghLantern__Env3d__RoofVents__RestoreAfterCapture(surface) {
        const state  =  VghLantern__Env3d__RoofVents__State(surface);
        if (!state || !state.CapturePoses) return;

        const poses  =  state.CapturePoses;
        state.CapturePoses  =  null;
        poses.forEach(function (pose, ventId) {
            const entry  =  state.Vents.get(ventId);
            if (entry) VghLantern__Env3d__RoofVents__ApplyPose(entry, pose);
        });
        VghLantern__Env3d__SceneManager__Invalidate(surface);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
