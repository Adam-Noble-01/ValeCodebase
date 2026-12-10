// =============================================================================
// VALEVISION DETAIL LIBRARY - ROOF VENT PITCH (PitchDeg) UNIT TESTS
// =============================================================================
//
// Run with: node --test 81__Testing__NodeUnitTests/Na__DetailLibrary__RoofVentPitch__Test__.mjs
//
// PURPOSE : The roof vent builds at every pitch the 44_3001 record allows
//           (SetOut__PitchMinDeg to SetOut__PitchMaxDeg, 08-Dec-2026, Detail
//           Library v0.7.14). These tests prove, on the real Object Library:
//           1. PitchDeg is read, clamped and held to 2 decimal places, and the
//              canonical pitch builds exactly as before.
//           2. At 10, 12, 40 and 45 degrees the Top Rail back datum sits at
//              s0(theta) down the new slope, the ridge stays, the ridge timber's
//              plumb cut planes stay, the hinge and every node move rigidly
//              about the ridge datum line, an upright node stays upright, and
//              a sweep end drawn on a plumb plane stays on that plane, on its
//              turned member line.
//           3. The head ply and head apron keep their plumb faces on the ridge
//              core web: world sx = -(6 + c) at every pitch.
//           4. Every derived ridge and head profile keeps its ring orientation,
//              has no self-crossing edge and no flipped triangle.
//           5. Above the canonical pitch the gable bar tenons (44_2024) are
//              seat-cut level 0.05 under the core flange and over the timber
//              shoulder; below about 21 degrees the hinge-bay lead (44_2023) is
//              dressed over the hinge kerb leaf (30_2071), 0.5 mm clear.
//           6. From 11 to 45 degrees, ETR and Manual, no section through the
//              hinges and the gable bars shows an overlap the canonical vent
//              does not have (Na__DetailLibrary__RoofVentSectionClash__.mjs).
//           7. The ETR and Manual rigs open and shut with clevis drift 0.000 mm
//              at 12, 22.5 and 40 degrees.
//           8. On the bundle the Lantern Designer asks for (its opener, and its
//              exclude lists read from its own Na__Env3d__RoofVents__Config.json)
//              the vent is built at every pitch: the builder's ring-only
//              stand-in hinge-bay lead is dressed and sweeps, and the shared
//              runtime builds it at 10 to 22.5 degrees, both openers, into
//              eaves off and on, with nothing excluded drawn.
//
// =============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import './Na__DetailLibrary__ThreeResolveHook__.mjs';
import {
    Na__DlRoofVent__ReadSetOutRules,
    Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm,
    Na__DlRoofVent__ParameterDefs,
    Na__DlRoofVent__DefaultParams,
    Na__DlRoofVent__NormaliseParams,
    Na__DlRoofVent__SummarizeParams,
    Na__DlRoofVent__ApplyToBundle
} from '../02__Src__AppModules/72__Feature__CustomConfigurator/Na__DetailLibrary__RoofVentBuilder__.js';
import { Na__DlProfileSweep__BuildGeometry3dFromSweep } from '../02__Src__AppModules/04__MathUtils/Na__DetailLibrary__ProfileSweep__.js';
import { Na__DlTest__BundleFromDisk } from './Na__DetailLibrary__BundleFromDisk__.mjs';
import { Na__DlTest__MakeSectionClash } from './Na__DetailLibrary__RoofVentSectionClash__.mjs';

const RT = await import('../02__Src__AppModules/80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__Index__.js');

const VENT_ID       = '44_3001';
const VENT_EXCLUDE  = { RefPrefixes : ['45_', '47_'], ValeIds : ['44_1004', '30_2003'] };
const DRIFT_TOL_MM  = 0.0005;
const TEST_PITCHES  = [10, 12, 40, 45];
const RIDGE_FIXED   = ['47_2021', '47_2001', '47_2202', '47_2201'];
const RIDGE_BENT    = ['44_2021', '44_2022', '44_2023', '44_1006', '47_2101'];
const HEAD_PLUMB    = { '44_2005' : 0.05, '44_2009' : 0.06 };


// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function freshBundle() {
    return Na__DlTest__BundleFromDisk(VENT_ID);
}

function cloneDoc(doc) {
    return JSON.parse(JSON.stringify(doc));
}

function rulesOf(doc) {
    return doc.DetailAssembly__Record__Configurator.Configurator__SetOutRules;
}

function nodeByUid(out, uid) {
    return out.record.DetailAssembly__Record__Nodes.find((n) => n.Node__Uid === uid);
}

// The rigid move about the ridge datum line, worked out here on its own (not the builder's code)
const RECORD = freshBundle().record;

