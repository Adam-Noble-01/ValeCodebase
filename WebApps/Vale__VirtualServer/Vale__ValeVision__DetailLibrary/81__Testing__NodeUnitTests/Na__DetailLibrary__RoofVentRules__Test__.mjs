// =============================================================================
// VALEVISION DETAIL LIBRARY - ROOF VENT SET-OUT RULES UNIT TESTS
// =============================================================================
//
// Run with: node --test 81__Testing__NodeUnitTests/Na__DetailLibrary__RoofVentRules__Test__.mjs
//
// PURPOSE : The roof vent numbers (widths, kerb, angles, the ETR bracket, the
//           ridge datum) live only in the 44_3001 record's
//           Configurator__SetOutRules (08-Dec-2026, Detail Library v0.7.14).
//           These tests prove RoofVentBuilder reads them from the record, that a
//           changed rule moves the builder, that a missing rule stops it, and
//           that a finish key the builder does not know passes through, and
//           that IntoEaves builds the deep bottom rail with nothing below it.
//
// =============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import {
    Na__DlRoofVent__ReadSetOutRules,
    Na__DlRoofVent__ReadOpenerSets,
    Na__DlRoofVent__ComputeWidthBoundsMm,
    Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm,
    Na__DlRoofVent__ParameterDefs,
    Na__DlRoofVent__DefaultParams,
    Na__DlRoofVent__NormaliseParams,
    Na__DlRoofVent__UnknownFinishKeys,
    Na__DlRoofVent__ApplyToBundle
} from '../02__Src__AppModules/72__Feature__CustomConfigurator/Na__DetailLibrary__RoofVentBuilder__.js';
import { Na__DlTest__BundleFromDisk } from './Na__DetailLibrary__BundleFromDisk__.mjs';

const VENT_ID = '44_3001';

function freshBundle() {
    return Na__DlTest__BundleFromDisk(VENT_ID);
}

function rulesOf(doc) {
    return doc.DetailAssembly__Record__Configurator.Configurator__SetOutRules;
}

function cloneDoc(doc) {
    return JSON.parse(JSON.stringify(doc));
}


// REGION | The Rules Read From the Record
// -----------------------------------------------------------------------------

test('ReadSetOutRules returns the record values, not typed ones', () => {
    const doc = freshBundle().record;
    const raw = rulesOf(doc);
    const R   = Na__DlRoofVent__ReadSetOutRules(doc);

    assert.equal(R.canonicalPitchDeg, raw.SetOut__CanonicalPitchDeg);
    assert.equal(R.maxOverallWidthMm, raw.SetOut__MaxOverallWidthMm);
    assert.equal(R.kerbTotalMm, raw.SetOut__KerbUpSlopeMm.Total);
    assert.equal(R.kerbTopRailMm + R.kerbClearMm + R.kerbBottomRailMm, R.kerbTotalMm);
    assert.equal(R.maxAngleDeg.etr, raw.SetOut__MaxOpeningAngleDeg.etr);
    assert.equal(R.maxAngleDeg.manual, raw.SetOut__MaxOpeningAngleDeg.manual);
    assert.equal(R.intoEavesKerbTotalMm, raw.SetOut__IntoEaves.KerbTotalMm);
    assert.deepEqual(Array.from(R.ridgeDatumPointSuMm), raw.SetOut__RidgeDatumPointSuMm);
    assert.ok(Object.isFrozen(R));
});

test('the ridge datum s0 at the canonical pitch matches the CAD 48.947', () => {
    const doc = freshBundle().record;
    const R   = Na__DlRoofVent__ReadSetOutRules(doc);
    const s0  = Na__DlRoofVent__ComputeTopRailRidgeDatumS0Mm(R.canonicalPitchDeg, doc);
    assert.ok(Math.abs(s0 - 48.946592) < 1e-5, 's0 = ' + s0);
});

test('every opener ref sits in exactly one list', () => {
    const doc  = freshBundle().record;
    const sets = Na__DlRoofVent__ReadOpenerSets(doc);
    for (const id of sets.etr) assert.ok(!sets.manual.has(id), id + ' is in both ETR and Manual');
});


