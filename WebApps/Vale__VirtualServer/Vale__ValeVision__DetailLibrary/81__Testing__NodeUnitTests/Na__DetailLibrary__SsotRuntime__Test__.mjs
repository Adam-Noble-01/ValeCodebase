// =============================================================================
// VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME UNIT TESTS
// =============================================================================
//
// Run with: node --test 81__Testing__NodeUnitTests/Na__DetailLibrary__SsotRuntime__Test__.mjs
//
// Proves, on the real Object Library (no server):
// 1. The resolve (SketchUp mm) composes T * Rz * Ry * Rx * S, the exact inverse
//    of the SketchUp exporter's DecomposeTransformSu, on a node turned about
//    all three axes; the three.js build is that matrix with the axes swapped.
// 2. Which nodes of every assembly the old three.js order (Rx * Rz * Ry) placed
//    differently (none on 44_3001).
// 3. 44_3001 builds with the host's Exclude, never mutates the fetched bundle,
//    and every mesh says what it is (ValeId, node uid, material key, slot).
// 4. The ETR and Manual rigs open to the record's travel and shut, clevis
//    drift 0.000 mm at every frame, and solve the same wherever the Root is
//    placed (any rotation and translation, determinant +1).
// 5. A clone has its own rig; an excluded parent never breaks the build or rig;
//    a side-hung casement with stays opens and shuts by a click.
// 6. The roof vent opening presets (D33): the Detail Library's own words, help
//    and clamping, and the rig's one-joint angle calls a host drives them with.

// 7. One mechanism march for every output (D42): Na__DlSsot__PoseVentSuMm, in
//    SketchUp mm and three-free, agrees with the rig node for node (visibility
//    exactly, placement within 1e-6 mm) every 0.5 degree, ETR and Manual, 1, 2
//    and 3 bays; at shut the ETR shows link 01 alone.
//
// =============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import './Na__DetailLibrary__ThreeResolveHook__.mjs';
import { Na__DlTest__BundleFromDisk, Na__DlTest__ListAssemblyIds } from './Na__DetailLibrary__BundleFromDisk__.mjs';

const THREE = await import('three');
const RT    = await import('../02__Src__AppModules/80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__Index__.js');
const { Na__DlCoords__SuMmToThreeMetres } = await import('../02__Src__AppModules/04__MathUtils/Na__DetailLibrary__Coords__.js');

const VENT_EXCLUDE = { RefPrefixes : ['45_', '47_'], ValeIds : ['44_1004', '30_2003'] };
const DRIFT_TOL_MM = 0.0005;


// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

// The exporter's own decomposition, ported line for line from
// Na__ComponentEditorTools__DecomposeTransformSu (Ruby, ComponentEditorTools
// McpOperations DetailLibrary): a = Transformation#to_a, column-major.
function rubyDecomposeRotDeg(a) {
    let sx = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
    const sy = Math.sqrt(a[4] * a[4] + a[5] * a[5] + a[6] * a[6]);
    const sz = Math.sqrt(a[8] * a[8] + a[9] * a[9] + a[10] * a[10]);
    const det = a[0] * (a[5] * a[10] - a[6] * a[9]) - a[1] * (a[4] * a[10] - a[6] * a[8]) + a[2] * (a[4] * a[9] - a[5] * a[8]);
    if (det < 0) sx = -sx;
    const r00 = a[0] / sx, r10 = a[1] / sx, r20 = a[2] / sx;
    const r11 = a[5] / sy, r21 = a[6] / sy;
    const r12 = a[9] / sz, r22 = a[10] / sz;
    const ry = Math.asin(Math.max(-1, Math.min(1, -r20)));
    let rx, rz;
    if (Math.abs(Math.cos(ry)) > 1e-5) {
        rx = Math.atan2(r21, r22);
        rz = Math.atan2(r10, r00);
    } else {
        rx = Math.atan2(-r12, r11);
        rz = 0;
    }
    const d = 180 / Math.PI;
    return [rx * d, ry * d, rz * d];
}

// The Detail Library's three.js node set-up BEFORE v0.7.16 (Euler XYZ on swapped axes)
function oldThreeLocalMatrix(nRec) {
    const o   = new THREE.Object3D();
    const rot = nRec.Node__RotationSuDeg || [0, 0, 0];
    const scl = nRec.Node__Scale || [1, 1, 1];
    o.position.copy(Na__DlCoords__SuMmToThreeMetres(nRec.Node__PositionSuMm || [0, 0, 0]));
    o.rotation.set(
        THREE.MathUtils.degToRad(rot[0] || 0),
        THREE.MathUtils.degToRad(rot[2] || 0),
        THREE.MathUtils.degToRad(-(rot[1] || 0))
    );
    o.scale.set(scl[0] || 1, scl[2] || 1, scl[1] || 1);
    o.updateMatrix();
    return o.matrix;
}