function expectRigid(R, theta, p) {
    const d   = ((theta - R.canonicalPitchDeg) * Math.PI) / 180;
    const t   = (theta * Math.PI) / 180;
    const ds  = Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(theta, RECORD) - Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(R.canonicalPitchDeg, RECORD);
    const O   = R.ridgeDatumPointSuMm;
    const y   = p[1] - O[1];
    const z   = p[2] - O[2];
    return [p[0], O[1] + y * Math.cos(d) - z * Math.sin(d) - ds * Math.cos(t), O[2] + y * Math.sin(d) + z * Math.cos(d) - ds * Math.sin(t)];
}

function near(a, b, tol, what) {
    for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) <= tol, what + ': ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b));
}

function signedArea(ring) {
    let a2 = 0;
    for (let i = 0; i < ring.length; i++) {
        const p = ring[i];
        const q = ring[(i + 1) % ring.length];
        a2 += p[0] * q[1] - q[0] * p[1];
    }
    return a2 / 2;
}

function segmentsCross(p1, p2, p3, p4) {
    const o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const d1 = o(p3, p4, p1), d2 = o(p3, p4, p2), d3 = o(p1, p2, p3), d4 = o(p1, p2, p4);
    return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}

function selfCrossings(ring) {
    const n = ring.length;
    let hits = 0;
    for (let i = 0; i < n; i++) {
        for (let j = i + 2; j < n; j++) {
            if (i === 0 && j === n - 1) continue;
            if (segmentsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) hits++;
        }
    }
    return hits;
}

function triangleSigns(reg) {
    const V = reg.Region__VerticesMm;
    const T = reg.Region__Triangles;
    if (!Array.isArray(V) || !Array.isArray(T)) return [];
    const flat = Array.isArray(T[0]) ? T : T.reduce((acc, v, i) => { if (i % 3 === 0) acc.push([T[i], T[i + 1], T[i + 2]]); return acc; }, []);
    return flat.map((tri) => {
        const a = V[tri[0]], b = V[tri[1]], c = V[tri[2]];
        return Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    });
}

function triangleAreaSum(reg) {
    const V = reg.Region__VerticesMm;
    const T = Array.isArray(reg.Region__Triangles[0]) ? [].concat(...reg.Region__Triangles) : reg.Region__Triangles;
    let sum = 0;
    for (let i = 0; i + 2 < T.length; i += 3) {
        const a = V[T[i]], b = V[T[i + 1]], c = V[T[i + 2]];
        sum += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    }
    return sum;
}

// A sweep's (u, v) profile point in world mm, through the same basis as ProfileSweep (across = up x along)
function sweepWorld(sw, u, v) {
    const s = sw.Sweep__StartSuMm, e = sw.Sweep__EndSuMm;
    const L = Math.hypot(e[0] - s[0], e[1] - s[1], e[2] - s[2]);
    const al = [(e[0] - s[0]) / L, (e[1] - s[1]) / L, (e[2] - s[2]) / L];
    const up = sw.Sweep__UpSuVector;
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nz = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
    const ac = nz(cr(up, al));
    const ou = nz(cr(al, ac));
    const off = sw.Sweep__DatumOffsetMm || [0, 0];
    const uu = u + Number(off[0] || 0), vv = v + Number(off[1] || 0);
    return [s[0] + uu * ac[0] + vv * ou[0], s[1] + uu * ac[1] + vv * ou[1], s[2] + uu * ac[2] + vv * ou[2]];
}

function runRig(rig, ms, onFrame) {
    let now = runRig.clock || 0;
    for (let t = 0; t < ms; t += 16) {
        now += 16;
        rig.Update(now);
        if (onFrame) onFrame();
    }
    runRig.clock = now;
}

function maxDriftOf(rig) {
    let m = 0;
    rig.Mechanisms().forEach((mech) => {
        if (Number.isFinite(mech.clevisDriftMm)) m = Math.max(m, mech.clevisDriftMm);
    });
    return m;
}


// REGION | The PitchDeg Parameter
// -----------------------------------------------------------------------------

test('PitchDeg takes its range from the record, defaults to the canonical pitch, clamps and keeps 2 decimal places', () => {
    const doc  = freshBundle().record;
    const R    = Na__DlRoofVent__ReadSetOutRules(doc);
    const def  = Na__DlRoofVent__ParameterDefs(doc).find((d) => d.Param__Key === 'PitchDeg');
    assert.ok(def, 'the record has a PitchDeg parameter');
    assert.equal(def.Param__Min, R.pitchMinDeg);
    assert.equal(def.Param__Max, R.pitchMaxDeg);
    assert.equal(Na__DlRoofVent__DefaultParams(doc).PitchDeg, R.canonicalPitchDeg);
    const norm = (v) => Na__DlRoofVent__NormaliseParams(doc, { PitchDeg : v }).PitchDeg;
    assert.equal(norm(12.3456), 12.35);
    assert.equal(norm('40'), 40);
    assert.equal(norm(5), R.pitchMinDeg);
    assert.equal(norm(60), R.pitchMaxDeg);
    assert.equal(norm(''), R.canonicalPitchDeg);
    assert.equal(norm(null), R.canonicalPitchDeg);
    assert.equal(norm('steep'), R.canonicalPitchDeg);
});

