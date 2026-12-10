/* =============================================================================
   VGHLANTERN - PROJECTED EDGES | MODEL STAGE
   =============================================================================

   FILE       : VghLantern__ProjectedEdges__ModelStage__.mjs
   NAMESPACE  : VghLantern
   MODULE     : ProjectedEdges - ModelStage
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Build the real Env3d solid model into a detached group, off screen
   CREATED    : 06-Aug-2026

   DESCRIPTION:
   - Calls the SAME Env3d mesh builders the live 3D viewport calls, into a plain
     THREE.Group that is never added to a scene and never rendered.
   - That is the whole point of the experiment. The projected linework is not a
     second interpretation of the lantern, it is the actual 3D model measured, so
     it cannot drift from what the 3D viewport shows.
   - No renderer, no camera, no WebGL context. Every builder takes a target group
     and solved geometry and nothing else, which is what makes this possible.

   ---------------------------------------------------------------------------

   WHY NOTHING HERE IS EVER DISPOSED

   Three reasons, and they compound:

     1. The stage is never rendered, so no GPU buffer is ever allocated for it.
        The geometries are plain typed arrays and ordinary garbage collection
        reclaims them the moment the group is dropped.

     2. ComponentLoader__Glb__ hands back scene.clone(true) of a session cached
        GLB. A THREE clone SHARES geometry and material references with its
        source, so calling dispose here would empty the finials out of the live
        3D viewport and out of every sheet snapshot after it.

     3. MaterialLibrary materials are shared and flagged as such precisely because
        they must outlive any one build.

   Dropping the reference is the correct and complete teardown. Do not add a
   dispose pass here.

   ---------------------------------------------------------------------------

   THE ROOF VENTS (v0.10.19, R14)

   The vent is the Detail Library's, never drawn here. MeshBuilder__RoofVents
   builds it through the shared runtime as the 3D View does, but with Purpose
   'Drawing': a fresh build, shut, never rigged or picked, so a vent opened in
   the 3D View cannot reach a drawing, and without the seals and foam strips
   that builder's config lists (DrawingExcludeValeIds: one home, never copied
   here). Its sash glass is stamped Glazing, so it draws its edges and hides
   nothing, as the lantern's own glass does (GlazingOccludes). Nothing it builds
   is shared with the 3D View's vents, which that view disposes on a rebuild.

   A vent the design asks for that could not be built (the rules, the runtime
   or the bundle not reached, no access, a failed build) leaves the stage
   INCOMPLETE. Drawn, it would look finished; stored on the lantern under its
   key, it would outlive the fault. So the pipeline refuses such a stage
   (IncompleteReason). No vent asked for, a pyramid, a solve with placement
   errors or the vents' master switch off is a complete stage: the 3D View
   shows no vent there either.

   ---------------------------------------------------------------------------

   PUBLIC API:
       Build(skeleton, barSet, lantern)  -> Promise<THREE.Group>
       PrimeBoundsTrees(stage, yieldMs)  -> Promise<count of BVHs built>
       CountTriangles(group)             -> total triangle count, for cost logging
       IncompleteReason(stage)           -> '' or why the stage must not be drawn

   ---------------------------------------------------------------------------

   ON SIMPLIFYING THE INPUT, AND WHY THERE IS NO CODE FOR IT HERE

   Welding vertices to drawing resolution was tried and removed. The reasoning was
   sound - at 1:50 a 0.25mm pen cannot resolve a 12.5mm feature, so finer detail
   cannot appear on paper - but measured on a real lantern it made the projection
   SLOWER, not faster: 11.5 seconds against 7.5, while also thinning the linework.
   Welding rewrites the triangle set, and the clipping pass appears to react worse
   to the resulting long thin triangles than it does to the many small regular ones
   it replaced.

   Do not reintroduce it without a measurement in front of you.

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   08-Dec-2026 - Version 0.10.19 - The roof vents are staged (R14), last, where the
                 pipeline builds them, behind Model.IncludeRoofVents: the Detail
                 Library's own vent as a Drawing build (shut, unrigged, without its
                 seals and foam strips). A vent the design asks for that could not
                 be built marks the stage incomplete, and IncompleteReason says why.
                 The runtime's authored edge flags, where it gives them, become the
                 extractor's VghLantern__AuthoredEdges. Fat lines are never staged.
   04-Dec-2026 - Version 0.10.7 - No change to the code. A note at PrimeBoundsTrees
                 says why it still runs while the cut lines are found in the workers:
                 skipping it was tried and removed, because it changed the drawings.

   ============================================================================= */