function maxAbsDiff(a, b) {
    let m = 0;
    for (let i = 0; i < 16; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
    return m;
}

function rootRelative(root, obj) {
    root.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    return new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld);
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

async function buildVent(opener, extra) {
    const bundle = Na__DlTest__BundleFromDisk('44_3001');
    const params = Object.assign({ OpenerType : opener, Exclude : VENT_EXCLUDE }, extra || {});
    const built  = await RT.Na__DlSsot__BuildDetailObject3d(bundle, params, {});
    return { bundle, built };
}


// -----------------------------------------------------------------------------
// 1. The rotation order
// -----------------------------------------------------------------------------

test('resolve composes T*Rz*Ry*Rx*S: the exporter decomposes it back to the same angles (three-axis node)', () => {
    const cases = [[30, -40, 65], [-75, 20, 140], [10, 85, -30], [0, 0, 90], [90, 0, 0], [12.5, -7.25, 33.333]];
    cases.forEach((rot) => {
        const m    = RT.Na__DlSsot__ComposeNodeMatrixSu([100, 200, 300], rot, [1, 1, 1]);
        const back = rubyDecomposeRotDeg(m);
        for (let i = 0; i < 3; i++) assert.ok(Math.abs(back[i] - rot[i]) < 1e-9, 'axis ' + i + ' of ' + rot + ' came back as ' + back);
        assert.deepEqual([m[12], m[13], m[14]], [100, 200, 300]);
    });
});

test('the three.js build of a three-axis node is the resolve matrix with axes swapped; the old Euler order was not', async () => {
    const rot  = [30, -40, 65];
    const nRec = {
        Node__Uid : 'TEST-01', Node__ParentUid : null, Node__Kind : 'ComponentInstance', Node__Label : 'Three-axis test',
        Node__PositionSuMm : [120, -45, 300], Node__RotationSuDeg : rot, Node__Scale : [1, 1, 1], Node__ExplodeOffsetMm : [0, 0, 0]
    };
    const bundle = {
        tier : 'assembly', detailId : 'TEST', assets : {},
        record : { DetailAssembly__Record__Nodes : [nRec], DetailAssembly__Record__Kinematics : { Kinematics__Joints : [] } }
    };
    const res   = RT.Na__DlSsot__ResolveDetailSuMm(bundle, null);
    const built = await RT.Na__DlSsot__BuildDetailObject3d(bundle, null, {});
    const obj   = built.NodesByUid.get('TEST-01').object3d;
    const want  = RT.Na__DlSsot__SuMatrixToThree(res.Nodes[0].MatrixSuMm);
    assert.ok(maxAbsDiff(rootRelative(built.Root, obj).elements, want.elements) < 1e-12);

    // A SketchUp-mm point through the resolve, then swapped, lands where the three.js build puts it
    const pSu  = [37, -11, 52];
    const viaS = Na__DlCoords__SuMmToThreeMetres(RT.Na__DlSsot__Mat4TransformPoint(res.Nodes[0].MatrixSuMm, pSu));
    const via3 = Na__DlCoords__SuMmToThreeMetres(pSu).applyMatrix4(obj.matrixWorld);
    assert.ok(viaS.distanceTo(via3) < 1e-12);

    const oldM = oldThreeLocalMatrix(nRec);
    assert.ok(maxAbsDiff(oldM.elements, want.elements) > 0.05, 'the old order must differ on a node turned about X and Y and Z');
});

test('every assembly: which nodes the old three.js order placed differently (none on 44_3001)', (t) => {
    const report = [];
    Na__DlTest__ListAssemblyIds().forEach((id) => {
        let bundle;
        try { bundle = Na__DlTest__BundleFromDisk(id); } catch (e) { return; }
        const nodes = (bundle.record.DetailAssembly__Record__Nodes || []);
        let differ = 0;
        const multi = [];
        nodes.forEach((n) => {
            const local = RT.Na__DlSsot__ComposeNodeMatrixSu(n.Node__PositionSuMm, n.Node__RotationSuDeg, n.Node__Scale);
            const d = maxAbsDiff(oldThreeLocalMatrix(n).elements, RT.Na__DlSsot__SuMatrixToThree(local).elements);
            if (d > 1e-9) {
                differ++;
                if (multi.length < 3) multi.push(n.Node__Uid + ' ' + JSON.stringify(n.Node__RotationSuDeg));
            }
        });
        report.push(id + ': ' + nodes.length + ' nodes, ' + differ + ' differ' + (multi.length ? (' (' + multi.join('; ') + ')') : ''));
        if (id === '44_3001') assert.equal(differ, 0, '44_3001 must place every node exactly as before');
    });
    report.forEach((line) => t.diagnostic(line));
});


// -----------------------------------------------------------------------------
// 2. Build, identity and exclusions
// -----------------------------------------------------------------------------

test('44_3001 builds with the vent Exclude and never mutates the fetched bundle', async () => {
    const bundle = Na__DlTest__BundleFromDisk('44_3001');
    const before = JSON.stringify(bundle);
    const built  = await RT.Na__DlSsot__BuildDetailObject3d(bundle, { OpenerType : 'etr', Exclude : VENT_EXCLUDE }, {});
    assert.equal(JSON.stringify(bundle), before, 'the raw bundle must not change');
    assert.ok(built.Root.isGroup);
    assert.ok(built.NodesByUid.size > 100);
    assert.equal(built.Warnings.length, 0);

    for (const en of built.NodesByUid.values()) {
        const base = en.valeId || '';
        assert.ok(!base.startsWith('45_') && !base.startsWith('47_'), 'excluded prefix built: ' + en.uid);
        assert.ok(base !== '44_1004' && base !== '30_2003', 'excluded id built: ' + en.uid);
    }

    // Every built mesh says what it is (contract 8.2)
    assert.ok(built.MeshNodes.length > 50);
    built.MeshNodes.forEach((m) => {
        const id = m.userData.Na__DlSsot;
        assert.ok(id && id.ValeId && id.NodeUid && id.MaterialKey, 'mesh without identity: ' + m.name);
        assert.equal(id.MaterialKeys.length, Array.isArray(m.material) ? m.material.length : 1);
        assert.equal(m.userData.na_detailNode.uid, id.NodeUid);
    });

    // The three.js matrix of every node is the resolve's matrix, axes swapped (one composition)
    built.Resolved.Nodes.forEach((rn) => {
        const obj = built.NodesByUid.get(rn.Uid).object3d;
        const d   = maxAbsDiff(rootRelative(built.Root, obj).elements, RT.Na__DlSsot__SuMatrixToThree(rn.MatrixSuMm).elements);
        assert.ok(d < 1e-9, rn.Uid + ' differs by ' + d);
    });
});

test('finish slots reach host.CreateMaterial, and a slot is found for each finish parameter', async () => {
    const bundle = Na__DlTest__BundleFromDisk('44_3001');
    const seen   = {};
    await RT.Na__DlSsot__BuildDetailObject3d(bundle, { OpenerType : 'etr', Exclude : VENT_EXCLUDE }, {
        CreateMaterial : (key, info) => {
            seen[info.FinishSlot || '-'] = (seen[info.FinishSlot || '-'] || 0) + 1;
            assert.equal(info.MaterialKey, key);
            assert.ok(info.NodeUid);
            return new THREE.MeshBasicMaterial({ name : key });
        }
    });
    assert.ok(seen.ExternalFinishMat > 0 && seen.InternalFinishMat > 0 && seen.HardwareFinishMat > 0, JSON.stringify(seen));
});

test('authored edge flags ride on the mesh when the host asks (contract 8.1)', async () => {
    const bundle = Na__DlTest__BundleFromDisk('44_3001');
    const built  = await RT.Na__DlSsot__BuildDetailObject3d(bundle, { Exclude : VENT_EXCLUDE, IncludeEdgeLines : false }, { KeepAuthoredEdges : true });
    let withEdges = 0;
    built.MeshNodes.forEach((m) => {
        const ae = m.userData.Na__DlSsot.AuthoredEdges;
        assert.ok(ae && ae.Positions.length === ae.Count * 6 && ae.Flags.length === ae.Count);
        if (ae.Count > 0) withEdges++;
    });
    assert.ok(withEdges > 50);
    let lines = 0;
    built.Root.traverse((o) => { if (o.isLineSegments2) lines++; });
    assert.equal(lines, 0, 'IncludeEdgeLines false builds no fat lines');
});

test('an excluded parent skips its subtree and the rig still runs', async () => {
    const bundle = Na__DlTest__BundleFromDisk('44_3001');
    const built  = await RT.Na__DlSsot__BuildDetailObject3d(bundle, { Exclude : { NodeUids : ['GRP-03-VENTSASHLEAF'] } }, {});
    assert.ok(!built.NodesByUid.has('GRP-03-VENTSASHLEAF'));
    assert.ok(built.Resolved.Excluded.length > 1, 'the sash leaf subtree goes with it');
    const rig = RT.Na__DlSsot__CreateKinematicsRig(built, {});
    rig.Open();
    runRig(rig, 2000);
    rig.Shut();
    runRig(rig, 2000);
    rig.Dispose();
});


// -----------------------------------------------------------------------------
// 3. The rigs
// -----------------------------------------------------------------------------

for (const opener of ['etr', 'manual']) {
    test('44_3001 ' + opener + ': opens to the record travel and shuts, clevis drift 0.000 mm every frame', async () => {
        const { built } = await buildVent(opener);
        const rig = RT.Na__DlSsot__CreateKinematicsRig(built, {});
        const wantType = opener === 'etr' ? 'EtrChainActuatorLinkage' : 'ManualScrewjackLinkage';
        assert.ok(rig.Mechanisms().some((m) => m.type === wantType), 'no ' + wantType);
        assert.equal(rig.IsOpen(), false);

        let maxDrift = 0;
        const track = () => { maxDrift = Math.max(maxDrift, maxDriftOf(rig)); };
        rig.Open();
        assert.equal(rig.IsOpen(), true, 'IsOpen is true as soon as an open is under way');
        assert.equal(rig.IsMoving(), true, 'IsMoving while the open is under way');
        runRig(rig, 3000, track);
        assert.equal(rig.IsMoving(), false, 'IsMoving false once the vent is still');
        const joint = rig.GetSnapshot().joints.find((j) => !j.isVirtual);
        assert.equal(joint.currentValue, joint.maxValue);
        assert.ok(joint.maxValue > 10 && joint.maxValue <= 20, 'travel from the record: ' + joint.maxValue);

        rig.Shut();
        runRig(rig, 3000, track);
        assert.equal(rig.IsOpen(), false);
        assert.equal(rig.GetSnapshot().joints.find((j) => !j.isVirtual).currentValue, 0);
        assert.ok(maxDrift < DRIFT_TOL_MM, 'clevis drift ' + maxDrift + ' mm');

        rig.Toggle();
        runRig(rig, 3000, track);
        assert.equal(rig.IsOpen(), true, 'Toggle opens a shut vent');
        rig.Dispose();
    });
}

test('the rig solves in the Root frame: same pose under any placement (rotation + translation, det +1)', async () => {
    const { built } = await buildVent('etr');
    const rig = RT.Na__DlSsot__CreateKinematicsRig(built, {});
    rig.SetOpenFraction(0.6);
    const ref = new Map();
    built.NodesByUid.forEach((en, uid) => ref.set(uid, rootRelative(built.Root, en.object3d).clone()));
    const refDrift = maxDriftOf(rig);

    // The Back vent: turned 180 degrees about the vertical, then a general placement inside a S*M*S^-1 holder
    const holderA = new THREE.Group();
    holderA.position.set(3.2, 2.45, -1.7);
    holderA.rotation.set(0, Math.PI, 0);
    const holderB = new THREE.Group();
    holderB.matrixAutoUpdate = false;
    const S = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(1, 2, 3).normalize(), 0.7);
    const M = new THREE.Matrix4().compose(new THREE.Vector3(-4, 1.25, 6), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, -1.1, 0.4)), new THREE.Vector3(1, 1, 1));
    holderB.matrix.copy(S).multiply(M).multiply(S.clone().invert());
    assert.ok(holderB.matrix.determinant() > 0.999);

    for (const holder of [holderA, holderB]) {
        holder.add(built.Root);
        holder.updateMatrixWorld(true);
        rig.SetOpenFraction(0.0);
        rig.SetOpenFraction(0.6);
        let worst = 0;
        built.NodesByUid.forEach((en, uid) => {
            worst = Math.max(worst, maxAbsDiff(rootRelative(built.Root, en.object3d).elements, ref.get(uid).elements));
        });
        assert.ok(worst < 1e-9, 'pose differs under placement by ' + worst);
        assert.ok(Math.abs(maxDriftOf(rig) - refDrift) < 1e-9 && maxDriftOf(rig) < DRIFT_TOL_MM);
        holder.remove(built.Root);
    }
    rig.Dispose();
});