test('a changed pitch rule moves the clamp; a range without the canonical pitch throws', () => {
    const doc = cloneDoc(freshBundle().record);
    rulesOf(doc).SetOut__PitchMaxDeg = 30.0;
    assert.equal(Na__DlRoofVent__NormaliseParams(doc, { PitchDeg : 40 }).PitchDeg, 30);
    const bad = cloneDoc(freshBundle().record);
    rulesOf(bad).SetOut__PitchMinDeg = 25.0;
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(bad), /must hold SetOut__CanonicalPitchDeg/);
});

test('the canonical pitch given by hand builds exactly as no pitch at all', () => {
    const a = Na__DlRoofVent__ApplyToBundle(freshBundle(), {});
    const b = Na__DlRoofVent__ApplyToBundle(freshBundle(), { PitchDeg : 22.5 });
    assert.deepEqual(b.record, a.record);
    assert.deepEqual(b.assets, a.assets);
    assert.equal(b.parameterSummary, a.parameterSummary);
    assert.ok(!/Pitch/.test(a.parameterSummary));
    assert.match(Na__DlRoofVent__SummarizeParams({ VentBays : 2, OverallVentWidthMm : 900, PitchDeg : 12 }, freshBundle().record), / · 12° Pitch/);
});


// REGION | The Vent at Other Pitches
// -----------------------------------------------------------------------------