import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import { VghLantern__Env3d__MeshBuilder__Skeleton__Build }           from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__Skeleton__.mjs';
import { VghLantern__Env3d__MeshBuilder__BuildersUpstandBox__Build } from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__BuildersUpstandBox__.mjs';
import { VghLantern__Env3d__MeshBuilder__BaseFrameAssembly__Build }  from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__BaseFrameAssembly__.mjs';
import { VghLantern__Env3d__MeshBuilder__InteriorJoineryAssembly__Build } from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__InteriorJoineryAssembly__.mjs';
import { VghLantern__Env3d__MeshBuilder__Glazing__Build }            from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__Glazing__.mjs';
import { VghLantern__Env3d__MeshBuilder__GlazeBarComposite__Build }  from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__GlazeBarComposite__.mjs';
import { VghLantern__Env3d__MeshBuilder__RidgeAssembly__Build }      from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__RidgeAssembly__.mjs';
import { VghLantern__Env3d__MeshBuilder__HipAssembly__Build }        from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__HipAssembly__.mjs';
import { VghLantern__Env3d__MeshBuilder__HipApexCowl__Build }        from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__HipApexCowl__.mjs';
import { VghLantern__Env3d__MeshBuilder__RidgeBlock__Build }         from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__RidgeBlock__.mjs';
import { VghLantern__Env3d__MeshBuilder__RidgeEndCap__Build }        from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__RidgeEndCap__.mjs';
import { VghLantern__Env3d__MeshBuilder__GlazeBarEndCap__Build }     from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__GlazeBarEndCap__.mjs';
import { VghLantern__Env3d__ComponentLoader__Glb__Build }            from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__ComponentLoader__Glb__.mjs';
import {
    VghLantern__Env3d__MeshBuilder__RoofVents__Build,
    VghLantern__Env3d__RoofVents__PurposeDrawing
} from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__MeshBuilder__RoofVents__.mjs';
import {
    VghLantern__Env3d__MeshJson__EDGE_ALWAYS,
    VghLantern__Env3d__MeshJson__EDGE_SILHOUETTE,
    VghLantern__Env3d__MeshJson__EDGE_NEVER,
    VghLantern__Env3d__MeshJson__USERDATA_EDGES
} from '../06__Env3d__ThreeRenderPipeline/VghLantern__Env3d__ComponentLoader__MeshJson__.mjs';

import { VghLantern__ProjectedEdges__ConfigAccess__Section } from './VghLantern__ProjectedEdges__ConfigAccess__.mjs';
import { VghLantern__ProjectedEdges__Scheduler__CreateSlicer } from './VghLantern__ProjectedEdges__Scheduler__.mjs';