test('a clone has its own node entries and its own rig', async () => {
    const { built } = await buildVent('etr');
    const copy = RT.Na__DlSsot__CloneDetailObject3d(built);
    assert.notEqual(copy.Root, built.Root);
    assert.equal(copy.NodesByUid.size, built.NodesByUid.size);
    copy.MeshNodes.forEach((m) => {
        assert.equal(copy.NodesByUid.get(m.userData.na_detailNode.uid), m.userData.na_detailNode, 'clone mesh points at a clone entry');
    });
    const rigA = RT.Na__DlSsot__CreateKinematicsRig(built, {});
    const rigB = RT.Na__DlSsot__CreateKinematicsRig(copy, {});
    rigB.Open();
    runRig(rigB, 3000);
    runRig(rigA, 100);
    assert.equal(rigB.IsOpen(), true);
    assert.equal(rigA.IsOpen(), false, 'opening the clone leaves the original shut');
    const pick = rigB.ResolvePick(copy.MeshNodes[0]);
    assert.equal(rigA.ResolvePick(copy.MeshNodes[0]), null, 'a rig never answers for another copy');
    assert.ok(pick === null || typeof pick.PromptText === 'string');
});

test('host frame callbacks: the rig registers itself and removes itself on Dispose', async () => {
    const { built } = await buildVent('etr');
    const fns = new Set();
    let renders = 0;
    const rig = RT.Na__DlSsot__CreateKinematicsRig(built, {
        AddFrameCallback    : (fn) => fns.add(fn),
        RemoveFrameCallback : (fn) => fns.delete(fn),
        RequestRender       : () => { renders++; }
    });
    assert.equal(fns.size, 1);
    rig.Open();
    let moving = true;
    for (let i = 0; i < 400 && moving; i++) moving = Array.from(fns)[0](16);
    assert.equal(moving, false);
    assert.ok(renders > 10);
    rig.Dispose();
    assert.equal(fns.size, 0);
});