// REGION | A Changed Rule Moves the Builder
// -----------------------------------------------------------------------------

test('a changed width rule moves the width bounds', () => {
    const doc = freshBundle().record;
    const before = Na__DlRoofVent__ComputeWidthBoundsMm(1, 'etr', doc);
    assert.equal(before.minOverallMm, rulesOf(doc).SetOut__MinOverallWidthMmByBays['1'].etr);
    assert.equal(before.maxOverallMm, rulesOf(doc).SetOut__MaxOverallWidthMm);

    const test2 = cloneDoc(doc);
    rulesOf(test2).SetOut__MinOverallWidthMmByBays['1'].etr = 500;
    rulesOf(test2).SetOut__MaxOverallWidthMm = 1600;
    const after = Na__DlRoofVent__ComputeWidthBoundsMm(1, 'etr', test2);
    assert.equal(after.minOverallMm, 500);
    assert.equal(after.maxOverallMm, 1600);
});

test('a changed kerb rule moves the up-slope clamp', () => {
    const test2 = cloneDoc(freshBundle().record);
    rulesOf(test2).SetOut__KerbUpSlopeMm.Max = 1200;
    const p = Na__DlRoofVent__NormaliseParams(test2, { VentUpSlopeMm: 9999 });
    assert.equal(p.VentUpSlopeMm, 1200);
});

test('a changed angle rule moves the opener maximum in the built vent', () => {
    const bundle = freshBundle();
    const base   = Na__DlRoofVent__ApplyToBundle(bundle, {});
    const test2  = freshBundle();
    rulesOf(test2.record).SetOut__MaxOpeningAngleDeg.etr = 15;
    const moved  = Na__DlRoofVent__ApplyToBundle(test2, {});
    assert.match(String(base.parameterSummary), /17\.5/);
    assert.match(String(moved.parameterSummary), /15/);
});


// REGION | A Missing or Broken Rule Stops the Builder
// -----------------------------------------------------------------------------

test('a missing SetOutRules block throws', () => {
    const test2 = cloneDoc(freshBundle().record);
    delete test2.DetailAssembly__Record__Configurator.Configurator__SetOutRules;
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(test2), /SetOutRules/);
    assert.throws(() => Na__DlRoofVent__DefaultParams(test2));
});

test('a kerb that does not add up throws', () => {
    const test2 = cloneDoc(freshBundle().record);
    rulesOf(test2).SetOut__KerbUpSlopeMm.Clear = 480;
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(test2), /[Kk]erb/);
});

test('an opener ref in both lists throws', () => {
    const test2 = cloneDoc(freshBundle().record);
    const refs  = test2.DetailAssembly__Record__Configurator.Configurator__OpenerAssetRefs;
    refs.manual.push(refs.etr[0]);
    assert.throws(() => Na__DlRoofVent__ReadOpenerSets(test2));
});


// REGION | Finishes Pass Through (Board POST 05 Item 1, DATUM D15)
// -----------------------------------------------------------------------------

test('a finish key the builder does not know passes through and is reported', () => {
    const doc = freshBundle().record;
    const odd = 'MAT999__Test__NotInTheRecordOptions';
    const p   = Na__DlRoofVent__NormaliseParams(doc, { ExternalFinishMat: odd });
    assert.equal(p.ExternalFinishMat, odd);

    const unknown = Na__DlRoofVent__UnknownFinishKeys(doc, p);
    assert.deepEqual(unknown, [{ Param: 'ExternalFinishMat', Key: odd }]);

    const built = Na__DlRoofVent__ApplyToBundle(freshBundle(), { ExternalFinishMat: odd });
    assert.deepEqual(built.unknownFinishKeys, [{ Param: 'ExternalFinishMat', Key: odd }]);
});

test('an empty finish takes the record default', () => {
    const doc  = freshBundle().record;
    const defs = Na__DlRoofVent__DefaultParams(doc);
    const p    = Na__DlRoofVent__NormaliseParams(doc, { ExternalFinishMat: '' });
    assert.equal(p.ExternalFinishMat, defs.ExternalFinishMat);
});