for (const theta of TEST_PITCHES) {
    test('at ' + theta + ' degrees: datum at s0(theta), ridge stays, plumb planes stay, every other node moves rigidly', () => {
        const doc   = freshBundle().record;
        const R     = Na__DlRoofVent__ReadSetOutRules(doc);
        const base  = Na__DlRoofVent__ApplyToBundle(freshBundle(), {});
        const out   = Na__DlRoofVent__ApplyToBundle(freshBundle(), { PitchDeg : theta });
        const t     = (theta * Math.PI) / 180;
        const s0    = Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(theta, doc);
        const O     = R.ridgeDatumPointSuMm;
        const delta = theta - R.canonicalPitchDeg;
        const suf   = '__CFG_P' + Math.round(theta * 100);

        // 1. The Top Rail back datum lands s0(theta) down the new slope from the ridge datum
        const tr = nodeByUid(out, 'SWP-KERB-TOP-RAIL').Node__Sweep;
        near(tr.Sweep__StartSuMm.slice(1), [O[1] - s0 * Math.cos(t), O[2] - s0 * Math.sin(t)], 1e-3, 'top rail datum');
        near(tr.Sweep__UpSuVector, [0, -Math.sin(t), Math.cos(t)], 1e-6, 'top rail up is the new roof normal');

        // 2. Node by node against the canonical build
        const baseNodes = new Map(base.record.DetailAssembly__Record__Nodes.map((n) => [n.Node__Uid, n]));
        let rigidChecked = 0;
        let plumbSeated  = 0;
        for (const n of out.record.DetailAssembly__Record__Nodes) {
            if (/^SWP-HOST-RDG-ALICAP/.test(n.Node__Uid)) {
                // The capping stays on the ridge; below about 11 degrees it is cut into hinge-bay pieces (DATUM D31, tested
                // in Na__DetailLibrary__RoofVentRound2__Test__.mjs)
                const c = baseNodes.get('SWP-HOST-RDG-ALICAP').Node__Sweep;
                const a = n.Node__Sweep;
                assert.deepEqual([a.Sweep__StartSuMm.slice(1), a.Sweep__EndSuMm.slice(1), a.Sweep__UpSuVector], [c.Sweep__StartSuMm.slice(1), c.Sweep__EndSuMm.slice(1), c.Sweep__UpSuVector], n.Node__Uid + ': the capping stays on the ridge');
                continue;
            }
            const b0   = baseNodes.get(n.Node__Uid);
            const ref0 = String(b0.Node__RefValeId || '');
            const id0  = ref0.split('__')[0];
            assert.deepEqual(n.Node__ExplodeOffsetMm, b0.Node__ExplodeOffsetMm, n.Node__Uid + ' explode offset');
            if (RIDGE_FIXED.includes(id0)) {
                assert.deepEqual(n, b0, n.Node__Uid + ': the ridge does not move');
                continue;
            }
            if (RIDGE_BENT.includes(id0)) {
                assert.equal(n.Node__RefValeId, id0 + suf, n.Node__Uid + ' takes the derived ridge part');
                assert.ok(out.assets[n.Node__RefValeId], n.Node__RefValeId + ' is in the bundle');
                assert.deepEqual(n.Node__Sweep || null, b0.Node__Sweep || null, n.Node__Uid + ' sweep stays on the ridge');
                assert.deepEqual(n.Node__PositionSuMm, b0.Node__PositionSuMm, n.Node__Uid + ' position stays on the ridge');
                continue;
            }
            if (!b0.Node__RefValeId) {
                assert.deepEqual(n.Node__PositionSuMm, b0.Node__PositionSuMm, n.Node__Uid + ': groups stay');
                continue;
            }
            if (HEAD_PLUMB[id0] !== undefined) assert.equal(n.Node__RefValeId, id0 + suf);
            if (n.Node__Sweep) {
                const sw = n.Node__Sweep, s = b0.Node__Sweep;
                // An end drawn on a plumb (ridge timber) plane stays on that plane, on the turned member line
                const a0 = expectRigid(R, theta, s.Sweep__StartSuMm);
                const a1 = expectRigid(R, theta, s.Sweep__EndSuMm);
                const plumbY = (pt, pl) => (pl && Math.abs(pl.NormalSuVector[0]) < 1e-9 && Math.abs(pl.NormalSuVector[2]) < 1e-9
                    && Math.abs(pt[1] - pl.PointSuMm[1]) < 1e-3) ? pl.PointSuMm[1] : null;
                const onLine = (y) => { const k = (y - a0[1]) / (a1[1] - a0[1]); return [a0[0] + k * (a1[0] - a0[0]), y, a0[2] + k * (a1[2] - a0[2])]; };
                const yS = plumbY(s.Sweep__StartSuMm, s.Sweep__StartCutPlane);
                const yE = plumbY(s.Sweep__EndSuMm, s.Sweep__EndCutPlane);
                near(sw.Sweep__StartSuMm, yS === null ? a0 : onLine(yS), 2e-4, n.Node__Uid + ' start' + (yS === null ? '' : ' (seated on its plumb plane)'));
                near(sw.Sweep__EndSuMm, yE === null ? a1 : onLine(yE), 2e-4, n.Node__Uid + ' end' + (yE === null ? '' : ' (seated on its plumb plane)'));
                if (yS !== null || yE !== null) plumbSeated++;
                ['Sweep__StartCutPlane', 'Sweep__EndCutPlane', 'Sweep__StartClampPlane', 'Sweep__EndClampPlane'].forEach((k) => {
                    if (!s[k]) return;
                    const nv = s[k].NormalSuVector;
                    if (Math.abs(nv[0]) < 1e-9 && Math.abs(nv[2]) < 1e-9) assert.deepEqual(sw[k], s[k], n.Node__Uid + ' ' + k + ' plumb plane stays');
                    else near(sw[k].PointSuMm, expectRigid(R, theta, s[k].PointSuMm), 2e-4, n.Node__Uid + ' ' + k);
                });
            } else {
                near(n.Node__PositionSuMm, expectRigid(R, theta, b0.Node__PositionSuMm), 2e-4, n.Node__Uid + ' position');
                const r0 = b0.Node__RotationSuDeg;
                if (r0.every((c) => Math.abs(c) < 1e-12)) assert.deepEqual(n.Node__RotationSuDeg, r0, n.Node__Uid + ': upright stays upright');
                else if (Math.abs(r0[1]) < 1e-12 && Math.abs(r0[2]) < 1e-12) near(n.Node__RotationSuDeg, [r0[0] + delta, 0, 0], 1e-6, n.Node__Uid + ' rotation');
                else if (Math.abs(r0[0]) < 1e-12 && Math.abs(r0[2] - 90) < 1e-9) near(n.Node__RotationSuDeg, [0, r0[1] - delta, 90], 1e-6, n.Node__Uid + ' rotation');
            }
            rigidChecked++;
        }
        assert.ok(rigidChecked > 60, 'checked ' + rigidChecked + ' moving nodes');
        assert.ok(plumbSeated >= 4, plumbSeated + ' sweeps seated on a plumb plane (gable bar core, trim, cap and tenon)');

        // 3. The hinge turns with the vent; its axis stays along -X
        const j0 = base.record.DetailAssembly__Record__Kinematics.Kinematics__Joints[0];
        const j1 = out.record.DetailAssembly__Record__Kinematics.Kinematics__Joints[0];
        near(j1.Joint__PivotPointSuMm, expectRigid(R, theta, j0.Joint__PivotPointSuMm), 2e-4, 'hinge pivot');
        near(j1.Joint__AxisSuVector, [-1, 0, 0], 1e-12, 'hinge axis');
        assert.match(out.parameterSummary, new RegExp(' · ' + theta + '° Pitch'));
    });

    test('at ' + theta + ' degrees: head ply and head apron plumb faces sit on the core web; derived rings stay sound', () => {
        const out = Na__DlRoofVent__ApplyToBundle(freshBundle(), { PitchDeg : theta });
        const R   = Na__DlRoofVent__ReadSetOutRules(out.record);
        const suf = '__CFG_P' + Math.round(theta * 100);

        // 1. The plumb vertices, through the real sweep, stay plumb at sx = -(6 + c) from the ridge line, plus the
        //    node's own stacking gap off the datum as the record draws it (44_2005 sits 0.05 proud of the datum, so its
        //    face is at -6.069 at 22.5 degrees): offA cos(theta) - offV sin(theta)
        const t  = (theta * Math.PI) / 180;
        const s0 = Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(theta, out.record);
        const O  = R.ridgeDatumPointSuMm;
        for (const [id, c] of Object.entries(HEAD_PLUMB)) {
            const node = out.record.DetailAssembly__Record__Nodes.find((n) => n.Node__RefValeId === id + suf);
            assert.ok(node, id + suf + ' is used');
            const st   = node.Node__Sweep.Sweep__StartSuMm;
            const dy   = st[1] - (O[1] - s0 * Math.cos(t));
            const dz   = st[2] - (O[2] - s0 * Math.sin(t));
            const offA = dy * Math.cos(t) + dz * Math.sin(t);
            const offV = -dy * Math.sin(t) + dz * Math.cos(t);
            assert.ok(Math.abs(offA) < 0.2 && Math.abs(offV) < 0.2, id + ' starts on the datum: ' + offA + ', ' + offV);
            const want = -(6 + c) + offA * Math.cos(t) - offV * Math.sin(t);
            const ring = out.assets[id + suf].DetailAsset__Record__Profile2d.Profile__Regions[0].Region__OuterRingMm;
            const umax = Math.max(...ring.map((p) => p[0]));
            const face = ring.filter((p) => p[0] > umax - 25);
            assert.ok(face.length >= 2, id + ' has a plumb face');
            face.forEach((p) => {
                const sx = sweepWorld(node.Node__Sweep, p[0], p[1])[1] - O[1];
                assert.ok(Math.abs(sx - want) < 1e-3, id + ' plumb vertex sx ' + sx + ', want ' + want);
                assert.ok(sx < -6.0, id + ' clear of the core web');
            });
        }

        // 2. Every derived profile keeps its orientation, has no crossing edge and no flipped triangle
        const base = freshBundle().assets;
        for (const id of [].concat(RIDGE_BENT, Object.keys(HEAD_PLUMB))) {
            const doc = out.assets[id + suf];
            assert.ok(doc, id + suf + ' derived');
            const prof = doc.DetailAsset__Record__Profile2d;
            if (!prof) {
                const V = doc.DetailAsset__Record__Geometry3d.Geometry__VerticesMm;
                const B = base[id].DetailAsset__Record__Geometry3d.Geometry__VerticesMm;
                assert.equal(V.length, B.length, id + ' keeps its vertex count');
                const N = doc.DetailAsset__Record__Geometry3d.Geometry__Normals;
                N.forEach((n) => assert.ok(Math.abs(Math.hypot(n[0], n[1], n[2]) - 1) < 1e-5, id + ' unit normals'));
                continue;
            }
            const baseProf = base[id].DetailAsset__Record__Profile2d;
            prof.Profile__Regions.forEach((reg, r) => {
                const ring = reg.Region__OuterRingMm;
                assert.equal(Math.sign(signedArea(ring)), Math.sign(signedArea(baseProf.Profile__Regions[r].Region__OuterRingMm)), id + ' ring orientation');
                assert.equal(selfCrossings(ring), 0, id + ' ring crosses itself');
                // Every triangle keeps the ring's winding (a dressed lead has more of them: its skirt edges are split)
                const ringSign = Math.sign(signedArea(ring));
                const s0 = triangleSigns(baseProf.Profile__Regions[r]);
                const s1 = triangleSigns(reg);
                assert.ok(s1.length >= s0.length && s1.every((s) => s === ringSign), id + ' triangles keep their winding');
                assert.ok(Math.abs(triangleAreaSum(reg) - Math.abs(signedArea(ring))) < 0.01, id + ' triangles fill the ring');
                assert.ok(Math.abs(reg.Region__AreaSqMm - Math.abs(signedArea(ring))) < 0.01, id + ' area');
            });
            const top = doc.DetailAsset__Record__Views2d.Views2d__TopPlan;
            assert.ok(top.View__SegmentsMm.length > 0, id + ' top plan redrawn');
        }
    });
}