test('a click on the ETR actuator or the sash opens the vent; the prompt is the Detail Library\'s', async () => {
    const { built } = await buildVent('etr');
    const rig  = RT.Na__DlSsot__CreateKinematicsRig(built, {});
    const etr  = rig.Mechanisms().find((m) => m.type === 'EtrChainActuatorLinkage');
    const mesh = built.MeshNodes.find((m) => m.userData.na_detailNode.uid === etr.motorBodyUid);
    assert.ok(mesh, 'motor body mesh');
    const pick = rig.ResolvePick(mesh);
    assert.equal(pick.PromptText, 'Click ETR chain actuator to open or close roof vent');
    assert.equal(rig.HandleClick(mesh), true);
    runRig(rig, 3000);
    assert.equal(rig.IsOpen(), true);
});

test('21_1001 side-hung casement with stays: a click opens it onto a stay and a second click shuts it', async () => {
    const bundle = Na__DlTest__BundleFromDisk('21_1001');
    const built  = await RT.Na__DlSsot__BuildDetailObject3d(bundle, null, {});
    const rig    = RT.Na__DlSsot__CreateKinematicsRig(built, {});
    const types  = rig.Mechanisms().map((m) => m.type);
    assert.ok(types.includes('PegStayLinkage') || types.includes('SlidingStayLinkage'), 'stays: ' + types.join(', '));

    const casJointId = rig.PrimaryJointIds()[0];
    const casJoint   = rig.Joints().get(casJointId);
    const sashMesh   = built.MeshNodes.find((m) => {
        const pick = rig.ResolvePick(m);
        return pick && pick.Action.kind === 'casement';
    });
    assert.ok(sashMesh, 'a casement mesh to click');
    assert.equal(rig.HandleClick(sashMesh), true);
    runRig(rig, 4000);
    assert.ok(casJoint.currentValue > 10, 'opened to ' + casJoint.currentValue);
    const stay = rig.Mechanisms().find((m) => m.type === 'PegStayLinkage' || m.type === 'SlidingStayLinkage');
    assert.equal(stay.stayEngaged, true);

    rig.HandleClick(sashMesh);
    runRig(rig, 4000);
    assert.equal(casJoint.currentValue, 0);
});