// REGION | Width Slider Bounds Per Opener (Board POST 08 Item 4)
// -----------------------------------------------------------------------------

test('the width slider starts at the smallest width any opener allows, each opener keeps its own minimum', () => {
    const doc  = freshBundle().record;
    const by   = rulesOf(doc).SetOut__MinOverallWidthMmByBays;
    const defs = Na__DlRoofVent__ParameterDefs(doc);
    const w    = defs.find((d) => d.Param__Key === 'OverallVentWidthMm');
    assert.equal(w.Param__Min, Math.min(...Object.values(by).map((v) => Math.min(v.etr, v.manual))));

    const man = Na__DlRoofVent__NormaliseParams(doc, { VentBays: 1, OpenerType: 'manual', OverallVentWidthMm: 400 });
    assert.equal(man.OverallVentWidthMm, 400, 'a 400 Manual single builds unclamped');
    const etr = Na__DlRoofVent__NormaliseParams(doc, { VentBays: 1, OpenerType: 'etr', OverallVentWidthMm: 400 });
    assert.equal(etr.OverallVentWidthMm, by['1'].etr, 'an ETR single still clamps to its own minimum');
});


// REGION | Into Eaves (SetOut__IntoEaves)
// -----------------------------------------------------------------------------

const DOWN = [0.0, -Math.cos(22.5 * Math.PI / 180), -Math.sin(22.5 * Math.PI / 180)];

function nodesByUid(res) {
    return new Map(res.record.DetailAssembly__Record__Nodes.map((n) => [n.Node__Uid, n]));
}

function dsOf(pt, origin) {
    return (pt[1] - origin[1]) * DOWN[1] + (pt[2] - origin[2]) * DOWN[2];
}

const BELOW_VENT = /^(CFG-RV-UNDER-GB-|PRT-44_1004-|SWP-HOST-SEAL28-|SWP-HOST-UFOAM-|SWP-HOST-LFOAM-)/;

for (const extra of [{}, { VentBays: 3, OverallVentWidthMm: 1350 }, { OpenerType: 'manual' }, { TopRailWidthMm: '82', VentUpSlopeMm: 800 }]) {
    test('into eaves ' + JSON.stringify(extra) + ': deep bottom rail, stiles to the kerb end, nothing below the vent', () => {
        const R   = Na__DlRoofVent__ReadSetOutRules(freshBundle().record);
        // The shut sash's seat over the host glass (DATUM D30) is the one other difference: an into-eaves vent has no pane
        // below it, so the seat is off there, and here the vent off the eaves is built with a glass top it already clears
        const off = Na__DlRoofVent__ApplyToBundle(freshBundle(), Object.assign({ HostGlassTopMm: 0 }, extra));
        const on  = Na__DlRoofVent__ApplyToBundle(freshBundle(), Object.assign({ IntoEaves: 'on' }, extra));
        const A   = nodesByUid(off);
        const B   = nodesByUid(on);
        const dSlp = (Number(extra.VentUpSlopeMm) || R.kerbTotalMm) - R.kerbTotalMm;

        // The rail and its profile
        const rail = B.get('SWP-KERB-BOTTOM-RAIL');
        const ieId = '44_2003__CFG_IE' + Math.round(R.intoEavesBottomRailMm);
        assert.equal(rail.Node__RefValeId, ieId);
        const prof = on.assets[ieId].DetailAsset__Record__Profile2d;
        assert.equal(prof.Profile__BoundsMm.MinMm[0], -R.intoEavesBottomRailMm);
        const us = prof.Profile__Regions[0].Region__OuterRingMm.map((p) => p[0]);
        assert.equal(Math.min(...us), -R.intoEavesBottomRailMm);
        assert.equal(off.assets['44_2003'].DetailAsset__Record__Profile2d.Profile__BoundsMm.MinMm[0], -R.kerbBottomRailMm, 'the master profile is untouched');

        // The stiles run to the into-eaves kerb end; the rail's inner face does not move
        const origin = A.get('SWP-KERB-TOP-RAIL').Node__Sweep.Sweep__StartSuMm;
        const left   = B.get('SWP-KERB-STILE-LEFT').Node__Sweep.Sweep__EndSuMm;
        assert.ok(Math.abs(dsOf(left, origin) - (R.intoEavesKerbTotalMm + dSlp)) < 1e-3, 'stile end ' + dsOf(left, origin));
        assert.deepEqual(rail.Node__Sweep.Sweep__StartSuMm, A.get('SWP-KERB-BOTTOM-RAIL').Node__Sweep.Sweep__StartSuMm);

        // Nothing below the vent
        const removed = [...A.keys()].filter((u) => !B.has(u));
        assert.ok(removed.length > 0);
        for (const u of removed) assert.match(u, BELOW_VENT, u + ' was removed but is not below the vent');
        for (const u of B.keys()) assert.doesNotMatch(u, BELOW_VENT, u + ' is below the vent');
        assert.equal([...B.keys()].filter((u) => !A.has(u)).length, 0, 'into eaves adds no node');

        // Every other node is the same: the opening, sash, opener and ridge do not move
        const changed = [...B.keys()].filter((u) => JSON.stringify(A.get(u)) !== JSON.stringify(B.get(u)));
        assert.deepEqual(changed.sort(), ['SWP-KERB-BOTTOM-RAIL', 'SWP-KERB-STILE-LEFT', 'SWP-KERB-STILE-RIGHT']);
        assert.deepEqual(on.record.DetailAssembly__Record__Kinematics, off.record.DetailAssembly__Record__Kinematics);
        assert.match(on.parameterSummary, /Into Eaves/);
    });
}