// REGION | The Ridge Junction: Seat Cuts, the Dressed Hinge-Bay Lead, No Clashes
// -----------------------------------------------------------------------------

test('above the canonical pitch the gable bar tenons are seat-cut level under the core flange and on the timber shoulder', () => {
    for (const theta of [30, 40, 45]) {
        const out = Na__DlRoofVent__ApplyToBundle(freshBundle(), { PitchDeg : theta });
        const O   = Na__DlRoofVent__ReadSetOutRules(out.record).ridgeDatumPointSuMm;
        const ten = out.record.DetailAssembly__Record__Nodes.filter((n) => String(n.Node__RefValeId).split('__')[0] === '44_2024');
        assert.equal(ten.length, 2, 'both tenons');
        ten.forEach((n) => {
            const sw   = n.Node__Sweep;
            const near0 = Math.abs(sw.Sweep__StartSuMm[1] - O[1]) < Math.abs(sw.Sweep__EndSuMm[1] - O[1]);
            const top  = near0 ? sw.Sweep__StartClampPlane : sw.Sweep__EndClampPlane;
            const seat = near0 ? sw.Sweep__EndClampPlane : sw.Sweep__StartClampPlane;
            assert.deepEqual(top.NormalSuVector, [0, 0, 1], n.Node__Uid + ' top cut is level');
            assert.deepEqual(seat.NormalSuVector, [0, 0, 1], n.Node__Uid + ' seat cut is level');
            near([top.PointSuMm[2] - O[2]], [60 - 0.05], 1e-6, n.Node__Uid + ' top cut 0.05 under the 47_2001 flange');
            near([seat.PointSuMm[2] - O[2]], [-11 + 0.05], 1e-6, n.Node__Uid + ' seat cut 0.05 over the 47_2021 shoulder');
        });
    }
    const flat = Na__DlRoofVent__ApplyToBundle(freshBundle(), {});
    flat.record.DetailAssembly__Record__Nodes.filter((n) => String(n.Node__RefValeId).split('__')[0] === '44_2024').forEach((n) => {
        assert.ok(!n.Node__Sweep.Sweep__StartClampPlane && !n.Node__Sweep.Sweep__EndClampPlane, 'the canonical tenon is as drawn');
    });
});