// -----------------------------------------------------------------------------
// 6. The roof vent opening presets (D33)
// -----------------------------------------------------------------------------

test('roof vent presets: the Detail Library words, help and degrees for ETR (17.5) and Manual (12.5)', () => {
    const etr = RT.Na__DlSsot__RoofVentOpeningPresets(17.5);
    assert.deepEqual(etr.map((p) => p.Key), ['Closed', 'Trickle', 'Mid', 'FullOpen']);
    assert.deepEqual(etr.map((p) => p.Label), ['Closed 0°', 'Trickle 5°', 'Mid 10°', 'Full Open']);
    assert.deepEqual(etr.map((p) => p.Deg), [0, 5, 10, 17.5]);
    assert.deepEqual(etr.map((p) => p.TipTitle), ['Closed 0°', 'Trickle 5°', 'Mid 10°', 'Full Open (17.5°)']);
    assert.deepEqual(etr.map((p) => p.Help), [
        'Close roof vent sash onto perimeter EPDM flipper seals (0°).',
        'Crack roof vent open to 5° background trickle ventilation.',
        'Open roof vent to 10° mid-stroke ventilation.',
        'Open roof vent to full safe limit (17.5°).'
    ]);
    const manual = RT.Na__DlSsot__RoofVentOpeningPresets(12.5);
    assert.deepEqual(manual.map((p) => p.Deg), [0, 5, 10, 12.5]);
    assert.equal(manual[3].TipTitle, 'Full Open (12.5°)');
    assert.equal(RT.Na__DlSsot__ROOF_VENT_PRESET_ANIM_MS, 560);
});

