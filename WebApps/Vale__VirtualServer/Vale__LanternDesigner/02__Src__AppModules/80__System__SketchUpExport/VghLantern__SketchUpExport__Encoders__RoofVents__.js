/* =============================================================================
   VGHLANTERN - SKETCHUP EXPORT | ENCODERS - ROOF VENTS
   =============================================================================

   FILE       : VghLantern__SketchUpExport__Encoders__RoofVents__.js
   NAMESPACE  : VghLantern
   MODULE     : SketchUpExport - Encoders RoofVents
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Encode every placed roof vent as its Detail Library parts
   CREATED    : 08-Dec-2026

   DESCRIPTION:
   - A roof vent is not Lantern geometry. It is the Detail Library's 44_3001
     assembly, and the Detail Library is its single source of truth (Lantern
     lesson L224): this module copies none of its parts, sizes or finish rules.
     At export time it asks two things and writes what comes back:

         WHERE   the placement solve (VghLantern__Geometry__RoofVentPlacement),
                 called with the solved skeleton and bar set, gives each vent
                 its DetailParams and MatrixDetailToModel
         WHAT    the Detail Library's shared runtime fetches the 44_3001 bundle
                 for those params and resolves it to placed parts in SketchUp
                 millimetres (runtime contract section 9)

   - Every resolved part becomes one component instance inside its vent's
     group, placed by MatrixDetailToModel times the part's own matrix. Parts
     with the same geometry and paint share one definition, so the two vents
     of a lantern cost one set of definitions.
   - A lantern without vents never reaches the Detail Library: the encoder
     answers Emit false and the payload is exactly what it was before vents.
   - Each vent is written at the pose the 3D rig shows (D42, 09-Dec-2026):
     the runtime's own mechanism march, PoseVentSuMm, gives every part's
     matrix at the config's ExportPoseAngleDeg (0, shut) and marks the parts
     the rig hides there, which are left out. Before it, all 16 stored ETR
     push-chain links went out at their authored places, 11 of them in view.

   ---------------------------------------------------------------------------

   WHERE THE DETAIL LIBRARY RUNTIME COMES FROM:

       window.VghLantern__SketchUpExport__DetailLibraryHost
               { FetchBundle(valeId, opts), ResolveDetailSuMm(bundle, params),
                 PoseVentSuMm(resolved, angleDeg) (optional) }
               when a host provides one (the MCP's Node runner, which cannot
               import over HTTP, and part of the dev check)
       otherwise import() of the runtime's Loader and Resolve modules from
               the Detail Library on the same origin, at the base URL and
               folder the 3D vent config names, by the module names in this
               export's own config (LoaderModuleFile, ResolveModuleFile,
               VentMechanismModuleFile), never a copy. The app always takes this path; the dev check
               runs it too, with no host (VALIDATOR, 08-Dec-2026)

   ---------------------------------------------------------------------------

   TRIANGLES BACK TO SKETCHUP FACES:

   The bundle carries each part as triangles. For an authored part one face
   record is one planar SketchUp face; for a swept profile ONE record holds
   the whole solid. Either way the triangles of a record are clustered by
   shared edge and plane, and each cluster's boundary is chained back into
   one outer loop and its holes. A cluster that does not chain cleanly (a
   pinch vertex, a T junction, two outer loops) falls back to its triangles
   with the diagonals soft and smooth, so a doubtful face is never guessed.

   ---------------------------------------------------------------------------

   THE FINISH SLOTS (R11, D15):

   A vent's colour follows the finish SLOT the Detail Library reports, never
   its MAT key, read from the 3D vent config (Na__Env3d__RoofVents__Config.json)
   so the 3D View and the SketchUp file can never paint a vent differently:
   External takes the lantern's outside finish, Internal its inside finish,
   Hardware and every other DataLib key keep their DataLib material (the
   importer swaps it for the DataLib swatch through SsotMaterialId).

   ============================================================================= */

// =============================================================================
// REGION | SketchUp Export Roof Vent Encoder Module
// =============================================================================