test('the into-eaves overrun is read from the record', () => {
    const doc = freshBundle().record;
    const R   = Na__DlRoofVent__ReadSetOutRules(doc);
    assert.equal(R.intoEavesMaxOverrunMm, rulesOf(doc).SetOut__IntoEaves.MaxOverrunPastEavesMm);
    const test2 = cloneDoc(doc);
    delete rulesOf(test2).SetOut__IntoEaves.MaxOverrunPastEavesMm;
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(test2), /MaxOverrunPastEavesMm/);
});

test('IntoEaves is off unless it is on', () => {
    const doc = freshBundle().record;
    assert.equal(Na__DlRoofVent__DefaultParams(doc).IntoEaves, 'off');
    assert.equal(Na__DlRoofVent__NormaliseParams(doc, { IntoEaves: 'ON' }).IntoEaves, 'on');
    assert.equal(Na__DlRoofVent__NormaliseParams(doc, { IntoEaves: 645 }).IntoEaves, 'off');
});


// REGION | The Sensor and Thermostat Codes (SetOut__SensorAndControl, Board POST 11 Item 3)
// -----------------------------------------------------------------------------

test('the rain sensor and thermostat codes are read from the record and drive the built vent', () => {
    const bundle = freshBundle();
    const R      = Na__DlRoofVent__ReadSetOutRules(bundle.record);
    const raw    = rulesOf(bundle.record).SetOut__SensorAndControl;
    assert.equal(R.rainSensorValeId, raw.RainSensorValeId);
    assert.equal(R.thermostatValeId, raw.ThermostatValeId);

    const out  = Na__DlRoofVent__ApplyToBundle(bundle, { OpenerType: 'etr', ShowSensorsAndControl: 'on' });
    const refs = out.record.DetailAssembly__Record__Nodes.map((n) => n.Node__RefValeId);
    assert.ok(refs.includes(R.rainSensorValeId), 'the rain sensor is built from its record code');
    assert.ok(refs.includes(R.thermostatValeId), 'the thermostat is built from its record code');
});

test('a missing or malformed sensor code throws', () => {
    const doc = freshBundle().record;
    const gone = cloneDoc(doc);
    delete rulesOf(gone).SetOut__SensorAndControl;
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(gone), /SetOut__SensorAndControl is missing/);
    const bad = cloneDoc(doc);
    rulesOf(bad).SetOut__SensorAndControl.ThermostatValeId = 'thermostat';
    assert.throws(() => Na__DlRoofVent__ReadSetOutRules(bad), /ThermostatValeId must be a Vale Id/);
});