test('roof vent presets: clamped to the maximum, rounded to 0.1 degree, and the record must say the maximum', () => {
    assert.deepEqual(RT.Na__DlSsot__RoofVentOpeningPresets(8).map((p) => p.Deg), [0, 5, 8, 8]);
    assert.deepEqual(RT.Na__DlSsot__RoofVentOpeningPresets(3).map((p) => p.Deg), [0, 3, 3, 3]);
    assert.deepEqual(RT.Na__DlSsot__RoofVentOpeningPresets(17.4999).map((p) => p.Deg), [0, 5, 10, 17.5]);
    assert.deepEqual(RT.Na__DlSsot__RoofVentOpeningPresets('17.5').map((p) => p.Deg), [0, 5, 10, 17.5]);
    for (const bad of [undefined, null, '', 'abc', NaN]) {
        assert.throws(() => RT.Na__DlSsot__RoofVentOpeningPresets(bad), /maximum opening angle/);
    }
    const a = RT.Na__DlSsot__RoofVentOpeningPresets(17.5);
    a[0].Label = 'changed';
    assert.equal(RT.Na__DlSsot__RoofVentOpeningPresets(17.5)[0].Label, 'Closed 0°', 'each call returns new objects');
    assert.equal(RT.Na__DlSsot__RoofVentPresetIsOn(5.25, 5), true);
    assert.equal(RT.Na__DlSsot__RoofVentPresetIsOn(5.26, 5), false);
    assert.equal(RT.Na__DlSsot__RoofVentPresetIsOn(undefined, 5), false);
});

for (const opener of ['etr', 'manual']) {
    test('44_3001 ' + opener + ': a host sets, reads and animates the angle of one joint, and the rig gives its presets', async () => {
        const { built } = await buildVent(opener);
        const rig = RT.Na__DlSsot__CreateKinematicsRig(built, {});
        const jid = rig.PrimaryJointIds()[0];
        const j   = rig.GetJoint(jid);
        assert.equal(j.Id, jid);
        assert.equal(j.IsRoofVent, true);
        assert.equal(j.Min, 0);
        assert.ok(j.Max > 10 && j.Max <= 20, 'max from the record: ' + j.Max);
        assert.equal(rig.GetJoint('NO-SUCH-JOINT'), null);
        assert.equal(rig.GetJointAngle('NO-SUCH-JOINT'), null);
        assert.deepEqual(rig.OpeningPresets(jid), RT.Na__DlSsot__RoofVentOpeningPresets(j.Max));

        let maxDrift = 0;
        const track = () => { maxDrift = Math.max(maxDrift, maxDriftOf(rig)); };

        rig.SetJointAngle(jid, 7.5);
        assert.equal(rig.GetJointAngle(jid), 7.5);
        assert.equal(rig.IsOpen(), true);
        rig.SetJointAngle(jid, 99);
        assert.equal(rig.GetJointAngle(jid), j.Max, 'clamped to Max');
        rig.SetJointAngle(jid, -4);
        assert.equal(rig.GetJointAngle(jid), 0, 'clamped to Min');

        for (const preset of rig.OpeningPresets(jid).slice(1).concat([rig.OpeningPresets(jid)[0]])) {
            rig.AnimateJointToAngle(jid, preset.Deg, RT.Na__DlSsot__ROOF_VENT_PRESET_ANIM_MS);
            assert.equal(rig.IsMoving(), true, 'moving to ' + preset.Key);
            assert.equal(rig.GetJoint(jid).Target, preset.Deg, 'target while moving to ' + preset.Key);
            runRig(rig, 2500, track);
            assert.equal(rig.IsMoving(), false);
            assert.equal(rig.GetJointAngle(jid), preset.Deg, preset.Key);
            assert.equal(RT.Na__DlSsot__RoofVentPresetIsOn(rig.GetJointAngle(jid), preset.Deg), true);
        }
        rig.AnimateJointToAngle(jid, 50);
        runRig(rig, 2500, track);
        assert.equal(rig.GetJointAngle(jid), j.Max, 'an animated move is clamped too, default duration');
        assert.ok(maxDrift < DRIFT_TOL_MM, 'clevis drift ' + maxDrift + ' mm');
        rig.Dispose();
    });
}

