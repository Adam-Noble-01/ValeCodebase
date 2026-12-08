// =============================================================================
// VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: RESOLVE (SKETCHUP MM)
// =============================================================================
//
// FILE       : Na__DetailLibrary__SsotRuntime__Resolve__.js
// NAMESPACE  : Na__DlSsot (exports), Na__DlSsotRes (internal)
// MODULE     : SsotSharedRuntime - One Detail Resolved to Placed Parts in SketchUp mm
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The ONE place a detail's node transforms are composed. Applies
//              the detail's configurator and the host's exclusions, then
//              returns every node with its matrix in SketchUp mm (Z up, the
//              detail's own 00__OriginPoint frame) and every part's geometry
//              (inline mesh, swept profile, profile stub or GLB copy). The
//              three.js scene build converts these once; a SketchUp export
//              uses them as they are.
// CREATED    : 08-Dec-2026
//
// -----------------------------------------------------------------------------
//
// RULES:
// - No three.js. Node-safe: the Lantern's headless SketchUp export calls this.
// - Matrices are 16 numbers, COLUMN-MAJOR (SketchUp Transformation#to_a order,
//   and three.js Matrix4.elements order), lengths in mm.
//
// THE ROTATION ORDER (contract v1.2, section 9):
// - The Detail Library's SketchUp exporter WRITES Node__RotationSuDeg [rx, ry, rz]
//   by decomposing each instance's transformation as R = Rz * Ry * Rx
//   (Na__ComponentEditorTools__DecomposeTransformSu: ry = asin(-r20),
//   rx = atan2(r21, r22), rz = atan2(r10, r00)), and its two-way route
//   rebuilds it with T * Rz * Ry * Rx * S (ComposeTransformSu). That is the
//   authoring truth, so this module composes T * Rz * Ry * Rx * S.
// - The three.js SceneBuilder before v0.7.16 used Euler XYZ on the swapped
//   axes, which is Rx * Rz * Ry in SketchUp terms: the same result only for a
//   node that does not turn about X together with Y or Z.
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.16 (the SSOT shared runtime)
// - Created: Na__DlSsot__ResolveDetailSuMm, the SketchUp-mm resolve that the
//   three.js scene build is built on (contract v1.2, section 9).
//
// =============================================================================

import { Na__DlProfileSweep__BuildGeometry3dFromSweep } from '../04__MathUtils/Na__DetailLibrary__ProfileSweep__.js';
import {
    Na__DlParametric__HasConfigurator,
    Na__DlParametric__NormaliseParams,
    Na__DlParametric__ApplyToBundle
} from '../72__Feature__CustomConfigurator/Na__DetailLibrary__ParametricBuilder__.js';
import { Na__DlSsot__ReadVersionStamp } from './Na__DetailLibrary__SsotRuntime__Loader__.js';


