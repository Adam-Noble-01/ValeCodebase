// Proves the roof vent placement (placement contract v1.2, sections 3, 5, 6.9
// and 7.6) through the real modules: the skeleton solver, the glaze bar layout,
// the glazing panel layout, the rules loader reading the Detail Library's own
// 44_3001 record from disk, and the placement solve.
//
// WHAT IS ASSERTED
//
//   THE RULES ARE THE RECORD'S    the loader maps Configurator__SetOutRules and
//                                 fails closed (null, a reason) on a broken record
//   THE WINDOWS                   1, 2, 3 and 4+ commons; odd and even; Mode01 and
//                                 Mode02; forced OnePaneRidge and CentralBarOnly;
//                                 centred, equal bays, edges on ridge stations
//   THE SIDES                     both, one, the remap; ids, IndexOnSide order;
//                                 depth over width turns them Left and Right
//   TWO PER SIDE                  symmetric about the ridge centre, never sharing a bar
//   THE MATRIX                    det +1; the ridge datum lands on the lantern's ridge
//                                 line and a point down the 03 - Datum lands on the
//                                 slope face plane, within 0.5 mm, both slopes, at 12,
//                                 22.5 and 40 degrees
//   THE BAR CHANGES               stopped bars end at the kerb's bottom, trims on the
//                                 right ids, into eaves removes them
//   THE FALLBACKS                 no rules, pyramid, a blocked size
//   NO TYPED FALLBACKS            a missing config key names itself; no typed record
//                                 id or pyramid threshold (POST 15)
//   THE SENSOR CODES              Rules.SensorAndControl from the record (POST 21, D23)
//   THE RIDGE BLOCKS (D26)        the switch off (shipped): no D26 keys, ends on the ridge
//                                 ends; on: E from the ridge index and the record's inset,
//                                 no bar id on an end station, glass beside panes, the seed
//                                 template refused, fail closed without a block number
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const APP = path.join(__dirname, '..');
const MOD = path.join(APP, '02__Src__AppModules');
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));

const appConfig = Object.assign({},
    readJson(path.join(MOD, '02__AppData/VghLantern__AppConfig__Main__.json')),
    readJson(path.join(MOD, '02__AppData/Na__PbrMaterials__Config.json')),
    readJson(path.join(MOD, '06__Env3d__ThreeRenderPipeline/Na__Env3d__Config.json')));

const ventConfig = readJson(path.join(MOD, '02__AppData/VghLantern__AppData__RoofVentRules__Config__.json'));
const recordPath = path.join(APP, ventConfig.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Source.Source__NodeRecordPath);
const record     = readJson(recordPath);

const GEOMETRY = [
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofPitchCalculator__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__BaseFrameAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__SkeletonSolver__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazeBarLayout__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__SectionLoopBuilder__.js'
];
const LOADERS = [
    '02__AppData/VghLantern__AppData__AssetRegistry__.js',
    '02__AppData/VghLantern__AppData__GlazeBarSystemLoader__.js',
    '02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js'
];

function sandboxWith(files) {
    const sandbox = { console: { log() {}, warn() {}, error: console.error }, Math, JSON, Date, isNaN, isFinite,
                      parseInt, parseFloat, Number, String, Array, Object, Infinity, NaN, Error, Promise, setTimeout };
    sandbox.window = sandbox;
    sandbox.VghLantern__AppCore__StateManager = { VghLantern__StateManager__GetAppConfig: () => appConfig };
    sandbox.VghLantern__AppCore__ConfigLoader = {
        VghLantern__ConfigLoader__RequireNumber: (s, k) => (s && typeof s[k] === 'number') ? s[k] : 0,
        VghLantern__ConfigLoader__RequireString: (s, k) => (s && typeof s[k] === 'string') ? s[k] : '',
        VghLantern__ConfigLoader__RequireArray:  (s, k) => (s && Array.isArray(s[k])) ? s[k] : []
    };
    sandbox.fetch = (url) => {
        const target = path.join(APP, String(url).split('?')[0]);
        if (!fs.existsSync(target)) return Promise.resolve({ ok: false, status: 404 });
        const text = fs.readFileSync(target, 'utf8');
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(text)) });
    };
    vm.createContext(sandbox);
    files.forEach(rel => vm.runInContext(fs.readFileSync(path.join(MOD, rel), 'utf8'), sandbox, { filename: rel }));
    return sandbox;
}

let failures = 0;
const check = (label, ok, detail) => {
    console.log(`${ok ? 'PASS ' : 'FAIL '} ${label}${detail ? '  ' + detail : ''}`);
    if (!ok) failures++;
};
const DEG = Math.PI / 180;
const r3 = v => Math.round(v * 1000) / 1000;

function lanternOf(o) {
    return {
        Lantern__Form__Config: { Lantern__Form__Config__RoofForm: o.form || 'Hipped Ridge' },
        Lantern__Dimensions__Config: { Lantern__Dimensions__Config__WidthMm: o.w, Lantern__Dimensions__Config__DepthMm: o.d },
        Lantern__RoofPitch__Config: { Lantern__RoofPitch__Config__PitchDegrees: o.p || 22.5 },
        Lantern__BuildersUpstandAndBase__Config: { Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm: 150,
                                                   Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm: 110 },
        Lantern__GlazingBars__Config: { Lantern__GlazingBars__Config__SetOutMode: o.mode || 'Mode01',
                                        Lantern__GlazingBars__Config__TargetSpacingMm: o.s || 450,
                                        Lantern__GlazingBars__Config__HorizontalTransomEnabled: !!o.transom,
                                        Lantern__GlazingBars__Config__TrimOptionId: o.trim || '45_2031' },
        Lantern__FinishAndGlazing__Config: { Lantern__FinishAndGlazing__Config__FrameFinish: 'Anthracite Grey',
                                             Lantern__FinishAndGlazing__Config__JoineryPaintFinish: 'Farrow and Ball Ammonite' },
        Lantern__Ventilation__Config: {
            Lantern__Ventilation__Config__OpenerType: o.opener === undefined ? 'etr' : o.opener,
            Lantern__Ventilation__Config__VentBays: o.bays || 2,
            Lantern__Ventilation__Config__RainSensorAndThermostat: 'on',
            Lantern__Ventilation__Config__VentsPerSide: o.perSide || 1,
            Lantern__Ventilation__Config__VentSides: o.sides || 'both'
        }
    };
}

// The slope face of a vent's side, from the skeleton's own long slope face:
// its plane through the eaves datum line, outward normal from its Newell sum.
function facePlane(skeleton, slopeKey) {
    const face = skeleton.Faces.find(f => f.SlopeKey === slopeKey && f.Points.length === 4)
              || skeleton.Faces.find(f => f.SlopeKey === slopeKey);
    const pts = face.Points.map(p => Array.isArray(p) ? p : [p.X !== undefined ? p.X : p.x, p.Y !== undefined ? p.Y : p.y, p.Z !== undefined ? p.Z : p.z]);
    const n = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        n[0] += (a[1] - b[1]) * (a[2] + b[2]);
        n[1] += (a[2] - b[2]) * (a[0] + b[0]);
        n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const len = Math.hypot(n[0], n[1], n[2]);
    const u = n.map(x => x / len);
    if (u[2] < 0) { u[0] = -u[0]; u[1] = -u[1]; u[2] = -u[2]; }
    return { n: u, d: u[0] * pts[0][0] + u[1] * pts[0][1] + u[2] * pts[0][2] };
}