test('below about 21 degrees the hinge-bay lead is dressed over the hinge kerb leaf; above, it stops short as drawn', () => {
    const base = freshBundle().assets['44_2023'].DetailAsset__Record__Profile2d.Profile__Regions[0];
    for (const theta of [21.5, 25, 40]) {
        const out = Na__DlRoofVent__ApplyToBundle(freshBundle(), { PitchDeg : theta });
        const doc = out.assets['44_2023__CFG_P' + Math.round(theta * 100)];
        assert.equal(doc.DetailAsset__Record__Profile2d.Profile__Regions[0].Region__OuterRingMm.length, base.Region__OuterRingMm.length, theta + ': not dressed');
    }
    for (const theta of [11, 12, 16, 20]) {
        const out  = Na__DlRoofVent__ApplyToBundle(freshBundle(), { PitchDeg : theta });
        const doc  = out.assets['44_2023__CFG_P' + Math.round(theta * 100)];
        const reg  = doc.DetailAsset__Record__Profile2d.Profile__Regions[0];
        assert.ok(reg.Region__OuterRingMm.length > base.Region__OuterRingMm.length, theta + ': skirt edges split');
        assert.match(doc.DetailAsset__Record__Profile2d.GeometryNote || JSON.stringify(doc), /Dressed .* over the hinge kerb leaf/, theta + ': noted');
        // The leaf, in the vent frame at theta: every lead vertex over it sits at least 0.5 mm above its top
        const t    = (theta * Math.PI) / 180;
        const O    = Na__DlRoofVent__ReadSetOutRules(out.record).ridgeDatumPointSuMm;
        const leaf = out.record.DetailAssembly__Record__Nodes.find((n) => n.Node__Uid === 'CFG-RV-HINGE-KERB-01');
        const g    = out.assets['30_2071'].DetailAsset__Record__Geometry3d;
        const r    = leaf.Node__RotationSuDeg.map((c) => (c * Math.PI) / 180);
        const [cx, sx, cy, sy, cz, sz] = [Math.cos(r[0]), Math.sin(r[0]), Math.cos(r[1]), Math.sin(r[1]), Math.cos(r[2]), Math.sin(r[2])];
        const M = [[cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx], [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx], [-sy, cy * sx, cy * cx]];
        const vf = (y, z) => [-(y - O[1]) * Math.cos(t) - (z - O[2]) * Math.sin(t), -(y - O[1]) * Math.sin(t) + (z - O[2]) * Math.cos(t)];
        const lv = g.Geometry__VerticesMm.map((v) => vf(M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2] + leaf.Node__PositionSuMm[1], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2] + leaf.Node__PositionSuMm[2]));
        const aTip = Math.min(...lv.map((p) => p[0]));
        const hTop = Math.max(...lv.filter((p) => p[0] < aTip + 2).map((p) => p[1]));
        const over = reg.Region__OuterRingMm.map((p) => [-p[0] * Math.cos(t) - p[1] * Math.sin(t), -p[0] * Math.sin(t) + p[1] * Math.cos(t)]).filter((p) => p[0] > aTip - 0.5 && p[1] < hTop + 10);
        assert.ok(over.length > 2, theta + ': lead over the leaf');
        over.forEach((p) => assert.ok(p[1] >= hTop + 0.5 - 1e-3, theta + ': lead at h ' + p[1] + ' over the leaf top ' + hTop));
    }
});