// -----------------------------------------------------------------------------
// REGION | Constants
// -----------------------------------------------------------------------------

    const Na__DlSsotRes__DEG_TO_RAD       = Math.PI / 180.0;
    const Na__DlSsotRes__DEFAULT_MATERIAL = 'MAT001__Default';
    const Na__DlSsotRes__FINISH_SLOTS     = ['ExternalFinishMat', 'InternalFinishMat', 'HardwareFinishMat'];
    const Na__DlSsotRes__RUNTIME_KEYS     = ['Exclude', 'IncludeEdgeLines'];    // <-- Host options carried in params: never handed to a configurator

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Column-Major 4x4 Matrix Maths (SketchUp mm)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Identity Matrix
    // ------------------------------------------------------------
    function Na__DlSsot__Mat4Identity() {
        return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Multiply Two Column-Major Matrices (a * b)
    // ------------------------------------------------------------
    function Na__DlSsot__Mat4Multiply(a, b) {
        const out = new Array(16);
        for (let col = 0; col < 4; col++) {
            for (let row = 0; row < 4; row++) {
                out[col * 4 + row] =
                    a[row]      * b[col * 4]     +
                    a[4 + row]  * b[col * 4 + 1] +
                    a[8 + row]  * b[col * 4 + 2] +
                    a[12 + row] * b[col * 4 + 3];
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Transform a Point [x, y, z] by a Column-Major Matrix
    // ------------------------------------------------------------
    function Na__DlSsot__Mat4TransformPoint(m, p) {
        const x = Number(p[0]) || 0;
        const y = Number(p[1]) || 0;
        const z = Number(p[2]) || 0;
        return [
            m[0] * x + m[4] * y + m[8]  * z + m[12],
            m[1] * x + m[5] * y + m[9]  * z + m[13],
            m[2] * x + m[6] * y + m[10] * z + m[14]
        ];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The 3x3 Rotation Rz * Ry * Rx (Row-Major Rows) for SketchUp Degrees [rx, ry, rz]
    // ------------------------------------------------------------
    function Na__DlSsot__RotationRowsSu(rotDeg) {
        const r  = rotDeg || [0, 0, 0];
        const ax = (Number(r[0]) || 0) * Na__DlSsotRes__DEG_TO_RAD;
        const ay = (Number(r[1]) || 0) * Na__DlSsotRes__DEG_TO_RAD;
        const az = (Number(r[2]) || 0) * Na__DlSsotRes__DEG_TO_RAD;
        const cx = Math.cos(ax), sx = Math.sin(ax);
        const cy = Math.cos(ay), sy = Math.sin(ay);
        const cz = Math.cos(az), sz = Math.sin(az);
        return [
            [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
            [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
            [-sy,     cy * sx,                cy * cx]
        ];
    }
    // ------------------------------------------------------------


    // FUNCTION | Compose One Node's Local Matrix: T(pos) * Rz * Ry * Rx * S(scale)
    // ------------------------------------------------------------
    // The exact inverse of the exporter's DecomposeTransformSu, so a node read
    // back from the JSON lands where SketchUp had it.
    // ------------------------------------------------------------
    function Na__DlSsot__ComposeNodeMatrixSu(posMm, rotDeg, scaleXyz) {
        const p = posMm || [0, 0, 0];
        const s = scaleXyz || [1, 1, 1];
        const R = Na__DlSsot__RotationRowsSu(rotDeg);
        const sx = Number.isFinite(Number(s[0])) && Number(s[0]) !== 0 ? Number(s[0]) : 1;
        const sy = Number.isFinite(Number(s[1])) && Number(s[1]) !== 0 ? Number(s[1]) : 1;
        const sz = Number.isFinite(Number(s[2])) && Number(s[2]) !== 0 ? Number(s[2]) : 1;
        return [
            R[0][0] * sx, R[1][0] * sx, R[2][0] * sx, 0,
            R[0][1] * sy, R[1][1] * sy, R[2][1] * sy, 0,
            R[0][2] * sz, R[1][2] * sz, R[2][2] * sz, 0,
            Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0, 1
        ];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Params, Exclusions and Finish Slots
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Split Host Options (Exclude, IncludeEdgeLines) From Configurator Params
    // ------------------------------------------------------------
    // Returns { builderParams (null when nothing is left), exclude, includeEdgeLines }.
    // ------------------------------------------------------------
    function Na__DlSsotRes__SplitParams(params) {
        if (!params || typeof params !== 'object') {
            return { builderParams : null, exclude : null, includeEdgeLines : true };
        }
        const builderParams = {};
        let kept = 0;
        Object.keys(params).forEach((k) => {
            if (Na__DlSsotRes__RUNTIME_KEYS.indexOf(k) >= 0) return;
            builderParams[k] = params[k];
            kept++;
        });
        return {
            builderParams    : kept > 0 ? builderParams : null,
            exclude          : params.Exclude || null,
            includeEdgeLines : params.IncludeEdgeLines !== false
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Base Vale ID of a Ref ('44_2001__W650' -> '44_2001')
    // ------------------------------------------------------------
    function Na__DlSsot__BaseValeId(refId) {
        if (!refId || typeof refId !== 'string') return null;
        return refId.split('__')[0];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does the Host's Exclude Rule Name This Node?
    // ------------------------------------------------------------
    // exclude : { RefPrefixes: ['45_', '47_'], ValeIds: ['44_1004', '30_2003'], NodeUids: [...] }
    // ------------------------------------------------------------
    function Na__DlSsotRes__IsExcluded(nRec, exclude) {
        if (!exclude || !nRec) return false;
        const uids = Array.isArray(exclude.NodeUids) ? exclude.NodeUids : [];
        if (uids.indexOf(nRec.Node__Uid) >= 0) return true;
        const baseId = Na__DlSsot__BaseValeId(nRec.Node__RefValeId);
        if (!baseId) return false;
        const ids = Array.isArray(exclude.ValeIds) ? exclude.ValeIds : [];
        if (ids.indexOf(baseId) >= 0) return true;
        const prefixes = Array.isArray(exclude.RefPrefixes) ? exclude.RefPrefixes : [];
        for (let i = 0; i < prefixes.length; i++) {
            if (prefixes[i] && baseId.indexOf(prefixes[i]) === 0) return true;
        }
        return false;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Which Finish Slot a Material Key Fills ('' When None)
    // ------------------------------------------------------------
    // A face the builder stamped with Face__FinishSlot wins. Otherwise the slot
    // is the finish parameter whose value IS this key; when two slots share one
    // key the first in ExternalFinishMat, InternalFinishMat, HardwareFinishMat
    // order is given (a host that recolours by slot passes distinct finishes).
    // ------------------------------------------------------------
    function Na__DlSsotRes__SlotForMaterial(matKey, appliedParams) {
        if (!matKey || !appliedParams) return '';
        for (let i = 0; i < Na__DlSsotRes__FINISH_SLOTS.length; i++) {
            const slot = Na__DlSsotRes__FINISH_SLOTS[i];
            if (appliedParams[slot] && appliedParams[slot] === matKey) return slot;
        }
        return '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Geometry Per Node (Inline, Swept Profile, Profile Stub, GLB)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Resolve the Geometry a Node Draws, in Its Own Asset Frame (SketchUp mm)
    // ------------------------------------------------------------
    // Returns { Source, Geometry3d, AssetDoc } where Source is 'Sweep',
    // 'ProfileStub', 'GlbPair', 'GlbLean', 'Inline' or 'None'.
    // ------------------------------------------------------------
    function Na__DlSsotRes__ResolveGeometry(nRec, assetDoc) {
        if (!assetDoc) return { Source : 'None', Geometry3d : null, AssetDoc : null };

        const g3d = assetDoc.DetailAsset__Record__Geometry3d || null;

        if (nRec.Node__Kind === 'ProfileSweepInstance' && nRec.Node__Sweep) {
            const swept = Na__DlProfileSweep__BuildGeometry3dFromSweep(
                assetDoc,
                nRec.Node__Sweep,
                nRec.Node__SlotMaterials || null
            );
            return {
                Source     : 'Sweep',
                Geometry3d : swept,
                AssetDoc   : Object.assign({}, assetDoc, { DetailAsset__Record__Geometry3d : swept })
            };
        }

        const hasInline = Boolean(g3d && Array.isArray(g3d.Geometry__VerticesMm) && g3d.Geometry__VerticesMm.length > 0);
        if (assetDoc.DetailAsset__Record__Profile2d && !hasInline) {
            const stubLen = Number(assetDoc.DetailAsset__Record__Profile2d.Profile__ReferenceStubLengthMm) || 300.0;
            const stub    = Na__DlProfileSweep__BuildGeometry3dFromSweep(assetDoc, {
                Sweep__StartSuMm : [0, 0, 0],
                Sweep__EndSuMm   : [0, 0, stubLen]
            });
            return {
                Source     : 'ProfileStub',
                Geometry3d : stub,
                AssetDoc   : Object.assign({}, assetDoc, { DetailAsset__Record__Geometry3d : stub })
            };
        }

        if (!g3d) return { Source : 'None', Geometry3d : null, AssetDoc : assetDoc };
        if (g3d.Geometry__Mode === 'GlbPair' && g3d.Geometry__GlbMeshUrl) {
            return { Source : 'GlbPair', Geometry3d : g3d, AssetDoc : assetDoc };
        }
        if (g3d.Geometry__Mode === 'GlbLean' && !hasInline) {
            return { Source : 'GlbLean', Geometry3d : g3d, AssetDoc : assetDoc };
        }
        return { Source : hasInline ? 'Inline' : 'None', Geometry3d : g3d, AssetDoc : assetDoc };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Material Keys a Geometry Draws With, in First-Use Order
    // ------------------------------------------------------------
    function Na__DlSsotRes__MaterialKeys(source, g3d) {
        if (!g3d) return [];
        if (source === 'GlbLean' || source === 'GlbPair') {
            return Array.isArray(g3d.Geometry__GlbMaterials) ? g3d.Geometry__GlbMaterials.slice() : [];
        }
        const keys  = [];
        const faces = Array.isArray(g3d.Geometry__Faces) ? g3d.Geometry__Faces : [];
        for (let f = 0; f < faces.length; f++) {
            const fc = faces[f];
            if (!fc || fc.Face__IsHidden === true) continue;
            const k = fc.Face__Material || Na__DlSsotRes__DEFAULT_MATERIAL;
            if (keys.indexOf(k) < 0) keys.push(k);
        }
        return keys;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Part's Authored Edges With Their SketchUp Flags (SketchUp mm, Asset Frame)
    // ------------------------------------------------------------
    // Every edge the asset JSON carries (Geometry__Edges), displayed or not:
    // [{ StartMm, EndMm, IsSoft, IsSmooth, IsHidden, IsDisplayed, ColourHex,
    // Material }]. Empty for a lean GLB part (its inline arrays are not sent).
    // ------------------------------------------------------------
    function Na__DlSsot__AuthoredEdgesSuMm(g3d) {
        const edges = (g3d && Array.isArray(g3d.Geometry__Edges)) ? g3d.Geometry__Edges : [];
        const out   = [];
        for (let e = 0; e < edges.length; e++) {
            const ed = edges[e];
            if (!ed || !Array.isArray(ed.Edge__StartMm) || !Array.isArray(ed.Edge__EndMm)) continue;
            out.push({
                StartMm     : ed.Edge__StartMm,
                EndMm       : ed.Edge__EndMm,
                IsSoft      : ed.Edge__IsSoft === true,
                IsSmooth    : ed.Edge__IsSmooth === true,
                IsHidden    : ed.Edge__IsHidden === true,
                IsDisplayed : ed.Edge__IsDisplayed !== false,
                ColourHex   : ed.Edge__ColourHex || null,
                Material    : ed.Edge__Material || null
            });
        }
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Resolve
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Assembly a Bundle Shows (Assembly, Family's First, or a Synthetic One-Node Stage)
    // ------------------------------------------------------------
    function Na__DlSsotRes__AssemblyDocFor(bundle) {
        const tier = bundle ? bundle.tier : null;
        if (tier === 'assembly') return bundle.record || null;
        if (tier === 'family') {
            const hydrated = (bundle.record && bundle.record._HydratedAssemblies) || {};
            const firstKey = Object.keys(hydrated)[0];
            return firstKey ? hydrated[firstKey] : null;
        }
        if (tier === 'component' || tier === 'product' || tier === 'profile') {
            // Wrap atomic Component, Product, or 2D Profile into a synthetic 1-node stage so all viewer tools work identically
            const ident    = (bundle.record && bundle.record.DetailAsset__Record__Identity) || {};
            const atomKind = tier === 'product' ? 'ProductInstance' : 'ComponentInstance';
            return {
                DetailAssembly__Record__Identity : ident,
                DetailAssembly__Record__Nodes    : [
                    {
                        Node__Uid             : 'ATOM-' + bundle.detailId,
                        Node__ParentUid       : null,
                        Node__Kind            : atomKind,
                        Node__RefValeId       : bundle.detailId,
                        Node__Label           : ident.Identity__Name || bundle.detailId,
                        Node__Quantity        : 1,
                        Node__PositionSuMm    : [0, 0, 0],
                        Node__RotationSuDeg   : [0, 0, 0],
                        Node__Scale           : [1, 1, 1],
                        Node__ExplodeOffsetMm : [0, 0, 0]
                    }
                ],
                DetailAssembly__Record__Kinematics : { Kinematics__Joints : [] },
                DetailAssembly__Record__Callouts   : [],
                DetailAssembly__Record__Scenes     : []
            };
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve One Detail to Placed Parts in SketchUp mm
    // ------------------------------------------------------------
    // rawBundle : the bundle as fetched (never mutated).
    // params    : the configurator's params (null: the record's own, or the
    //             client demo's), plus the host options
    //             Exclude { RefPrefixes, ValeIds, NodeUids } and
    //             IncludeEdgeLines (false: the three.js build skips lines).
    //
    // Returns {
    //   Bundle, RawBundle, AssemblyDoc, Record, Assets, AppliedParams,
    //   VersionStamp, Options { Exclude, IncludeEdgeLines },
    //   Nodes    : every kept node, in record order, each
    //              { Uid, ParentUid, Kind, Label, RefValeId, ValeId, Quantity,
    //                JointId, NodeRec, AssetDoc, PositionSuMm, RotationSuDeg,
    //                Scale, ExplodeOffsetMm, LocalMatrixSuMm (in its parent),
    //                MatrixSuMm (in the detail frame), Leaf (or null) },
    //   Leaves   : every node that draws geometry (an asset), with
    //              { Uid, ParentUid, Kind, Label, RefValeId, ValeId, AssetId,
    //                MatrixSuMm, LocalMatrixSuMm, GeometrySource, Geometry3d,
    //                AssetDoc, MaterialKeys, MaterialKey, FinishSlots
    //                { matKey: slot }, FinishSlot },
    //   Excluded : uids skipped, each excluded node WITH its whole subtree
    // }
    // The pose is the record's rest pose (vents shut): the kinematics rig
    // moves the three.js build, never this resolve.
    // ------------------------------------------------------------
    function Na__DlSsot__ResolveDetailSuMm(rawBundle, params) {
        if (!rawBundle || typeof rawBundle !== 'object') {
            throw new Error('[DlSsot] ResolveDetailSuMm needs a bundle');
        }

        const split         = Na__DlSsotRes__SplitParams(params);
        const effectiveRaw  = split.builderParams || (rawBundle.customDemo ? rawBundle.customDemo.parameters : null);
        const hasConfig     = Na__DlParametric__HasConfigurator(rawBundle.record);
        const bundle        = hasConfig ? Na__DlParametric__ApplyToBundle(rawBundle, effectiveRaw) : rawBundle;
        const appliedParams = hasConfig ? Na__DlParametric__NormaliseParams(rawBundle.record, effectiveRaw) : null;
        const assemblyDoc   = Na__DlSsotRes__AssemblyDocFor(bundle);
        const assets        = (bundle && bundle.assets) || {};

        const result = {
            Bundle        : bundle,
            RawBundle     : rawBundle,
            AssemblyDoc   : assemblyDoc,
            Record        : bundle ? bundle.record : null,
            Assets        : assets,
            AppliedParams : appliedParams,
            VersionStamp  : Na__DlSsot__ReadVersionStamp(rawBundle),
            Options       : { Exclude : split.exclude, IncludeEdgeLines : split.includeEdgeLines },
            Nodes         : [],
            Leaves        : [],
            Excluded      : []
        };
        if (!assemblyDoc) return result;

        const nodeRecs = assemblyDoc.DetailAssembly__Record__Nodes || [];
        const recByUid = new Map();
        nodeRecs.forEach((n) => { if (n && n.Node__Uid) recByUid.set(n.Node__Uid, n); });

        // 1. Exclusions: a named node and every node below it
        const excluded = new Set();
        const isOut = (uid, guard) => {
            if (!uid) return false;
            if (excluded.has(uid)) return true;
            if (guard > 64) return false;                                       // <-- A cyclic parent chain never hangs the build
            const n = recByUid.get(uid);
            if (!n) return false;
            if (Na__DlSsotRes__IsExcluded(n, split.exclude) || isOut(n.Node__ParentUid, guard + 1)) {
                excluded.add(uid);
                return true;
            }
            return false;
        };
        nodeRecs.forEach((n) => { if (n && n.Node__Uid) isOut(n.Node__Uid, 0); });
        result.Excluded = Array.from(excluded);

        // 2. Local matrices, then the detail-frame matrices up the parent chain
        const localByUid = new Map();
        nodeRecs.forEach((n) => {
            if (!n || !n.Node__Uid || excluded.has(n.Node__Uid)) return;
            localByUid.set(n.Node__Uid, Na__DlSsot__ComposeNodeMatrixSu(
                n.Node__PositionSuMm,
                n.Node__RotationSuDeg,
                n.Node__Scale
            ));
        });

        const worldByUid = new Map();
        const worldOf = (uid, guard) => {
            if (worldByUid.has(uid)) return worldByUid.get(uid);
            const n     = recByUid.get(uid);
            const local = localByUid.get(uid);
            const pUid  = n ? n.Node__ParentUid : null;
            const m     = (pUid && localByUid.has(pUid) && guard < 64)
                ? Na__DlSsot__Mat4Multiply(worldOf(pUid, guard + 1), local)
                : local.slice();                                                // <-- No parent (or a parent not in the record): the node sits in the detail frame
            worldByUid.set(uid, m);
            return m;
        };

        // 3. One entry per kept node, record order (the three.js build relies on it)
        for (let i = 0; i < nodeRecs.length; i++) {
            const n = nodeRecs[i];
            if (!n || !n.Node__Uid || excluded.has(n.Node__Uid)) continue;

            const refId    = n.Node__RefValeId || null;
            const assetDoc = refId ? (assets[refId] || null) : null;
            const node = {
                Uid             : n.Node__Uid,
                ParentUid       : (n.Node__ParentUid && localByUid.has(n.Node__ParentUid)) ? n.Node__ParentUid : null,
                Kind            : n.Node__Kind,
                Label           : n.Node__Label || n.Node__Uid,
                RefValeId       : refId,
                ValeId          : Na__DlSsot__BaseValeId(refId),
                Quantity        : n.Node__Quantity || 1,
                JointId         : n.Node__JointId || null,
                NodeRec         : n,
                AssetDoc        : assetDoc,
                PositionSuMm    : n.Node__PositionSuMm || [0, 0, 0],
                RotationSuDeg   : n.Node__RotationSuDeg || [0, 0, 0],
                Scale           : n.Node__Scale || [1, 1, 1],
                ExplodeOffsetMm : n.Node__ExplodeOffsetMm || [0, 0, 0],
                LocalMatrixSuMm : localByUid.get(n.Node__Uid),
                MatrixSuMm      : worldOf(n.Node__Uid, 0),
                Leaf            : null
            };

            if (assetDoc) {
                const geo      = Na__DlSsotRes__ResolveGeometry(n, assetDoc);
                const matKeys  = Na__DlSsotRes__MaterialKeys(geo.Source, geo.Geometry3d);
                const slotByKey = {};
                matKeys.forEach((k) => { slotByKey[k] = Na__DlSsotRes__SlotForMaterial(k, appliedParams); });
                const faces = (geo.Geometry3d && Array.isArray(geo.Geometry3d.Geometry__Faces)) ? geo.Geometry3d.Geometry__Faces : [];
                for (let f = 0; f < faces.length; f++) {
                    const fc = faces[f];
                    if (fc && fc.Face__FinishSlot && fc.Face__Material) slotByKey[fc.Face__Material] = fc.Face__FinishSlot;
                }

                node.Leaf = {
                    Uid             : node.Uid,
                    ParentUid       : node.ParentUid,
                    Kind            : node.Kind,
                    Label           : node.Label,
                    RefValeId       : refId,
                    ValeId          : node.ValeId,
                    AssetId         : refId,
                    MatrixSuMm      : node.MatrixSuMm,
                    LocalMatrixSuMm : node.LocalMatrixSuMm,
                    GeometrySource  : geo.Source,
                    Geometry3d      : geo.Geometry3d,
                    AssetDoc        : geo.AssetDoc,
                    MaterialKeys    : matKeys,
                    MaterialKey     : matKeys[0] || null,
                    FinishSlots     : slotByKey,
                    FinishSlot      : matKeys.length ? (slotByKey[matKeys[0]] || '') : ''
                };
                result.Leaves.push(node.Leaf);
            }
            result.Nodes.push(node);
        }

        return result;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlSsot__ResolveDetailSuMm,
        Na__DlSsot__ComposeNodeMatrixSu,
        Na__DlSsot__RotationRowsSu,
        Na__DlSsot__Mat4Identity,
        Na__DlSsot__Mat4Multiply,
        Na__DlSsot__Mat4TransformPoint,
        Na__DlSsot__BaseValeId,
        Na__DlSsot__AuthoredEdgesSuMm
    };

// endregion -------------------------------------------------------------------