test('a casement joint has no roof vent presets', async () => {
    const bundle = Na__DlTest__BundleFromDisk('21_1001');
    const built  = await RT.Na__DlSsot__BuildDetailObject3d(bundle, null, {});
    const rig    = RT.Na__DlSsot__CreateKinematicsRig(built, {});
    const jid    = rig.PrimaryJointIds()[0];
    assert.equal(rig.GetJoint(jid).IsRoofVent, false);
    assert.equal(rig.OpeningPresets(jid), null);
});


// -----------------------------------------------------------------------------
// 7. One mechanism march for every output (D42)
// -----------------------------------------------------------------------------

function effectivelyVisible(obj, root) {
    for (let o = obj; o && o !== root; o = o.parent) {
        if (!o.visible) return false;
    }
    return true;
}

for (const opener of ['etr', 'manual']) {
    test('44_3001 ' + opener + ': PoseVentSuMm agrees with the rig, node for node, every 0.5 degree, 1, 2 and 3 bays', async () => {
        let worstMm = 0;
        let worstRot = 0;
        let poses = 0;
        for (const bays of [1, 2, 3]) {
            const { bundle, built } = await buildVent(opener, { VentBays : bays });
            const resolved = RT.Na__DlSsot__ResolveDetailSuMm(bundle, { OpenerType : opener, VentBays : bays, Exclude : VENT_EXCLUDE });
            const rig = RT.Na__DlSsot__CreateKinematicsRig(built, {});
            const jid = rig.PrimaryJointIds()[0];
            const max = rig.GetJoint(jid).Max;
            for (let deg = 0; deg <= max + 1e-9; deg += 0.5) {
                rig.SetJointAngle(jid, deg);
                const pose = RT.Na__DlSsot__PoseVentSuMm(resolved, deg);
                assert.equal(pose.JointId, jid);
                assert.equal(pose.AngleDeg, deg);
                poses++;
                for (const [uid, entry] of built.NodesByUid) {
                    const got = pose.Nodes[uid];
                    assert.ok(got, 'pose has node ' + uid);
                    assert.equal(got.Visible, effectivelyVisible(entry.object3d, built.Root), uid + ' visible at ' + deg);
                    if (!got.Visible) continue;
                    const want = entry.object3d.matrixWorld.elements;
                    const mine = RT.Na__DlSsot__SuMatrixToThree(got.MatrixSuMm).elements;
                    for (let i = 0; i < 16; i++) {
                        const d = Math.abs(want[i] - mine[i]);
                        if (i >= 12 && i <= 14) worstMm = Math.max(worstMm, d * 1000);
                        else worstRot = Math.max(worstRot, d);
                    }
                }
                const snap = rig.GetSnapshot().mechanisms[0];
                const ms   = pose.Mechanisms[0];
                assert.equal(ms.Type, snap.type);
                if (opener === 'etr') assert.equal(ms.Stats.visibleLinkCount, snap.visibleLinkCount, 'links shown at ' + deg);
                assert.ok(ms.Stats.clevisDriftMm < DRIFT_TOL_MM, 'SketchUp-mm drift ' + ms.Stats.clevisDriftMm);
            }
            rig.Dispose();
        }
        assert.ok(worstMm < 1e-6, 'worst position difference ' + worstMm + ' mm over ' + poses + ' poses');
        assert.ok(worstRot < 1e-9, 'worst rotation difference ' + worstRot);
    });
}