(async () => {
    const sb = sandboxWith(GEOMETRY.concat(LOADERS));
    await sb.VghLantern__AppData__GlazeBarSystemLoader.VghLantern__GlazeBarSystemLoader__LoadIndex();

    const Loader = sb.VghLantern__AppData__RoofVentRulesLoader;
    const Vents  = sb.VghLantern__Geometry__RoofVentPlacement;
    const Solver = sb.VghLantern__Geometry__SkeletonSolver;
    const Bars   = sb.VghLantern__Geometry__GlazeBarLayout;

    // -- THE RULES ARE THE RECORD'S --------------------------------------------------
    const rules = Loader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig,
        { ValeId: ventConfig.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Source.Source__ValeId, ContentSha256: 'disk' });
    check('rules load from the 44_3001 record', !!rules, rules ? '' : JSON.stringify(Loader.VghLantern__RoofVentRulesLoader__GetStatus()));
    if (!rules) { process.exitCode = 1; return; }
    const setOut = record.DetailAssembly__Record__Configurator.Configurator__SetOutRules;
    check('kerb total is the record\'s', rules.KerbUpSlopeMm.Total === setOut.SetOut__KerbUpSlopeMm.Total, `${rules.KerbUpSlopeMm.Total}`);
    check('ridge datum point is the record\'s', JSON.stringify(rules.RidgeDatumPointSuMm) === JSON.stringify(setOut.SetOut__RidgeDatumPointSuMm));
    check('finish MATs are the configurator defaults', rules.ParamDefaults.ExternalFinishMat.indexOf('MAT312') === 0
          && rules.ParamDefaults.InternalFinishMat.indexOf('MAT310') === 0 && rules.ParamDefaults.HardwareFinishMat.indexOf('MAT612') === 0);
    check('into eaves and trim map present', !!rules.IntoEaves && Object.keys(rules.TrimOverrideMap).length > 0, JSON.stringify(rules.MissingOptional));
    const s0at = d => Vents.VghLantern__RoofVentPlacement__S0(rules, d * DEG);
    check('s0(22.5) = 48.9466', Math.abs(s0at(22.5) - 48.9466) < 0.0005, `${s0at(22.5).toFixed(4)}`);

    const broken = JSON.parse(JSON.stringify(record));
    delete broken.DetailAssembly__Record__Configurator.Configurator__SetOutRules.SetOut__KerbUpSlopeMm;
    const bad = Loader.VghLantern__RoofVentRulesLoader__NormaliseRules(broken, ventConfig, null);
    check('a broken record fails closed with a reason', bad.Rules === null && /KerbUpSlopeMm/.test(bad.Reason), bad.Reason);
    check('the into-eaves overrun limit is the record\'s (POST 08, 3.9), not the Lantern config\'s', rules.IntoEaves.MaxOverrunPastEavesMm === setOut.SetOut__IntoEaves.MaxOverrunPastEavesMm
          && ventConfig.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Placement.Placement__MaxIntoEavesOverrunMm === undefined
          && rules.Placement.MaxIntoEavesOverrunMm === undefined, `${rules.IntoEaves.MaxOverrunPastEavesMm}`);
    const noOverrun = JSON.parse(JSON.stringify(record));
    delete noOverrun.DetailAssembly__Record__Configurator.Configurator__SetOutRules.SetOut__IntoEaves.MaxOverrunPastEavesMm;
    const badOverrun = Loader.VghLantern__RoofVentRulesLoader__NormaliseRules(noOverrun, ventConfig, null);
    check('a record without it fails closed, naming the key', badOverrun.Rules === null && /MaxOverrunPastEavesMm/.test(badOverrun.Reason), badOverrun.Reason);

    // -- A SOLVE THROUGH THE REAL MODULES ---------------------------------------------
    const solve = (o, withRules) => {
        const lantern  = lanternOf(o);
        const skeleton = Solver.VghLantern__SkeletonSolver__Solve(lantern);
        const barSet   = Bars.VghLantern__GlazeBarLayout__Layout(skeleton, lantern);
        const result   = Vents.VghLantern__RoofVentPlacement__Solve(lantern, skeleton, barSet, withRules === false ? null : rules);
        return { lantern, skeleton, barSet, result };
    };

    const summary = (label, s) => {
        const r = s.result;
        console.log(`  ${label}: ridge ${r3(r.RidgeLengthMm)} axis ${r.LongAxis} stations [${r.RidgeStationsMm.map(r3).join(', ')}] `
            + `bays ${r.RequestedBays}->${r.EffectiveBays} ${r.BaysForcedReason || '-'} sides ${r.VentSides} `
            + `vents [${r.Vents.map(v => `${v.Id} ${r3(v.LongAxisStartMm)}..${r3(v.LongAxisEndMm)} w${r3(v.WidthAcrossOuterBarCentresMm)}`).join('; ')}] `
            + `errors [${r.Errors.map(e => e.Code).join(', ')}] warnings [${r.Warnings.map(e => e.Code).join(', ')}]`);
    };

    // The geometric proofs every enabled result must pass.
    const proveGeometry = (label, s) => {
        const r = s.result, meta = s.skeleton.Meta, tol = 0.5;
        const theta = meta.PitchDegrees * DEG;
        const L = Math.min(meta.EavesHalfWidthMm, meta.EavesHalfDepthMm) / Math.cos(theta);
        let ok = true, worst = 0, why = '';
        r.Vents.forEach(v => {
            const m = v.MatrixDetailToModel;
            const det = Vents.VghLantern__RoofVentPlacement__Determinant(m);
            if (Math.abs(det - 1) > 1e-9) { ok = false; why += ` ${v.Id} det ${det}`; }
            // Ridge datum to the ridge line.
            const P = rules.RidgeDatumPointSuMm;
            const q = Vents.VghLantern__RoofVentPlacement__ApplyMatrix(m, P);
            const ridgeErr = meta.LongAxis === 'y'
                ? Math.hypot(q[0], q[2] - meta.RidgeLevelMm) : Math.hypot(q[1], q[2] - meta.RidgeLevelMm);
            const along = meta.LongAxis === 'y' ? q[1] : q[0];
            if (ridgeErr > tol || Math.abs(along - v.LongAxisCentreMm) > tol) { ok = false; why += ` ${v.Id} ridge ${ridgeErr}`; }
            worst = Math.max(worst, ridgeErr);
            // Points down the detail's datum (the builder's UP_SLOPE at this pitch) land on the face plane.
            const plane = facePlane(s.skeleton, v.SlopeKey);
            [0, 100, 300, 600, 640].forEach(sd => {
                [-v.WidthAcrossOuterBarCentresMm / 2, 0, v.WidthAcrossOuterBarCentresMm / 2].forEach(x => {
                    const pd = [x, P[1] - sd * Math.cos(theta), P[2] - sd * Math.sin(theta)];
                    const pm = Vents.VghLantern__RoofVentPlacement__ApplyMatrix(m, pd);
                    const dist = Math.abs(plane.n[0] * pm[0] + plane.n[1] * pm[1] + plane.n[2] * pm[2] - plane.d);
                    worst = Math.max(worst, dist);
                    if (dist > tol) { ok = false; why += ` ${v.Id} off face ${dist.toFixed(3)} at s ${sd}`; }
                });
            });
            // Detail +X runs along the long axis, the right way seen from outside: the
            // vent's local +X end must be at the long coordinate a viewer outside calls right.
            const px = Vents.VghLantern__RoofVentPlacement__ApplyMatrix(m, [100, P[1], P[2]]);
            const outward = { front: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] }[v.Side];
            const rightDir = [-outward[1] * -1, outward[0] * -1];     // facing inward (-outward), right = forward x up in plan
            const dx = [px[0] - q[0], px[1] - q[1]];
            const facing = [-outward[0], -outward[1]];
            const rightOfViewer = [facing[1], -facing[0]];
            if (dx[0] * rightOfViewer[0] + dx[1] * rightOfViewer[1] < 99.9) { ok = false; why += ` ${v.Id} handedness`; }
            // The cut stations.
            const s0 = s0at(meta.PitchDegrees);
            if (Math.abs(v.GlazingCut.HeadDsMm - (L - s0)) > 1e-6) { ok = false; why += ` ${v.Id} head`; }
            if (Math.abs(v.GlazingCut.KerbBottomDsMm - (L - s0 - v.KerbLengthMm)) > 1e-6) { ok = false; why += ` ${v.Id} kerb`; }
        });
        check(`${label}: matrices det +1, ridge datum on the ridge, datum on the face`, ok, `worst ${worst.toFixed(4)} mm${why}`);
    };

    // The structural proofs for windows.
    const proveWindows = (label, s) => {
        const r = s.result, tol = 0.5;
        let ok = true, why = '';
        const st = r.RidgeStationsMm;
        r.Vents.forEach(v => {
            v.BarCentresXmm.forEach(x => { if (!st.some(t => Math.abs(t - x) <= tol)) { ok = false; why += ` ${v.Id} edge off station ${x}`; } });
            const bays = [];
            for (let i = 1; i < v.BarCentresXmm.length; i++) bays.push(v.BarCentresXmm[i] - v.BarCentresXmm[i - 1]);
            if (bays.some(b => Math.abs(b - bays[0]) > tol)) { ok = false; why += ` ${v.Id} unequal ${bays}`; }
            if (v.Bays !== bays.length) { ok = false; why += ` ${v.Id} bays`; }
        });
        if (r.VentsPerSide === 1) r.Vents.forEach(v => { if (Math.abs(v.LongAxisCentreMm) > tol) { ok = false; why += ` ${v.Id} not centred`; } });
        if (r.VentsPerSide === 2) {
            const bySide = {};
            r.Vents.forEach(v => { (bySide[v.Side] = bySide[v.Side] || []).push(v); });
            Object.keys(bySide).forEach(k => {
                const [a, b] = bySide[k];
                if (!a || !b) { ok = false; why += ` ${k} not a pair`; return; }
                if (Math.abs(a.LongAxisCentreMm + b.LongAxisCentreMm) > tol) { ok = false; why += ` ${k} not symmetric`; }
                if (a.LongAxisEndMm >= b.LongAxisStartMm - tol) { ok = false; why += ` ${k} share a bar`; }
                if (a.IndexOnSide !== 1 || b.IndexOnSide !== 2 || a.LongAxisCentreMm > b.LongAxisCentreMm) { ok = false; why += ` ${k} order`; }
            });
        }
        // Both sides carry the same stations; the sensors are on the first vent only.
        const sensors = r.Vents.filter(v => v.DetailParams.ShowSensorsAndControl === 'on').map(v => v.Id);
        if (r.OpenerType === 'etr' && r.Vents.length && (sensors.length !== 1 || sensors[0] !== r.Vents[0].Id)) { ok = false; why += ` sensors ${sensors}`; }
        if (r.OpenerType !== 'etr' && sensors.length) { ok = false; why += ` sensors on a ${r.OpenerType} vent`; }
        check(`${label}: windows on stations, equal bays, centred or paired, sensors on the first`, ok, why);
    };

    // The bar changes: stopped bars end at the kerb's bottom.
    const proveBars = (label, s) => {
        const r = s.result;
        let ok = true, why = '';
        r.Vents.forEach(v => {
            const stops = r.BarChanges.filter(c => c.VentId === v.Id && c.Kind === 'Stop');
            const trims = r.BarChanges.filter(c => c.VentId === v.Id && c.Kind === 'TrimOverride');
            const removes = r.BarChanges.filter(c => c.VentId === v.Id && c.Kind === 'Remove');
            const expectUnder = v.Bays - 1;
            if (v.IntoEaves) {
                if (removes.length !== expectUnder || stops.length) { ok = false; why += ` ${v.Id} into eaves ${removes.length}/${stops.length}`; }
            } else {
                if (stops.length !== expectUnder) { ok = false; why += ` ${v.Id} stops ${stops.length}`; }
                stops.forEach(c => {
                    if (Math.abs(c.TopDsMm - v.GlazingCut.KerbBottomDsMm) > 1e-9) { ok = false; why += ` ${c.BarId} top`; }
                    if (c.BarId.indexOf('bar_' + v.SlopeKey + '_') !== 0) { ok = false; why += ` ${c.BarId} slope`; }
                });
            }
            const expectTrims = 2 + (v.IntoEaves ? 0 : expectUnder);
            if (trims.length !== expectTrims || trims.some(t => t.TrimProfileId !== '45_2032')) { ok = false; why += ` ${v.Id} trims ${trims.length}`; }
            // Every changed bar exists in the bar set.
            // Every changed bar exists in the bar set, except a removed one, which the layout has already taken out.
            r.BarChanges.forEach(c => {
                const present = s.barSet.Bars.some(b => b.Id === c.BarId);
                if (c.Kind === 'Remove' ? present : !present) { ok = false; why += ` ${c.BarId} ${c.Kind === 'Remove' ? 'still there' : 'missing'}`; }
            });
        });
        check(`${label}: bar changes (stops at the kerb bottom, trims, into eaves)`, ok, why);
    };

    const enabledCase = (label, o, expect) => {
        const s = solve(o);
        summary(label, s);
        const r = s.result;
        check(`${label}: enabled`, r.Enabled && r.Errors.length === 0, r.Errors.map(e => e.Code + ' ' + e.Message).join(' | '));
        if (expect) {
            if (expect.bays !== undefined) check(`${label}: effective bays ${expect.bays}`, r.EffectiveBays === expect.bays, `${r.EffectiveBays}`);
            if (expect.reason !== undefined) check(`${label}: reason '${expect.reason}'`, r.BaysForcedReason === expect.reason, `'${r.BaysForcedReason}'`);
            if (expect.ids) check(`${label}: ids ${expect.ids.join(' ')}`, JSON.stringify(r.Vents.map(v => v.Id)) === JSON.stringify(expect.ids), r.Vents.map(v => v.Id).join(' '));
            if (expect.width !== undefined) check(`${label}: width ${expect.width}`, r.Vents.every(v => Math.abs(v.WidthAcrossOuterBarCentresMm - expect.width) < 0.5), `${r.Vents.map(v => r3(v.WidthAcrossOuterBarCentresMm))}`);
            if (expect.intoEaves !== undefined) check(`${label}: into eaves ${expect.intoEaves}`, r.IntoEaves === expect.intoEaves, `${r.IntoEaves}`);
        }
        if (r.Enabled) { proveGeometry(label, s); proveWindows(label, s); proveBars(label, s); }
        return s;
    };

    console.log('\nWINDOWS AND SIDES');
    const std = enabledCase('2900 x 2000 22.5 Mode01 450 (blueprint)', { w: 2900, d: 2000 }, { bays: 2, reason: 'CentralBarOnly', ids: ['VNT-F1', 'VNT-B1'], width: 900, intoEaves: false });
    {
        const v = std.result.Vents[0];
        check('blueprint: flanking bars and the stopped bar', JSON.stringify(v.BarIds) === JSON.stringify(['bar_short-_1', 'bar_short-_2', 'bar_short-_3']), v.BarIds.join(' '));
        check('blueprint: kerb bottom 267.1466 up from the eaves', Math.abs(v.GlazingCut.KerbBottomDsMm - 267.1466) < 0.001, `${v.GlazingCut.KerbBottomDsMm.toFixed(4)}`);
        check('blueprint: back vent the same stations', JSON.stringify(std.result.Vents[1].BarCentresXmm) === JSON.stringify(v.BarCentresXmm));
        check('blueprint: Front is the identity rotation', [0, 1, 2, 4, 5, 6, 8, 9, 10].every((k, i) => Math.abs(v.MatrixDetailToModel[k] - [1, 0, 0, 0, 1, 0, 0, 0, 1][i]) < 1e-12));
        const b = std.result.Vents[1].MatrixDetailToModel;
        check('blueprint: Back is a half turn, not a mirror', Math.abs(b[0] + 1) < 1e-12 && Math.abs(b[5] + 1) < 1e-12 && Math.abs(b[10] - 1) < 1e-12);
    }
    enabledCase('3 bays requested, 2900 x 2000', { w: 2900, d: 2000, bays: 3 }, { bays: 2, reason: 'CentralBarOnly' });
    enabledCase('1 bay requested, 2900 x 2000', { w: 2900, d: 2000, bays: 1 }, { bays: 2, reason: 'CentralBarOnly' });
    enabledCase('4000 x 2500 Mode01 450 (no centre bar: 2 cannot centre, tie 1 or 3 takes 3)', { w: 4000, d: 2500 }, { bays: 3, reason: 'Centring', width: 1500 });
    enabledCase('4000 x 2500 Mode01 450 3 bays', { w: 4000, d: 2500, bays: 3 }, {});
    enabledCase('4000 x 2500 Mode02 450', { w: 4000, d: 2500, mode: 'Mode02' }, {});
    enabledCase('4000 x 2500 Mode02 450 3 bays', { w: 4000, d: 2500, mode: 'Mode02', bays: 3 }, {});
    {
        const s = solve({ w: 1900, d: 1500 });
        summary('1900 x 1500 ETR', s);
        check('1900 x 1500 ETR: one pane on the ridge, 400 wide, below the 475 ETR minimum, blocked', !s.result.Enabled && s.result.BaysForcedReason === 'OnePaneRidge'
              && s.result.Errors.some(e => e.Code === 'VentWidthBelowMin'), s.result.Errors.map(e => e.Code).join(' '));
        const msg = (s.result.Errors[0] || {}).Message || '';
        check('the width message says "1 bay", never "1 bays" (POST 09)', /\b1 bay 400 mm\b/.test(msg) && !/\b1 bays\b/.test(msg), msg);
    }
    enabledCase('1900 x 1500 Manual: one pane, 1 bay forced, 400 passes the 380 manual minimum', { w: 1900, d: 1500, opener: 'manual' }, { bays: 1, reason: 'OnePaneRidge', width: 400 });
    enabledCase('2900 x 2000 at the app default 390 spacing', { w: 2900, d: 2000, s: 390 }, {});
    enabledCase('3500 x 2200 at 390 Mode01', { w: 3500, d: 2200, s: 390 }, {});
    enabledCase('3500 x 2200 at 390 Mode02', { w: 3500, d: 2200, s: 390, mode: 'Mode02' }, {});
    enabledCase('5000 x 3000 at 390, 3 bays', { w: 5000, d: 3000, s: 390, bays: 3 }, {});
    enabledCase('front only', { w: 2900, d: 2000, sides: 'front' }, { ids: ['VNT-F1'] });
    enabledCase('back only', { w: 2900, d: 2000, sides: 'back' }, { ids: ['VNT-B1'] });
    {
        const s = enabledCase('2000 x 3000 depth over width', { w: 2000, d: 3000 }, { ids: ['VNT-L1', 'VNT-R1'] });
        check('2000 x 3000: ridge along Y', s.result.LongAxis === 'y');
    }
    enabledCase('2500 x 4000 depth over width', { w: 2500, d: 4000 }, { ids: ['VNT-L1', 'VNT-R1'] });
    {
        const s = enabledCase('front stored on a deep lantern remaps to left', { w: 2000, d: 3000, sides: 'front' }, { ids: ['VNT-L1'] });
        check('remap warning', s.result.Warnings.some(w => w.Code === 'VentSideRemapped'), s.result.Warnings.map(w => w.Code).join(' '));
    }
    console.log('\nTWO PER SIDE');
    enabledCase('6000 x 2500 two per side', { w: 6000, d: 2500, perSide: 2 }, { ids: ['VNT-F1', 'VNT-F2', 'VNT-B1', 'VNT-B2'] });
    enabledCase('2500 x 6000 two per side, deep', { w: 2500, d: 6000, perSide: 2 }, { ids: ['VNT-L1', 'VNT-L2', 'VNT-R1', 'VNT-R2'] });
    enabledCase('6000 x 2500 two per side Mode02', { w: 6000, d: 2500, perSide: 2, mode: 'Mode02' }, {});
    console.log('\nPITCH');
    [12, 22.5, 40].forEach(p => enabledCase(`4000 x 2500 at ${p} degrees`, { w: 4000, d: 2500, p }, {}));
    {
        const s = solve({ w: 4000, d: 2500, p: 12 });
        check('pitch 12 warns VentPitchBelow15 and blocks nothing', s.result.Enabled && s.result.Errors.length === 0 && s.result.Warnings.some(w => w.Code === 'VentPitchBelow15'));
        const s8 = solve({ w: 4000, d: 2500, p: 8 });
        check('pitch 8 (below the builder slider) still solves, warning only', s8.result.Enabled && s8.result.Errors.length === 0, s8.result.Errors.map(e => e.Code).join(' '));
        if (s8.result.Enabled) proveGeometry('pitch 8', s8);
        check('a non-into-eaves vent says IntoEaves off', std.result.Vents.every(v => v.DetailParams.IntoEaves === 'off'));
    }
    console.log('\nSMALL, FORCED AND BLOCKED');
    for (const o of [{ w: 1000, d: 800 }, { w: 1200, d: 1000 }, { w: 1500, d: 1200 }, { w: 1700, d: 1400 }, { w: 2420, d: 1520 }]) {
        const s = solve(o);
        summary(`${o.w} x ${o.d}`, s);
    }
    {
        const s = solve({ w: 2420, d: 1520 });
        check('2420 x 1520 into eaves (blueprint fallback): IntoEaves on, VentUpSlopeMm the kerb total, stiles to 645',
              s.result.Enabled && s.result.IntoEaves === true && s.result.Vents.every(v => v.DetailParams.IntoEaves === 'on'
                && v.DetailParams.VentUpSlopeMm === rules.KerbUpSlopeMm.Total && v.KerbLengthMm === rules.IntoEaves.KerbTotalMm && v.GlazingCut.NoLowerPane),
              `${s.result.IntoEaves} ${s.result.Errors.map(e => e.Code)}`);
        proveGeometry('2420 x 1520 into eaves', s);
        if (s.result.Enabled) proveBars('2420 x 1520', s);
    }
    {
        const s = solve({ w: 3000, d: 2000, form: 'Pyramid' });
        const s2 = solve({ w: 2000, d: 2000 });
        summary('2000 x 2000', s2);
        check('a square lantern is a pyramid: no errors, not enabled', s2.result.IsPyramid && !s2.result.Enabled && s2.result.Errors.length === 0, `${s2.result.RidgeLengthMm}`);
    }
    {
        const s = solve({ w: 2900, d: 2000 }, false);
        Loader.VghLantern__RoofVentRulesLoader__Reset();
        const s2 = solve({ w: 2900, d: 2000 }, false);
        check('no rules: Enabled false with VentRulesUnavailable', !s2.result.Enabled && s2.result.Warnings.some(w => w.Code === 'VentRulesUnavailable'));
        Loader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
    }
    {
        const s = solve({ w: 2900, d: 2000, opener: 'none' });
        check('No Vent: nothing, no messages', !s.result.Enabled && s.result.Errors.length === 0 && s.result.Warnings.length === 0);
    }
    {
        const s = solve({ w: 2900, d: 2000, transom: true });
        summary('transom on', s);
        check('a transom through the vent blocks', s.result.Errors.some(e => e.Code === 'VentOverTransom'), s.result.Errors.map(e => e.Code).join(' '));
    }

    // -- BOTH CALL FORMS AGREE (VALIDATOR V1, POST 09) -------------------------------------
    // Solve(lantern) builds its own skeleton and its bar set through
    // GlazeBarLayout__LayoutBase: the same bars Layout builds, transoms and the
    // trimmed end pane included. It must give exactly what the full form gives.
    console.log('\nBOTH CALL FORMS (Solve(lantern), Solve(lantern, skeleton), Solve(lantern, skeleton, barSet))');
    const key = r => JSON.stringify({ E: r.Enabled, B: r.EffectiveBays, F: r.BaysForcedReason, S: r.RidgeStationsMm.map(r3), I: r.IntoEaves,
                                      Err: r.Errors.map(e => e.Code + ':' + e.Message), W: r.Warnings.map(e => e.Code),
                                      V: r.Vents.map(v => [v.Id, r3(v.LongAxisStartMm), r3(v.LongAxisEndMm), v.BarIds.join(',')]),
                                      C: r.BarChanges.map(c => [c.BarId, c.Kind, c.TopDsMm === undefined ? null : r3(c.TopDsMm), c.TrimProfileId || null]) });
    const forms = o => {
        const s = solve(o);
        const lone = Vents.VghLantern__RoofVentPlacement__Solve(s.lantern);
        const skel = Vents.VghLantern__RoofVentPlacement__Solve(s.lantern, s.skeleton);
        return { s, full: s.result, lone, skel };
    };
    [ { w: 4000, d: 2500 }, { w: 3000, d: 2000 } ].forEach(sz => {
        const f = forms(Object.assign({ transom: true }, sz));
        const codes = r => r.Errors.map(e => e.Code).join(' ') || 'none';
        check(`${sz.w} x ${sz.d} transom on: Solve(lantern) blocks with VentOverTransom`, f.lone.Errors.some(e => e.Code === 'VentOverTransom') && !f.lone.Enabled, codes(f.lone));
        check(`${sz.w} x ${sz.d} transom on: Solve(lantern, skeleton, barSet) blocks with VentOverTransom`, f.full.Errors.some(e => e.Code === 'VentOverTransom') && !f.full.Enabled, codes(f.full));
        check(`${sz.w} x ${sz.d} transom on: all three forms give the same result`, key(f.lone) === key(f.full) && key(f.skel) === key(f.full));
        const off = forms(Object.assign({ transom: false }, sz));
        check(`${sz.w} x ${sz.d} transom off: placed, all three forms the same`, off.full.Enabled && key(off.lone) === key(off.full) && key(off.skel) === key(off.full), codes(off.full));
    });
    {
        // A sweep: sizes, both modes, two spacings, transom on and off, one and two per side.
        let cases = 0, differ = [], transomBlocks = 0, trimmedEnd = 0, placed = 0;
        for (let w = 1800; w <= 6400; w += 200) {
            for (let d = 1500; d <= 3000; d += 250) {
                if (d > w) continue;
                ['Mode01', 'Mode02'].forEach(mode => [390, 450].forEach(sp => [false, true].forEach(tr => [1, 2].forEach(ps => {
                    const f = forms({ w, d, mode, s: sp, transom: tr, perSide: ps });
                    cases++;
                    if (f.full.Errors.some(e => e.Code === 'VentOverTransom')) transomBlocks++;
                    if (f.s.barSet.SetOut.EndPaneTrimmed) trimmedEnd++;
                    if (f.full.Enabled) placed++;
                    if (key(f.lone) !== key(f.full) || key(f.skel) !== key(f.full)) differ.push(`${w}x${d} ${mode} ${sp} t${tr ? 1 : 0} p${ps}`);
                }))));
            }
        }
        check(`sweep of ${cases} lanterns: Solve(lantern) and Solve(lantern, skeleton) equal the full form every time`, differ.length === 0,
              `placed ${placed}, transom blocks ${transomBlocks}, trimmed end pane ${trimmedEnd}${differ.length ? ', differ: ' + differ.slice(0, 6).join('; ') : ''}`);
        check('the sweep reached transom blocks and trimmed end panes', transomBlocks > 0 && trimmedEnd > 0, `${transomBlocks} ${trimmedEnd}`);
    }

    // -- THE PER-BAR TRIM HELPER (placement contract v1.4, 9.2) ---------------------------
    console.log('\nPER-BAR TRIM HELPER (GlazeBarSystemLoader__ResolveTrimPartForAsset / __GetTrimPartForAssetSync)');
    {
        const GBS = sb.VghLantern__AppData__GlazeBarSystemLoader;
        const resolveTrim = GBS.VghLantern__GlazeBarSystemLoader__ResolveTrimPartForAsset;
        const syncTrim    = GBS.VghLantern__GlazeBarSystemLoader__GetTrimPartForAssetSync;
        check('sync read is null before the resolve', syncTrim('45_2032') === null);
        const p1 = resolveTrim('45_2032'), p2 = resolveTrim('45_2032');
        check('two callers in flight share one resolve', p1 === p2);
        const t70 = await p1;
        const idx = GBS.VghLantern__GlazeBarSystemLoader__GetPart('trim').Options.find(o => o.AssetId === '45_2032');
        check('45_2032 resolves to the 70 mm trim with faces', !!t70 && t70.PartKey === 'trim' && t70.AssetId === '45_2032' && t70.DepthMm === 70
              && Array.isArray(t70.Faces) && t70.Faces.length > 0,
              t70 ? `${t70.PartName}, ${t70.Faces.length} faces, ${r3(t70.SectionAreaSqMm)} sq mm (index ${idx.SectionAreaSqMm})` : 'null');
        check('its section area is the index\'s within 1%', !!t70 && Math.abs(t70.SectionAreaSqMm - idx.SectionAreaSqMm) / idx.SectionAreaSqMm < 0.01);
        check('sync read is the cached record once resolved', syncTrim('45_2032') === t70 && (await resolveTrim('45_2032')) === t70);
        const lanternParts = await GBS.VghLantern__GlazeBarSystemLoader__ResolveParts(lanternOf({ w: 2900, d: 2000, trim: '45_2032' }));
        const lanternTrim  = lanternParts.find(p => p.PartKey === 'trim');
        check('the same part ResolveParts gives a lantern specified with 45_2032', !!lanternTrim && lanternTrim.PartName === t70.PartName
              && lanternTrim.SectionAreaSqMm === t70.SectionAreaSqMm && JSON.stringify(lanternTrim.Faces) === JSON.stringify(t70.Faces));
        const warn = console.warn; console.warn = () => {};
        const none = await resolveTrim('99_9999');
        console.warn = warn;
        check('an id the system does not offer gives null (the bar keeps the lantern\'s trim)', none === null && syncTrim('99_9999') === null);

        // The blueprint 2-bay vent at 22.5: the flanking and stopped bars carry 45_2032 and resolve to the 70 mm part; the rest carry none.
        const s = solve({ w: 2900, d: 2000 });
        const trimmed = s.barSet.Bars.filter(b => b.TrimProfileId);
        const expectIds = new Set(s.result.BarChanges.filter(c => c.Kind === 'TrimOverride').map(c => c.BarId));
        const parts = await Promise.all(trimmed.map(b => resolveTrim(b.TrimProfileId)));
        check('blueprint: the bars carrying TrimProfileId are exactly the TrimOverride bars, each resolving to the 70 mm trim',
              trimmed.length === expectIds.size && trimmed.every(b => expectIds.has(b.Id) && b.VentId)
              && parts.every(p => p === t70),
              `${trimmed.map(b => b.Id + ' ' + b.TrimProfileId + ' ' + b.VentId).join('; ')}`);
    }
    // -- THE RULES AFTER SIGN-IN (POST 10, VALIDATOR V1) -------------------------------------
    // A page-like sandbox: a document, a fetch that answers 401 until "signed in", and
    // a StateManager with On and Emit. Proves: nothing fetched as the script loads; a
    // 401 reads 'not signed in' and never sticks; the next call loads; a sign-in loads
    // the missing rules with no reload; a sign-out fetches nothing.
    console.log('\nRULES AFTER SIGN-IN (no fetch at script load, a 401 never sticks, userChanged reloads)');
    {
        const listeners = {};
        let signedIn = false, apiCalls = 0, cfgCalls = 0;
        const page = { console: { log() {}, warn() {}, error: console.error }, Math, JSON, Date, Number, String, Array, Object, Error, Promise, setTimeout,
                       document: {} };
        page.window = page;
        page.VghLantern__AppCore__StateManager = {
            VghLantern__StateManager__On: (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); },
            Emit: (name, data) => (listeners[name] || []).forEach(fn => fn(data))
        };
        page.fetch = (url) => {
            url = String(url);
            if (url.indexOf('/detail-library/') === 0) {
                apiCalls++;
                if (!signedIn) return Promise.resolve({ ok: false, status: 401 });
                return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ record, versionStamp: 'test-stamp' }) });
            }
            cfgCalls++;
            const text = fs.readFileSync(path.join(APP, url.split('?')[0]), 'utf8');
            return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(text)) });
        };
        vm.createContext(page);
        vm.runInContext(fs.readFileSync(path.join(MOD, '02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js'), 'utf8'), page);
        const L = page.VghLantern__AppData__RoofVentRulesLoader;
        const settle = () => new Promise(r => setTimeout(r, 20));
        check('nothing is fetched as the script loads, even in a page', apiCalls === 0 && cfgCalls === 0 && L.VghLantern__RoofVentRulesLoader__GetStatus().State === 'idle');

        const first = await L.VghLantern__RoofVentRulesLoader__LoadRules();
        const st1 = L.VghLantern__RoofVentRulesLoader__GetStatus();
        check('before sign-in: a 401 gives null and Reason "not signed in"', first === null && st1.State === 'unavailable' && st1.Reason === 'not signed in', JSON.stringify(st1));
        await settle();
        const again = await L.VghLantern__RoofVentRulesLoader__LoadRules();
        check('the failure does not stick: the next LoadRules fetches again', again === null && apiCalls === 2, `${apiCalls} API calls`);

        signedIn = true;
        await settle();
        page.VghLantern__AppCore__StateManager.Emit('userChanged', { UserCode: 'USR-TEST' });
        await settle();
        const st2 = L.VghLantern__RoofVentRulesLoader__GetStatus();
        check('a sign-in loads the missing rules with no reload (userChanged)', st2.State === 'loaded' && st2.VersionStamp === 'test-stamp'
              && !!L.VghLantern__RoofVentRulesLoader__GetRules() && apiCalls === 3, `${JSON.stringify(st2)}, ${apiCalls} API calls`);
        const sameP = L.VghLantern__RoofVentRulesLoader__LoadRules();
        check('once loaded, LoadRules returns the loaded rules without fetching', (await sameP) === L.VghLantern__RoofVentRulesLoader__GetRules() && apiCalls === 3);
        page.VghLantern__AppCore__StateManager.Emit('userChanged', null);
        page.VghLantern__AppCore__StateManager.Emit('userChanged', { UserCode: 'USR-OTHER' });
        await settle();
        check('a sign-out, or a sign-in with the rules in hand, fetches nothing', apiCalls === 3 && (listeners.userChanged || []).length === 1, `${apiCalls} calls, ${(listeners.userChanged || []).length} listener(s)`);
    }
    {
        const s = solve({ w: 9000, d: 2500, s: 1000, bays: 2 });
        summary('9000 x 2500 at 1000 spacing', s);
    }

    // -- RELEASE 2: THE BARS AND THE GLASS, THROUGH THE REAL LAYOUTS --------------------
    // A second pair of sandboxes carries the glazing panel layout and its loaders,
    // one WITH the placement and the rules, one WITHOUT the placement at all: the
    // second is how the app cut before vents existed, so it is the reference.
    console.log('\nBARS AND GLAZING (GlazeBarLayout applies BarChanges, GlazingPanelLayout cuts)');
    const FULL = [
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofPitchCalculator__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__BaseFrameAssembly__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__SkeletonSolver__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazeBarLayout__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazeBarAssembly__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__SectionLoopBuilder__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__StretchTools__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazingPanelLayout__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__HipAssembly__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__RidgeAssembly__.js',
        '04__MathUtils__LanternGeometry/VghLantern__Geometry__QuantityTakeoff__.js'
    ];
    const FULL_LOADERS = [
        '02__AppData/VghLantern__AppData__AssetRegistry__.js',
        '02__AppData/VghLantern__AppData__RidgeHipDepthTable__.js',
        '02__AppData/VghLantern__AppData__GlazeBarSystemLoader__.js',
        '02__AppData/VghLantern__AppData__BaseFrameSystemLoader__.js',
        '02__AppData/VghLantern__AppData__RidgeSystemLoader__.js',
        '02__AppData/VghLantern__AppData__HipSystemLoader__.js'
    ];
    const VENT_FILES = ['04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js',
                        '02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js'];
    const existing = files => files.filter(f => fs.existsSync(path.join(MOD, f)));
    const withVents = sandboxWith(existing(VENT_FILES.concat(FULL, FULL_LOADERS)));
    const noVents   = sandboxWith(existing(FULL.concat(FULL_LOADERS)));
    for (const box of [withVents, noVents]) {
        await Promise.all(['GlazeBarSystemLoader', 'BaseFrameSystemLoader', 'RidgeSystemLoader', 'HipSystemLoader'].map(n =>
            box['VghLantern__AppData__' + n]['VghLantern__' + n + '__LoadIndex']()));
    }
    withVents.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);

    const build = (box, o) => {
        const lantern  = lanternOf(o);
        const skeleton = box.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
        const barSet   = box.VghLantern__Geometry__GlazeBarLayout.VghLantern__GlazeBarLayout__Layout(skeleton, lantern);
        const glass    = box.VghLantern__Geometry__GlazingPanelLayout.VghLantern__GlazingPanelLayout__Layout(skeleton, barSet, lantern);
        let takeoff = null, takeoffError = '';
        try { takeoff = box.VghLantern__Geometry__QuantityTakeoff
                ? box.VghLantern__Geometry__QuantityTakeoff.VghLantern__QuantityTakeoff__BuildForLantern(skeleton, barSet, lantern) : null; }
        catch (e) { takeoffError = e.message; }
        return { lantern, skeleton, barSet, glass, takeoff, takeoffError };
    };
    const ringKey = panel => JSON.stringify(panel.Outline2d.map(p => [r3(p.x), r3(p.y)]));

    const proveBuilt = (label, o) => {
        const a = build(withVents, o), b = build(noVents, o);
        const placed = a.barSet.VentPlacement;
        if (!placed || !placed.Enabled) { check(`${label}: placed`, false, placed ? placed.Errors.map(e => e.Code).join(' ') : 'no placement'); return a; }
        const meta = a.skeleton.Meta, theta = meta.PitchDegrees * DEG;
        const byId = new Map(a.barSet.Bars.map(x => [x.Id, x]));
        const refById = new Map(b.barSet.Bars.map(x => [x.Id, x]));
        let ok = true, why = '';
        placed.BarChanges.forEach(c => {
            const bar = byId.get(c.BarId), ref = refById.get(c.BarId);
            if (c.Kind === 'Remove') { if (bar) { ok = false; why += ` ${c.BarId} not removed`; } return; }
            if (!bar) { ok = false; why += ` ${c.BarId} missing`; return; }
            if (c.Kind === 'Stop') {
                const d = Math.hypot(bar.End.x - bar.Start.x, bar.End.y - bar.Start.y, bar.End.z - bar.Start.z);
                const zTop = meta.EavesLevelMm + c.TopDsMm * Math.sin(theta);
                if (Math.abs(d - c.TopDsMm) > 0.5 || Math.abs(bar.End.z - zTop) > 0.5 || Math.abs(bar.LengthMm - c.TopDsMm) > 1e-6) { ok = false; why += ` ${c.BarId} top ${d.toFixed(3)} vs ${c.TopDsMm.toFixed(3)}`; }
                if (JSON.stringify(bar.Start) !== JSON.stringify(ref.Start)) { ok = false; why += ` ${c.BarId} eaves end moved`; }
                if (bar.EavesEnd !== 'start') { ok = false; why += ` ${c.BarId} EavesEnd`; }
            }
            if (c.Kind === 'TrimOverride' && bar.TrimProfileId !== c.TrimProfileId) { ok = false; why += ` ${c.BarId} trim`; }
            if (bar.VentId !== c.VentId) { ok = false; why += ` ${c.BarId} VentId ${bar.VentId}`; }      // <-- Contract v1.4, 9.1: every changed bar names its vent
            if (c.Kind === 'Stop' && bar.StoppedByVentId !== c.VentId) { ok = false; why += ` ${c.BarId} StoppedByVentId`; }
        });
        if (JSON.stringify(a.barSet.BarChanges) !== JSON.stringify(placed.BarChanges)) { ok = false; why += ' bar set BarChanges differ from the solve'; }
        if (a.barSet.Bars.some(x => x.TrimVentId !== undefined)) { ok = false; why += ' TrimVentId still written'; }
        // Every bar the placement does not name is exactly as before.
        const named = new Set(placed.BarChanges.map(c => c.BarId));
        b.barSet.Bars.forEach(ref => { if (!named.has(ref.Id) && JSON.stringify(byId.get(ref.Id)) !== JSON.stringify(ref)) { ok = false; why += ` ${ref.Id} changed`; } });
        check(`${label}: bars stopped at the kerb bottom (0.5 mm), trims and VentId on the right ids, BarChanges kept on the bar set, the rest untouched`, ok, why);

        // Glass: the panes under each vent stop at LowerPaneTopDsMm with a 'vent' edge; every other panel is unchanged.
        let gok = true, gwhy = '';
        const under = a.glass.Panels.filter(p => p.UnderVentId);
        placed.Vents.forEach(v => {
            const mine = under.filter(p => p.UnderVentId === v.Id);
            const expect = v.IntoEaves ? 0 : v.Bays;
            if (mine.length !== expect) { gok = false; gwhy += ` ${v.Id} ${mine.length} panes, want ${expect}`; }
            mine.forEach(p => {
                const top = Math.max(...p.Outline2d.map(q => q.y));
                if (Math.abs(top - v.GlazingCut.LowerPaneTopDsMm) > 0.5) { gok = false; gwhy += ` ${p.Id} top ${top.toFixed(2)}`; }
                if (!p.Edges.some(e => e.Kind === 'vent')) { gok = false; gwhy += ` ${p.Id} no vent edge`; }
                if (p.SlopeKey !== v.SlopeKey) { gok = false; gwhy += ` ${p.Id} slope`; }
            });
        });
        const refRings = new Set(b.glass.Panels.map(ringKey));
        a.glass.Panels.filter(p => !p.UnderVentId).forEach(p => { if (!refRings.has(ringKey(p))) { gok = false; gwhy += ` ${p.Id} changed`; } });
        const removedCells = placed.Vents.reduce((n, v) => n + v.Bays, 0);
        if (a.glass.Panels.length !== b.glass.Panels.length - (placed.IntoEaves ? removedCells : 0)) { gok = false; gwhy += ` count ${a.glass.Panels.length} vs ${b.glass.Panels.length}`; }
        check(`${label}: panes under the vents end at the host pane head (vent edge), every other pane unchanged`, gok,
              `under ${under.length}, panels ${a.glass.Panels.length} (ref ${b.glass.Panels.length}), types ${a.glass.Types.length} (ref ${b.glass.Types.length})${gwhy}`);

        // The cutting list carries the stopped bars at their stopped length.
        if (a.takeoff) {
            const stops = placed.BarChanges.filter(c => c.Kind === 'Stop');
            const rows = JSON.stringify(a.takeoff);
            const refRows = JSON.stringify(b.takeoff);
            check(`${label}: takeoff runs and differs from the unvented lantern`, stops.length === 0 || rows !== refRows,
                  `stopped ${stops.map(c => r3(c.TopDsMm)).join(', ')} mm datum length`);
        } else if (a.takeoffError) {
            console.log(`  (takeoff not run in this harness: ${a.takeoffError})`);
        }
        return a;
    };

    {
        const a = proveBuilt('2900 x 2000 (blueprint)', { w: 2900, d: 2000 });
        const bar = a.barSet.Bars.find(x => x.Id === 'bar_short-_2');
        check('blueprint: Under RL GB runs (0, -875, 250) to (0, -628.189, 352.233)', bar
              && Math.hypot(bar.Start.x, bar.Start.y + 875, bar.Start.z - 250) < 0.01
              && Math.hypot(bar.End.x, bar.End.y + 628.189, bar.End.z - 352.233) < 0.01,
              bar ? `(${r3(bar.Start.x)}, ${r3(bar.Start.y)}, ${r3(bar.Start.z)}) to (${r3(bar.End.x)}, ${r3(bar.End.y)}, ${r3(bar.End.z)})` : 'missing');
        const back = a.barSet.Bars.find(x => x.Id === 'bar_short+_2');
        check('blueprint: the Back slope bar is stopped too', back && Math.abs(back.End.y - 628.189) < 0.01, back ? `${r3(back.End.y)}` : 'missing');
    }
    proveBuilt('4000 x 2500 3 bays', { w: 4000, d: 2500, bays: 3 });
    proveBuilt('3500 x 2200 Mode02 at 390', { w: 3500, d: 2200, s: 390, mode: 'Mode02' });
    proveBuilt('2500 x 4000 depth over width', { w: 2500, d: 4000 });
    proveBuilt('6000 x 2500 two per side', { w: 6000, d: 2500, perSide: 2 });
    proveBuilt('5000 x 3000 at 40 degrees', { w: 5000, d: 3000, s: 390, p: 40 });
    proveBuilt('front only', { w: 2900, d: 2000, sides: 'front' });
    proveBuilt('2420 x 1520 into eaves', { w: 2420, d: 1520 });
    {
        // No vent, no rules, a blocked vent: bars and glass exactly as before vents existed.
        const same = (label, o, before) => {
            if (before) before();
            const a = build(withVents, o), b = build(noVents, o);
            const barsSame = JSON.stringify(a.barSet.Bars) === JSON.stringify(b.barSet.Bars);
            const glassSame = JSON.stringify(a.glass.Panels.map(ringKey)) === JSON.stringify(b.glass.Panels.map(ringKey));
            check(`${label}: bars and glass identical to the app before vents`, barsSame && glassSame, `${barsSame} ${glassSame}`);
        };
        same('No Vent', { w: 2900, d: 2000, opener: 'none' });
        same('blocked (1900 x 1500 ETR)', { w: 1900, d: 1500 });
        same('rules unavailable', { w: 2900, d: 2000 }, () => withVents.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__Reset());
        withVents.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
    }

    // -- NO TYPED FALLBACKS (POST 15) AND THE SENSOR CODES (POST 21, D23) ---------------------
    console.log('\nNO TYPED FALLBACKS AND THE SENSOR CODES (POST 15, POST 21)');
    {
        const cfgRoot = 'VghLantern__RoofVentRules__Config';
        const without = (block, key) => {
            const c = JSON.parse(JSON.stringify(ventConfig));
            delete c[cfgRoot][cfgRoot + '__' + block][key];
            return c;
        };
        [['Source', 'Source__ValeId'], ['Placement', 'Placement__PyramidRidgeLengthMm'],
         ['Placement', 'Placement__TwoPerSideTieBreak'], ['Placement', 'Placement__RidgeEndsAreStationsInMode02'],
         ['Placement', 'Placement__RidgeEndStopsAtRidgeBlock']].forEach(([block, key]) => {
            const n = Loader.VghLantern__RoofVentRulesLoader__NormaliseRules(record, without(block, key), null);
            check(`config without ${key}: no rules, the reason names it`, n.Rules === null && n.Reason.indexOf(key) >= 0, n.Reason);
        });
        const odd = JSON.parse(JSON.stringify(ventConfig));
        odd[cfgRoot][cfgRoot + '__Placement'].Placement__TwoPerSideTieBreak = 'middle';
        const nOdd = Loader.VghLantern__RoofVentRulesLoader__NormaliseRules(record, odd, null);
        check('an unknown tie break is missing, never a typed "outer"', nOdd.Rules === null && /TwoPerSideTieBreak/.test(nOdd.Reason), nOdd.Reason);

        // Loaded that way, the solve judges no pyramid and names the reason
        Loader.VghLantern__RoofVentRulesLoader__UseRecord(record, without('Placement', 'Placement__PyramidRidgeLengthMm'), null);
        const sq = solve({ w: 2000, d: 2000 }, false);
        check('rules unavailable on a square lantern: no typed threshold, VentRulesUnavailable names the key',
              sq.result.IsPyramid === false && !sq.result.Enabled
              && sq.result.Warnings.some(w => w.Code === 'VentRulesUnavailable' && /Placement__PyramidRidgeLengthMm/.test(w.Message)),
              JSON.stringify(sq.result.Warnings.map(w => w.Message)));
        Loader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
        check('with the rules, a square lantern is a pyramid by the config threshold', solve({ w: 2000, d: 2000 }).result.IsPyramid === true
              && rules.Placement.PyramidRidgeLengthMm === ventConfig[cfgRoot][cfgRoot + '__Placement'].Placement__PyramidRidgeLengthMm);
        check('the record id is the config\'s', rules.ValeId === ventConfig[cfgRoot][cfgRoot + '__Source'].Source__ValeId, rules.ValeId);

        // Source scan, comments stripped: no typed record id or threshold left in the code
        const code = f => fs.readFileSync(path.join(MOD, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
        const loaderCode = code('02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js');
        const solveCode  = code('04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js');
        check('no record id typed in the loader or the solve', !/['"]\d\d_\d{4}['"]/.test(loaderCode) && !/['"]\d\d_\d{4}['"]/.test(solveCode));
        check('no typed pyramid threshold in the solve', !/PyramidRidgeLengthMm\s*:\s*[\d.]/.test(solveCode));

        // The rain sensor and thermostat: codes from SetOut__SensorAndControl, names from the nodes
        const sc    = rules.SensorAndControl;
        const scRaw = setOut.SetOut__SensorAndControl || {};
        const labelOf = id => (record.DetailAssembly__Record__Nodes.find(n => n.Node__RefValeId === id) || {}).Node__Label || '';
        check('SensorAndControl codes are the record\'s', !!sc && sc.RainSensor.ValeId === scRaw.RainSensorValeId
              && sc.Thermostat.ValeId === scRaw.ThermostatValeId, JSON.stringify(sc));
        check('SensorAndControl names are the nodes\' labels with " (code)" stripped', !!sc
              && sc.RainSensor.Name === labelOf(scRaw.RainSensorValeId).replace(' (' + scRaw.RainSensorValeId + ')', '')
              && sc.Thermostat.Name === labelOf(scRaw.ThermostatValeId).replace(' (' + scRaw.ThermostatValeId + ')', '')
              && !/\(/.test(sc.RainSensor.Name + sc.Thermostat.Name), sc ? `${sc.RainSensor.Name} | ${sc.Thermostat.Name}` : 'missing');
        const noKey = JSON.parse(JSON.stringify(record));
        delete noKey.DetailAssembly__Record__Configurator.Configurator__SetOutRules.SetOut__SensorAndControl;
        const nKey = Loader.VghLantern__RoofVentRulesLoader__NormaliseRules(noKey, ventConfig, null);
        check('no SensorAndControl key: the rules still load, the entry is left off and listed', !!nKey.Rules
              && !('SensorAndControl' in nKey.Rules) && nKey.Rules.MissingOptional.indexOf('SetOut__SensorAndControl') >= 0,
              JSON.stringify(nKey.Rules && nKey.Rules.MissingOptional));
        const noNode = JSON.parse(JSON.stringify(record));
        noNode.DetailAssembly__Record__Nodes = noNode.DetailAssembly__Record__Nodes.filter(n => n.Node__RefValeId !== scRaw.RainSensorValeId);
        const nNode = Loader.VghLantern__RoofVentRulesLoader__NormaliseRules(noNode, ventConfig, null);
        check('a missing sensor node: its code stays, its Name is null, the gap listed', !!nNode.Rules
              && nNode.Rules.SensorAndControl.RainSensor.ValeId === scRaw.RainSensorValeId && nNode.Rules.SensorAndControl.RainSensor.Name === null
              && nNode.Rules.MissingOptional.some(m => m.indexOf(scRaw.RainSensorValeId) >= 0), JSON.stringify(nNode.Rules && nNode.Rules.MissingOptional));

        // Rules in hand are never swapped for a failed fetch (VentSketchUpExport 13.1)
        Loader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
        const realFetch = sb.fetch;
        let fetches = 0;
        sb.fetch = () => { fetches++; return Promise.resolve({ ok: false, status: 404 }); };
        const again = await Loader.VghLantern__RoofVentRulesLoader__LoadRules();
        sb.fetch = realFetch;
        check('LoadRules after UseRecord: no fetch, the rules kept', fetches === 0 && !!again
              && again === Loader.VghLantern__RoofVentRulesLoader__GetRules()
              && Loader.VghLantern__RoofVentRulesLoader__GetStatus().State === 'loaded', `${fetches} fetches`);
    }

    // -- THE RIDGE BLOCKS (D26, A SWITCH, OFF UNTIL ADAM RULES: POST 36) ------------------------
    // Off (the shipped config): a ridge end is a station, the result has none of the D26
    // keys. On: a ridge end is a station only where the vent's outermost own part meets the
    // ridge block's face, E = ridge half - FacetInsetMm (ridge system index) + the record's
    // SetOut__OutermostPartInsetMm. Until the record carries that key the ON lines use a
    // FIXTURE inset on an in-memory copy: a test number for the arithmetic, never the
    // product's, which the app reads only from the record.
    console.log('\nTHE RIDGE BLOCKS (D26, the switch Placement__RidgeEndStopsAtRidgeBlock)');
    {
        const cfgRoot   = 'VghLantern__RoofVentRules__Config';
        const RVL       = withVents.VghLantern__AppData__RoofVentRulesLoader;
        const VP        = withVents.VghLantern__Geometry__RoofVentPlacement;
        const facet     = withVents.VghLantern__AppData__RidgeSystemLoader.VghLantern__RidgeSystemLoader__BlockRelationship().FacetInsetMm;
        const cfgOn     = JSON.parse(JSON.stringify(ventConfig));
        cfgOn[cfgRoot][cfgRoot + '__Placement'].Placement__RidgeEndStopsAtRidgeBlock = true;
        const recordKey = setOut.SetOut__OutermostPartInsetMm;
        const FIXTURE_INSET = 5;                                              // <-- A test number for the arithmetic only (see above)
        const withInset = v => { const c = JSON.parse(JSON.stringify(record)); c.DetailAssembly__Record__Configurator.Configurator__SetOutRules.SetOut__OutermostPartInsetMm = v; return c; };
        const D26_KEYS  = ['RidgeEndStopsAtRidgeBlock', 'RidgeBlockFaceMm', 'RidgeEndStationMm'];

        check('the shipped config has the switch off (false)', rules.Placement.RidgeEndStopsAtRidgeBlock === false
              && ventConfig[cfgRoot][cfgRoot + '__Placement'].Placement__RidgeEndStopsAtRidgeBlock === false);
        const offBp = build(withVents, { w: 2900, d: 2000 });
        const offR  = offBp.barSet.VentPlacement;
        check('off: the result carries none of the D26 keys, the stations end on the ridge ends, no vent says OutermostPartLongAxisMm',
              D26_KEYS.every(k => !(k in offR)) && offR.RidgeStationsMm[0] === -offBp.skeleton.Meta.RidgeLengthMm / 2
              && offR.RidgeStationsMm[offR.RidgeStationsMm.length - 1] === offBp.skeleton.Meta.RidgeLengthMm / 2
              && offR.Vents.every(v => !('OutermostPartLongAxisMm' in v)), `[${offR.RidgeStationsMm.map(r3).join(', ')}]`);
        check(`off: the rules load ${recordKey === undefined ? 'without' : 'with'} the record's SetOut__OutermostPartInsetMm`, !!rules
              && rules.OutermostPartInsetMm === (recordKey === undefined ? null : recordKey), `${rules.OutermostPartInsetMm}`);
        if (recordKey === undefined) {
            const nOn = Loader.VghLantern__RoofVentRulesLoader__NormaliseRules(record, cfgOn, null);
            check('on, and the record has no SetOut__OutermostPartInsetMm: no rules, the reason names it (never a typed inset)',
                  nOn.Rules === null && nOn.Reason.indexOf('SetOut__OutermostPartInsetMm') >= 0, nOn.Reason);
        }
        const onCase = (label, recordUsed, inset) => {
            RVL.VghLantern__RoofVentRulesLoader__UseRecord(recordUsed, cfgOn, null);
            const a    = build(withVents, { w: 2900, d: 2000 });
            const none = build(withVents, { w: 2900, d: 2000, opener: 'none' });
            const r    = a.barSet.VentPlacement, half = a.skeleton.Meta.RidgeLengthMm / 2;
            const E    = half - facet + inset, face = half - facet;
            const st   = r.RidgeStationsMm;
            check(`on (${label}): 2900 x 2000 blueprint, end stations +/-E = ${r3(E)} (ridge half ${half} - FacetInset ${facet} + inset ${inset}), two 2-bay vents ${r3(2 * E)} wide`,
                  r.Enabled && r.RidgeEndStopsAtRidgeBlock === true && Math.abs(r.RidgeEndStationMm - E) < 1e-9 && Math.abs(r.RidgeBlockFaceMm - face) < 1e-9
                  && Math.abs(st[0] + E) < 1e-9 && Math.abs(st[st.length - 1] - E) < 1e-9 && r.Vents.length === 2 && r.EffectiveBays === 2
                  && r.Vents.every(v => Math.abs(v.WidthAcrossOuterBarCentresMm - 2 * E) < 1e-9 && v.OutermostPartLongAxisMm[0] >= -face - 1e-9 && v.OutermostPartLongAxisMm[1] <= face + 1e-9),
                  `[${st.map(r3).join(', ')}] ${r.Vents.map(v => v.Id + ' ' + r3(v.WidthAcrossOuterBarCentresMm)).join(' ')} ${r.Errors.map(e => e.Code).join(' ')}`);
            const endBars = a.barSet.SetOut.LongAxisStationsMm.map((s, i) => [s, i]).filter(([s]) => Math.abs(Math.abs(s) - half) < 0.5).map(([, i]) => i);
            const named = new Set(r.BarChanges.map(c => c.BarId));
            check(`on (${label}): no bar id on an end station, the ridge-end bars untouched, the centre bar stopped`,
                  r.Vents.every(v => v.BarIds[0] === '' && v.BarIds[1] !== '' && v.BarIds[v.BarIds.length - 1] === '')
                  && endBars.length === 2 && r.Vents.every(v => endBars.every(i => !named.has('bar_' + v.SlopeKey + '_' + i)))
                  && r.BarChanges.filter(c => c.Kind === 'Stop').length === 2,
                  r.Vents.map(v => v.BarIds.join(',')).join(' | '));
            // Glass: no pane over the vent above its host pane head; beside panes stop on the station
            let over = 0, beside = 0, bad = '';
            const area = ring => Math.abs(ring.reduce((n, p, i) => { const q = ring[(i + 1) % ring.length]; return n + p.x * q.y - q.x * p.y; }, 0)) / 2;
            r.Vents.forEach(v => {
                const mine = a.glass.Panels.filter(p => p.SlopeKey === v.SlopeKey);
                const fr = mine[0].Frame, z = a.skeleton.Meta.RidgeLevelMm;
                const xOf = s => { const rel = [s - fr.Origin.x, -fr.Origin.y, z - fr.Origin.z]; return rel[0] * fr.AxisX.x + rel[1] * fr.AxisX.y + rel[2] * fr.AxisX.z; };
                const lo = Math.min(xOf(v.LongAxisStartMm), xOf(v.LongAxisEndMm)), hi = Math.max(xOf(v.LongAxisStartMm), xOf(v.LongAxisEndMm));
                mine.forEach(p => {
                    // The part of the pane inside x lo..hi and above the head: clip by three half planes
                    let ring = p.Outline2d.slice();
                    [[q => q.x >= lo, (s, e) => ({ x: lo, y: s.y + (lo - s.x) / (e.x - s.x) * (e.y - s.y) })],
                     [q => q.x <= hi, (s, e) => ({ x: hi, y: s.y + (hi - s.x) / (e.x - s.x) * (e.y - s.y) })],
                     [q => q.y >= v.GlazingCut.LowerPaneTopDsMm, (s, e) => ({ x: s.x + (v.GlazingCut.LowerPaneTopDsMm - s.y) / (e.y - s.y) * (e.x - s.x), y: v.GlazingCut.LowerPaneTopDsMm })]].forEach(([inside, cross]) => {
                        const out = [];
                        ring.forEach((s, i) => { const e = ring[(i + 1) % ring.length]; if (inside(s)) out.push(s); if (inside(s) !== inside(e)) out.push(cross(s, e)); });
                        ring = out;
                    });
                    if (ring.length >= 3) over = Math.max(over, area(ring));
                    if (p.BesideVentId === v.Id) {
                        beside++;
                        const xs = p.Outline2d.map(q => q.x);
                        if (!(Math.max(...xs) <= lo + 0.01 || Math.min(...xs) >= hi - 0.01)) bad += ` ${p.Id}`;
                    }
                });
            });
            check(`on (${label}): glass follows (nothing over a vent above its host pane head; ${beside} beside panes cut on the end stations)`,
                  over < 1 && beside === 4 && !bad && a.glass.Panels.length === none.glass.Panels.length + 4, `max over ${r3(over)} sq mm${bad}`);
        };
        onCase(`fixture inset ${FIXTURE_INSET}`, withInset(FIXTURE_INSET), FIXTURE_INSET);
        if (recordKey !== undefined) onCase(`the record's inset ${recordKey}`, record, recordKey);
        {
            // The default new design (the seed template, ETR chosen): no room for its vents between the blocks
            RVL.VghLantern__RoofVentRulesLoader__UseRecord(recordKey === undefined ? withInset(FIXTURE_INSET) : record, cfgOn, null);
            const seed = JSON.parse(JSON.stringify(appConfig.VghLantern__NewProject__SeedLantern__Config.VghLantern__NewProject__SeedLantern__Config__LanternTemplate));
            seed.Lantern__Ventilation__Config.Lantern__Ventilation__Config__OpenerType = 'etr';
            const sk = withVents.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(seed);
            const s  = VP.VghLantern__RoofVentPlacement__Solve(seed, sk);
            check('on: the seed template (3000 x 2000, 390, Mode01, ETR) is refused with VentWidthBelowMin and its notice',
                  !s.Enabled && s.Errors.some(e => e.Code === 'VentWidthBelowMin' && /narrower than the Detail Library allows/.test(e.Message)),
                  s.Errors.map(e => e.Code + ': ' + e.Message).join(' | '));
            // The first sandbox has no ridge system loaded: the switch on must fail closed
            Loader.VghLantern__RoofVentRulesLoader__UseRecord(recordKey === undefined ? withInset(FIXTURE_INSET) : record, cfgOn, null);
            const nb = solve({ w: 2900, d: 2000 }, false);
            check('on, with no ridge block number to read: no vents, VentRulesUnavailable names FacetInsetMm', !nb.result.Enabled && nb.result.Errors.length === 0
                  && nb.result.Warnings.some(w => w.Code === 'VentRulesUnavailable' && /FacetInsetMm/.test(w.Message)), nb.result.Warnings.map(w => w.Message).join(' | '));
            Loader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
            RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
            const codeOf = f => fs.readFileSync(path.join(MOD, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
            check('no typed inset or block size in the loader or the solve', !/OutermostPartInsetMm\s*[:=]\s*[\d.]/.test(codeOf('02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js'))
                  && !/(OutermostPartInsetMm|FacetInsetMm)\s*[:=]\s*[\d.]/.test(codeOf('04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js'))
                  && !/2\.7\b|67\.5\b/.test(codeOf('04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js')));
        }
    }

    console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
    process.exitCode = failures ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