test('from 11 to 45 degrees no vent part runs into the ridge or another part (sections through both hinges and both gable bars)', () => {
    const SC       = Na__DlTest__MakeSectionClash(Na__DlRoofVent__ReadSetOutRules, { dzMm : 0.1, areaTolMm2 : 0.05 });
    const SECTIONS = [-450, -380, -310, 0, 310, 380, 450];
    for (const opener of ['etr', 'manual']) {
        const canon = Na__DlRoofVent__ApplyToBundle(freshBundle(), { OpenerType : opener });
        const base  = new Map(SECTIONS.map((x0) => [x0, SC.clashes(canon, x0).res]));
        for (const theta of [11, 12, 16, 20, 21, 30, 40, 45]) {
            const out = Na__DlRoofVent__ApplyToBundle(freshBundle(), { OpenerType : opener, PitchDeg : theta });
            for (const x0 of SECTIONS) {
                const { res, n } = SC.clashes(out, x0);
                assert.ok(n > 5, opener + ' ' + theta + ' X ' + x0 + ': parts cut');
                for (const [k, v] of res) {
                    const b = base.get(x0).get(k);
                    assert.ok(b && v.area <= b.area + 0.05, opener + ' at ' + theta + ' degrees, X ' + x0 + ': ' + k + ' overlap ' + v.area.toFixed(3) + ' mm2' + (b ? ' (canonical ' + b.area.toFixed(3) + ')' : ' (new)'));
                }
            }
        }
    }
});


// REGION | The Bundle the Lantern Asks For (Its ?opener= and ?exclude=)
// -----------------------------------------------------------------------------

// The Lantern Designer asks the API for the vent's opener only (?opener=) and leaves its own ridge, bars and glazing
// out of the bundle (?exclude=, runtime contract section 10), so the builder never sees the real ridge lead, tenon,
// block or saddle and puts in its Rev 04 ring-only stand-ins. VentDrawings, 08-Dec-2026: at 12 degrees the Lantern
// built no vent ("44_2023 is not one plain region"), because the hinge-bay lead's edge split took only a triangulated
// profile. The lists are read from the Lantern's own config, never typed here (board POST 42 item 1).
const LANTERN_VENT_CONFIG = new URL('../../Vale__LanternDesigner/02__Src__AppModules/06__Env3d__ThreeRenderPipeline/Na__Env3d__RoofVents__Config.json', import.meta.url);

let lanternExcludeRead = null;
function lanternExclude() {
    if (lanternExcludeRead) return lanternExcludeRead;
    const cfg = JSON.parse(readFileSync(LANTERN_VENT_CONFIG, 'utf8'));
    const run = cfg.VghLantern__Env3d__RoofVents__Config.VghLantern__Env3d__RoofVents__Config__Runtime;
    ['ExcludeRefPrefixes', 'ExcludeValeIds', 'ExcludeNodeUids'].forEach((k) => {
        assert.ok(Array.isArray(run[k]) && run[k].length > 0, 'the Lantern config has Runtime.' + k);
    });
    lanternExcludeRead = { RefPrefixes : run.ExcludeRefPrefixes.slice(), ValeIds : run.ExcludeValeIds.slice(), NodeUids : run.ExcludeNodeUids.slice() };
    return lanternExcludeRead;
}

// The bundle the API sends for that request: apply_opener_filter (an asset listed only under the other opener is
// dropped), then apply_exclude (every asset whose id starts with a prefix or id is dropped); the record is kept
function bundleAsLanternGets(opener, exclude) {
    const bundle  = freshBundle();
    const refs    = bundle.record.DetailAssembly__Record__Configurator.Configurator__OpenerAssetRefs;
    const keep    = new Set([].concat(refs.common || [], refs[opener] || []));
    Object.keys(refs).filter((k) => k !== 'common' && k !== opener).forEach((k) => {
        refs[k].forEach((r) => { if (!keep.has(r)) delete bundle.assets[r]; });
    });
    const entries = exclude.RefPrefixes.concat(exclude.ValeIds);
    Object.keys(bundle.assets).forEach((id) => {
        if (id !== VENT_ID && entries.some((e) => id.startsWith(e))) delete bundle.assets[id];
    });
    return bundle;
}

