// =============================================================================
// VALEVISION DETAIL LIBRARY - SECTION BAKE TO 2D
// =============================================================================
//
// FILE       : Na__DetailLibrary__SectionBake2d__.js
// NAMESPACE  : Na__DlSectionBake
// MODULE     : MathUtils - Slice the Loaded 3D Detail Into a 2D Section
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Cut every mesh of the open detail with one plane and return
//              the cut lines in section millimetres, part by part, so a
//              drawing (a configurator card, a diagram) can be traced from the
//              real model rather than drawn by eye
// CREATED    : 08-Dec-2026
//
// DESCRIPTION:
// - Adam, 08-Dec-2026: "figure out a way to bake the 3d sections to 2d for
//   tracing in a simplified graphical 2d way". The roof vent opener cards were
//   the first job: the ETR and manual vents cut through the opener.
// - Plain arithmetic on each mesh's position buffer and matrixWorld: no
//   three.js import, so the module stays outside the single-engine boundary.
// - Plane: an axis of the THREE.js world ('X', 'Y' or 'Z') at a world
//   position in metres. The returned 2D frame looks along +axis:
//     X cut -> u = -Z (SketchUp +Y, depth), v = +Y (up)
//     Y cut -> u = +X, v = -Z (plan, SketchUp +Y up the page)
//     Z cut -> u = +X, v = +Y (elevation)
//   all in millimetres, rounded to 0.01.
// - Each part (the detail node that owns the mesh) returns its segments,
//   chained into polylines where ends meet, with its label and Vale code.
// - Read only. Called from the MCP bridge (bakeSection2d), never by the UI.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Constants
// -----------------------------------------------------------------------------

    const Na__DlSectionBake__M_TO_MM   = 1000.0;
    const Na__DlSectionBake__JOIN_MM   = 0.05;                                 // <-- Ends this close chain into one polyline
    const Na__DlSectionBake__AXIS_IDX  = { X : 0, Y : 1, Z : 2 };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Geometry Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Apply a Column-Major 4x4 to a Point
    // ------------------------------------------------------------
    function Na__DlSectionBake__Xform(e, x, y, z) {
        return [
            e[0] * x + e[4] * y + e[8]  * z + e[12],
            e[1] * x + e[5] * y + e[9]  * z + e[13],
            e[2] * x + e[6] * y + e[10] * z + e[14]
        ];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | World Point (metres) to Section 2D (mm)
    // ------------------------------------------------------------
    function Na__DlSectionBake__To2d(axis, p) {
        const k = Na__DlSectionBake__M_TO_MM;
        if (axis === 'X') return [-p[2] * k, p[1] * k];
        if (axis === 'Y') return [p[0] * k, -p[2] * k];
        return [p[0] * k, p[1] * k];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Cut One Triangle With the Plane
    // ------------------------------------------------------------
    // Returns a segment [[x,y,z],[x,y,z]] or null. Vertices on the plane are
    // nudged by a hair so a shared edge never yields a zero-length cut.
    function Na__DlSectionBake__CutTri(a, b, c, ai, at) {
        const eps = 1e-9;
        const da = (a[ai] - at) || eps;
        const db = (b[ai] - at) || eps;
        const dc = (c[ai] - at) || eps;
        const pts = [];
        const edge = (p, q, dp, dq) => {
            if ((dp > 0) === (dq > 0)) return;
            const t = dp / (dp - dq);
            pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
        };
        edge(a, b, da, db);
        edge(b, c, db, dc);
        edge(c, a, dc, da);
        return pts.length === 2 ? pts : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Chain Loose Segments Into Polylines
    // ------------------------------------------------------------
    function Na__DlSectionBake__Chain(segs) {
        const tol  = Na__DlSectionBake__JOIN_MM;
        const key  = (p) => Math.round(p[0] / tol) + ',' + Math.round(p[1] / tol);
        const ends = new Map();
        const used = new Array(segs.length).fill(false);
        segs.forEach((s, i) => {
            [0, 1].forEach((j) => {
                const k = key(s[j]);
                if (!ends.has(k)) ends.set(k, []);
                ends.get(k).push(i);
            });
        });
        const next = (pt) => {
            const list = ends.get(key(pt)) || [];
            for (const i of list) if (!used[i]) return i;
            return -1;
        };
        const lines = [];
        for (let i = 0; i < segs.length; i++) {
            if (used[i]) continue;
            used[i] = true;
            const line = [segs[i][0], segs[i][1]];
            for (const grow of ['tail', 'head']) {
                for (;;) {
                    const tip = grow === 'tail' ? line[line.length - 1] : line[0];
                    const j = next(tip);
                    if (j < 0) break;
                    used[j] = true;
                    const s = segs[j];
                    const far = key(s[0]) === key(tip) ? s[1] : s[0];
                    if (grow === 'tail') line.push(far); else line.unshift(far);
                }
            }
            lines.push(line.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]));
        }
        return lines;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Bake the Open Detail's Section on One Plane
    // ------------------------------------------------------------
    // opts.axis  'X' | 'Y' | 'Z' (three.js world axis), default 'X'
    // opts.atM   plane position in world metres along that axis
    // opts.visibleOnly  skip meshes hidden in the scene (default true)
    // Returns { axis, atMm, frame, parts:[{label, valeId, uid, material, lines}] }
    export function Na__DlSectionBake__Slice(sceneCtx, opts) {
        const o     = opts || {};
        const axis  = String(o.axis || 'X').toUpperCase();
        const ai    = Na__DlSectionBake__AXIS_IDX[axis];
        const at    = Number(o.atM) || 0;
        const visOnly = o.visibleOnly !== false;
        if (ai === undefined || !sceneCtx || !sceneCtx.meshNodes) return { error : 'No detail open or bad axis.' };

        const byPart = new Map();
        sceneCtx.meshNodes.forEach((mesh) => {
            if (visOnly) {
                let n = mesh;
                while (n) { if (n.visible === false) return; n = n.parent; }
            }
            const g   = mesh.geometry;
            const pos = g && g.attributes ? g.attributes.position : null;
            if (!pos) return;
            mesh.updateMatrixWorld(true);
            const e   = mesh.matrixWorld.elements;
            const idx = g.index ? g.index.array : null;
            const triCount = idx ? idx.length / 3 : pos.count / 3;
            const vtx = (i) => Na__DlSectionBake__Xform(e, pos.getX(i), pos.getY(i), pos.getZ(i));
            const segs = [];
            for (let t = 0; t < triCount; t++) {
                const i0 = idx ? idx[t * 3] : t * 3;
                const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1;
                const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
                const a = vtx(i0), b = vtx(i1), c = vtx(i2);
                const lo = Math.min(a[ai], b[ai], c[ai]);
                const hi = Math.max(a[ai], b[ai], c[ai]);
                if (at < lo || at > hi) continue;
                const s = Na__DlSectionBake__CutTri(a, b, c, ai, at);
                if (s) segs.push([Na__DlSectionBake__To2d(axis, s[0]), Na__DlSectionBake__To2d(axis, s[1])]);
            }
            if (!segs.length) return;
            const node = mesh.userData ? mesh.userData.na_detailNode : null;
            const uid  = node ? node.uid : mesh.uuid;
            if (!byPart.has(uid)) {
                const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
                byPart.set(uid, {
                    uid      : uid,
                    label    : node ? node.label : (mesh.name || 'mesh'),
                    valeId   : node ? node.refValeId : null,
                    material : mat ? (mat.name || '') : '',
                    segs     : []
                });
            }
            byPart.get(uid).segs.push(...segs);
        });

        const parts = Array.from(byPart.values()).map((p) => ({
            uid      : p.uid,
            label    : p.label,
            valeId   : p.valeId,
            material : p.material,
            lines    : Na__DlSectionBake__Chain(p.segs)
        }));

        return {
            axis  : axis,
            atMm  : Math.round(at * Na__DlSectionBake__M_TO_MM * 100) / 100,
            frame : axis === 'X' ? 'u = -Z three (SketchUp +Y), v = +Y up, mm'
                  : axis === 'Y' ? 'u = +X, v = -Z three (SketchUp +Y), mm'
                  : 'u = +X, v = +Y up, mm',
            parts : parts
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | List Part Bounds in World Metres (to place a cut)
    // ------------------------------------------------------------
    export function Na__DlSectionBake__PartBounds(sceneCtx, filterText) {
        if (!sceneCtx || !sceneCtx.meshNodes) return [];
        const f = String(filterText || '').toLowerCase();
        const out = new Map();
        sceneCtx.meshNodes.forEach((mesh) => {
            const node = mesh.userData ? mesh.userData.na_detailNode : null;
            const label = node ? node.label : (mesh.name || 'mesh');
            if (f && label.toLowerCase().indexOf(f) < 0) return;
            const pos = mesh.geometry && mesh.geometry.attributes ? mesh.geometry.attributes.position : null;
            if (!pos) return;
            mesh.updateMatrixWorld(true);
            const e = mesh.matrixWorld.elements;
            const uid = node ? node.uid : mesh.uuid;
            const b = out.get(uid) || { uid : uid, label : label, valeId : node ? node.refValeId : null,
                                        min : [Infinity, Infinity, Infinity], max : [-Infinity, -Infinity, -Infinity] };
            for (let i = 0; i < pos.count; i++) {
                const p = Na__DlSectionBake__Xform(e, pos.getX(i), pos.getY(i), pos.getZ(i));
                for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], p[k]); b.max[k] = Math.max(b.max[k], p[k]); }
            }
            out.set(uid, b);
        });
        return Array.from(out.values()).map((b) => ({
            uid : b.uid, label : b.label, valeId : b.valeId,
            min : b.min.map((v) => Math.round(v * 10000) / 10000),
            max : b.max.map((v) => Math.round(v * 10000) / 10000)
        }));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