test('44_3001 etr shut: only link 01 shows; every other link, and its place, is hidden in every output', async () => {
    const bundle   = Na__DlTest__BundleFromDisk('44_3001');
    const resolved = RT.Na__DlSsot__ResolveDetailSuMm(bundle, { OpenerType : 'etr', Exclude : VENT_EXCLUDE });
    const pose     = RT.Na__DlSsot__PoseVentSuMm(resolved, 0);
    const links    = pose.Parts.filter((p) => p.Role === 'ChainLink');
    assert.equal(links.length, 16);
    assert.deepEqual(links.filter((p) => p.Visible).map((p) => p.Index), [0]);
    assert.deepEqual(pose.Parts.filter((p) => p.Role !== 'ChainLink').map((p) => p.Role), ['Casing', 'LeadNose']);
    links.forEach((p) => assert.equal(pose.Nodes[p.Uid].Visible, p.Visible));
    assert.equal(RT.Na__DlSsot__PoseVentSuMm(resolved, 99).AngleDeg, 17.5, 'clamped to the joint Max');
    assert.equal(RT.Na__DlSsot__PoseVentSuMm(resolved, -3).AngleDeg, 0, 'clamped to the joint Min');
    const open = RT.Na__DlSsot__PoseVentSuMm(resolved, 17.5);
    assert.ok(open.Parts.filter((p) => p.Role === 'ChainLink' && p.Visible).length > 1, 'more links out when open');
    assert.throws(() => RT.Na__DlSsot__PoseVentSuMm(null, 0), /ResolveDetailSuMm/);
});

test('44_3001 manual: the winder parts come back by role, and the march is three-free', async () => {
    const bundle   = Na__DlTest__BundleFromDisk('44_3001');
    const resolved = RT.Na__DlSsot__ResolveDetailSuMm(bundle, { OpenerType : 'manual', Exclude : VENT_EXCLUDE });
    const pose     = RT.Na__DlSsot__PoseVentSuMm(resolved, 10);
    assert.deepEqual(pose.Parts.map((p) => p.Role).sort(), ['Barrel', 'InnerSpindle', 'OuterSpindle', 'SashClevis', 'SwivelHead']);
    pose.Parts.forEach((p) => { assert.equal(p.Visible, true); assert.equal(p.MatrixSuMm.length, 16); });
    const fs  = await import('node:fs');
    const src = fs.readFileSync(new URL('../02__Src__AppModules/80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__VentMechanism__.js', import.meta.url), 'utf8');
    assert.ok(!/from\s+'three/.test(src) && !/import\(\s*'three/.test(src), 'the march module imports no three.js');
});

test('44_3001 PoseVentSuMm, the export contract: every leaf keyed by Uid, unmoved nodes copied exactly, resolved untouched, plain ES module', async () => {
    for (const opener of ['etr', 'manual']) {
        const bundle   = Na__DlTest__BundleFromDisk('44_3001');
        const resolved = RT.Na__DlSsot__ResolveDetailSuMm(bundle, { OpenerType : opener, Exclude : VENT_EXCLUDE });
        const before   = JSON.stringify(resolved.Nodes.map((n) => [n.Uid, n.MatrixSuMm, n.LocalMatrixSuMm]));
        for (const deg of [0, 17.5]) {
            const pose  = RT.Na__DlSsot__PoseVentSuMm(resolved, deg);
            const mech  = new Set(pose.Parts.map((p) => p.Uid));
            const sash  = new Set();
            const kin   = (resolved.AssemblyDoc.DetailAssembly__Record__Kinematics || {}).Kinematics__Joints || [];
            const tgts  = new Set(kin.map((j) => j.Joint__TargetNodeUid));
            resolved.Nodes.forEach((n) => { for (let u = n.Uid; u; u = (resolved.Nodes.find((m) => m.Uid === u) || {}).ParentUid) { if (tgts.has(u)) { sash.add(n.Uid); break; } } });
            resolved.Leaves.forEach((leaf) => {
                const got = pose.Nodes[leaf.Uid];
                assert.ok(got, 'leaf ' + leaf.Uid + ' has a pose entry');
                assert.equal(got.MatrixSuMm.length, 16);
                assert.notEqual(got.MatrixSuMm, leaf.MatrixSuMm, 'a copy, never the resolve array');
                const moved = mech.has(leaf.Uid) || (deg !== 0 && sash.has(leaf.Uid));
                if (!moved) {
                    for (let i = 0; i < 16; i++) assert.ok(Object.is(got.MatrixSuMm[i], leaf.MatrixSuMm[i]), leaf.Uid + ' element ' + i + ' copied exactly at ' + deg);
                    assert.equal(got.Visible, true);
                }
            });
        }
        assert.equal(JSON.stringify(resolved.Nodes.map((n) => [n.Uid, n.MatrixSuMm, n.LocalMatrixSuMm])), before, 'resolved is never changed');
    }
    const { spawnSync } = await import('node:child_process');
    const url = new URL('../02__Src__AppModules/80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__VentMechanism__.js', import.meta.url).href;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', "const m = await import('" + url + "'); if (typeof m.Na__DlSsot__PoseVentSuMm !== 'function') process.exit(3);"], { encoding : 'utf8' });
    assert.equal(run.status, 0, 'plain Node import, no three resolver: ' + run.stderr);
});
