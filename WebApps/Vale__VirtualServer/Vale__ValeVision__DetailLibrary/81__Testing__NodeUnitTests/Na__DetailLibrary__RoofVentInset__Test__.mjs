// =============================================================================
// VALEVISION DETAIL LIBRARY - ROOF VENT OUTERMOST PART INSET UNIT TESTS
// =============================================================================
//
// Run with: node --test 81__Testing__NodeUnitTests/Na__DetailLibrary__RoofVentInset__Test__.mjs
//
// PURPOSE : The 44_3001 record says how far inside its outer glaze bar centre
//           the vent's outermost own part stops, along the ridge (X):
//           Configurator__SetOutRules.SetOut__OutermostPartInsetMm (08-Dec-2026,
//           Detail Library v0.7.14, DATUM D26, board POST 36 item 3). A lantern
//           that stops a vent at a ridge block reads it from there. These tests
//           build the vent and prove the number:
//           1. The key is in the record, a positive number, with its note.
//           2. At every bay count (its narrowest width for the opener, the
//              default and the widest), at the lowest, the drawn and the highest
//              pitch, ETR and Manual, every own part of the vent lies inside the
//              outer bar centres by at least the inset, and the outermost part
//              on each side sits exactly at the inset and is the stile side lead
//              44_2008.
//           3. The same with the vent run into the eaves.
//           The vent's own parts are every node outside the host context group
//           (GRP-01-HOSTLANTERNCONTEXT, the lantern's own roof) except the wall
//           thermostat (SetOut__SensorAndControl.ThermostatValeId), a wall unit.
//           Open or shut makes no difference: the sash turns about X.
//
// =============================================================================

import test from 'node:test';
import assert from 'node:assert/strict';

import { Na__DlRoofVent__ApplyToBundle } from '../02__Src__AppModules/72__Feature__CustomConfigurator/Na__DetailLibrary__RoofVentBuilder__.js';
import { Na__DlProfileSweep__BuildGeometry3dFromSweep } from '../02__Src__AppModules/04__MathUtils/Na__DetailLibrary__ProfileSweep__.js';
import { Na__DlTest__BundleFromDisk } from './Na__DetailLibrary__BundleFromDisk__.mjs';

const VENT_ID     = '44_3001';
const HOST_GROUP  = 'GRP-01-HOSTLANTERNCONTEXT';
const OUTER_PART  = '44_2008';
const TOL_MM      = 1e-6;


// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function rulesOf(doc) {
    return doc.DetailAssembly__Record__Configurator.Configurator__SetOutRules;
}

// A mesh node's vertices in the assembly frame: T * Rz * Ry * Rx * S, as the viewer places them
function meshPointsMm(node, geom) {
    const d2r = Math.PI / 180.0;
    const r   = (node.Node__RotationSuDeg || [0, 0, 0]).map((c) => Number(c) * d2r);
    const S   = node.Node__Scale || [1, 1, 1];
    const T   = node.Node__PositionSuMm || [0, 0, 0];
    const cx  = Math.cos(r[0]), sx = Math.sin(r[0]), cy = Math.cos(r[1]), sy = Math.sin(r[1]), cz = Math.cos(r[2]), sz = Math.sin(r[2]);
    const mul = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
    const M   = mul([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], mul([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], [[1, 0, 0], [0, cx, -sx], [0, sx, cx]]));
    return geom.Geometry__VerticesMm.map((v) => {
        const l = [Number(v[0]) * S[0], Number(v[1]) * S[1], Number(v[2]) * S[2]];
        return [0, 1, 2].map((i) => M[i][0] * l[0] + M[i][1] * l[1] + M[i][2] * l[2] + Number(T[i]));
    });
}

// Builds the vent and returns each own part's X extent
function ownPartExtents(params) {
    const bundle  = Na__DlTest__BundleFromDisk(VENT_ID);
    const thermo  = rulesOf(bundle.record).SetOut__SensorAndControl.ThermostatValeId;
    const out     = Na__DlRoofVent__ApplyToBundle(bundle, params);
    const nodes   = out.record.DetailAssembly__Record__Nodes;
    const byUid   = new Map(nodes.map((n) => [n.Node__Uid, n]));
    const inHost  = (n) => {
        for (let p = n; p; p = byUid.get(p.Node__ParentUid)) if (p.Node__Uid === HOST_GROUP) return true;
        return false;
    };
    assert.ok(byUid.has(HOST_GROUP), 'the record has its host context group ' + HOST_GROUP);
    const parts = [];
    for (const n of nodes) {
        if (!n.Node__RefValeId || inHost(n)) continue;
        const base = String(n.Node__RefValeId).split('__')[0];
        if (base === thermo) continue;
        const asset = out.assets[n.Node__RefValeId];
        assert.ok(asset, n.Node__Uid + ': ' + n.Node__RefValeId + ' is in the bundle');
        const pts = n.Node__Sweep
            ? Na__DlProfileSweep__BuildGeometry3dFromSweep(asset, n.Node__Sweep).Geometry__VerticesMm
            : meshPointsMm(n, asset.DetailAsset__Record__Geometry3d);
        let lo = Infinity, hi = -Infinity;
        for (const p of pts) { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); }
        parts.push({ uid : n.Node__Uid, base : base, lo : lo, hi : hi });
    }
    assert.ok(parts.length > 40, parts.length + ' own parts measured');
    return parts;
}