// =============================================================================
// REGION | Projected Edges Model Stage Module
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Roof Vents on the Stage
    // ------------------------------------------------------------
    // The flag bits are the Detail Library runtime's (SsotRuntime SceneBuild,
    // AuthoredEdges.Flags: 1 soft, 2 smooth, 4 hidden, 8 displayed).
    const USERDATA_STAGE_VENTS     =  'VghLantern__RoofVents';               // <-- stage.userData: { IsComplete, Reason, Summary }
    const USERDATA_DL_IDENTITY     =  'Na__DlSsot';                          // <-- The runtime's identity block on every mesh it builds
    const AUTHORED_FLAG_SOFT       =  1;
    const AUTHORED_FLAG_HIDDEN     =  4;
    const AUTHORED_FLAG_DISPLAYED  =  8;
    const WARN_RULES_UNAVAILABLE   =  'VentRulesUnavailable';                // <-- Placement contract 6.7: the solve's own warning code
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Stage Construction
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Solid Model Into a Detached Group
    // ------------------------------------------------------------
    // Build order mirrors Env3d__RenderPipeline__Render exactly, so a reader
    // comparing the two files sees the same sequence. The groups are flattened
    // into one here because the projector wants every mesh in one world, not four
    // clearable buckets.
    export async function VghLantern__ProjectedEdges__ModelStage__Build(skeleton, barSet, lantern) {
        const model  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Model');
        const stage  =  new THREE.Group();
        stage.name   =  'VghLantern__ProjectedEdges__Stage';

        // The glazing panels are cut between the bars and hips (v0.9.0), so the
        // builder takes the bar set, and it is awaited like every builder below it.
        if (model.IncludeGlazing === true) {
            await VghLantern__Env3d__MeshBuilder__Glazing__Build(stage, skeleton, barSet, lantern);
        }

        if (model.IncludeFrame === true) {
            VghLantern__Env3d__MeshBuilder__BuildersUpstandBox__Build(stage, skeleton, lantern);
            await VghLantern__Env3d__MeshBuilder__BaseFrameAssembly__Build(stage, skeleton, lantern);
            await VghLantern__Env3d__MeshBuilder__InteriorJoineryAssembly__Build(stage, skeleton, lantern);
            await VghLantern__Env3d__MeshBuilder__Skeleton__Build(stage, skeleton, barSet, lantern);
        }

        if (model.IncludeGlazeBars === true) {
            await VghLantern__Env3d__MeshBuilder__GlazeBarComposite__Build(stage, barSet, lantern);
        }

        // THE RIDGE AND THE HIPS | Under IncludeFrame because that is the scene
        // group they land in on the live viewport, but AFTER the glaze bars because
        // that is the order the pipeline builds them in and this file's whole
        // contract is that a reader comparing the two sees the same sequence. Two
        // IncludeFrame blocks rather than one, to keep both of those true.
        //
        // Order has no bearing on the projection itself - the projector collects
        // every visible mesh and builds a BVH per geometry, so nothing here is
        // painter-ordered. It is purely about the two files staying readable
        // against each other, which is what stopped these three being noticed as
        // missing.
        if (model.IncludeFrame === true) {
            await VghLantern__Env3d__MeshBuilder__RidgeAssembly__Build(stage, skeleton, lantern, barSet);   // <-- The bar set: the ridge lead over a vent follows the same vent solve the bars were cut for (D38)
            await VghLantern__Env3d__MeshBuilder__HipAssembly__Build(stage, skeleton, lantern);
            await VghLantern__Env3d__MeshBuilder__HipApexCowl__Build(stage, skeleton, barSet, lantern);
        }

        if (model.IncludeComponents === true) {
            await VghLantern__Env3d__MeshBuilder__RidgeBlock__Build(stage, skeleton, lantern);
            await VghLantern__Env3d__MeshBuilder__RidgeEndCap__Build(stage, skeleton, lantern);
            await VghLantern__Env3d__MeshBuilder__GlazeBarEndCap__Build(stage, barSet, lantern);
            await VghLantern__Env3d__ComponentLoader__Glb__Build(stage, skeleton, lantern);
        }

        // THE ROOF VENTS | Last, as the pipeline builds them. The builder is the
        // 3D View's, called as a Drawing build (see THE ROOF VENTS above); it
        // never throws, and its summary goes on the stage so the pipeline can
        // refuse a stage that lost a vent.
        if (model.IncludeRoofVents === true) {
            const ventSummary  =  await VghLantern__Env3d__MeshBuilder__RoofVents__Build(
                stage, skeleton, barSet, lantern, { Purpose : VghLantern__Env3d__RoofVents__PurposeDrawing }
            );
            VghLantern__ProjectedEdges__ModelStage__NoteRoofVents(stage, ventSummary);
            VghLantern__ProjectedEdges__ModelStage__AttachAuthoredEdges(stage);
        }

        VghLantern__ProjectedEdges__ModelStage__HideUnprojectable(stage);
        return stage;
    }
    // ------------------------------------------------------------


    // FUNCTION | Why a Staged Model Must Not Be Drawn, or ''
    // ------------------------------------------------------------
    // '' for every stage built without the vents, and for one whose vents are
    // all in (or rightly absent). Otherwise the reason, for the pipeline's error.
    export function VghLantern__ProjectedEdges__ModelStage__IncompleteReason(stage) {
        const vents  =  (stage && stage.userData) ? stage.userData[USERDATA_STAGE_VENTS] : null;
        if (!vents || vents.IsComplete === true) return '';
        return vents.Reason || 'the roof vents could not be staged';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Judge Whether Every Vent the Design Asks For Is Staged
    // ------------------------------------------------------------
    // Complete when the solve gave no vents for a reason the 3D View shares (none
    // asked for, a pyramid, placement errors, the master switch off), or every
    // vent it gave was built. Incomplete when the rules were not reached
    // (VentRulesUnavailable), when the runtime or the bundle was not
    // (RuntimeUnavailable, NoAccess), or when any vent failed to build.
    function VghLantern__ProjectedEdges__ModelStage__NoteRoofVents(stage, summary) {
        const reasons  =  [];
        const solve    =  summary ? summary.Solve : null;

        if (!summary) {
            reasons.push('the roof vent builder gave no summary');
        } else {
            if (solve && solve.Requested === true && solve.RulesLoaded !== true) {
                const warnings  =  Array.isArray(solve.Warnings) ? solve.Warnings : [];
                let   rulesText =  'the roof vent rules could not be loaded from the Detail Library';
                for (let i = 0; i < warnings.length; i++) {
                    if (warnings[i] && warnings[i].Code === WARN_RULES_UNAVAILABLE && warnings[i].Message) rulesText  =  warnings[i].Message;
                }
                reasons.push(rulesText);
            }
            if (summary.Enabled === true && summary.BuiltCount < summary.VentCount) {
                reasons.push(summary.BuiltCount + ' of ' + summary.VentCount + ' roof vents were built');
            }
            const errors  =  Array.isArray(summary.Errors) ? summary.Errors : [];
            for (let i = 0; i < errors.length; i++) reasons.push(String(errors[i]));
            if (summary.Notice && errors.length === 0) reasons.push(summary.Notice);
        }

        stage.userData[USERDATA_STAGE_VENTS]  =  {
            IsComplete : reasons.length === 0,
            Reason     : reasons.join('; '),
            Summary    : summary || null
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Hand the Runtime's Authored Edges to the Edge Extractor
    // ------------------------------------------------------------
    // The Detail Library runtime can keep each part's SketchUp edge flags on its
    // mesh (userData.Na__DlSsot.AuthoredEdges: Positions in the mesh's own
    // position space, six to an edge, and one Flags byte an edge). The extractor
    // reads the author's decisions from geometry.userData.VghLantern__AuthoredEdges,
    // which the MeshJson loader writes for the lantern's own components, so they
    // are translated here by that loader's rule (EdgeDrawMode). A mesh without
    // them falls back to the angle threshold, as every swept section does. Only
    // meshes the runtime built carry the identity block, so nothing of the
    // lantern's own is touched; a clone shares its geometry, so once is enough.
    function VghLantern__ProjectedEdges__ModelStage__AttachAuthoredEdges(stage) {
        stage.traverse(function(object3d) {
            if (object3d.isMesh !== true || !object3d.geometry) return;

            const identity  =  object3d.userData ? object3d.userData[USERDATA_DL_IDENTITY] : null;
            const authored  =  identity ? identity.AuthoredEdges : null;
            if (!authored || !authored.Positions || !authored.Flags) return;

            const geometry  =  object3d.geometry;
            if (geometry.userData[VghLantern__Env3d__MeshJson__USERDATA_EDGES]) return;

            const count   =  Math.min(authored.Flags.length, Math.floor(authored.Positions.length / 6));
            const coords  =  new Float64Array(count * 6);
            const modes   =  new Uint8Array(count);

            for (let e = 0; e < count; e++) {
                for (let k = 0; k < 6; k++) coords[(e * 6) + k]  =  Math.fround(authored.Positions[(e * 6) + k]);
                modes[e]  =  VghLantern__ProjectedEdges__ModelStage__AuthoredMode(authored.Flags[e]);
            }

            geometry.userData[VghLantern__Env3d__MeshJson__USERDATA_EDGES]  =  { Coords : coords, Modes : modes };
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Runtime Edge Flag Byte as a Draw Mode
    // ------------------------------------------------------------
    // The MeshJson loader's rule, word for word: hidden never draws; not
    // displayed, or soft, draws only where the outline breaks; anything else
    // always draws. Smooth alone does not demote an edge.
    function VghLantern__ProjectedEdges__ModelStage__AuthoredMode(flags) {
        if ((flags & AUTHORED_FLAG_HIDDEN) !== 0)    return VghLantern__Env3d__MeshJson__EDGE_NEVER;
        if ((flags & AUTHORED_FLAG_DISPLAYED) === 0) return VghLantern__Env3d__MeshJson__EDGE_SILHOUETTE;
        if ((flags & AUTHORED_FLAG_SOFT) !== 0)      return VghLantern__Env3d__MeshJson__EDGE_SILHOUETTE;
        return VghLantern__Env3d__MeshJson__EDGE_ALWAYS;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Hide Anything the Projector Cannot Take
    // ------------------------------------------------------------
    // three-edge-projection collects its work with getAllMeshes, which gathers every
    // object carrying a geometry and is VISIBLE, then builds a MeshBVH from each.
    // Two kinds of object on this stage would fail that:
    //
    //   LINE GEOMETRY   The skeleton builder returns THREE.LineSegments whenever a
    //                   member's authored profile cannot be swept - a fallback that
    //                   fires per role, so a stage can be mostly solid and still
    //                   carry a few line objects. A BVH over line geometry is not a
    //                   thing, and the failure is a long way from the cause.
    //
    //   EMPTY GEOMETRY  A builder that produced nothing still adds its container.
    //                   Nothing to project, and a zero triangle BVH is a needless
    //                   edge case to leave lying about.
    //
    //   FAT LINES       LineSegments2 is a Mesh to three.js: one quad a segment,
    //                   placed by its shader. The Detail Library draws its edge
    //                   lines this way, so a vent built with them shown would put
    //                   every quad into the drawing (v0.10.19).
    //
    // Hidden rather than removed, because visibility is precisely the flag the
    // collector reads, and hiding leaves the scene graph intact for anyone reading
    // it in a debugger. Everything touched here was created by this build - the GLB
    // components are per-build clones - so nothing shared is being altered.
    function VghLantern__ProjectedEdges__ModelStage__HideUnprojectable(stage) {
        stage.traverse(function(object3d) {
            const geometry  =  object3d.geometry;
            if (!geometry) return;

            if (object3d.isMesh !== true || object3d.isLineSegments2 === true) {
                object3d.visible  =  false;
                return;
            }

            const position  =  geometry.attributes ? geometry.attributes.position : null;
            if (!position || position.count < 3) object3d.visible  =  false;
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// -----------------------------------------------------------------------------
// REGION | Bounds Tree Priming
// -----------------------------------------------------------------------------

    // FUNCTION | Build Each Geometry's BVH Once and Leave It on the Geometry
    // ------------------------------------------------------------
    // three-edge-projection builds bounds trees in TWO places and keeps neither:
    // the intersection edge pass builds one per geometry at maxLeafSize 1, and the
    // clipping pass builds another per geometry at the default. Both check
    // geometry.boundsTree first. Building it here once satisfies both, halving the
    // BVH work in a single run - and because a staged model is cached and reused
    // across views, the second and third view pay nothing for it at all.
    //
    // WHY MUTATING SHARED GEOMETRY IS SAFE HERE, having checked rather than assumed:
    //
    //   The component geometries on this stage are shared with the live 3D viewport
    //   through the MeshJson cache, and MeshBVH does mutate what it is given: it
    //   generates an index where there is none, and it REORDERS that index.
    //
    //   Reordering only changes rendered output when a geometry carries draw groups,
    //   because a group addresses a contiguous index range. No Env3d builder calls
    //   addGroup and GLTFLoader emits one mesh per primitive, so in practice nothing
    //   staged here has them. The guard below skips any geometry that does anyway,
    //   which costs one property read and closes the case permanently.
    //
    //   Nothing else in the application reads boundsTree. The accelerated raycast
    //   extension is not installed, so to every other consumer this property is
    //   inert - it is memory, and nothing more.
    //
    //   The indirect option would avoid reordering entirely, but three-mesh-bvh
    //   0.9.9 ships no indirect variant of bvhcast, which is the exact call both
    //   projection passes rely on. Not available, rather than not preferred.
    export async function VghLantern__ProjectedEdges__ModelStage__PrimeBoundsTrees(stage, yieldEveryMs) {
        const performanceCfg  =  VghLantern__ProjectedEdges__ConfigAccess__Section('Performance');
        if (performanceCfg.CacheBoundsTrees !== true) return 0;
        if (!stage) return 0;

        const maxLeafSize  =  (typeof performanceCfg.BvhMaxLeafSize === 'number')
            ? performanceCfg.BvhMaxLeafSize
            : 1;

        const geometries  =  new Set();
        stage.traverse(function(object3d) {
            if (object3d.isMesh !== true || object3d.visible !== true) return;
            if (object3d.geometry) geometries.add(object3d.geometry);
        });

        const slicer  =  VghLantern__ProjectedEdges__Scheduler__CreateSlicer(yieldEveryMs);
        let   built   =  0;

        // WHY THIS STILL RUNS WHILE THE CUT LINES ARE FOUND IN THE WORKERS
        //
        //   The workers build their own trees, so on the cpu backend nothing on the
        //   main thread reads these any more. Skipping the prime there was tried in
        //   v0.10.7 and removed: the cut lines stayed bit for bit, but every test
        //   lantern's drawings gained or lost a few segments (on 1235__OakVilla's side
        //   elevation, a whole 1.4 m line). Building a tree reorders the geometry's
        //   index in place, and the drawing sample reads that index after this point,
        //   so the clip meets the triangles in the order the trees left them and its
        //   hidden line ties fall by that order. It costs about 0.1 s a lantern, a
        //   tree at a time. Do not skip it without proving the drawings unchanged.

        for (const geometry of geometries) {
            if (geometry.boundsTree) continue;                                // <-- Already primed by an earlier stage sharing this geometry
            if (geometry.groups && geometry.groups.length > 1) continue;      // <-- Multi material: leave the index order alone and let the library build its own

            await slicer.Tick();
            geometry.boundsTree  =  new MeshBVH(geometry, { maxLeafSize : maxLeafSize });
            built++;
        }

        return built;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Cost Reporting
// -----------------------------------------------------------------------------

    // FUNCTION | Count Every Triangle the Projector Will Actually See
    // ------------------------------------------------------------
    // Reported alongside the elapsed time so the cost of the projection can be read
    // against the size of what was fed to it. Edge extraction is roughly linear in
    // triangles and the clipping pass is worse than linear, so this number is the
    // first thing to look at when the overlay feels slow.
    //
    // The same visible and isMesh filter the library's own collector applies, so the
    // figure logged is the work that was really done rather than the work that was
    // staged and then set aside.
    export function VghLantern__ProjectedEdges__ModelStage__CountTriangles(stage) {
        let total  =  0;
        if (!stage) return total;

        stage.traverse(function(object3d) {
            if (object3d.isMesh !== true || object3d.visible !== true) return;

            const geometry  =  object3d.geometry;
            if (!geometry || !geometry.attributes || !geometry.attributes.position) return;

            total  +=  geometry.index
                ? (geometry.index.count / 3)
                : (geometry.attributes.position.count / 3);
        });

        return Math.round(total);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