const VghLantern__SketchUpExport__Encoders__RoofVents = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Config Keys and Globals
    // ------------------------------------------------------------
    const VENTS_CONFIG_KEY    =  'VghLantern__SketchUpExport__Config__RoofVents';
    const VENTS_CONFIG_LABEL  =  'Na__SketchUpExport__Config.json -> VghLantern__SketchUpExport__Config__RoofVents';
    const ENV3D_ROOT_KEY      =  'VghLantern__Env3d__RoofVents__Config';
    const ENV3D_SECTION       =  'VghLantern__Env3d__RoofVents__Config__';
    const HOST_GLOBAL         =  'VghLantern__SketchUpExport__DetailLibraryHost';
    const PLACEMENT_GLOBAL    =  'VghLantern__Geometry__RoofVentPlacement';
    const RULES_GLOBAL        =  'VghLantern__AppData__RoofVentRulesLoader';
    const LOG_PREFIX          =  '[VghLantern SketchUpExport] ';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Finish Slot Vocabulary
    // ------------------------------------------------------------
    // The three slots the Detail Library vent builder paints with, by the
    // DetailParams field that carries each slot's key (the same table the 3D
    // vent host keeps, read the same way).
    const SLOT_PARAM_FIELDS  =  {
        External : 'ExternalFinishMat',
        Internal : 'InternalFinishMat',
        Hardware : 'HardwareFinishMat'
    };
    const ROLE_DATALIB       =  'DataLib';
    const PART_ROLE          =  'roofVentPart';
    // ------------------------------------------------------------


    // MODULE STATE | One Load Each, Cleared on Failure
    // ------------------------------------------------------------
    // A failed load is never kept: the next export asks again, so a Detail
    // Library that was down a minute ago is used the moment it is back.
    var env3dPromise  =  null;
    var hostPromise   =  null;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module References and Config
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Part Factory Module
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__Factory() {
        return window.VghLantern__SketchUpExport__PartFactory;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | This Encoder's Config Block
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__Settings() {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        var appConfig     =  StateManager ? StateManager.VghLantern__StateManager__GetAppConfig() : null;
        return (appConfig && appConfig[VENTS_CONFIG_KEY]) || null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Warning's Words, from the Config Only
    // ------------------------------------------------------------
    // JSON trumps JS: every vent warning's words live in this encoder's
    // Notices block, and none is typed here (a typed copy had already drifted
    // from the JSON, VALIDATOR 08-Dec-2026). A missing key is logged by the
    // ConfigLoader, and the warning names the key, so it reads as visibly wrong
    // rather than quietly reworded.
    function VghLantern__EncodersRoofVents__Notice(settings, key) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        var text          =  ConfigLoader.VghLantern__ConfigLoader__RequireString(
            settings.Notices || {}, key, VENTS_CONFIG_LABEL + ' -> Notices');
        return text || ('[' + VENTS_CONFIG_LABEL + ' -> Notices -> ' + key + ' is missing] ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Load the 3D Vent Config (Runtime, Exclusions, Finish Map)
    // ------------------------------------------------------------
    // Its own file, not merged into the app config (its owner keeps it apart so
    // the vents need no edit to the shared config loader), so it is fetched by
    // the path this encoder's config names, relative to the app root.
    function VghLantern__EncodersRoofVents__LoadEnv3d(settings) {
        if (env3dPromise) return env3dPromise;

        env3dPromise  =  fetch(settings.Env3dConfigPath)
            .then(function(response) {
                if (!response || !response.ok) throw new Error('HTTP ' + (response ? response.status : '?') + ' for ' + settings.Env3dConfigPath);
                return response.json();
            })
            .then(function(json) {
                var root  =  json ? json[ENV3D_ROOT_KEY] : null;
                if (!root) throw new Error(settings.Env3dConfigPath + ' has no ' + ENV3D_ROOT_KEY + ' block.');
                return {
                    Runtime        : root[ENV3D_SECTION + 'Runtime']        || {},
                    Placement      : root[ENV3D_SECTION + 'Placement']      || {},
                    Finishes       : root[ENV3D_SECTION + 'Finishes']       || {},
                    DataLibSurface : root[ENV3D_SECTION + 'DataLibSurface'] || {}
                };
            })
            .catch(function(err) {
                env3dPromise  =  null;                                       // <-- Never keep a failure
                throw err;
            });
        return env3dPromise;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Detail Library Runtime Host
    // ------------------------------------------------------------
    // A host object on the window wins (Node has no HTTP import). Otherwise the
    // runtime's Loader and Resolve modules are imported from the Detail Library
    // itself; neither touches three, so the export needs no 3D View.
    function VghLantern__EncodersRoofVents__Host(env3d, settings) {
        var injected  =  window[HOST_GLOBAL];
        if (injected && typeof injected.FetchBundle === 'function' && typeof injected.ResolveDetailSuMm === 'function') {
            return Promise.resolve(injected);
        }
        if (hostPromise) return hostPromise;

        var runtime     =  env3d.Runtime;
        var Require     =  window.VghLantern__AppCore__ConfigLoader;
        var label       =  settings.Env3dConfigPath + ' -> Runtime';
        var base        =  Require.VghLantern__ConfigLoader__RequireString(runtime, 'DetailLibraryBaseUrl', label) +
                           Require.VghLantern__ConfigLoader__RequireString(runtime, 'RuntimeFolder', label);
        // The two module names are this export's own (the 3D config names only the Index the 3D
        // View loads). Read through Require: a missing name must fail loudly, never import "undefined".
        var loaderFile  =  Require.VghLantern__ConfigLoader__RequireString(settings, 'LoaderModuleFile',  VENTS_CONFIG_LABEL);
        var resolveFile =  Require.VghLantern__ConfigLoader__RequireString(settings, 'ResolveModuleFile', VENTS_CONFIG_LABEL);
        var mechFile    =  Require.VghLantern__ConfigLoader__RequireString(settings, 'VentMechanismModuleFile', VENTS_CONFIG_LABEL);
        if (!loaderFile || !resolveFile || !mechFile) {
            return Promise.reject(new Error(VENTS_CONFIG_LABEL + ' names no LoaderModuleFile, ResolveModuleFile or VentMechanismModuleFile.'));
        }

        try {
            // The mechanism module is asked for on its own: without it the vents still
            // export, as stored, with the PoseUnavailable warning (EncodeAll), so a
            // runtime that predates D42 never costs the lantern its vents.
            hostPromise  =  Promise.all([
                import(base + loaderFile),
                import(base + resolveFile),
                import(base + mechFile).catch(function(mechError) {
                    console.warn(LOG_PREFIX + 'Roof vent mechanism module unavailable:', mechError);
                    return null;
                })
            ]).then(function(modules) {
                var loader   =  modules[0];
                var resolve  =  modules[1];
                var mech     =  modules[2];
                if (!loader || typeof loader.Na__DlSsot__FetchBundle !== 'function' ||
                    !resolve || typeof resolve.Na__DlSsot__ResolveDetailSuMm !== 'function') {
                    throw new Error('The Detail Library runtime is missing FetchBundle or ResolveDetailSuMm.');
                }
                return {
                    FetchBundle       : loader.Na__DlSsot__FetchBundle,
                    ResolveDetailSuMm : resolve.Na__DlSsot__ResolveDetailSuMm,
                    PoseVentSuMm      : (mech && typeof mech.Na__DlSsot__PoseVentSuMm === 'function') ? mech.Na__DlSsot__PoseVentSuMm : null
                };
            }).catch(function(err) {
                hostPromise  =  null;                                        // <-- Never keep a failure
                throw err;
            });
        } catch (importError) {
            hostPromise  =  null;
            return Promise.reject(importError);
        }
        return hostPromise;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Matrix Helpers (Column Major, SketchUp mm)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Multiply Two Column Major 4x4 Matrices (a then b: a * b)
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__Mul(a, b) {
        var out  =  new Array(16);
        var c, r, k, sum;

        for (c = 0; c < 4; c++) {
            for (r = 0; r < 4; r++) {
                sum  =  0;
                for (k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k];
                out[c * 4 + r]  =  sum;
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Determinant of a Matrix's Linear Part
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__Det3(m) {
        return m[0] * (m[5] * m[10] - m[9] * m[6])
             - m[4] * (m[1] * m[10] - m[9] * m[2])
             + m[8] * (m[1] * m[6]  - m[5] * m[2]);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is a Matrix's Linear Part a Pure Rotation?
    // ------------------------------------------------------------
    // A part's matrix may carry a scale or a mirror (Node__Scale). SketchUp
    // places an instance by unit axes, so such a part has its linear part baked
    // into its own definition instead, and the instance keeps only the move.
    function VghLantern__EncodersRoofVents__IsRigid(m) {
        var tol  =  1e-6;
        var x    =  [m[0], m[1], m[2]];
        var y    =  [m[4], m[5], m[6]];
        var z    =  [m[8], m[9], m[10]];
        var dot  =  function(p, q) { return p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; };

        if (Math.abs(dot(x, x) - 1) > tol || Math.abs(dot(y, y) - 1) > tol || Math.abs(dot(z, z) - 1) > tol) return false;
        if (Math.abs(dot(x, y)) > tol || Math.abs(dot(y, z)) > tol || Math.abs(dot(z, x)) > tol) return false;
        return VghLantern__EncodersRoofVents__Det3(m) > 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Pure Translation Matrix From a Matrix's Origin
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__TranslationOf(m) {
        return [1, 0, 0, 0,  0, 1, 0, 0,  0, 0, 1, 0,  m[12], m[13], m[14], 1];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Matrix as the Factory's Origin and Axes
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__TransformOf(m) {
        return {
            Origin      : { x: m[12], y: m[13], z: m[14] },
            XAxis       : { x: m[0],  y: m[1],  z: m[2]  },
            YAxis       : { x: m[4],  y: m[5],  z: m[6]  },
            ZAxis       : { x: m[8],  y: m[9],  z: m[10] },
            ScaleFactor : 1.0
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Triangles Back to SketchUp Faces
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Small Vector Maths on [x, y, z]
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__Sub(a, b)   { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function VghLantern__EncodersRoofVents__Cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
    function VghLantern__EncodersRoofVents__Dot(a, b)   { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function VghLantern__EncodersRoofVents__Len(a)      { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Undirected Edge Key
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__EdgeKey(a, b) {
        return a < b ? (a + '_' + b) : (b + '_' + a);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Chain One Coplanar Cluster's Boundary Into an Outer Loop and Holes
    // ------------------------------------------------------------
    // Returns { Outer, Inner } or null when the cluster does not chain cleanly.
    // The check that the loop areas add up to the triangle area is what catches
    // a T junction: its slit makes a loop that encloses nothing.
    function VghLantern__EncodersRoofVents__ChainCluster(tris, vertices, normal, triArea, settings) {
        var EK        =  VghLantern__EncodersRoofVents__EdgeKey;
        var counts    =  {};
        var directed  =  [];
        var i, t, a, b, k, j;

        for (i = 0; i < tris.length; i++) {
            t  =  tris[i];
            for (j = 0; j < 3; j++) {
                a  =  t[j];
                b  =  t[(j + 1) % 3];
                k  =  EK(a, b);
                counts[k]  =  (counts[k] || 0) + 1;
                directed.push([a, b]);
            }
        }

        var next  =  {};
        for (i = 0; i < directed.length; i++) {
            a  =  directed[i][0];
            b  =  directed[i][1];
            if (counts[EK(a, b)] !== 1) continue;                            // <-- Shared by two triangles: inside the face
            if (next[a] !== undefined) return null;                          // <-- A pinch vertex: two ways on
            next[a]  =  b;
        }

        var loops    =  [];
        var visited  =  {};
        var starts   =  Object.keys(next);
        var start, cur, loop, guard;

        for (i = 0; i < starts.length; i++) {
            start  =  Number(starts[i]);
            if (visited[start]) continue;

            loop   =  [start];
            visited[start]  =  true;
            cur    =  next[start];
            guard  =  0;
            while (cur !== start) {
                if (cur === undefined || visited[cur] || ++guard > directed.length) return null;
                visited[cur]  =  true;
                loop.push(cur);
                cur  =  next[cur];
            }
            if (loop.length < 3) return null;
            loops.push(loop);
        }

        // Signed area of every loop about the cluster normal: positive is an
        // outer boundary (counter clockwise seen from outside), negative a hole.
        var outer  =  [];
        var inner  =  [];
        var total  =  0;
        var n, p, q, area;

        for (i = 0; i < loops.length; i++) {
            loop  =  loops[i];
            n     =  [0, 0, 0];
            for (j = 0; j < loop.length; j++) {
                p  =  vertices[loop[j]];
                q  =  vertices[loop[(j + 1) % loop.length]];
                n[0] += p[1] * q[2] - p[2] * q[1];
                n[1] += p[2] * q[0] - p[0] * q[2];
                n[2] += p[0] * q[1] - p[1] * q[0];
            }
            area  =  VghLantern__EncodersRoofVents__Dot(n, normal) / 2;
            total += area;
            if (area > 0) outer.push(loop); else inner.push(loop);
        }

        if (outer.length !== 1) return null;
        if (Math.abs(total - triArea) > triArea * settings.AreaCheckTolerance + settings.AreaCheckFloorMm2) return null;

        return { Outer: outer[0], Inner: inner };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Rebuild One Part's Geometry as Payload Faces and Edges
    // ------------------------------------------------------------
    // linear : null, or a column major 4x4 whose linear part is baked into the
    //          vertices (a scaled or mirrored part).
    // Returns { Vertices, Faces (with SourceMaterial, SourceSlot, Area),
    //           Edges, Stats } in the part's own frame, SketchUp mm.
    function VghLantern__EncodersRoofVents__EncodeGeometry(g3d, linear, settings) {
        var sourceV   =  g3d.Geometry__VerticesMm || [];
        var records   =  g3d.Geometry__Faces || [];
        var factor    =  Math.pow(10, settings.WeldDecimals);
        var mirrored  =  !!(linear && VghLantern__EncodersRoofVents__Det3(linear) < 0);
        var weld      =  {};
        var vertices  =  [];
        var srcToWeld =  new Array(sourceV.length);
        var faces     =  [];
        var softKeys  =  {};
        var stats     =  { Triangles: 0, Degenerate: 0, Faces: 0, FallbackClusters: 0, FallbackTriangles: 0, EdgesMissed: 0 };
        var r, record, idx, tris, i, a, b, c;

        function pointOf(p) {
            var x  =  Number(p[0]) || 0;
            var y  =  Number(p[1]) || 0;
            var z  =  Number(p[2]) || 0;
            if (linear) {
                return [linear[0] * x + linear[4] * y + linear[8]  * z,
                        linear[1] * x + linear[5] * y + linear[9]  * z,
                        linear[2] * x + linear[6] * y + linear[10] * z];
            }
            return [x, y, z];
        }

        function weldPoint(p, create) {
            var q    =  pointOf(p);
            var rx   =  Math.round(q[0] * factor) / factor;
            var ry   =  Math.round(q[1] * factor) / factor;
            var rz   =  Math.round(q[2] * factor) / factor;
            var key  =  rx + ',' + ry + ',' + rz;
            if (weld[key] === undefined) {
                if (!create) return -1;
                weld[key]  =  vertices.length;
                vertices.push([rx, ry, rz]);
            }
            return weld[key];
        }

        function welded(srcIndex) {
            if (srcToWeld[srcIndex] === undefined) {
                var p  =  sourceV[srcIndex];
                srcToWeld[srcIndex]  =  p ? weldPoint(p, true) : -1;
            }
            return srcToWeld[srcIndex];
        }

        for (r = 0; r < records.length; r++) {
            record  =  records[r];
            idx     =  (record && Array.isArray(record.Face__Indices)) ? record.Face__Indices : [];
            tris    =  [];

            for (i = 0; i + 2 < idx.length; i += 3) {
                a  =  welded(idx[i]);
                b  =  welded(idx[i + 1]);
                c  =  welded(idx[i + 2]);
                stats.Triangles++;
                if (a < 0 || b < 0 || c < 0 || a === b || b === c || c === a) { stats.Degenerate++; continue; }
                if (mirrored) { var swap = b; b = c; c = swap; }              // <-- A mirror turns the winding inside out

                var cross  =  VghLantern__EncodersRoofVents__Cross(
                    VghLantern__EncodersRoofVents__Sub(vertices[b], vertices[a]),
                    VghLantern__EncodersRoofVents__Sub(vertices[c], vertices[a]));
                var twice  =  VghLantern__EncodersRoofVents__Len(cross);
                if (twice / 2 < settings.MinTriangleAreaMm2) { stats.Degenerate++; continue; }

                tris.push({ V: [a, b, c], N: [cross[0] / twice, cross[1] / twice, cross[2] / twice], Area: twice / 2, Cross: cross });
            }
            if (tris.length === 0) continue;

            VghLantern__EncodersRoofVents__ClusterRecord(tris, vertices, record, faces, softKeys, stats, settings);
        }

        var edges  =  VghLantern__EncodersRoofVents__EncodeEdges(g3d, weldPoint, softKeys, stats, settings);
        stats.Faces  =  faces.length;
        return { Vertices: vertices, Faces: faces, Edges: edges, Stats: stats };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Cluster One Face Record's Triangles Into Planar Faces
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__ClusterRecord(tris, vertices, record, faces, softKeys, stats, settings) {
        var EK      =  VghLantern__EncodersRoofVents__EdgeKey;
        var parent  =  new Array(tris.length);
        var byEdge  =  {};
        var i, j, t, k, list, p, q;

        function find(x) {
            while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
            return x;
        }

        for (i = 0; i < tris.length; i++) {
            parent[i]  =  i;
            t  =  tris[i].V;
            for (j = 0; j < 3; j++) {
                k  =  EK(t[j], t[(j + 1) % 3]);
                (byEdge[k] || (byEdge[k] = [])).push(i);
            }
        }

        // Two triangles join one face when they share an edge, face the same way
        // and the far corner of one lies on the other's plane.
        for (k in byEdge) {
            if (!Object.prototype.hasOwnProperty.call(byEdge, k)) continue;
            list  =  byEdge[k];
            for (i = 0; i < list.length; i++) {
                for (j = i + 1; j < list.length; j++) {
                    p  =  tris[list[i]];
                    q  =  tris[list[j]];
                    if (VghLantern__EncodersRoofVents__Dot(p.N, q.N) < settings.CoplanarDot) continue;
                    if (!VghLantern__EncodersRoofVents__OnPlane(p, q, vertices, settings.PlaneToleranceMm)) continue;
                    parent[find(list[i])]  =  find(list[j]);
                }
            }
        }

        var clusters  =  {};
        var order     =  [];
        var root;
        for (i = 0; i < tris.length; i++) {
            root  =  find(i);
            if (!clusters[root]) { clusters[root] = []; order.push(root); }
            clusters[root].push(tris[i]);
        }

        var material  =  record.Face__Material || '';
        var slot      =  record.Face__FinishSlot || '';
        var hidden    =  record.Face__IsHidden === true;
        var c, members, normal, area, chained, face;

        for (c = 0; c < order.length; c++) {
            members  =  clusters[order[c]];
            normal   =  [0, 0, 0];
            area     =  0;
            for (i = 0; i < members.length; i++) {
                normal[0] += members[i].Cross[0];
                normal[1] += members[i].Cross[1];
                normal[2] += members[i].Cross[2];
                area      += members[i].Area;
            }
            var nLen  =  VghLantern__EncodersRoofVents__Len(normal) || 1;
            normal    =  [normal[0] / nLen, normal[1] / nLen, normal[2] / nLen];

            chained  =  members.length === 1
                ? { Outer: members[0].V.slice(), Inner: [] }
                : VghLantern__EncodersRoofVents__ChainCluster(
                    members.map(function(m) { return m.V; }), vertices, normal, area, settings);

            if (chained) {
                face  =  { Outer: chained.Outer };
                if (chained.Inner.length > 0) face.Inner = chained.Inner;
                if (hidden) face.Hidden = true;
                face.SourceMaterial  =  material;
                face.SourceSlot      =  slot;
                face.Area            =  area;
                faces.push(face);
                continue;
            }

            // FALLBACK | Each triangle its own face, the shared edges soft and
            // smooth so the cluster still reads as one surface.
            stats.FallbackClusters++;
            for (i = 0; i < members.length; i++) {
                face  =  { Outer: members[i].V.slice() };
                if (hidden) face.Hidden = true;
                face.SourceMaterial  =  material;
                face.SourceSlot      =  slot;
                face.Area            =  members[i].Area;
                faces.push(face);
                stats.FallbackTriangles++;
                for (j = 0; j < 3; j++) {
                    softKeys[VghLantern__EncodersRoofVents__EdgeKey(members[i].V[j], members[i].V[(j + 1) % 3])]  =
                        [members[i].V[j], members[i].V[(j + 1) % 3]];
                }
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Does Triangle q Lie on Triangle p's Plane?
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__OnPlane(p, q, vertices, tolMm) {
        var origin  =  vertices[p.V[0]];
        var j, d;
        for (j = 0; j < 3; j++) {
            d  =  VghLantern__EncodersRoofVents__Dot(p.N, VghLantern__EncodersRoofVents__Sub(vertices[q.V[j]], origin));
            if (Math.abs(d) > tolMm) return false;
        }
        return true;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Part's Authored Edges, Then the Fallback Diagonals
    // ------------------------------------------------------------
    // Same record shape the finial definitions use: A and B index the
    // definition's vertices, Soft and Smooth always written, the rest only when
    // they differ from what add_face makes. The Detail Library's own line
    // colours (MTE keys) travel as the edge's own material when the config
    // keeps them.
    function VghLantern__EncodersRoofVents__EncodeEdges(g3d, weldPoint, softKeys, stats, settings) {
        var list    =  Array.isArray(g3d.Geometry__Edges) ? g3d.Geometry__Edges : [];
        var seen    =  {};
        var out     =  [];
        var i, edge, a, b, key, record;

        for (i = 0; i < list.length; i++) {
            edge  =  list[i];
            if (!edge || !Array.isArray(edge.Edge__StartMm) || !Array.isArray(edge.Edge__EndMm)) continue;

            a  =  weldPoint(edge.Edge__StartMm, false);
            b  =  weldPoint(edge.Edge__EndMm, false);
            if (a < 0 || b < 0 || a === b) { stats.EdgesMissed++; continue; }

            key  =  VghLantern__EncodersRoofVents__EdgeKey(a, b);
            if (seen[key]) continue;
            seen[key]  =  true;

            record  =  { A: a, B: b, Soft: edge.Edge__IsSoft === true, Smooth: edge.Edge__IsSmooth === true };
            if (edge.Edge__IsHidden === true) record.Hidden = true;
            if (settings.CarryEdgeMaterials && edge.Edge__Material) {
                record.HasOwnMaterial  =  true;
                record.MaterialName    =  edge.Edge__Material;
                record.ColorHex        =  edge.Edge__ColourHex || '';
            }
            out.push(record);
        }

        for (key in softKeys) {
            if (!Object.prototype.hasOwnProperty.call(softKeys, key) || seen[key]) continue;
            seen[key]  =  true;
            out.push({ A: softKeys[key][0], B: softKeys[key][1], Soft: true, Smooth: true });
        }
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Materials (Finish Slots, Lantern Roles, DataLib)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read One Lantern Field
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__LanternField(lantern, blockKey, fieldKey) {
        var block  =  lantern ? lantern[blockKey] : null;
        var value  =  block ? block[fieldKey] : null;
        return (typeof value === 'string' && value.length > 0) ? value : '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Finish Name a Slot Takes (the 3D Vent Host's Rule)
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__SlotFinish(lantern, slotEntry, hostFinishes) {
        var hostField  =  slotEntry ? (slotEntry.HostFinishField || '') : '';
        if (hostField && hostFinishes && hostFinishes[hostField]) return String(hostFinishes[hostField]);

        var fields  =  (slotEntry && Array.isArray(slotEntry.FinishFields)) ? slotEntry.FinishFields : [];
        var i, value;
        for (i = 0; i < fields.length; i++) {
            value  =  VghLantern__EncodersRoofVents__LanternField(lantern, fields[i].Block, fields[i].Field);
            if (value) return value;
        }
        return '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Slot a Material Belongs To ('External', 'Internal', 'Hardware' or '')
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__ResolveSlot(matKey, declared, detailParams, finishes) {
        var aliases  =  finishes.SlotAliases || {};
        if (declared && aliases[declared]) return aliases[declared];
        if (!detailParams || finishes.InferSlotFromFinishMatKeys !== true) return '';

        var slots  =  Object.keys(SLOT_PARAM_FIELDS);
        var i, paramKey;
        for (i = 0; i < slots.length; i++) {
            paramKey  =  detailParams[SLOT_PARAM_FIELDS[slots[i]]];
            if (paramKey && paramKey === matKey) return slots[i];
        }
        return '';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Payload Material Key One Detail Library Material Paints With
    // ------------------------------------------------------------
    // Registers the row it needs in ctx.Rows (key -> row) and answers its key.
    // The order is the 3D vent host's, so both paint the vent alike:
    // the slot (declared, else inferred), then MaterialMap, then DataLib.
    function VghLantern__EncodersRoofVents__MaterialKeyFor(matKey, declaredSlot, ctx) {
        if (!matKey) return '';                                              // <-- No key: the face takes the part's own paint

        var cacheKey  =  matKey + '|' + (declaredSlot || '');
        if (ctx.KeyCache[cacheKey] !== undefined) return ctx.KeyCache[cacheKey];

        var finishes  =  ctx.Env3d.Finishes;
        var slot      =  VghLantern__EncodersRoofVents__ResolveSlot(matKey, declaredSlot, ctx.Vent.DetailParams, finishes);
        var role, finishName, slotEntry, mapped;

        if (slot) {
            slotEntry   =  (finishes.SlotMap || {})[slot] || null;
            role        =  slotEntry ? slotEntry.LanternRole : ROLE_DATALIB;
            finishName  =  VghLantern__EncodersRoofVents__SlotFinish(ctx.Lantern, slotEntry, ctx.Vent.HostFinishes);
        } else {
            mapped      =  (finishes.MaterialMap || {})[matKey] || null;
            role        =  mapped ? mapped.LanternRole : ROLE_DATALIB;
            finishName  =  '';
        }

        var key  =  VghLantern__EncodersRoofVents__RoleRow(role, finishName, matKey, ctx);
        ctx.KeyCache[cacheKey]  =  key;
        return key;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Row a Lantern Role (or DataLib) Paints With
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__RoleRow(role, finishName, matKey, ctx) {
        var Factory  =  VghLantern__EncodersRoofVents__Factory();
        var entry    =  (ctx.Settings.LanternRoleMaterials || {})[role];
        var key, row;

        if (role !== ROLE_DATALIB && !entry) {
            console.error(LOG_PREFIX + 'Unknown LanternRole "' + role + '" in ' + VENTS_CONFIG_LABEL +
                '.LanternRoleMaterials; ' + matKey + ' keeps its DataLib material.');
            role  =  ROLE_DATALIB;
        }

        if (role === ROLE_DATALIB) {
            if (!ctx.Rows[matKey]) {
                ctx.Rows[matKey]  =  {
                    Key            : matKey,
                    Name           : matKey,
                    SsotMaterialId : matKey,                                 // <-- The importer swaps in the DataLib swatch
                    ColorRgb       : Factory.VghLantern__SketchUpExport__PartFactory__HexToRgb(ctx.Env3d.DataLibSurface.UnknownMaterialHex),
                    Alpha          : 1.0
                };
            }
            return matKey;
        }

        if (entry.MaterialKey) return entry.MaterialKey;                     // <-- A fixed Lantern row (glazing, lead, mill aluminium)

        key  =  ctx.Settings.FinishKeyPrefix + entry.FinishKind + '__' + Factory.VghLantern__SketchUpExport__PartFactory__SafeName(finishName || 'None');
        if (!ctx.Rows[key]) {
            row  =  Factory.VghLantern__SketchUpExport__PartFactory__FinishMaterial(entry.FinishKind, finishName, key);
            if (!row) return '';
            ctx.Rows[key]  =  row;
        }
        return key;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Row's Name by Key (Rows This Encoder Made, Else the Lantern's)
    // ------------------------------------------------------------
    // The definition hash is made from NAMES, not keys: the importer reuses a
    // definition by name, so two lanterns in one model whose vents are painted
    // differently must never share a painted definition.
    function VghLantern__EncodersRoofVents__RowName(key, ctx) {
        if (!key) return '';
        if (ctx.Rows[key]) return ctx.Rows[key].Name;
        return 'lantern:' + key;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Definitions
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Short Stable Hash of a String (FNV-1a, Two Seeds)
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__Hash(text) {
        var h1  =  0x811c9dc5;
        var h2  =  0x01000193 ^ 0x5bd1e995;
        var i, ch;
        for (i = 0; i < text.length; i++) {
            ch  =  text.charCodeAt(i);
            h1  =  Math.imul(h1 ^ ch, 0x01000193) >>> 0;
            h2  =  Math.imul(h2 ^ ch, 0x5bd1e995) >>> 0;
        }
        return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-4);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Lantern Material Rows That Carry an SSOT Swatch
    // ------------------------------------------------------------
    // Read from the lantern's own material table, never a list here (the
    // glazing row, MAT101, is the one a vent uses).
    function VghLantern__EncodersRoofVents__SsotLanternKeys() {
        var Factory  =  VghLantern__EncodersRoofVents__Factory();
        var rows     =  (Factory && typeof Factory.VghLantern__SketchUpExport__PartFactory__MaterialTable === 'function')
            ? Factory.VghLantern__SketchUpExport__PartFactory__MaterialTable() : [];
        var out      =  {};
        var i;
        for (i = 0; i < rows.length; i++) {
            if (rows[i] && rows[i].SsotMaterialId) out[rows[i].Key] = true;
        }
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether a Material Key Must Be Painted on the Face Itself
    // ------------------------------------------------------------
    // Na__TrueVision__GlbBuilder reads materials from FACES only and ignores a
    // container's. The lantern's prisms therefore carry an SSOT swatch on their
    // faces (the importer's na_apply_ssot_face_material); a vent's definition is
    // shared between instances, so the same must be said on the face, here.
    // A finish swatch (VGH__Finish__, VGH__Joinery__) stays on the instance, as
    // it does on the bars.
    function VghLantern__EncodersRoofVents__IsFaceLevel(key, ctx) {
        if (!key) return false;
        if (ctx.Rows[key]) return !!ctx.Rows[key].SsotMaterialId;
        return !!ctx.SsotLanternKeys[key];
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | One Leaf's Definition Key, Building the Definition Once
    // ------------------------------------------------------------
    // The leaf's main material goes on its instance; only the faces painted
    // differently carry their own MaterialKey, plus every face whose swatch is
    // an SSOT one (the glass, the DataLib metals), which the GLB builder must
    // find on the face. A part painted all one finish therefore has a
    // definition that does not depend on the finish at all.
    //
    // Returns { Key, MaterialKey, DominantSource } or null.
    function VghLantern__EncodersRoofVents__DefinitionFor(leaf, linear, ctx) {
        var Factory   =  VghLantern__EncodersRoofVents__Factory();
        var g3d       =  leaf.Geometry3d;
        var geoKey    =  linear ? null : g3d;                                // <-- A baked part is never shared
        var geometry  =  geoKey ? ctx.GeometryCache.get(geoKey) : null;

        if (!geometry) {
            geometry  =  VghLantern__EncodersRoofVents__EncodeGeometry(g3d, linear, ctx.Settings);
            if (geoKey) ctx.GeometryCache.set(geoKey, geometry);
            ctx.Stats.FallbackClusters  +=  geometry.Stats.FallbackClusters;
            ctx.Stats.EdgesMissed       +=  geometry.Stats.EdgesMissed;
        }
        if (geometry.Faces.length === 0) return null;

        var slots      =  leaf.FinishSlots || {};
        var areaByKey  =  {};
        var srcByKey   =  {};
        var faceKeys   =  new Array(geometry.Faces.length);
        var i, face, key, declared;

        for (i = 0; i < geometry.Faces.length; i++) {
            face      =  geometry.Faces[i];
            declared  =  face.SourceSlot || slots[face.SourceMaterial] || '';
            key       =  VghLantern__EncodersRoofVents__MaterialKeyFor(face.SourceMaterial, declared, ctx);
            faceKeys[i]  =  key;
            if (!key || face.Hidden) continue;
            areaByKey[key]  =  (areaByKey[key] || 0) + face.Area;
            if (!srcByKey[key] || face.Area > srcByKey[key].Area) srcByKey[key] = { Source: face.SourceMaterial, Area: face.Area };
        }

        var dominant  =  '';
        var best      =  -1;
        for (key in areaByKey) {
            if (Object.prototype.hasOwnProperty.call(areaByKey, key) && areaByKey[key] > best) { best = areaByKey[key]; dominant = key; }
        }

        var cacheKey  =  (geoKey ? '' : 'baked:') + dominant + '|' + faceKeys.join(',');
        var byGeo     =  geoKey ? (ctx.DefinitionCache.get(geoKey) || {}) : {};
        if (geoKey && byGeo[cacheKey]) return byGeo[cacheKey];

        var faces      =  [];
        var hashFaces  =  [];
        var record;
        for (i = 0; i < geometry.Faces.length; i++) {
            face    =  geometry.Faces[i];
            record  =  { Outer: face.Outer };
            if (face.Inner) record.Inner = face.Inner;
            if (face.Hidden) record.Hidden = true;
            if (faceKeys[i] && (faceKeys[i] !== dominant || VghLantern__EncodersRoofVents__IsFaceLevel(faceKeys[i], ctx))) {
                record.MaterialKey  =  faceKeys[i];                          // <-- An SSOT swatch is always on the face: the GLB builder reads faces only
            }
            faces.push(record);
            hashFaces.push([face.Outer, face.Inner || 0, face.Hidden ? 1 : 0,
                            record.MaterialKey ? VghLantern__EncodersRoofVents__RowName(record.MaterialKey, ctx) : '~']);
        }

        var valeId    =  leaf.ValeId || String(leaf.RefValeId || '').split('__')[0] || 'Part';
        var hash      =  VghLantern__EncodersRoofVents__Hash(JSON.stringify([geometry.Vertices, hashFaces, geometry.Edges]));
        var defKey    =  Factory.VghLantern__SketchUpExport__PartFactory__Name('RoofVentDefinition', { ValeId: valeId, Hash: hash });

        if (!ctx.Definitions[defKey]) {
            var definition  =  {
                Key         : defKey,
                Name        : defKey,
                AssetId     : leaf.AssetId || valeId,
                VertexCount : geometry.Vertices.length,
                FaceCount   : faces.length,
                Vertices    : geometry.Vertices,
                Faces       : faces
            };
            if (geometry.Edges.length > 0) {
                definition.EdgeCount  =  geometry.Edges.length;
                definition.Edges      =  geometry.Edges;
            }
            ctx.Definitions[defKey]  =  definition;
            ctx.DefinitionOrder.push(defKey);
        }

        var answer  =  { Key: defKey, MaterialKey: dominant, DominantSource: srcByKey[dominant] ? srcByKey[dominant].Source : '' };
        if (geoKey) {
            byGeo[cacheKey]  =  answer;
            ctx.DefinitionCache.set(geoKey, byGeo);
        }
        return answer;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Tags, Names and Groups
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Is a Node Moved by a Joint (Itself or Any Ancestor a Joint Target)?
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__UnderJoint(uid, byUid, targets) {
        var node   =  byUid[uid];
        var guard  =  0;
        while (node && ++guard < 64) {
            if (targets[node.Uid]) return true;
            node  =  node.ParentUid ? byUid[node.ParentUid] : null;
        }
        return false;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Tag Key One Part Takes, by the Config's Rules in Order
    // ------------------------------------------------------------
    // Read from the Detail Library's own data, never a list of its codes: the
    // part's main DataLib material, its tier, and whether a joint moves it.
    function VghLantern__EncodersRoofVents__TagFor(leaf, dominantSource, underJoint, settings) {
        var rules  =  Array.isArray(settings.TagRules) ? settings.TagRules : [];
        var ident  =  (leaf.AssetDoc && leaf.AssetDoc.DetailAsset__Record__Identity) || {};
        var tier   =  String(ident.Identity__Tier || '');
        var i, j, rule, hit;

        for (i = 0; i < rules.length; i++) {
            rule  =  rules[i];
            hit   =  false;
            if (Array.isArray(rule.MaterialContains) && dominantSource) {
                for (j = 0; j < rule.MaterialContains.length; j++) {
                    if (dominantSource.indexOf(rule.MaterialContains[j]) >= 0) { hit = true; break; }
                }
            }
            if (!hit && Array.isArray(rule.AssetTier) && rule.AssetTier.indexOf(tier) >= 0) hit = true;
            if (!hit && rule.UnderMovingJoint === true && underJoint) hit = true;
            if (!hit && rule.Default === true) hit = true;
            if (hit) return rule.TagKey;
        }
        return '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Element Type a Vent Tag Declares
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__ElementTypeFor(tagKey, settings) {
        var tags  =  Array.isArray(settings.Tags) ? settings.Tags : [];
        var i;
        for (i = 0; i < tags.length; i++) {
            if (tags[i].Key === tagKey) return tags[i].ElementType || '';
        }
        return '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Vent Side's Display Name
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__SideName(sideKey, settings) {
        var names  =  settings.SideNames || {};
        return names[sideKey] || String(sideKey || '');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | ValeVision Interaction and Mechanism Kinematics (Payload 1.4.0)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Small 3D Vector Helpers Matching VentMechanism Arithmetic
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__Scale3(v, s) {
        return [ v[0] * s, v[1] * s, v[2] * s ];
    }

    function VghLantern__EncodersRoofVents__AddScaled3(a, v, s) {
        return [ a[0] + v[0] * s, a[1] + v[1] * s, a[2] + v[2] * s ];
    }

    function VghLantern__EncodersRoofVents__Norm3(v) {
        var len  =  VghLantern__EncodersRoofVents__Len(v) || 1;
        return [ v[0] / len, v[1] / len, v[2] / len ];
    }

    function VghLantern__EncodersRoofVents__DetBasis(xAxis, yAxis, zAxis) {
        return VghLantern__EncodersRoofVents__Dot(
            VghLantern__EncodersRoofVents__Cross(xAxis, yAxis), zAxis);
    }

    function VghLantern__EncodersRoofVents__ApplyPoint(m, p) {
        var x  =  Number(p[0]) || 0;
        var y  =  Number(p[1]) || 0;
        var z  =  Number(p[2]) || 0;
        return [
            m[0] * x + m[4] * y + m[8]  * z + m[12],
            m[1] * x + m[5] * y + m[9]  * z + m[13],
            m[2] * x + m[6] * y + m[10] * z + m[14]
        ];
    }

    function VghLantern__EncodersRoofVents__ApplyDir(m, v) {
        var x  =  Number(v[0]) || 0;
        var y  =  Number(v[1]) || 0;
        var z  =  Number(v[2]) || 0;
        return [
            m[0] * x + m[4] * y + m[8]  * z,
            m[1] * x + m[5] * y + m[9]  * z,
            m[2] * x + m[6] * y + m[10] * z
        ];
    }

    function VghLantern__EncodersRoofVents__MatOrigin(m) {
        return [ m[12], m[13], m[14] ];
    }

    function VghLantern__EncodersRoofVents__SuPoint(t) {
        return [
            (t && isFinite(Number(t[0]))) ? Number(t[0]) : 0,
            (t && isFinite(Number(t[1]))) ? Number(t[1]) : 0,
            (t && isFinite(Number(t[2]))) ? Number(t[2]) : 0
        ];
    }

    function VghLantern__EncodersRoofVents__SuUnit(suDir) {
        var dx  =  (suDir && isFinite(Number(suDir[0]))) ? Number(suDir[0]) : 0;
        var dy  =  (suDir && isFinite(Number(suDir[1]))) ? Number(suDir[1]) : 0;
        var dz  =  (suDir && isFinite(Number(suDir[2]))) ? Number(suDir[2]) : 1;
        var v   =  [ dx, dy, dz ];
        if (VghLantern__EncodersRoofVents__Dot(v, v) < 1e-9) return [ 0, 0, 1 ];
        return VghLantern__EncodersRoofVents__Norm3(v);
    }

    function VghLantern__EncodersRoofVents__Pad2(n) {
        var num  =  Math.max(0, Math.floor(Number(n) || 0));
        return (num < 10 ? '0' : '') + String(num);
    }

    function VghLantern__EncodersRoofVents__AngleToken(angleDeg) {
        var value  =  isFinite(Number(angleDeg)) ? (Math.round(Number(angleDeg) * 10000) / 10000) : 0;
        return String(value).split('.').join('p');
    }

    function VghLantern__EncodersRoofVents__CanonicalTransformOf(m) {
        return {
            Origin : { x: m[12], y: m[13], z: m[14] },
            XAxis  : { x: m[0],  y: m[1],  z: m[2]  },
            YAxis  : { x: m[4],  y: m[5],  z: m[6]  },
            ZAxis  : { x: m[8],  y: m[9],  z: m[10] }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | SketchUp Part Matrix From Three.js March Basis (X, -Z, Y)
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__PartMatrixSu(basis, pos, scale, localInv) {
        var cx  =  basis.X;
        var cy  =  [ -basis.Z[0], -basis.Z[1], -basis.Z[2] ];
        var cz  =  basis.Y;
        var m   =  [
            cx[0], cx[1], cx[2], 0,
            cy[0], cy[1], cy[2], 0,
            cz[0], cz[1], cz[2], 0,
            0,     0,     0,     1
        ];
        if (localInv) m = VghLantern__EncodersRoofVents__Mul(m, localInv);

        var s  =  scale || [ 1, 1, 1 ];
        var i, k;
        for (i = 0; i < 3; i++) {
            k  =  (isFinite(Number(s[i])) && Number(s[i]) !== 0) ? Number(s[i]) : 1;
            m[i * 4]     *= k;
            m[i * 4 + 1] *= k;
            m[i * 4 + 2] *= k;
        }
        m[12]  =  pos[0];
        m[13]  =  pos[1];
        m[14]  =  pos[2];
        return m;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | ETR Custom Local Axes Inverse Rotation in SketchUp Frame
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__EtrLocalInvSu(mRec) {
        if (!Array.isArray(mRec.Mech__ChainLocalSuVector) && !Array.isArray(mRec.Mech__ThroatUpLocalSuVector)) return null;
        var lChain   =  VghLantern__EncodersRoofVents__SuUnit(mRec.Mech__ChainLocalSuVector || [ 0.0, -1.0, 0.0 ]);
        var lThroat  =  VghLantern__EncodersRoofVents__SuUnit(mRec.Mech__ThroatUpLocalSuVector || [ 0.0, 0.0, 1.0 ]);
        var lAxisX   =  VghLantern__EncodersRoofVents__Norm3(VghLantern__EncodersRoofVents__Cross(lThroat, lChain));
        var lThrtOr  =  VghLantern__EncodersRoofVents__Norm3(VghLantern__EncodersRoofVents__Cross(lChain, lAxisX));
        var fwd      =  VghLantern__EncodersRoofVents__PartMatrixSu({ X: lAxisX, Y: lThrtOr, Z: lChain }, [ 0, 0, 0 ], null, null);
        return [
            fwd[0], fwd[4], fwd[8],  0,
            fwd[1], fwd[5], fwd[9],  0,
            fwd[2], fwd[6], fwd[10], 0,
            0,      0,      0,       1
        ];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Sagittal Mechanism Basis in Detail Library SketchUp Frame
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__SagittalBasisSu(mRec) {
        var pitchRad   =  22.5 * Math.PI / 180;
        var fallbackU  =  [ 0, Math.cos(pitchRad), Math.sin(pitchRad) ];
        var axisT      =  VghLantern__EncodersRoofVents__SuUnit(mRec.Mech__TrunnionAxisSuVector || [ 1.0, 0.0, 0.0 ]);
        var rawU       =  VghLantern__EncodersRoofVents__SuUnit(mRec.Mech__UpSlopeSuVector || fallbackU);
        var basisU     =  VghLantern__EncodersRoofVents__AddScaled3(rawU, axisT, -VghLantern__EncodersRoofVents__Dot(rawU, axisT));
        if (VghLantern__EncodersRoofVents__Dot(basisU, basisU) < 1e-9) basisU = fallbackU.slice();
        basisU         =  VghLantern__EncodersRoofVents__Norm3(basisU);
        var basisV     =  VghLantern__EncodersRoofVents__Norm3(VghLantern__EncodersRoofVents__Cross(axisT, basisU));
        return { axisT: axisT.slice(), basisU: basisU, basisV: basisV };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Transform Mechanism Sagittal Basis Into Lantern Model mm
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__MechanismFrameModel(M, trunnionSu, closedSu, basisSu) {
        var axisT   =  VghLantern__EncodersRoofVents__Norm3(VghLantern__EncodersRoofVents__ApplyDir(M, basisSu.axisT));
        var rawU    =  VghLantern__EncodersRoofVents__ApplyDir(M, basisSu.basisU);
        var basisU  =  VghLantern__EncodersRoofVents__Norm3(
            VghLantern__EncodersRoofVents__AddScaled3(rawU, axisT, -VghLantern__EncodersRoofVents__Dot(rawU, axisT)));
        var basisV  =  VghLantern__EncodersRoofVents__Norm3(VghLantern__EncodersRoofVents__Cross(axisT, basisU));
        if (VghLantern__EncodersRoofVents__DetBasis(axisT, basisU, basisV) <= 0.999) {
            throw new Error('The roof vent mechanism sagittal basis is not right-handed.');
        }
        return {
            TrunnionPivotMm : VghLantern__EncodersRoofVents__ApplyPoint(M, trunnionSu),
            ClevisClosedMm  : VghLantern__EncodersRoofVents__ApplyPoint(M, closedSu),
            AxisT           : axisT,
            BasisU          : basisU,
            BasisV          : basisV
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build Closed Mechanism Metadata and Per-Part Canonical Poses
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__BuildMechanismKinematics(vent, kin, byUid, pose, settings, Factory) {
        var out  =  { GroupMechanism: null, MechByUid: {} };
        if (!pose || !Array.isArray(pose.Parts)) return out;

        var mechRecs  =  Array.isArray(kin.Kinematics__Mechanisms) ? kin.Kinematics__Mechanisms : [];
        if (mechRecs.length === 0) return out;

        var Require          =  window.VghLantern__AppCore__ConfigLoader;
        var prefixEtr        =  Require.VghLantern__ConfigLoader__RequireString(settings, 'RoofVentMechPrefixEtr',    VENTS_CONFIG_LABEL);
        var prefixManual     =  Require.VghLantern__ConfigLoader__RequireString(settings, 'RoofVentMechPrefixManual', VENTS_CONFIG_LABEL);
        var rolesEtr         =  settings.RoofVentMechRolesEtr    || {};
        var rolesManual      =  settings.RoofVentMechRolesManual || {};
        var rolesEtrLabel    =  VENTS_CONFIG_LABEL + ' -> RoofVentMechRolesEtr';
        var rolesManualLabel =  VENTS_CONFIG_LABEL + ' -> RoofVentMechRolesManual';
        var pivTrunnionName  =  Factory.VghLantern__SketchUpExport__PartFactory__Name('RoofVentPivTrunnion', {});
        var pivClevisName    =  Factory.VghLantern__SketchUpExport__PartFactory__Name('RoofVentPivClevis',   {});
        var M                =  vent.MatrixDetailToModel;
        var posePartByUid    =  {};
        var i, k, pPart;

        for (i = 0; i < pose.Parts.length; i++) {
            pPart  =  pose.Parts[i];
            if (pPart && pPart.Uid) posePartByUid[pPart.Uid] = pPart;
        }

        function stampMechPart(uid, nodeName, canonSu, closedPartSu) {
            if (!uid || !byUid[uid] || !posePartByUid[uid]) return;
            if (posePartByUid[uid].Role === 'SashClevis') return;              // <-- Sash clevis rides inside MOD001 as movingSash
            var canonModel  =  VghLantern__EncodersRoofVents__Mul(M, canonSu);
            if (Math.abs(VghLantern__EncodersRoofVents__Det3(canonModel) - 1) > 1e-6) {
                throw new Error('The roof vent mechanism canonical transform for ' + uid + ' is not a pure rotation.');
            }
            out.MechByUid[uid]  =  {
                Role                   : posePartByUid[uid].Role,
                MechNodeName           : nodeName,
                CanonMatrixModel       : canonModel,
                MechCanonicalTransform : VghLantern__EncodersRoofVents__CanonicalTransformOf(canonModel),
                ClosedPartMatrixSuMm   : closedPartSu || null
            };
        }

        for (i = 0; i < mechRecs.length; i++) {
            var mRec  =  mechRecs[i];
            if (!mRec || !mRec.Mech__Type) continue;

            if (mRec.Mech__Type === 'EtrChainActuatorLinkage') {
                var motorUid  =  mRec.Mech__MotorBodyNodeUid || null;
                var sashUid   =  mRec.Mech__SashBracketNodeUid || null;
                var leadUid   =  mRec.Mech__ChainLeadNodeUid || null;
                var linkUids  =  Array.isArray(mRec.Mech__ChainLinkNodeUids) ? mRec.Mech__ChainLinkNodeUids.slice() : [];
                var hasMotor  =  Boolean(motorUid && byUid[motorUid]);
                var hasSash   =  Boolean(sashUid  && byUid[sashUid]);
                var anyLink   =  false;
                for (k = 0; k < linkUids.length; k++) {
                    if (linkUids[k] && byUid[linkUids[k]]) { anyLink = true; break; }
                }
                if (!hasMotor && !hasSash && !anyLink) continue;

                var perpEccMm      =  isFinite(Number(mRec.Mech__PerpEccentricityMm)) ? Number(mRec.Mech__PerpEccentricityMm) : -11.5;
                var chainPitchMm   =  isFinite(Number(mRec.Mech__ChainPitchMm)) ? Number(mRec.Mech__ChainPitchMm) : 11.5;
                var leadNoseLenMm  =  isFinite(Number(mRec.Mech__LeadNoseLengthMm))
                    ? Number(mRec.Mech__LeadNoseLengthMm)
                    : (leadUid ? 16.5 : 0.0);
                var throatDistMm   =  isFinite(Number(mRec.Mech__ThroatDistMm)) ? Number(mRec.Mech__ThroatDistMm) : 41.5;
                var rearLimitMm    =  isFinite(Number(mRec.Mech__CasingRearLimitMm)) ? Number(mRec.Mech__CasingRearLimitMm) : 33.0;
                var basisSuEtr     =  VghLantern__EncodersRoofVents__SagittalBasisSu(mRec);
                var pinLocalEtr    =  VghLantern__EncodersRoofVents__SuPoint(mRec.Mech__SashPinLocalSuMm || [ 0.0, 0.0, 0.0 ]);

                var trunnionEtr  =  [ 0, 0, 0 ];
                if (Array.isArray(mRec.Mech__TrunnionPivotSuMm)) trunnionEtr = VghLantern__EncodersRoofVents__SuPoint(mRec.Mech__TrunnionPivotSuMm);
                else if (hasMotor) trunnionEtr = VghLantern__EncodersRoofVents__MatOrigin(byUid[motorUid].MatrixSuMm);

                var closedEtr  =  [ 0, 0, 0 ];
                if (hasSash) closedEtr = VghLantern__EncodersRoofVents__ApplyPoint(byUid[sashUid].MatrixSuMm, pinLocalEtr);
                else if (Array.isArray(mRec.Mech__SashClevisClosedSuMm)) closedEtr = VghLantern__EncodersRoofVents__SuPoint(mRec.Mech__SashClevisClosedSuMm);

                var d0       =  VghLantern__EncodersRoofVents__Sub(closedEtr, trunnionEtr);
                var du0Mm    =  VghLantern__EncodersRoofVents__Dot(d0, basisSuEtr.basisU);
                var dv0Mm    =  VghLantern__EncodersRoofVents__Dot(d0, basisSuEtr.basisV);
                var dist0Mm  =  Math.hypot(du0Mm, dv0Mm);
                var sinArg0  =  Math.max(-1.0, Math.min(1.0, (-perpEccMm) / Math.max(1e-6, dist0Mm)));
                var psi0Rad  =  Math.atan2(dv0Mm, du0Mm) + Math.asin(sinArg0);
                var dChain0  =  VghLantern__EncodersRoofVents__Norm3(
                    VghLantern__EncodersRoofVents__AddScaled3(
                        VghLantern__EncodersRoofVents__Scale3(basisSuEtr.basisU, Math.cos(psi0Rad)),
                        basisSuEtr.basisV,
                        Math.sin(psi0Rad)));
                var nPerp0    =  VghLantern__EncodersRoofVents__Norm3(VghLantern__EncodersRoofVents__Cross(basisSuEtr.axisT, dChain0));
                var yThroat0  =  [ -nPerp0[0], -nPerp0[1], -nPerp0[2] ];
                var basisEtr0 =  { X: basisSuEtr.axisT.slice(), Y: yThroat0, Z: dChain0 };

                var motorLat  =  hasMotor
                    ? VghLantern__EncodersRoofVents__Dot(
                        VghLantern__EncodersRoofVents__Sub(VghLantern__EncodersRoofVents__MatOrigin(byUid[motorUid].MatrixSuMm), trunnionEtr),
                        basisSuEtr.axisT)
                    : 0.0;
                var casingPos0  =  VghLantern__EncodersRoofVents__AddScaled3(trunnionEtr, basisSuEtr.axisT, motorLat);
                var localInv    =  VghLantern__EncodersRoofVents__EtrLocalInvSu(mRec);
                var frameEtr    =  VghLantern__EncodersRoofVents__MechanismFrameModel(M, trunnionEtr, closedEtr, basisSuEtr);

                if (!out.GroupMechanism) {
                    out.GroupMechanism  =  {
                        Type                 : 'EtrChainActuatorLinkage',
                        MechId               : mRec.Mech__Id || 'MECH-RV-ETR',
                        PivTrunnionName      : pivTrunnionName,
                        PivClevisName        : pivClevisName,
                        TrunnionPivotMm      : frameEtr.TrunnionPivotMm,
                        AxisT                : frameEtr.AxisT,
                        BasisU               : frameEtr.BasisU,
                        BasisV               : frameEtr.BasisV,
                        ClevisClosedMm       : frameEtr.ClevisClosedMm,
                        PerpEccentricityMm   : perpEccMm,
                        ChainPitchMm         : chainPitchMm,
                        LeadNoseLengthMm     : leadNoseLenMm,
                        ThroatDistMm         : throatDistMm,
                        CasingRearLimitMm    : rearLimitMm,
                        MotorLateralOffsetMm : motorLat
                    };
                }

                var roleCasing     =  Require.VghLantern__ConfigLoader__RequireString(rolesEtr, 'Casing',    rolesEtrLabel);
                var roleLeadNose   =  Require.VghLantern__ConfigLoader__RequireString(rolesEtr, 'LeadNose',  rolesEtrLabel);
                var roleChainLink  =  Require.VghLantern__ConfigLoader__RequireString(rolesEtr, 'ChainLink', rolesEtrLabel);

                if (hasMotor) {
                    stampMechPart(
                        motorUid,
                        prefixEtr + roleCasing,
                        VghLantern__EncodersRoofVents__PartMatrixSu(basisEtr0, casingPos0, null, null),
                        VghLantern__EncodersRoofVents__PartMatrixSu(basisEtr0, casingPos0, byUid[motorUid].Scale, localInv));
                }
                if (leadUid && byUid[leadUid]) {
                    stampMechPart(
                        leadUid,
                        prefixEtr + roleLeadNose,
                        VghLantern__EncodersRoofVents__PartMatrixSu(basisEtr0, closedEtr, null, null),
                        VghLantern__EncodersRoofVents__PartMatrixSu(basisEtr0, closedEtr, byUid[leadUid].Scale, localInv));
                }
                for (k = 0; k < linkUids.length; k++) {
                    var linkUid  =  linkUids[k];
                    if (!linkUid || !byUid[linkUid]) continue;
                    var distRearMm  =  leadNoseLenMm + (k + 1) * chainPitchMm;
                    var posK        =  VghLantern__EncodersRoofVents__AddScaled3(closedEtr, dChain0, -distRearMm);
                    stampMechPart(
                        linkUid,
                        prefixEtr + roleChainLink + '__' + VghLantern__EncodersRoofVents__Pad2(k + 1),
                        VghLantern__EncodersRoofVents__PartMatrixSu(basisEtr0, posK, null, null),
                        VghLantern__EncodersRoofVents__PartMatrixSu(basisEtr0, posK, byUid[linkUid].Scale, localInv));
                }

            } else if (mRec.Mech__Type === 'ManualScrewjackLinkage') {
                var baseUid     =  mRec.Mech__BaseGimbalNodeUid || null;
                var barrelUid   =  mRec.Mech__OuterBarrelNodeUid || mRec.Mech__SwivelBarrelNodeUid || null;
                var spindleUid  =  mRec.Mech__ThreadedSpindleNodeUid || mRec.Mech__ThreadedRodNodeUid || null;
                var innerUid    =  mRec.Mech__InnerSpindleNodeUid || mRec.Mech__InnerRodNodeUid || null;
                var headUid     =  mRec.Mech__SwivelHeadNodeUid || mRec.Mech__UpperSwivelHeadNodeUid || null;
                var clevisUid   =  mRec.Mech__SashClevisNodeUid || mRec.Mech__SashBracketNodeUid || null;

                var hasBase     =  Boolean(baseUid    && byUid[baseUid]);
                var hasBarrel   =  Boolean(barrelUid  && byUid[barrelUid]);
                var hasSpindle  =  Boolean(spindleUid && byUid[spindleUid]);
                var hasInner    =  Boolean(innerUid   && byUid[innerUid]);
                var hasHead     =  Boolean(headUid    && byUid[headUid]);
                var hasClevis   =  Boolean(clevisUid  && byUid[clevisUid]);
                if (!hasBarrel && !hasSpindle && !hasInner && !hasHead && !hasClevis) continue;

                var threadLead  =  (isFinite(Number(mRec.Mech__ThreadLeadMm)) && Number(mRec.Mech__ThreadLeadMm) > 0)
                    ? Number(mRec.Mech__ThreadLeadMm) : 2.0;
                var stage1Frac  =  isFinite(Number(mRec.Mech__Stage1Fraction)) ? Number(mRec.Mech__Stage1Fraction) : 0.50;
                var stage2Frac  =  isFinite(Number(mRec.Mech__Stage2Fraction)) ? Number(mRec.Mech__Stage2Fraction) : (1.0 - stage1Frac);
                var basisSuMan  =  VghLantern__EncodersRoofVents__SagittalBasisSu(mRec);
                var pinLocalMan =  VghLantern__EncodersRoofVents__SuPoint(
                    mRec.Mech__SashPivotLocalSuMm || mRec.Mech__SashPinLocalSuMm || [ 0.0, 0.0, 0.0 ]);

                var trunnionMan  =  [ 0, 0, 0 ];
                var rawTrun      =  mRec.Mech__BasePivotSuMm || mRec.Mech__TrunnionPivotSuMm;
                if (Array.isArray(rawTrun)) trunnionMan = VghLantern__EncodersRoofVents__SuPoint(rawTrun);
                else if (hasBarrel) trunnionMan = VghLantern__EncodersRoofVents__MatOrigin(byUid[barrelUid].MatrixSuMm);
                else if (hasBase)   trunnionMan = VghLantern__EncodersRoofVents__MatOrigin(byUid[baseUid].MatrixSuMm);

                var closedMan  =  [ 0, 0, 0 ];
                if (hasClevis) closedMan = VghLantern__EncodersRoofVents__ApplyPoint(byUid[clevisUid].MatrixSuMm, pinLocalMan);
                else if (Array.isArray(mRec.Mech__SashClevisClosedSuMm)) closedMan = VghLantern__EncodersRoofVents__SuPoint(mRec.Mech__SashClevisClosedSuMm);

                var vecM        =  VghLantern__EncodersRoofVents__Sub(closedMan, trunnionMan);
                var closedLen   =  Math.max(1e-6, VghLantern__EncodersRoofVents__Len(vecM));
                var uHat0       =  VghLantern__EncodersRoofVents__Scale3(vecM, 1 / closedLen);
                var zBarrel0    =  VghLantern__EncodersRoofVents__Norm3(VghLantern__EncodersRoofVents__Cross(basisSuMan.axisT, uHat0));
                var barrelBas0  =  { X: basisSuMan.axisT.slice(), Y: uHat0.slice(), Z: zBarrel0 };
                var barrelLat   =  hasBarrel
                    ? VghLantern__EncodersRoofVents__Dot(
                        VghLantern__EncodersRoofVents__Sub(VghLantern__EncodersRoofVents__MatOrigin(byUid[barrelUid].MatrixSuMm), trunnionMan),
                        basisSuMan.axisT)
                    : 0.0;
                var barrelPos0  =  VghLantern__EncodersRoofVents__AddScaled3(trunnionMan, basisSuMan.axisT, barrelLat);
                var frameMan    =  VghLantern__EncodersRoofVents__MechanismFrameModel(M, trunnionMan, closedMan, basisSuMan);

                if (!out.GroupMechanism) {
                    out.GroupMechanism  =  {
                        Type                  : 'ManualScrewjackLinkage',
                        MechId                : mRec.Mech__Id || 'MECH-RV-MANUAL',
                        PivTrunnionName       : pivTrunnionName,
                        PivClevisName         : pivClevisName,
                        TrunnionPivotMm       : frameMan.TrunnionPivotMm,
                        AxisT                 : frameMan.AxisT,
                        BasisU                : frameMan.BasisU,
                        BasisV                : frameMan.BasisV,
                        ClevisClosedMm        : frameMan.ClevisClosedMm,
                        ClosedLengthMm        : closedLen,
                        ThreadLeadMm          : threadLead,
                        Stage1Fraction        : stage1Frac,
                        Stage2Fraction        : stage2Frac,
                        BarrelLateralOffsetMm : barrelLat,
                        HasInnerStage         : hasInner
                    };
                }

                var roleBarrel   =  Require.VghLantern__ConfigLoader__RequireString(rolesManual, 'Barrel',       rolesManualLabel);
                var roleOuter    =  Require.VghLantern__ConfigLoader__RequireString(rolesManual, 'OuterSpindle', rolesManualLabel);
                var roleInner    =  Require.VghLantern__ConfigLoader__RequireString(rolesManual, 'InnerSpindle', rolesManualLabel);
                var roleHead     =  Require.VghLantern__ConfigLoader__RequireString(rolesManual, 'SwivelHead',   rolesManualLabel);

                if (hasBarrel) {
                    stampMechPart(
                        barrelUid,
                        prefixManual + roleBarrel,
                        VghLantern__EncodersRoofVents__PartMatrixSu(barrelBas0, barrelPos0, null, null),
                        null);
                }
                if (hasSpindle) {
                    stampMechPart(
                        spindleUid,
                        prefixManual + roleOuter,
                        VghLantern__EncodersRoofVents__PartMatrixSu(barrelBas0, closedMan, null, null),
                        null);
                }
                if (hasInner) {
                    stampMechPart(
                        innerUid,
                        prefixManual + roleInner,
                        VghLantern__EncodersRoofVents__PartMatrixSu(barrelBas0, closedMan, null, null),
                        null);
                }
                if (hasHead) {
                    stampMechPart(
                        headUid,
                        prefixManual + roleHead,
                        VghLantern__EncodersRoofVents__PartMatrixSu(barrelBas0, closedMan, null, null),
                        null);
                }
            }
        }
        return out;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Select the Primary Hinge Joint and Build GroupInteraction
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__BuildInteraction(vent, groupName, kin, byUid, pose, settings, Factory) {
        var Require             =  window.VghLantern__AppCore__ConfigLoader;
        var includeHiddenLinks  =  Require.VghLantern__ConfigLoader__RequireBoolean(
            settings, 'IncludeHiddenMechanismLinks', VENTS_CONFIG_LABEL);
        var joints              =  Array.isArray(kin.Kinematics__Joints) ? kin.Kinematics__Joints : [];
        var mechRecs            =  Array.isArray(kin.Kinematics__Mechanisms) ? kin.Kinematics__Mechanisms : [];
        var drivers             =  {};
        var primaryJoint        =  null;
        var i, jRec;

        for (i = 0; i < mechRecs.length; i++) {
            if (!mechRecs[i]) continue;
            if (mechRecs[i].Mech__LatchJointId) drivers[mechRecs[i].Mech__LatchJointId] = true;
            if (mechRecs[i].Mech__ClampJointId) drivers[mechRecs[i].Mech__ClampJointId] = true;
        }
        for (i = 0; i < joints.length; i++) {
            jRec  =  joints[i];
            if (!jRec || jRec.Joint__IsVirtual === true) continue;
            if (jRec.Joint__Id && drivers[jRec.Joint__Id]) continue;
            primaryJoint  =  jRec;
            break;
        }
        if (!primaryJoint) {
            return { GroupInteraction: null, MechByUid: {}, IncludeHiddenLinks: includeHiddenLinks };
        }

        var M            =  vent.MatrixDetailToModel;
        var pivotSu      =  VghLantern__EncodersRoofVents__SuPoint(primaryJoint.Joint__PivotPointSuMm || [ 0, 0, 0 ]);
        var axisSu       =  VghLantern__EncodersRoofVents__SuUnit(primaryJoint.Joint__AxisSuVector || [ -1, 0, 0 ]);
        var maxAngleDeg  =  isFinite(Number(primaryJoint.Joint__MaxAngleDeg)) ? Number(primaryJoint.Joint__MaxAngleDeg) : 17.5;
        var pitchDeg     =  (vent.DetailParams && typeof vent.DetailParams.PitchDeg === 'number') ? vent.DetailParams.PitchDeg : 22.5;
        var pitchRad     =  pitchDeg * Math.PI / 180;

        var hingePivotMm   =  VghLantern__EncodersRoofVents__ApplyPoint(M, pivotSu);
        var hingeAxisUnit  =  VghLantern__EncodersRoofVents__Norm3(VghLantern__EncodersRoofVents__ApplyDir(M, axisSu));
        var rawDownSlope   =  VghLantern__EncodersRoofVents__ApplyDir(M, [ 0, -Math.cos(pitchRad), -Math.sin(pitchRad) ]);
        var downSlopeUnit  =  VghLantern__EncodersRoofVents__Norm3(
            VghLantern__EncodersRoofVents__AddScaled3(
                rawDownSlope,
                hingeAxisUnit,
                -VghLantern__EncodersRoofVents__Dot(rawDownSlope, hingeAxisUnit)));
        var outwardNormalUnit  =  VghLantern__EncodersRoofVents__Norm3(
            VghLantern__EncodersRoofVents__Cross(hingeAxisUnit, downSlopeUnit));

        if (VghLantern__EncodersRoofVents__DetBasis(downSlopeUnit, outwardNormalUnit, hingeAxisUnit) <= 0.999) {
            throw new Error('The roof vent hinge basis for ' + vent.Id + ' is not right-handed.');
        }

        var angleToken     =  VghLantern__EncodersRoofVents__AngleToken(maxAngleDeg);
        var modName        =  Factory.VghLantern__SketchUpExport__PartFactory__Name('RoofVentSashMod',   { AngleToken: angleToken });
        var kerbGroupName  =  Factory.VghLantern__SketchUpExport__PartFactory__Name('RoofVentKerbGroup', {});
        var rotName        =  Factory.VghLantern__SketchUpExport__PartFactory__Name('RoofVentRotGroup',  {});
        var mechKin        =  VghLantern__EncodersRoofVents__BuildMechanismKinematics(vent, kin, byUid, pose, settings, Factory);

        return {
            IncludeHiddenLinks : includeHiddenLinks,
            MechByUid          : mechKin.MechByUid,
            GroupInteraction   : {
                AdrName           : groupName,
                ModName           : modName,
                KerbGroupName     : kerbGroupName,
                RotName           : rotName,
                JointId           : primaryJoint.Joint__Id || '',
                OpeningAngleDeg   : maxAngleDeg,
                AngleToken        : angleToken,
                HingePivotMm      : hingePivotMm,
                HingeAxisUnit     : hingeAxisUnit,
                DownSlopeUnit     : downSlopeUnit,
                OutwardNormalUnit : outwardNormalUnit,
                HingeSpanMm       : vent.WidthAcrossOuterBarCentresMm,
                OpenerType        : (vent.DetailParams && vent.DetailParams.OpenerType) || vent.OpenerType || '',
                Mechanism         : mechKin.GroupMechanism
            }
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | One Vent
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Encode One Placed Vent's Parts
    // ------------------------------------------------------------
    // pose is PoseVentSuMm's answer for this vent's resolve, or null (no
    // mechanism module): each leaf then takes the pose's matrix, and a leaf the
    // rig hides at that pose is left out. A leaf the pose does not name is a
    // broken contract, so it stops the vent rather than fall back to its
    // stored place.
    function VghLantern__EncodersRoofVents__EncodeVent(vent, resolved, pose, ctx, out) {
        var Factory   =  VghLantern__EncodersRoofVents__Factory();
        var settings  =  ctx.Settings;
        var byUid     =  {};
        var targets   =  {};
        var i, node;

        for (i = 0; i < resolved.Nodes.length; i++) {
            node  =  resolved.Nodes[i];
            byUid[node.Uid]  =  node;
        }

        var asmDoc  =  resolved.AssemblyDoc || resolved.Record || {};
        var kin     =  asmDoc.DetailAssembly__Record__Kinematics || {};
        var joints  =  Array.isArray(kin.Kinematics__Joints) ? kin.Kinematics__Joints : [];
        for (i = 0; i < joints.length; i++) {
            if (joints[i] && joints[i].Joint__TargetNodeUid) targets[joints[i].Joint__TargetNodeUid] = true;
        }

        var sideName     =  VghLantern__EncodersRoofVents__SideName(vent.Side, settings);
        var groupName    =  Factory.VghLantern__SketchUpExport__PartFactory__Name('RoofVentGroup',
            { Side: sideName, Index: vent.IndexOnSide, Id: vent.Id });
        var interaction  =  VghLantern__EncodersRoofVents__BuildInteraction(
            vent, groupName, kin, byUid, pose, settings, Factory);
        var stamp        =  resolved.VersionStamp || {};
        var first        =  true;
        var leaf, leafMatrix, posed, linear, placeMatrix, def, tagKey, record, partName;
        var underJoint, mechInfo, hiddenClosedRuntime, interactionRole;

        for (i = 0; i < resolved.Leaves.length; i++) {
            leaf  =  resolved.Leaves[i];
            if (!leaf.Geometry3d || leaf.GeometrySource === 'GlbLean' || leaf.GeometrySource === 'GlbPair' ||
                leaf.GeometrySource === 'None') {
                ctx.Stats.NoInlineGeometry++;
                continue;
            }

            mechInfo             =  interaction.MechByUid[leaf.Uid] || null;
            hiddenClosedRuntime  =  false;
            leafMatrix           =  leaf.MatrixSuMm;
            if (pose) {
                posed  =  pose.Nodes ? pose.Nodes[leaf.Uid] : null;
                if (!posed || !Array.isArray(posed.MatrixSuMm) || posed.MatrixSuMm.length !== 16) {
                    throw new Error('The Detail Library pose names no matrix for ' + leaf.Uid + '.');
                }
                if (posed.Visible === false) {
                    ctx.Stats.HiddenByMechanism++;
                    if (interaction.IncludeHiddenLinks && mechInfo && Array.isArray(mechInfo.ClosedPartMatrixSuMm)) {
                        leafMatrix           =  mechInfo.ClosedPartMatrixSuMm;
                        hiddenClosedRuntime  =  true;
                    } else {
                        continue;
                    }
                } else {
                    leafMatrix  =  posed.MatrixSuMm;
                }
            }

            linear       =  VghLantern__EncodersRoofVents__IsRigid(leafMatrix) ? null : leafMatrix;
            placeMatrix  =  VghLantern__EncodersRoofVents__Mul(vent.MatrixDetailToModel,
                linear ? VghLantern__EncodersRoofVents__TranslationOf(leafMatrix) : leafMatrix);
            if (linear) ctx.Stats.BakedParts++;

            def  =  VghLantern__EncodersRoofVents__DefinitionFor(leaf, linear, ctx);
            if (!def) { ctx.Stats.EmptyParts++; continue; }

            underJoint       =  VghLantern__EncodersRoofVents__UnderJoint(leaf.Uid, byUid, targets);
            interactionRole  =  mechInfo ? 'mechanism' : (underJoint ? 'movingSash' : 'fixedKerb');
            tagKey           =  VghLantern__EncodersRoofVents__TagFor(leaf, def.DominantSource, underJoint, settings);
            partName         =  Factory.VghLantern__SketchUpExport__PartFactory__Name('RoofVentPart',
                { ValeId: leaf.ValeId || leaf.RefValeId, Label: leaf.Label || leaf.Uid });

            var options  =  {
                Name            : partName,
                TagKey          : tagKey,
                MaterialKey     : def.MaterialKey || null,
                AxisDecimals    : settings.AxisDecimals,
                GroupKey        : vent.Id,
                GroupName       : groupName,
                InteractionRole : interactionRole,
                Attributes      : {
                    ElementType    : VghLantern__EncodersRoofVents__ElementTypeFor(tagKey, settings),
                    PartRole       : PART_ROLE,
                    VentId         : vent.Id,
                    ValeId         : leaf.ValeId || '',
                    RefValeId      : leaf.RefValeId || '',
                    AssetId        : leaf.AssetId || '',
                    DetailNodeUid  : leaf.Uid,
                    NodeLabel      : leaf.Label || '',
                    GeometrySource : leaf.GeometrySource || ''
                }
            };
            if (mechInfo) {
                options.MechNodeName            =  mechInfo.MechNodeName;
                options.MechCanonicalTransform  =  mechInfo.MechCanonicalTransform;
                options.HiddenClosedRuntime     =  hiddenClosedRuntime;
            }
            if (first) {
                options.GroupAttributes  =  {
                    ElementType                  : 'Structural',
                    PartRole                     : 'roofVent',
                    VentId                       : vent.Id,
                    Side                         : sideName,
                    IndexOnSide                  : vent.IndexOnSide,
                    SlopeKey                     : vent.SlopeKey || '',
                    Bays                         : vent.Bays,
                    WidthAcrossOuterBarCentresMm : vent.WidthAcrossOuterBarCentresMm,
                    IntoEaves                    : vent.IntoEaves === true,
                    OpenerType                   : (vent.DetailParams && vent.DetailParams.OpenerType) || '',
                    DetailParams                 : JSON.stringify(vent.DetailParams || {}),
                    DetailLibraryValeId          : stamp.ValeId || ctx.Env3d.Runtime.AssemblyValeId || '',
                    DetailLibraryContentSha256   : stamp.ContentSha256 || '',
                    DetailLibraryApprovedOn      : stamp.ApprovedOn || '',
                    DetailLibraryStatus          : stamp.Status || ''
                };
                if (interaction.GroupInteraction) {
                    options.GroupInteraction  =  interaction.GroupInteraction;
                }
                first  =  false;
            }

            record  =  Factory.VghLantern__SketchUpExport__PartFactory__Instance(def.Key,
                VghLantern__EncodersRoofVents__TransformOf(placeMatrix), options);
            if (record) out.push(record);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Encoder
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Empty Answer (Nothing Asked For)
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__Nothing() {
        return { Emit: false, Parts: [], Definitions: [], Materials: [], Tags: [], Attributes: null };
    }
    // ------------------------------------------------------------


    // FUNCTION | Encode Every Placed Roof Vent
    // ------------------------------------------------------------
    // @param skeleton  The solved skeleton (passed to the solve, POST 09)
    // @param barSet    The solved bar set (passed to the solve, POST 09)
    // @param lantern   The lantern being exported
    // @param warnings  The payload's warnings list, appended to
    // @return          { Emit, Parts, Definitions, Materials, Tags, Attributes }
    //                  Emit false: the lantern asks for no vent, write nothing.
    //                  Emit true with no parts: vents were asked for and could
    //                  not be built; the warnings say why.
    async function VghLantern__SketchUpExport__Encoders__RoofVents(skeleton, barSet, lantern, warnings) {
        var Placement  =  window[PLACEMENT_GLOBAL];
        if (!Placement || typeof Placement.VghLantern__RoofVentPlacement__IsVentRequested !== 'function') {
            return VghLantern__EncodersRoofVents__Nothing();
        }
        if (!Placement.VghLantern__RoofVentPlacement__IsVentRequested(lantern)) {
            return VghLantern__EncodersRoofVents__Nothing();               // <-- No vent: never touch the Detail Library
        }

        var settings  =  VghLantern__EncodersRoofVents__Settings();
        var answer    =  { Emit: true, Parts: [], Definitions: [], Materials: [], Tags: [], Attributes: null };
        if (!settings) {
            warnings.push('[' + VENTS_CONFIG_LABEL + ' is missing] ');      // <-- No Notices to read: name the block, as Notice() names a key
            return answer;
        }
        answer.Tags   =  Array.isArray(settings.Tags) ? settings.Tags.slice() : [];

        // THE SOLVE | Always with the skeleton and bar set (POST 09: the solve's
        // own bar set may differ while the transom fix is pending).
        // Only when the rules are missing: a load when they are already in hand
        // (a Node host gives them by UseRecord, with no API to fetch from) would
        // fetch again, and a failed fetch clears the good rules.
        var Rules  =  window[RULES_GLOBAL];
        if (Rules && typeof Rules.VghLantern__RoofVentRulesLoader__LoadRules === 'function' &&
            !(typeof Rules.VghLantern__RoofVentRulesLoader__GetRules === 'function' && Rules.VghLantern__RoofVentRulesLoader__GetRules())) {
            await Rules.VghLantern__RoofVentRulesLoader__LoadRules();
        }
        var solve  =  Placement.VghLantern__RoofVentPlacement__Solve(lantern, skeleton, barSet);
        var i;

        if (!solve.RulesLoaded) {
            warnings.push(VghLantern__EncodersRoofVents__Notice(settings, 'RulesUnavailable'));
            return answer;
        }
        for (i = 0; i < solve.Errors.length; i++) {
            warnings.push(VghLantern__EncodersRoofVents__Notice(settings, 'BlockedPrefix') + VghLantern__EncodersRoofVents__MessageText(solve.Errors[i]));
        }
        for (i = 0; i < solve.Warnings.length; i++) {
            warnings.push(VghLantern__EncodersRoofVents__Notice(settings, 'WarningPrefix') + VghLantern__EncodersRoofVents__MessageText(solve.Warnings[i]));
        }
        if (solve.Errors.length > 0) return answer;
        if (solve.Vents.length === 0) {
            // A vent asked for but none placed, with no error: the solve's R8 pyramid
            // (no ridge) or a lantern too small for a bay. Say so, or the export looks
            // as if the vent was forgotten. Words follow the editor's pyramid note.
            warnings.push(VghLantern__EncodersRoofVents__Notice(settings, solve.IsPyramid ? 'PyramidNoVent' : 'NoVentsPlaced'));
            return answer;
        }

        // THE DETAIL LIBRARY | Config, runtime, then one resolve per distinct
        // DetailParams. Vents differ when only one carries the rain sensor and
        // control (ShowSensorsAndControl), so a lantern often needs two.
        var env3d, host;
        try {
            env3d  =  await VghLantern__EncodersRoofVents__LoadEnv3d(settings);
            host   =  await VghLantern__EncodersRoofVents__Host(env3d, settings);
        } catch (loadError) {
            console.warn(LOG_PREFIX + 'Roof vent runtime unavailable:', loadError);
            warnings.push(VghLantern__EncodersRoofVents__Notice(settings, 'RuntimeUnavailable'));
            return answer;
        }

        // THE EXCLUSIONS | One home, the 3D vent config's Runtime block, so the 3D
        // View, the drawings and SketchUp leave out the same parts. Node uids (D25:
        // the host context group, whose foams share ids with the sash's) go with
        // their whole subtree; ids and prefixes match each node's base Vale ID.
        var runtime  =  env3d.Runtime;
        var Lists    =  window.VghLantern__AppCore__ConfigLoader;
        var exLabel  =  settings.Env3dConfigPath + ' -> Runtime';
        var exclude  =  {
            RefPrefixes : Lists.VghLantern__ConfigLoader__RequireArray(runtime, 'ExcludeRefPrefixes', exLabel).slice(),
            ValeIds     : Lists.VghLantern__ConfigLoader__RequireArray(runtime, 'ExcludeValeIds',     exLabel).slice(),
            NodeUids    : Lists.VghLantern__ConfigLoader__RequireArray(runtime, 'ExcludeNodeUids',    exLabel).slice()
        };
        var detTol   =  window.VghLantern__AppCore__ConfigLoader.VghLantern__ConfigLoader__RequireNumber(
            env3d.Placement, 'DeterminantTolerance', settings.Env3dConfigPath + ' -> Placement');
        var ctx      =  {
            Settings        : settings,
            Env3d           : env3d,
            Lantern         : lantern,
            Vent            : null,
            Rows            : {},
            KeyCache        : {},
            GeometryCache   : new Map(),
            DefinitionCache : new Map(),
            Definitions     : {},
            DefinitionOrder : [],
            SsotLanternKeys : VghLantern__EncodersRoofVents__SsotLanternKeys(),
            Stats           : { NoInlineGeometry: 0, BakedParts: 0, EmptyParts: 0, FallbackClusters: 0, EdgesMissed: 0, HiddenByMechanism: 0 }
        };
        // THE POSE | One opening for every vent, from the config (D42). The
        // runtime's march poses each resolve once; without the module the vents
        // go out as stored and the export says so.
        var poseAngle  =  window.VghLantern__AppCore__ConfigLoader.VghLantern__ConfigLoader__RequireNumber(
            settings, 'ExportPoseAngleDeg', VENTS_CONFIG_LABEL);
        var canPose    =  typeof host.PoseVentSuMm === 'function';
        var poses      =  {};
        var unposed    =  0;
        var pose;
        var resolves  =  {};
        var stamp     =  null;
        var built     =  0;
        var vent, paramsKey, resolved, det;

        for (i = 0; i < solve.Vents.length; i++) {
            vent  =  solve.Vents[i];
            det   =  Array.isArray(vent.MatrixDetailToModel) ? VghLantern__EncodersRoofVents__Det3(vent.MatrixDetailToModel) : 0;
            if (Math.abs(det - 1) > detTol) {
                warnings.push(VghLantern__EncodersRoofVents__Notice(settings, 'BadMatrixPrefix') + vent.Id);
                continue;
            }

            paramsKey  =  JSON.stringify(vent.DetailParams || {});
            try {
                if (!resolves[paramsKey]) {
                    resolves[paramsKey]  =  VghLantern__EncodersRoofVents__Resolve(host, runtime, settings, vent, exclude);
                }
                resolved  =  await resolves[paramsKey];
            } catch (resolveError) {
                console.warn(LOG_PREFIX + 'Roof vent ' + vent.Id + ' could not be resolved:', resolveError);
                warnings.push(VghLantern__EncodersRoofVents__Notice(settings, 'ResolveFailedPrefix') + vent.Id);
                continue;
            }

            pose  =  null;
            if (canPose) {
                try {
                    if (!(paramsKey in poses)) poses[paramsKey]  =  host.PoseVentSuMm(resolved, poseAngle) || null;
                    pose  =  poses[paramsKey];
                } catch (poseError) {
                    console.warn(LOG_PREFIX + 'Roof vent ' + vent.Id + ' could not be posed:', poseError);
                    warnings.push(VghLantern__EncodersRoofVents__Notice(settings, 'PoseFailedPrefix') + vent.Id);
                    continue;
                }
            }
            if (!pose) unposed++;

            ctx.Vent      =  vent;
            ctx.KeyCache  =  {};                                             // <-- Finishes are per vent in principle
            stamp         =  stamp || resolved.VersionStamp || null;
            var partsBefore  =  answer.Parts.length;
            try {
                VghLantern__EncodersRoofVents__EncodeVent(vent, resolved, pose, ctx, answer.Parts);
            } catch (encodeError) {
                answer.Parts.length  =  partsBefore;                          // <-- None of a half-written vent
                console.warn(LOG_PREFIX + 'Roof vent ' + vent.Id + ' could not be posed:', encodeError);
                warnings.push(VghLantern__EncodersRoofVents__Notice(settings, 'PoseFailedPrefix') + vent.Id);
                continue;
            }
            built++;
        }

        if (unposed > 0) {
            warnings.push(VghLantern__EncodersRoofVents__Notice(settings, 'PoseUnavailable'));
        }

        if (ctx.Stats.NoInlineGeometry > 0) {
            warnings.push(ctx.Stats.NoInlineGeometry + ' roof vent part(s) came without inline geometry and were left out.');
        }
        if (ctx.Stats.FallbackClusters > 0) {
            console.warn(LOG_PREFIX + ctx.Stats.FallbackClusters + ' roof vent face cluster(s) written as triangles.');
        }

        answer.Definitions  =  ctx.DefinitionOrder.map(function(key) { return ctx.Definitions[key]; });
        answer.Materials    =  Object.keys(ctx.Rows).map(function(key) { return ctx.Rows[key]; });
        answer.Attributes   =  {
            PartRole                   : 'roofVents',
            VentCount                  : built,
            OpenerType                 : solve.OpenerType || '',
            DetailLibraryValeId        : (stamp && stamp.ValeId) || runtime.AssemblyValeId || '',
            DetailLibraryContentSha256 : (stamp && stamp.ContentSha256) || '',
            DetailLibraryApprovedOn    : (stamp && stamp.ApprovedOn) || '',
            DetailLibraryStatus        : (stamp && stamp.Status) || '',
            ExcludedRefPrefixes        : exclude.RefPrefixes.join(','),
            ExcludedValeIds            : exclude.ValeIds.join(','),
            ExcludedNodeUids           : exclude.NodeUids.join(','),
            FallbackFaceClusters       : ctx.Stats.FallbackClusters,
            BakedParts                 : ctx.Stats.BakedParts,
            MechanismPoseAngleDeg      : unposed > 0 ? '' : poseAngle,
            PartsHiddenByMechanism     : ctx.Stats.HiddenByMechanism
        };
        return answer;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Fetch and Resolve 44_3001 for One Vent's DetailParams
    // ------------------------------------------------------------
    // The exclusions go twice, as the runtime contract asks (section 10): to the
    // fetch, so the left out parts never travel, and to the resolve, so a
    // bundle from anywhere else still leaves them out.
    async function VghLantern__EncodersRoofVents__Resolve(host, runtime, settings, vent, exclude) {
        var params   =  vent.DetailParams || {};
        var Require  =  window.VghLantern__AppCore__ConfigLoader;
        var bundle   =  await host.FetchBundle(runtime.AssemblyValeId, {
            baseUrl            : runtime.DetailLibraryBaseUrl,
            opener             : params.OpenerType || '',
            lean               : Require.VghLantern__ConfigLoader__RequireBoolean(settings, 'LeanBundle', VENTS_CONFIG_LABEL),
            includeUnderReview : Require.VghLantern__ConfigLoader__RequireBoolean(runtime, 'IncludeUnderReview', settings.Env3dConfigPath + ' -> Runtime'),
            exclude            : exclude
        });
        var resolveParams  =  Object.assign({}, params, { Exclude: exclude, IncludeEdgeLines: true });
        var resolved       =  host.ResolveDetailSuMm(bundle, resolveParams);
        if (!resolved || !Array.isArray(resolved.Leaves) || !Array.isArray(resolved.Nodes)) {
            throw new Error('The Detail Library resolve returned no parts for ' + runtime.AssemblyValeId + '.');
        }
        return resolved;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Solve Message as Text
    // ------------------------------------------------------------
    function VghLantern__EncodersRoofVents__MessageText(message) {
        if (!message) return '';
        if (typeof message === 'string') return message;
        return message.Message || message.Text || message.Code || JSON.stringify(message);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__SketchUpExport__Encoders__RoofVents : VghLantern__SketchUpExport__Encoders__RoofVents
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__SketchUpExport__Encoders__RoofVents  =  VghLantern__SketchUpExport__Encoders__RoofVents;