function checkInset(parts, widthMm, insetMm, label) {
    const half  = widthMm / 2.0;
    const left  = parts.reduce((a, b) => (b.lo < a.lo ? b : a));
    const right = parts.reduce((a, b) => (b.hi > a.hi ? b : a));
    parts.forEach((p) => {
        assert.ok(p.lo >= -half + insetMm - TOL_MM, label + ': ' + p.uid + ' (' + p.base + ') is ' + (p.lo + half).toFixed(4) + ' mm inside the left bar centre');
        assert.ok(p.hi <= half - insetMm + TOL_MM, label + ': ' + p.uid + ' (' + p.base + ') is ' + (half - p.hi).toFixed(4) + ' mm inside the right bar centre');
    });
    assert.ok(Math.abs(left.lo + half - insetMm) < TOL_MM, label + ': the outermost left part sits ' + (left.lo + half).toFixed(4) + ' mm in, not ' + insetMm);
    assert.ok(Math.abs(half - right.hi - insetMm) < TOL_MM, label + ': the outermost right part sits ' + (half - right.hi).toFixed(4) + ' mm in, not ' + insetMm);
    assert.equal(left.base, OUTER_PART, label + ': the outermost left part is the stile side lead');
    assert.equal(right.base, OUTER_PART, label + ': the outermost right part is the stile side lead');
}


// REGION | The Record Holds the Inset
// -----------------------------------------------------------------------------

test('the record holds SetOut__OutermostPartInsetMm, a positive number, with its note naming the part', () => {
    const rules = rulesOf(Na__DlTest__BundleFromDisk(VENT_ID).record);
    const inset = rules.SetOut__OutermostPartInsetMm;
    assert.equal(typeof inset, 'number');
    assert.ok(inset > 0, 'inset ' + inset);
    assert.equal(typeof rules.SetOut__OutermostPartInsetNote, 'string');
    assert.ok(rules.SetOut__OutermostPartInsetNote.includes(OUTER_PART), 'the note names ' + OUTER_PART);
});


// REGION | Every Bay Count, Width, Pitch and Opener
// -----------------------------------------------------------------------------

const RULES   = rulesOf(Na__DlTest__BundleFromDisk(VENT_ID).record);
const INSET   = RULES.SetOut__OutermostPartInsetMm;
const PITCHES = [RULES.SetOut__PitchMinDeg, RULES.SetOut__CanonicalPitchDeg, RULES.SetOut__PitchMaxDeg];

for (const opener of ['etr', 'manual']) {
    for (const bays of RULES.SetOut__BaysAllowed) {
        const minW   = RULES.SetOut__MinOverallWidthMmByBays[String(bays)][opener];
        const widths = [...new Set([minW, Math.max(minW, RULES.SetOut__DefaultOverallWidthMm), RULES.SetOut__MaxOverallWidthMm])];
        test(opener + ', ' + bays + ' bay(s), widths ' + widths.join(', ') + ', pitches ' + PITCHES.join(', ') + ': the outermost part sits ' + INSET + ' mm inside the outer bar centres', () => {
            for (const w of widths) {
                for (const theta of PITCHES) {
                    const params = { OpenerType : opener, VentBays : bays, OverallVentWidthMm : w, BarCentresMm : w / bays, PitchDeg : theta };
                    checkInset(ownPartExtents(params), w, INSET, opener + ' ' + bays + ' bays ' + w + ' mm at ' + theta + ' degrees');
                }
            }
        });
    }
}


// REGION | Into the Eaves
// -----------------------------------------------------------------------------

test('run into the eaves (IntoEaves on), ETR and Manual, the inset holds', () => {
    for (const opener of ['etr', 'manual']) {
        for (const theta of [12, 40]) {
            const w      = RULES.SetOut__DefaultOverallWidthMm;
            const params = { OpenerType : opener, VentBays : 2, OverallVentWidthMm : w, BarCentresMm : w / 2, PitchDeg : theta, IntoEaves : 'on' };
            checkInset(ownPartExtents(params), w, INSET, opener + ' into eaves at ' + theta + ' degrees');
        }
    }
});