test('on the bundle the Lantern asks for, the builder makes the vent at every pitch, ETR and Manual; below about 21 degrees the stand-in hinge-bay lead is dressed, and it sweeps', () => {
    const ex = lanternExclude();
    for (const opener of ['etr', 'manual']) {
        const left = Object.keys(bundleAsLanternGets(opener, ex).assets);
        assert.ok(!left.includes('44_2023'), opener + ': the bundle has no real hinge-bay lead (the stand-in is what this tests)');
        for (const theta of [10, 12, 15, 16, 20, 21, 22.5, 30, 40, 45]) {
            const label = opener + ' at ' + theta + ' degrees';
            const out   = Na__DlRoofVent__ApplyToBundle(bundleAsLanternGets(opener, ex), { OpenerType : opener, PitchDeg : theta });
            const lead  = out.record.DetailAssembly__Record__Nodes.filter((n) => String(n.Node__RefValeId || '').split('__')[0] === '44_2023');
            assert.equal(lead.length, 2, label + ': both hinge-bay lead nodes');
            lead.forEach((n) => {
                const g = Na__DlProfileSweep__BuildGeometry3dFromSweep(out.assets[n.Node__RefValeId], n.Node__Sweep);
                assert.ok(g.Geometry__VerticesMm.length > 0 && g.Geometry__VerticesMm.every((v) => v.every(Number.isFinite)), label + ': ' + n.Node__Uid + ' sweeps');
            });
            if (theta === 22.5) continue;
            const standIn = out.assets['44_2023'].DetailAsset__Record__Profile2d.Profile__Regions[0].Region__OuterRingMm;
            const reg     = out.assets['44_2023__CFG_P' + Math.round(theta * 100)].DetailAsset__Record__Profile2d.Profile__Regions[0];
            assert.equal(reg.Region__OuterRingMm.length > standIn.length, theta <= 21, label + ': skirt edges split (dressed) only below about 21 degrees');
            assert.ok(reg.Region__VerticesMm === undefined && reg.Region__Triangles === undefined, label + ': the stand-in stays a ring alone');
            assert.equal(Math.sign(signedArea(reg.Region__OuterRingMm)), Math.sign(signedArea(standIn)), label + ': ring orientation kept');
            assert.equal(selfCrossings(reg.Region__OuterRingMm), 0, label + ': the ring does not cross itself');
        }
    }
});

test('through the shared runtime, as the Lantern builds it (its bundle and its Exclude), the vent is built at 10, 12, 15, 20, 21 and 22.5 degrees, ETR and Manual, into eaves off and on', async () => {
    const ex      = lanternExclude();
    const entries = ex.RefPrefixes.concat(ex.ValeIds);
    for (const opener of ['etr', 'manual']) {
        for (const eaves of ['off', 'on']) {
            for (const theta of [10, 12, 15, 20, 21, 22.5]) {
                const label = opener + ', into eaves ' + eaves + ', ' + theta + ' degrees';
                const built = await RT.Na__DlSsot__BuildDetailObject3d(bundleAsLanternGets(opener, ex),
                    { OpenerType : opener, PitchDeg : theta, IntoEaves : eaves, Exclude : ex }, {});
                assert.ok(built && built.Root, label + ': a Root is built');
                let meshes = 0;
                built.Root.traverse((o) => { if (o.isMesh) meshes++; });
                assert.ok(meshes > 50, label + ': ' + meshes + ' meshes built');
                ex.NodeUids.forEach((uid) => assert.ok(built.Resolved.Excluded.includes(uid), label + ': ' + uid + ' left out'));
                const strays = built.Resolved.Leaves.filter((l) => entries.some((e) => String(l.RefValeId || '').startsWith(e)));
                assert.equal(strays.length, 0, label + ': no excluded part drawn (' + strays.map((l) => l.RefValeId).join(', ') + ')');
            }
        }
    }
});


// REGION | The Opener Rigs at Other Pitches (Clevis Drift)
// -----------------------------------------------------------------------------

for (const theta of [12, 22.5, 40]) {
    for (const opener of ['etr', 'manual']) {
        test('at ' + theta + ' degrees the ' + opener + ' rig opens and shuts with clevis drift 0.000 mm', async () => {
            const bundle = freshBundle();
            const built  = await RT.Na__DlSsot__BuildDetailObject3d(bundle, { OpenerType : opener, PitchDeg : theta, Exclude : VENT_EXCLUDE }, {});
            const rig    = RT.Na__DlSsot__CreateKinematicsRig(built, {});
            let maxDrift = 0;
            const track  = () => { maxDrift = Math.max(maxDrift, maxDriftOf(rig)); };
            rig.Open();
            runRig(rig, 3000, track);
            const joint = rig.GetSnapshot().joints.find((j) => !j.isVirtual);
            assert.equal(joint.currentValue, joint.maxValue, 'opens to the record travel');
            rig.Shut();
            runRig(rig, 3000, track);
            assert.equal(rig.GetSnapshot().joints.find((j) => !j.isVirtual).currentValue, 0, 'shuts');
            assert.ok(maxDrift < DRIFT_TOL_MM, 'clevis drift ' + maxDrift + ' mm');
            rig.Dispose();
        });
    }
}
