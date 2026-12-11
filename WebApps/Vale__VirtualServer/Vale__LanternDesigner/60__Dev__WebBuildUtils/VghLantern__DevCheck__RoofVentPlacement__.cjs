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
//   THE RIDGE BLOCKS (D26 FINAL)  the stop on (shipped): windows judged on the ridge ends, an edge
//                                 on one stopped at the block's face; BayWidthsMm from each vent's
//                                 own Left; the default lantern's 268.5 + 333.3 + 268.5; too narrow
//                                 once stopped is VentTooNarrowAtRidgeBlocks; off: as before D26;
//                                 fail closed without a block number
//   THE KERB LEAF (D29)           each hinge station's leaf from SetOut__Hinges.Leaf* (the numbers, the
//                                 section, its extent), slid ds down the slope at the pitch, heights
//                                 unchanged, through the matrix; all or nothing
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
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__SectionLoopBuilder__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazingPanelLayout__.js'      // <-- As in the app: the vents read the glass top through it (D30)
];
const LOADERS = [
    '02__AppData/VghLantern__AppData__AssetRegistry__.js',
    '02__AppData/VghLantern__AppData__GlazeBarSystemLoader__.js',
    '02__AppData/VghLantern__AppData__RidgeHipDepthTable__.js',
    '02__AppData/VghLantern__AppData__RidgeSystemLoader__.js',              // <-- D26 final (the switch on): the ridge block's FacetInsetMm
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
    await sb.VghLantern__AppData__RidgeSystemLoader.VghLantern__RidgeSystemLoader__LoadIndex();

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
        const half = s.skeleton.Meta.RidgeLengthMm / 2, stop = r.RidgeEndStopsAtRidgeBlock === true;
        // D26 final: a built edge at an end station is a ridge end as chosen; the windows are judged there.
        const asChosen = x => (stop && Math.abs(Math.abs(x) - r.RidgeEndStationMm) <= 1e-9) ? Math.sign(x) * half : x;
        r.Vents.forEach(v => {
            v.BarCentresXmm.forEach(x => { if (!st.some(t => Math.abs(t - x) <= tol)) { ok = false; why += ` ${v.Id} edge off station ${x}`; } });
            const chosen = v.BarCentresXmm.map(asChosen);
            const bays = [];
            for (let i = 1; i < chosen.length; i++) bays.push(chosen[i] - chosen[i - 1]);
            if (bays.some(b => Math.abs(b - bays[0]) > tol)) { ok = false; why += ` ${v.Id} unequal ${bays}`; }
            if (v.Bays !== bays.length) { ok = false; why += ` ${v.Id} bays`; }
            if (stop) {
                // The built bays: the inner ones are the lantern's own bar centres; an outer one on a ridge end is
                // short by (ridge half - E); BayWidthsMm runs from the vent's own Left (detail -X) and sums to the width.
                const built = [];
                for (let i = 1; i < v.BarCentresXmm.length; i++) built.push(v.BarCentresXmm[i] - v.BarCentresXmm[i - 1]);
                const leftX = Vents.VghLantern__RoofVentPlacement__ApplyMatrix(v.MatrixDetailToModel, [-v.WidthAcrossOuterBarCentresMm / 2, 0, 0]);
                const leftAlong = r.LongAxis === 'y' ? leftX[1] : leftX[0];
                const fromLeft = Math.abs(leftAlong - v.LongAxisStartMm) < tol ? built : built.slice().reverse();
                const sum = (v.BayWidthsMm || []).reduce((n, b) => n + b, 0);
                if (!Array.isArray(v.BayWidthsMm) || JSON.stringify(v.BayWidthsMm) !== JSON.stringify(fromLeft)
                    || JSON.stringify(v.DetailParams.BayWidthsMm) !== JSON.stringify(fromLeft)) { ok = false; why += ` ${v.Id} BayWidthsMm ${v.BayWidthsMm} want ${fromLeft}`; }
                if (Math.abs(sum - v.WidthAcrossOuterBarCentresMm) > 1e-6 || Math.abs(v.DetailParams.OverallVentWidthMm - v.WidthAcrossOuterBarCentresMm) > 1e-9) { ok = false; why += ` ${v.Id} sum ${sum}`; }
                if (Math.abs(v.StationWidthMm - (chosen[chosen.length - 1] - chosen[0])) > 1e-6) { ok = false; why += ` ${v.Id} station width ${v.StationWidthMm}`; }
                built.forEach((b, i) => {
                    const ends = (i === 0 && chosen[0] !== v.BarCentresXmm[0] ? 1 : 0) + (i === built.length - 1 && chosen[chosen.length - 1] !== v.BarCentresXmm[v.BarCentresXmm.length - 1] ? 1 : 0);
                    if (Math.abs(b - (bays[i] - ends * (half - r.RidgeEndStationMm))) > 1e-6) { ok = false; why += ` ${v.Id} bay ${i} ${b}`; }
                });
                if (Math.abs(v.LongAxisCentreMm - (v.LongAxisStartMm + v.LongAxisEndMm) / 2) > 1e-9) { ok = false; why += ` ${v.Id} centre`; }
            } else if ('BayWidthsMm' in v.DetailParams || 'StationWidthMm' in v) { ok = false; why += ` ${v.Id} D26 keys with the switch off`; }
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
            // D37: both edges carry a bar; an edge with no standard station gets a moved or added one, on this face
            const stations = s.barSet.SetOut.LongAxisStationsMm;
            const bare = [v.BarCentresXmm[0], v.BarCentresXmm[v.BarCentresXmm.length - 1]].filter(x => !stations.some(st => Math.abs(st - x) <= 0.5));
            const edgeCh = r.BarChanges.filter(c => c.VentId === v.Id && (c.Kind === 'MoveToVentEdge' || c.Kind === 'AddAtVentEdge'));
            if (edgeCh.length !== bare.length || edgeCh.some(c => c.SlopeKey !== v.SlopeKey || !bare.some(x => Math.abs(x - c.LongAxisMm) <= 1e-9)
                                                                   || v.FlankingBarIds.indexOf(c.BarId) < 0)) { ok = false; why += ` ${v.Id} edge bars ${edgeCh.length} want ${bare.length}`; }
            const expectFlank = 2;
            if (v.FlankingBarIds.length !== expectFlank || v.BarIds.some(b => b === '')) { ok = false; why += ` ${v.Id} flanking ${v.FlankingBarIds.length} want ${expectFlank}`; }
            const expectTrims = expectFlank + (v.IntoEaves ? 0 : expectUnder);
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
            const judged = v => v.StationWidthMm !== undefined ? v.StationWidthMm : v.WidthAcrossOuterBarCentresMm;   // <-- D26 final: the limits are judged on the stations as chosen
            if (expect.width !== undefined) check(`${label}: width ${expect.width} (as the record's limits judge it)`, r.Vents.every(v => Math.abs(judged(v) - expect.width) < 0.5), `${r.Vents.map(v => r3(judged(v)))}`);
            if (expect.built !== undefined) check(`${label}: built width ${expect.built}`, r.Vents.every(v => Math.abs(v.WidthAcrossOuterBarCentresMm - expect.built) < 0.05), `${r.Vents.map(v => r3(v.WidthAcrossOuterBarCentresMm))}`);
            if (expect.intoEaves !== undefined) check(`${label}: into eaves ${expect.intoEaves}`, r.IntoEaves === expect.intoEaves, `${r.IntoEaves}`);
        }
        if (r.Enabled) { proveGeometry(label, s); proveWindows(label, s); proveBars(label, s); }
        return s;
    };

    console.log('\nWINDOWS AND SIDES');
    const std = enabledCase('2900 x 2000 22.5 Mode01 450 (blueprint)', { w: 2900, d: 2000 }, { bays: 2, reason: 'CentralBarOnly', ids: ['VNT-F1', 'VNT-B1'], width: 900, built: 770.4, intoEaves: false });
    {
        const v = std.result.Vents[0];
        const wantIds = ['bar_short-_1', 'bar_short-_2', 'bar_short-_3'];                                  // <-- D37: with the stop on, the block bars move to the vent edges and keep their ids
        check(`blueprint: bar ids ${JSON.stringify(wantIds)} (the stopped centre bar and the flanking bars${rules.Placement.RidgeEndStopsAtRidgeBlock === true ? ', the block bars moved to the vent edges (D37)' : ''})`, JSON.stringify(v.BarIds) === JSON.stringify(wantIds), v.BarIds.join(' '));
        check('blueprint: kerb bottom 267.1466 up from the eaves', Math.abs(v.GlazingCut.KerbBottomDsMm - 267.1466) < 0.001, `${v.GlazingCut.KerbBottomDsMm.toFixed(4)}`);
        check('blueprint: back vent the same stations', JSON.stringify(std.result.Vents[1].BarCentresXmm) === JSON.stringify(v.BarCentresXmm));
        check('blueprint: Front is the identity rotation', [0, 1, 2, 4, 5, 6, 8, 9, 10].every((k, i) => Math.abs(v.MatrixDetailToModel[k] - [1, 0, 0, 0, 1, 0, 0, 0, 1][i]) < 1e-12));
        const b = std.result.Vents[1].MatrixDetailToModel;
        check('blueprint: Back is a half turn, not a mirror', Math.abs(b[0] + 1) < 1e-12 && Math.abs(b[5] + 1) < 1e-12 && Math.abs(b[10] - 1) < 1e-12);
    }
    enabledCase('3 bays requested, 2900 x 2000', { w: 2900, d: 2000, bays: 3 }, { bays: 2, reason: 'CentralBarOnly' });
    enabledCase('1 bay requested, 2900 x 2000', { w: 2900, d: 2000, bays: 1 }, { bays: 2, reason: 'CentralBarOnly' });
    enabledCase('4000 x 2500 Mode01 450 (no centre bar: 2 cannot centre, in-sync 1 beats dis-spaced 3)', { w: 4000, d: 2500 }, { bays: 1, reason: 'Centring', width: 500 });
    enabledCase('4000 x 2500 Mode01 450 3 bays (explicit override)', { w: 4000, d: 2500, bays: 3 }, { bays: 3, reason: '', width: 1500 });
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
    {
        const s = solve({ w: 1900, d: 1500, opener: 'manual' });
        summary('1900 x 1500 Manual', s);
        const e = s.result.Errors[0] || {};
        check('1900 x 1500 Manual: 400 on the stations passes the 380 manual minimum, but stopped at the ridge blocks it is 270.4: VentTooNarrowAtRidgeBlocks, in words',
              !s.result.Enabled && s.result.Vents.length === 0 && s.result.Errors.length === 1 && e.Code === 'VentTooNarrowAtRidgeBlocks'
              && e.Message.indexOf('too narrow once it stops at the ridge blocks') >= 0 && e.Message.indexOf('270 mm') >= 0 && e.Message.indexOf('380 mm') >= 0
              && Math.abs(e.Detail ? e.Detail.BuiltWidthMm - 270.4 : (e.BuiltWidthMm - 270.4)) < 1e-6, `${e.Code}: ${e.Message}`);
    }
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
            if (c.Kind === 'MoveToVentEdge' || c.Kind === 'AddAtVentEdge') {
                const along = q => meta.LongAxis === 'y' ? q.y : q.x;
                const common = b.barSet.Bars.find(q => q.SlopeKey === c.SlopeKey && q.EavesEnd === 'start' && Math.abs(along(q.Start)) < meta.RidgeLengthMm / 2 - 1);
                if (Math.abs(along(bar.Start) - c.LongAxisMm) > 1e-6 || Math.abs(along(bar.End) - c.LongAxisMm) > 1e-6
                    || Math.abs(bar.Start.z - meta.EavesLevelMm) > 1e-6 || Math.abs(bar.End.z - meta.RidgeLevelMm) > 1e-6
                    || bar.EavesEnd !== 'start' || bar.StoppedByVentId || !common || Math.abs(bar.LengthMm - common.LengthMm) > 1e-6) { ok = false; why += ` ${c.BarId} not eaves to ridge at ${r3(c.LongAxisMm)}`; }
                if (c.Kind === 'MoveToVentEdge' && (bar.MovedByVentId !== c.VentId || bar.MovedFromLongAxisMm !== c.FromLongAxisMm
                                                    || !ref || Math.abs(along(ref.Start) - c.FromLongAxisMm) > 1e-6)) { ok = false; why += ` ${c.BarId} move`; }
                if (c.Kind === 'AddAtVentEdge' && (ref || bar.AddedByVentId !== c.VentId)) { ok = false; why += ` ${c.BarId} add`; }
            }
            if (c.Kind === 'TrimOverride' && bar.TrimProfileId !== c.TrimProfileId) { ok = false; why += ` ${c.BarId} trim`; }
            if (bar.VentId !== c.VentId) { ok = false; why += ` ${c.BarId} VentId ${bar.VentId}`; }      // <-- Contract v1.4, 9.1: every changed bar names its vent
            if (c.Kind === 'Stop' && bar.StoppedByVentId !== c.VentId) { ok = false; why += ` ${c.BarId} StoppedByVentId`; }
        });
        if (JSON.stringify(a.barSet.BarChanges) !== JSON.stringify(placed.BarChanges)) { ok = false; why += ' bar set BarChanges differ from the solve'; }
        const edgeBarCh = placed.BarChanges.filter(c => c.Kind === 'MoveToVentEdge' || c.Kind === 'AddAtVentEdge');
        if ((a.barSet.SetOut.VentEdgeBars || []).length !== edgeBarCh.length) { ok = false; why += ` SetOut.VentEdgeBars ${(a.barSet.SetOut.VentEdgeBars || []).length} want ${edgeBarCh.length}`; }
        if (JSON.stringify(a.barSet.SetOut.LongAxisStationsMm) !== JSON.stringify(b.barSet.SetOut.LongAxisStationsMm)) { ok = false; why += ' standard stations changed'; }
        if (a.barSet.Bars.some(x => x.TrimVentId !== undefined)) { ok = false; why += ' TrimVentId still written'; }
        // Every bar the placement does not name is exactly as before.
        const named = new Set(placed.BarChanges.map(c => c.BarId));
        b.barSet.Bars.forEach(ref => { if (!named.has(ref.Id) && JSON.stringify(byId.get(ref.Id)) !== JSON.stringify(ref)) { ok = false; why += ` ${ref.Id} changed`; } });
        check(`${label}: bars stopped at the kerb bottom (0.5 mm), edge bars moved or added eaves to ridge (D37), trims and VentId on the right ids, BarChanges kept on the bar set, the rest untouched`, ok, why);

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
        // D37: no beside pane and no glass to glass joint; every vent edge on a bar eaves to ridge; only the panes
        // next to a moved or added bar change beside the vents; one more pane per added bar
        const alongOf = q => meta.LongAxis === 'y' ? q.y : q.x;
        const nextToEdgeBar = p => edgeBarCh.some(c => {
            if (c.SlopeKey !== p.SlopeKey) return false;
            const xs = p.Outline3d.map(alongOf);
            return Math.min(...xs) - 20 <= c.LongAxisMm && c.LongAxisMm <= Math.max(...xs) + 20;
        });
        const refRings = new Set(b.glass.Panels.map(ringKey));
        a.glass.Panels.filter(p => !p.UnderVentId && !nextToEdgeBar(p)).forEach(p => { if (!refRings.has(ringKey(p))) { gok = false; gwhy += ` ${p.Id} changed`; } });
        const removedCells = placed.Vents.reduce((n, v) => n + v.Bays, 0);
        const added = edgeBarCh.filter(c => c.Kind === 'AddAtVentEdge').length;
        const beside = a.glass.Panels.filter(p => p.BesideVentId);
        if (beside.length) { gok = false; gwhy += ` ${beside.length} beside panes (D37: none)`; }
        a.glass.Panels.forEach(p => p.Edges.forEach((e, i) => {
            const q0 = p.OuterOutline2d[i], q1 = p.OuterOutline2d[(i + 1) % p.OuterOutline2d.length];
            if (!e.Kind) { gok = false; gwhy += ` ${p.Id} edge ${i} has no kind`; }
            if (e.Kind === 'vent' && Math.abs(q0.y - q1.y) > 0.01) { gok = false; gwhy += ` ${p.Id} glass to glass at a vent edge`; }
        }));
        placed.Vents.forEach(v => [v.LongAxisStartMm, v.LongAxisEndMm].forEach(x => {
            const bar = a.barSet.Bars.find(q => q.Role === 'glazingBar' && q.SlopeKey === v.SlopeKey && Math.abs(alongOf(q.Start) - x) <= 0.5 && Math.abs(alongOf(q.End) - x) <= 0.5);
            if (!bar || bar.StoppedByVentId || Math.abs(bar.End.z - meta.RidgeLevelMm) > 0.5 || Math.abs(bar.Start.z - meta.EavesLevelMm) > 0.5) { gok = false; gwhy += ` ${v.Id} edge ${r3(x)} has no bar eaves to ridge`; }
        }));
        if ((a.glass.Warnings || []).some(w => /D37/.test(w))) { gok = false; gwhy += ' a D37 warning'; }
        if (a.glass.Panels.length !== b.glass.Panels.length - (placed.IntoEaves ? removedCells : 0) + added) { gok = false; gwhy += ` count ${a.glass.Panels.length} vs ${b.glass.Panels.length}`; }
        check(`${label}: panes under the vents end at the host pane head (vent edge), every vent edge on a bar eaves to ridge, no beside pane or glass to glass joint (D37), every other pane unchanged`, gok,
              `under ${under.length}, edge bars ${edgeBarCh.length} (${added} added), panels ${a.glass.Panels.length} (ref ${b.glass.Panels.length}), types ${a.glass.Types.length} (ref ${b.glass.Types.length})${gwhy}`);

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

    // -- THE RIDGE BLOCKS (D26 FINAL, DATUM v1.22: THE STOP IS ON) ------------------------------
    // The shipped config has the stop on. The windows are chosen, and the record's width limits
    // judged, on the ridge ends as before D26; an edge on a ridge end then stops at the end station
    // E = ridge half - FacetInsetMm (ridge system index) + the record's SetOut__OutermostPartInsetMm,
    // so only that outer bay is narrower and the vent gives the builder its BayWidthsMm from its own
    // Left. Off (an in-memory copy of the config): exactly as before D26. The FIXTURE inset lines use
    // a test number on an in-memory copy of the record, for the arithmetic only.
    console.log('\nTHE RIDGE BLOCKS (D26 final, Placement__RidgeEndStopsAtRidgeBlock on)');
    {
        const cfgRoot   = 'VghLantern__RoofVentRules__Config';
        const RVL       = withVents.VghLantern__AppData__RoofVentRulesLoader;
        const VP        = withVents.VghLantern__Geometry__RoofVentPlacement;
        const facet     = withVents.VghLantern__AppData__RidgeSystemLoader.VghLantern__RidgeSystemLoader__BlockRelationship().FacetInsetMm;
        const cfgOff    = JSON.parse(JSON.stringify(ventConfig));
        cfgOff[cfgRoot][cfgRoot + '__Placement'].Placement__RidgeEndStopsAtRidgeBlock = false;
        const recordKey = setOut.SetOut__OutermostPartInsetMm;
        const FIXTURE_INSET = 5;                                              // <-- A test number for the arithmetic only (see above)
        const withInset = v => { const c = JSON.parse(JSON.stringify(record)); c.DetailAssembly__Record__Configurator.Configurator__SetOutRules.SetOut__OutermostPartInsetMm = v; return c; };
        const D26_KEYS  = ['RidgeEndStopsAtRidgeBlock', 'RidgeBlockFaceMm', 'RidgeEndStationMm'];
        const near = (a, b, t) => Math.abs(a - b) <= (t === undefined ? 1e-6 : t);
        const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => near(x, b[i]));

        check('the shipped config has the stop on (true, D26 final)', rules.Placement.RidgeEndStopsAtRidgeBlock === true
              && ventConfig[cfgRoot][cfgRoot + '__Placement'].Placement__RidgeEndStopsAtRidgeBlock === true);
        check('the rules read the record\'s SetOut__OutermostPartInsetMm', typeof recordKey === 'number' && rules.OutermostPartInsetMm === recordKey, `${rules.OutermostPartInsetMm}`);

        // Off: exactly as before D26.
        RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, cfgOff, null);
        const offBp = build(withVents, { w: 2900, d: 2000 });
        const offR  = offBp.barSet.VentPlacement;
        check('off: no D26 keys, the stations end on the ridge ends, no vent carries OutermostPartLongAxisMm, StationWidthMm or BayWidthsMm, 900 wide',
              D26_KEYS.every(k => !(k in offR)) && offR.RidgeStationsMm[0] === -offBp.skeleton.Meta.RidgeLengthMm / 2
              && offR.RidgeStationsMm[offR.RidgeStationsMm.length - 1] === offBp.skeleton.Meta.RidgeLengthMm / 2
              && offR.Vents.every(v => !('OutermostPartLongAxisMm' in v) && !('StationWidthMm' in v) && !('BayWidthsMm' in v) && !('BayWidthsMm' in v.DetailParams)
                                       && v.WidthAcrossOuterBarCentresMm === 900), `[${offR.RidgeStationsMm.map(r3).join(', ')}]`);

        const onCase = (label, recordUsed, inset) => {
            RVL.VghLantern__RoofVentRulesLoader__UseRecord(recordUsed, ventConfig, null);
            const a    = build(withVents, { w: 2900, d: 2000 });
            const none = build(withVents, { w: 2900, d: 2000, opener: 'none' });
            const r    = a.barSet.VentPlacement, half = a.skeleton.Meta.RidgeLengthMm / 2;
            const E    = half - facet + inset, face = half - facet;
            const st   = r.RidgeStationsMm;
            check(`on (${label}): 2900 x 2000 blueprint, end stations +/-E = ${r3(E)} (ridge half ${half} - FacetInset ${facet} + inset ${inset}), two 2-bay vents ${r3(2 * E)} built, judged on 900, bays [${r3(E)}, ${r3(E)}]`,
                  r.Enabled && r.RidgeEndStopsAtRidgeBlock === true && near(r.RidgeEndStationMm, E, 1e-9) && near(r.RidgeBlockFaceMm, face, 1e-9)
                  && near(st[0], -E, 1e-9) && near(st[st.length - 1], E, 1e-9) && r.Vents.length === 2 && r.EffectiveBays === 2 && r.BaysForcedReason === 'CentralBarOnly'
                  && r.Vents.every(v => near(v.WidthAcrossOuterBarCentresMm, 2 * E, 1e-9) && near(v.StationWidthMm, 900) && same(v.BayWidthsMm, [E, E])
                                        && near(v.DetailParams.OverallVentWidthMm, 2 * E, 1e-9) && same(v.DetailParams.BayWidthsMm, [E, E])
                                        && v.OutermostPartLongAxisMm[0] >= -face - 1e-9 && v.OutermostPartLongAxisMm[1] <= face + 1e-9),
                  `[${st.map(r3).join(', ')}] ${r.Vents.map(v => v.Id + ' ' + r3(v.WidthAcrossOuterBarCentresMm) + ' [' + (v.BayWidthsMm || []).map(r3) + ']').join(' ')} ${r.Errors.map(e => e.Code).join(' ')}`);
            const endBars = a.barSet.SetOut.LongAxisStationsMm.map((s, i) => [s, i]).filter(([s]) => Math.abs(Math.abs(s) - half) < 0.5).map(([, i]) => i);
            const named = new Set(r.BarChanges.map(c => c.BarId));
            const moves = r.BarChanges.filter(c => c.Kind === 'MoveToVentEdge');
            check(`on (${label}): both edges on a bar (D37: each face's block bars moved from +/-${half} to +/-E), the centre bar stopped`,
                  endBars.length === 2 && r.Vents.every(v => v.BarIds[0] === 'bar_' + v.SlopeKey + '_' + endBars[0] && v.BarIds[1] !== ''
                                                             && v.BarIds[v.BarIds.length - 1] === 'bar_' + v.SlopeKey + '_' + endBars[1])
                  && moves.length === 4 && moves.every(c => near(Math.abs(c.LongAxisMm), E, 1e-9) && near(Math.abs(c.FromLongAxisMm), half, 1e-9) && named.has(c.BarId))
                  && r.BarChanges.filter(c => c.Kind === 'Stop').length === 2,
                  r.Vents.map(v => v.BarIds.join(',')).join(' | '));
            // Glass: no pane over the vent above its host pane head; beside panes stop on the station
            let over = 0, beside = 0, jack = 0, bad = '';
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
                    if (p.BesideVentId) { beside++; bad += ` ${p.Id} beside`; }
                    // The first jack pane: from E out to the first jack bar, with a short ridge edge under the block
                    const xs = p.Outline2d.map(q => q.x);
                    if (!p.UnderVentId && (Math.abs(Math.min(...xs) - hi) < 20 || Math.abs(Math.max(...xs) - lo) < 20)) {
                        jack++;
                        if (!p.Edges.some(e => e.Kind === 'ridge')) bad += ` ${p.Id} no ridge edge`;
                    }
                });
            });
            check(`on (${label}): glass follows (nothing over a vent above its host pane head; no beside pane; ${jack} first jack panes run from E with a ridge edge; as many panes as with no vent)`,
                  over < 1 && beside === 0 && jack === 4 && !bad && a.glass.Panels.length === none.glass.Panels.length, `max over ${r3(over)} sq mm${bad}`);
        };
        onCase(`fixture inset ${FIXTURE_INSET}`, withInset(FIXTURE_INSET), FIXTURE_INSET);
        onCase(`the record's inset ${recordKey}`, record, recordKey);
        RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);

        // The default new design (the seed template, ETR chosen): Adam's 3-bay vents, 268.5 + 333.3 + 268.5.
        {
            const seed = JSON.parse(JSON.stringify(appConfig.VghLantern__NewProject__SeedLantern__Config.VghLantern__NewProject__SeedLantern__Config__LanternTemplate));
            seed.Lantern__Ventilation__Config.Lantern__Ventilation__Config__OpenerType = 'etr';
            const sk = withVents.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(seed);
            const s  = VP.VghLantern__RoofVentPlacement__Solve(seed, sk);
            const half = sk.Meta.RidgeLengthMm / 2, bay = sk.Meta.RidgeLengthMm / 3, cut = facet - recordKey;
            const want = [bay - cut, bay, bay - cut];
            check(`on: the seed template (3000 x 2000, 390, Mode01, ETR, 2 bays asked) gets its 3-bay vents, judged on ${r3(2 * half)}, built [${want.map(r3).join(' + ')}] = ${r3(2 * half - 2 * cut)}`,
                  s.Enabled && s.Errors.length === 0 && s.EffectiveBays === 3 && s.Vents.length === 2
                  && s.Vents.every(v => near(v.StationWidthMm, 2 * half) && same(v.BayWidthsMm, want) && same(v.DetailParams.BayWidthsMm, want)
                                        && near(v.WidthAcrossOuterBarCentresMm, 2 * half - 2 * cut) && near(v.LongAxisCentreMm, 0)),
                  s.Vents.map(v => v.Id + ' ' + r3(v.WidthAcrossOuterBarCentresMm) + ' [' + (v.BayWidthsMm || []).map(r3).join(', ') + ']').join(' ') + ' ' + s.Errors.map(e => e.Code).join(' '));
            check('on: the seed\'s bays read 268.5 + 333.3 + 268.5 to 0.1 mm (DATUM D26)', s.Vents.every(v => same(v.BayWidthsMm.map(b => Math.round(b * 10) / 10), [268.5, 333.3, 268.5])),
                  s.Vents.map(v => v.BayWidthsMm.map(b => b.toFixed(1)).join(' + ')).join(' | '));
        }

        // Two per side: the outer bay of each vent stops at its block; the bays run from each vent's own Left.
        {
            const s = enabledCase('on: 4400 x 2000 at 390, two per side, 2 bays (each outer vent stopped at its ridge block)', { w: 4400, d: 2000, s: 390, perSide: 2 }, { bays: 2, width: 800, built: 735.2 });
            const by = Object.fromEntries(s.result.Vents.map(v => [v.Id, v.BayWidthsMm.map(r3)]));
            check('on: two per side, bays from each vent\'s own Left: Front F1 [335.2, 400], F2 [400, 335.2]; Back (a half turn) B1 [400, 335.2], B2 [335.2, 400]',
                  JSON.stringify(by) === JSON.stringify({ 'VNT-F1': [335.2, 400], 'VNT-F2': [400, 335.2], 'VNT-B1': [400, 335.2], 'VNT-B2': [335.2, 400] }), JSON.stringify(by));
            const d = enabledCase('on: 2000 x 4400 at 390, two per side, deep (Left and Right)', { w: 2000, d: 4400, s: 390, perSide: 2 }, { bays: 2, width: 800, built: 735.2 });
            const dby = Object.fromEntries(d.result.Vents.map(v => [v.Id, v.BayWidthsMm.map(r3)]));
            check('on: deep, bays from each vent\'s own Left: Left (detail +X runs -Y) L1 [400, 335.2], L2 [335.2, 400]; Right R1 [335.2, 400], R2 [400, 335.2]',
                  JSON.stringify(dby) === JSON.stringify({ 'VNT-L1': [400, 335.2], 'VNT-L2': [335.2, 400], 'VNT-R1': [335.2, 400], 'VNT-R2': [400, 335.2] }), JSON.stringify(dby));
            proveBuilt('on: 4400 x 2000 at 390, two per side', { w: 4400, d: 2000, s: 390, perSide: 2 });
            proveBuilt('on: the seed 3000 x 2000 at 390, 3 bays', { w: 3000, d: 2000, s: 390, bays: 3 });
        }

        // Too narrow once stopped: 2300 x 1800 at 450 is one 500 pane on the ridge (passes 475 ETR, 380 Manual), 370.4 built.
        ['etr', 'manual'].forEach(op => {
            const s = solve({ w: 2300, d: 1800, opener: op });
            const e = s.result.Errors[0] || {};
            const min = record.DetailAssembly__Record__Configurator.Configurator__SetOutRules.SetOut__MinOverallWidthMmByBays['1'][op];
            check(`on: 2300 x 1800 at 450, ${op}: one pane 500 on the stations, 370.4 built, under the ${min} single-bay minimum: VentTooNarrowAtRidgeBlocks, no vents, no bar changes`,
                  !s.result.Enabled && s.result.Vents.length === 0 && s.result.BarChanges.length === 0 && s.result.Errors.length === 1
                  && e.Code === 'VentTooNarrowAtRidgeBlocks' && near(e.Detail.BuiltWidthMm, 370.4) && near(e.Detail.StationWidthMm, 500) && e.Detail.SingleBayMinMm === min
                  && e.Message.indexOf('too narrow once it stops at the ridge blocks') >= 0, `${e.Code}: ${e.Message}`);
        });
        check('the code is exported for the consumers', VP.VGHLANTERN__ROOFVENT__ERR_TOO_NARROW_AT_BLOCKS === 'VentTooNarrowAtRidgeBlocks');

        // A sandbox with no ridge system loaded: the stop on must fail closed.
        {
            const bare = sandboxWith(GEOMETRY.concat(['02__AppData/VghLantern__AppData__AssetRegistry__.js', '02__AppData/VghLantern__AppData__GlazeBarSystemLoader__.js',
                                                      '02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js']));
            await bare.VghLantern__AppData__GlazeBarSystemLoader.VghLantern__GlazeBarSystemLoader__LoadIndex();
            const bareRules = bare.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
            const lantern = lanternOf({ w: 2900, d: 2000 });
            const sk = bare.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
            const bs = bare.VghLantern__Geometry__GlazeBarLayout.VghLantern__GlazeBarLayout__Layout(sk, lantern);
            const nb = bare.VghLantern__Geometry__RoofVentPlacement.VghLantern__RoofVentPlacement__Solve(lantern, sk, bs, bareRules);
            check('on, with no ridge block number to read: no vents, VentRulesUnavailable names FacetInsetMm', !nb.Enabled && nb.Errors.length === 0
                  && nb.Warnings.some(w => w.Code === 'VentRulesUnavailable' && /FacetInsetMm/.test(w.Message)), nb.Warnings.map(w => w.Message).join(' | '));
        }
        {
            const codeOf = f => fs.readFileSync(path.join(MOD, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
            check('no typed inset, block size or opener minimum in the loader or the solve', !/OutermostPartInsetMm\s*[:=]\s*[\d.]/.test(codeOf('02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js'))
                  && !/(OutermostPartInsetMm|FacetInsetMm)\s*[:=]\s*[\d.]/.test(codeOf('04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js'))
                  && !/2\.7\b|67\.5\b|64\.8\b|\b475\b|\b380\b/.test(codeOf('04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js')));
        }
    }

    // -- EVERY VENT EDGE ON A BAR (D37, DATUM v1.29) ----------------------------------------------
    // Mode01: the vent's face's block bar moves to the vent edge E; Mode02: a bar is added there.
    // Only that face changes; the jack bars stay, so the first jack pane is a pane wider with a
    // ridge edge. Every pane either side of such a bar is at least the bar layout's own minimum,
    // else VentEdgePaneTooNarrow (unreachable with the record's minimums: proved here with a
    // fixture record whose minimums are lowered).
    console.log('\nEVERY VENT EDGE ON A BAR (D37)');
    {
        const RVL  = withVents.VghLantern__AppData__RoofVentRulesLoader;
        const VP   = withVents.VghLantern__Geometry__RoofVentPlacement;
        const GBL  = withVents.VghLantern__Geometry__GlazeBarLayout;
        const near = (a, b, t) => Math.abs(a - b) <= (t === undefined ? 1e-6 : t);
        const edgeOf = r => r.BarChanges.filter(c => c.Kind === 'MoveToVentEdge' || c.Kind === 'AddAtVentEdge');
        RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);

        check('the bar layout publishes its minimum pane width (120) and the solve its new codes',
              GBL.VGHLANTERN__GLAZEBAR__MIN_PANE_WIDTH_MM === 120 && VP.VGHLANTERN__ROOFVENT__ERR_EDGE_PANE_TOO_NARROW === 'VentEdgePaneTooNarrow'
              && VP.VGHLANTERN__ROOFVENT__CHANGE_MOVE === 'MoveToVentEdge' && VP.VGHLANTERN__ROOFVENT__CHANGE_ADD === 'AddAtVentEdge');

        // Mode01, the default 3000 x 2000 at 390 (3 bays): each face's two block bars move from +/-500 to +/-435.2
        {
            const a = build(withVents, { w: 3000, d: 2000, s: 390, bays: 3 }), n = build(withVents, { w: 3000, d: 2000, s: 390, opener: 'none' });
            const r = a.barSet.VentPlacement, e = edgeOf(r);
            const E = r.RidgeEndStationMm, half = a.skeleton.Meta.RidgeLengthMm / 2;
            const jack = a.barSet.SetOut.LongAxisStationsMm.filter(st => st > half + 1)[0];
            check(`Mode01 3000 x 2000 at 390: 4 block bars moved (2 a face) from +/-${half} to +/-${r3(E)}, each a flanking bar trimmed like the others; SetOut.VentEdgeBars lists them; no added bar`,
                  e.length === 4 && e.every(c => c.Kind === 'MoveToVentEdge' && near(Math.abs(c.LongAxisMm), E, 1e-9) && near(Math.abs(c.FromLongAxisMm), half, 1e-9))
                  && ['short-', 'short+'].every(k => e.filter(c => c.SlopeKey === k).length === 2)
                  && e.every(c => r.BarChanges.some(t => t.Kind === 'TrimOverride' && t.BarId === c.BarId))
                  && (a.barSet.SetOut.VentEdgeBars || []).length === 4 && !a.barSet.Bars.some(b => b.AddedByVentId),
                  e.map(c => `${c.BarId} ${r3(c.FromLongAxisMm)}->${r3(c.LongAxisMm)}`).join(', '));
            // The first jack pane on each face: E out to the first jack bar, so a pane plus 64.8 wider, with a ridge edge
            const widths = [];
            let ok = true;
            ['short-', 'short+'].forEach(k => {
                const xs = a.barSet.Bars.filter(b => b.SlopeKey === k && b.EavesEnd === 'start').map(b => b.Start.x).sort((x, y) => x - y);
                const w = jack - xs.filter(x => x < jack - 1).slice(-1)[0];
                widths.push(r3(w));
                if (!near(w, jack - E, 1e-6)) ok = false;
                const pane = a.glass.Panels.filter(p => p.SlopeKey === k && !p.UnderVentId).find(p => {
                    const px = p.Outline3d.map(q => q.x); return Math.min(...px) > E && Math.min(...px) < E + 20;
                });
                if (!pane || !pane.Edges.some(ed => ed.Kind === 'ridge') || !pane.Edges.some(ed => ed.Kind === 'hip')) ok = false;
            });
            check(`Mode01 3000 x 2000: the first jack pane runs E ${r3(E)} to the jack bar ${r3(jack)}, ${r3(jack - E)} on the set-out (the pitch plus ${r3(half - E)}), with a ridge and a hip edge`, ok, widths.join(', '));
            check('Mode01 3000 x 2000: no beside pane, as many panes as with no vent, the standard stations unchanged',
                  !a.glass.Panels.some(p => p.BesideVentId) && a.glass.Panels.length === n.glass.Panels.length
                  && JSON.stringify(a.barSet.SetOut.LongAxisStationsMm) === JSON.stringify(n.barSet.SetOut.LongAxisStationsMm),
                  `${a.glass.Panels.length} vs ${n.glass.Panels.length}`);
        }
        // Front only: the Back's block bars stay on the blocks
        {
            const a = build(withVents, { w: 3000, d: 2000, s: 390, bays: 3, sides: 'front' }), n = build(withVents, { w: 3000, d: 2000, s: 390, opener: 'none' });
            const e = edgeOf(a.barSet.VentPlacement);
            const backSame = n.barSet.Bars.filter(b => b.SlopeKey === 'short+').every(b => JSON.stringify(b) === JSON.stringify(a.barSet.Bars.find(x => x.Id === b.Id)));
            check('Front only: the Front\'s 2 block bars move, every Back bar is exactly as with no vent', e.length === 2 && e.every(c => c.SlopeKey === 'short-') && backSame,
                  e.map(c => c.BarId).join(', '));
        }
        // Mode02 with the ridge ends as stations: 3000 x 2000 at 900 is one 1000 pane (CentralBarOnly), a bar added at each edge
        {
            const a = build(withVents, { w: 3000, d: 2000, s: 900, mode: 'Mode02' }), n = build(withVents, { w: 3000, d: 2000, s: 900, mode: 'Mode02', opener: 'none' });
            const r = a.barSet.VentPlacement, e = edgeOf(r), E = r.RidgeEndStationMm;
            const ids = e.map(c => c.BarId).sort();
            check(`Mode02 3000 x 2000 at 900: a bar added at +/-${r3(E)} on each face (bar_<slope>_ventedge_n / _p), eaves to ridge; one more pane per added bar; no beside pane`,
                  r.Enabled && r.Vents.length === 2 && e.length === 4 && e.every(c => c.Kind === 'AddAtVentEdge' && near(Math.abs(c.LongAxisMm), E, 1e-9) && c.FromLongAxisMm === null)
                  && JSON.stringify(ids) === JSON.stringify(['bar_short+_ventedge_n', 'bar_short+_ventedge_p', 'bar_short-_ventedge_n', 'bar_short-_ventedge_p'])
                  && a.barSet.Bars.filter(b => b.AddedByVentId).length === 4 && a.glass.Panels.length === n.glass.Panels.length + 4
                  && !a.glass.Panels.some(p => p.BesideVentId),
                  `${ids.join(', ')} panels ${a.glass.Panels.length} vs ${n.glass.Panels.length} ${r.Errors.map(x => x.Code).join(' ')}`);
            proveBuilt('Mode02 3000 x 2000 at 900 (bars added at the vent edges)', { w: 3000, d: 2000, s: 900, mode: 'Mode02' });
            const f = build(withVents, { w: 3000, d: 2000, s: 900, mode: 'Mode02', sides: 'front' });
            const ef = edgeOf(f.barSet.VentPlacement);
            check('Mode02, Front only: 2 bars added, both on the Front', ef.length === 2 && ef.every(c => c.SlopeKey === 'short-' && c.Kind === 'AddAtVentEdge'), ef.map(c => c.BarId).join(', '));
        }
        // Mode01 2900 x 2000 into eaves and deep lanterns go through proveBuilt above; here the guard, with a fixture
        // record whose minimums are lowered so a 3-pane 500 ridge places: its end bay is 166.7 - 64.8 = 101.9, under 120.
        {
            const fixture = JSON.parse(JSON.stringify(record));
            fixture.DetailAssembly__Record__Configurator.Configurator__SetOutRules.SetOut__MinOverallWidthMmByBays = { '1': { etr: 300, manual: 300 }, '2': { etr: 300, manual: 300 }, '3': { etr: 400, manual: 400 } };
            RVL.VghLantern__RoofVentRulesLoader__UseRecord(fixture, ventConfig, null);
            const a = build(withVents, { w: 2500, d: 2000, s: 167, bays: 3 });
            const r = a.barSet.VentPlacement, err = r.Errors[0] || {};
            check('the guard (fixture minimums): 2500 x 2000 at 167, 3 bays: the end bay beside the moved bar is 101.9 (102 in the words) < 120: VentEdgePaneTooNarrow, no vents, no bar changes, the bars as with no vent',
                  !r.Enabled && r.Vents.length === 0 && r.BarChanges.length === 0 && r.Errors.length === 1 && err.Code === 'VentEdgePaneTooNarrow'
                  && near(err.Detail.PaneWidthMm, 500 / 3 - 64.8, 1e-6) && err.Detail.MinPaneWidthMm === 120
                  && /leave a pane of glass only 102 mm wide; a pane needs at least 120 mm/.test(err.Message)
                  && !a.barSet.Bars.some(b => b.VentId),
                  `${err.Code}: ${err.Message}`);
            const sk = a.skeleton, base = GBL.VghLantern__GlazeBarLayout__LayoutBase(sk, a.lantern);
            const saved = GBL.VGHLANTERN__GLAZEBAR__MIN_PANE_WIDTH_MM;
            delete GBL.VGHLANTERN__GLAZEBAR__MIN_PANE_WIDTH_MM;
            const blind = VP.VghLantern__RoofVentPlacement__Solve(a.lantern, sk, base);
            GBL.VGHLANTERN__GLAZEBAR__MIN_PANE_WIDTH_MM = saved;
            check('with no minimum pane width to read and an edge bar needed: no vents, VentRulesUnavailable names it', !blind.Enabled && blind.Errors.length === 0
                  && blind.Warnings.some(w => w.Code === 'VentRulesUnavailable' && /MIN_PANE_WIDTH_MM/.test(w.Detail.Reason)), blind.Warnings.map(w => w.Message).join(' | '));
            RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
        }
        // No vent: no edge bar, no new key
        {
            const n = build(withVents, { w: 3000, d: 2000, s: 390, opener: 'none' });
            check('no vent: no SetOut.VentEdgeBars, no moved or added bar', !('VentEdgeBars' in n.barSet.SetOut) && !n.barSet.Bars.some(b => b.MovedByVentId || b.AddedByVentId));
        }
        {
            const codeOf = f => fs.readFileSync(path.join(MOD, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
            check('no typed minimum pane width in the solve', !/\b120\b/.test(codeOf('04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js')));
        }
    }

    // -- THE BUILDER KEYS (DETAIL LIBRARY 0.7.17, AGREED 09-DEC-2026) ---------------------------
    // DetailParams.StationWidthMm (with BayWidthsMm, the stop on), DetailParams.HostGlassTopMm
    // (the Lantern's glass top over the bar datum, D30) and each vent's Hinges from the record's
    // SetOut__Hinges (for the ridge lead, D29). Until 0.7.17's record carries SetOut__Hinges the
    // hinge lines use the agreed keys on an in-memory copy of the record (FIXTURE).
    console.log('\nTHE BUILDER KEYS (StationWidthMm, HostGlassTopMm, the hinge stations)');
    {
        const RVL       = withVents.VghLantern__AppData__RoofVentRulesLoader;
        const near      = (a, b, t) => Math.abs(a - b) <= (t === undefined ? 1e-6 : t);
        const same      = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => near(x, b[i]));
        const cfgRoot   = 'VghLantern__RoofVentRules__Config';
        const cfgOff    = JSON.parse(JSON.stringify(ventConfig));
        cfgOff[cfgRoot][cfgRoot + '__Placement'].Placement__RidgeEndStopsAtRidgeBlock = false;
        const gi        = withVents.VghLantern__AppData__GlazeBarSystemLoader.VghLantern__GlazeBarSystemLoader__GlazingInterface();
        const glassTop  = gi.BeddingOffsetMm + gi.UnitThicknessMm;
        const AGREED    = { KerbLeafValeId: '30_2071', CornerInsetMm: 140, CornerEndClearMm: 65, MiddleHingeBays: [3], LeafLengthMm: 60, BayEndClearMm: 0.2, LeafClearMm: 0.5 };   // <-- FIXTURE: the agreed keys (builder, 09-Dec-2026)
        const recHinges = setOut.SetOut__Hinges || null;
        const withHinges = h => { const c = JSON.parse(JSON.stringify(record)); const so = c.DetailAssembly__Record__Configurator.Configurator__SetOutRules; if (h === undefined) delete so.SetOut__Hinges; else so.SetOut__Hinges = h; return c; };
        const H         = recHinges || AGREED;                                // <-- The record's own once 0.7.17 is in
        const halfBay   = H.LeafLengthMm / 2 + H.BayEndClearMm;
        let cur         = rules;                                              // <-- The rules each solve below is given (the loader's, as last set)
        const S         = o => { const lantern = lanternOf(o); const skeleton = Solver.VghLantern__SkeletonSolver__Solve(lantern);
                                 return { result: Vents.VghLantern__RoofVentPlacement__Solve(lantern, skeleton, Bars.VghLantern__GlazeBarLayout__Layout(skeleton, lantern), cur) }; };
        const hx        = v => v.Hinges ? v.Hinges.Stations.map(s => r3(s.DetailXMm)) : null;
        const ha        = v => v.Hinges ? v.Hinges.Stations.map(s => r3(s.LongAxisMm)) : null;

        // 1. The record as it stands
        {
            const s = S({ w: 2900, d: 2000 });
            const stationKeys = o => JSON.stringify(Object.keys(AGREED).reduce((c, k) => (c[k] = o[k], c), {}));   // <-- The seven station keys; the leaf (D29 v1.47 and v1.49) and its Notes have their own section
            if (recHinges) check('the record carries SetOut__Hinges: the rules read its station keys whole', !!rules.Hinges && stationKeys(rules.Hinges) === stationKeys(recHinges), JSON.stringify(rules.Hinges));
            else check('the record has no SetOut__Hinges yet (before 0.7.17): the rules still load, Hinges null and named in MissingOptional, no vent carries hinge stations',
                       rules.Hinges === null && rules.MissingOptional.indexOf('SetOut__Hinges') >= 0 && s.result.Enabled && s.result.Vents.every(v => v.Hinges === null),
                       `${rules.MissingOptional.join(', ')}`);
            check(`every vent sends HostGlassTopMm ${glassTop} (bedding ${gi.BeddingOffsetMm} + unit ${gi.UnitThicknessMm}, the glaze bar index), and with the stop on StationWidthMm beside BayWidthsMm`,
                  glassTop === 36 && s.result.Vents.every(v => v.DetailParams.HostGlassTopMm === glassTop && v.DetailParams.StationWidthMm === v.StationWidthMm && near(v.DetailParams.StationWidthMm, 900)
                                                         && same(v.DetailParams.BayWidthsMm, v.BayWidthsMm)),
                  s.result.Vents.map(v => `${v.Id} ${v.DetailParams.HostGlassTopMm} ${v.DetailParams.StationWidthMm}`).join(' '));
            const ie = S({ w: 2420, d: 1520 });
            check('into the eaves the vent still sends HostGlassTopMm (the builder ignores it there: no glass under the vent)',
                  ie.result.IntoEaves && ie.result.Vents.length === 2 && ie.result.Vents.every(v => v.DetailParams.HostGlassTopMm === glassTop));
        }

        // 2. The hinge stations, from the record's keys
        cur = RVL.VghLantern__RoofVentRulesLoader__UseRecord(withHinges(H), ventConfig, null);
        {
            const seed = S({ w: 3000, d: 2000, s: 390 });
            const v = seed.result.Vents, i = Math.min(H.CornerInsetMm, 870.4 / 2 - H.CornerEndClearMm);
            check(`hinges${recHinges ? '' : ' (FIXTURE)'}: the seed's 3-bay vents (870.4): Left -W/2 + ${r3(i)}, the middle bay's centre 0, Right W/2 - ${r3(i)}; Front up the long axis, Back down it`,
                  v.length === 2 && same(hx(v[0]), [-435.2 + i, 0, 435.2 - i]) && same(ha(v[0]), [-435.2 + i, 0, 435.2 - i])
                  && same(hx(v[1]), [-435.2 + i, 0, 435.2 - i]) && same(ha(v[1]), [435.2 - i, 0, -435.2 + i]),
                  v.map(x => `${x.Id} x [${hx(x)}] along [${ha(x)}]`).join(' | '));
            check(`hinges: each lead bay is the station +/- ${r3(halfBay)} (LeafLengthMm / 2 + BayEndClearMm), with the leaf, its clearance and the kerb leaf code`,
                  v.every(x => x.Hinges.KerbLeafValeId === H.KerbLeafValeId && x.Hinges.LeafClearMm === H.LeafClearMm && x.Hinges.LeafLengthMm === H.LeafLengthMm
                               && x.Hinges.Stations.every(st => near(st.LongAxisBayMm[0], st.LongAxisMm - halfBay) && near(st.LongAxisBayMm[1], st.LongAxisMm + halfBay))));
            const bp = S({ w: 2900, d: 2000 });
            check('hinges: the 2-bay blueprint (770.4): two hinges, none in the middle', bp.result.Vents.every(x => same(hx(x), [-385.2 + Math.min(H.CornerInsetMm, 385.2 - H.CornerEndClearMm), 385.2 - Math.min(H.CornerInsetMm, 385.2 - H.CornerEndClearMm)])),
                  bp.result.Vents.map(x => `[${hx(x)}]`).join(' '));
            const two = S({ w: 5200, d: 2000, s: 390, perSide: 2, bays: 3 });
            const mids = two.result.Vents.map(x => { const m = x.BarCentresXmm; return [r3(x.Hinges.Stations[1].LongAxisMm), r3((m[1] + m[2]) / 2)]; });
            check('hinges: 5200 x 2000 at 390, two per side, 3 bays, the outer bay stopped: the middle hinge is on its middle bay\'s centre (F1 -1000 in the model, not the vent centre -967.6), from each vent\'s own Left',
                  two.result.Vents.length === 4 && two.result.EffectiveBays === 3 && mids.every(([a, b]) => a === b) && same(ha(two.result.Vents[0]), [-1395.2, -1000, -540]) && same(hx(two.result.Vents[0]), [-427.6, -32.4, 427.6])
                  && same(hx(two.result.Vents.find(x => x.Id === 'VNT-B1')), [-427.6, 32.4, 427.6]) && same(ha(two.result.Vents.find(x => x.Id === 'VNT-B1')), [-540, -1000, -1395.2]),
                  two.result.Vents.map(x => `${x.Id} x [${hx(x)}] along [${ha(x)}]`).join(' | '));
            const deep = S({ w: 2000, d: 3000 });
            check('hinges: deep 2000 x 3000 (Left and Right): Left runs down the long axis, Right up it',
                  same(ha(deep.result.Vents.find(x => x.Id === 'VNT-R1')), hx(deep.result.Vents[0]).map(Number))
                  && same(ha(deep.result.Vents.find(x => x.Id === 'VNT-L1')), hx(deep.result.Vents[0]).map(x => -x)),
                  deep.result.Vents.map(x => `${x.Id} along [${ha(x)}]`).join(' | '));
        }
        cur = RVL.VghLantern__RoofVentRulesLoader__UseRecord(withHinges(Object.assign({}, H, { CornerInsetMm: 400 })), ventConfig, null);
        {
            const seed = S({ w: 3000, d: 2000, s: 390 });
            check('hinges (FIXTURE CornerInsetMm 400): clamped to W/2 - CornerEndClearMm, so the corner hinges sit 65 from the middle on the seed', seed.result.Vents.every(x => same(hx(x), [-(435.2 - (435.2 - H.CornerEndClearMm)), 0, 435.2 - (435.2 - H.CornerEndClearMm)])),
                  seed.result.Vents.map(x => `[${hx(x)}]`).join(' '));
        }
        cur = RVL.VghLantern__RoofVentRulesLoader__UseRecord(withHinges(Object.assign({}, H, { LeafClearMm: undefined })), ventConfig, null);
        {
            const s = S({ w: 2900, d: 2000 });
            const rr = cur;
            check('hinges (FIXTURE with no LeafClearMm): all or nothing: Hinges null, the part named, the vents still placed with no hinge stations',
                  rr.Hinges === null && rr.MissingOptional.indexOf('SetOut__Hinges.LeafClearMm') >= 0 && s.result.Enabled && s.result.Vents.every(v => v.Hinges === null), rr.MissingOptional.join(', '));
        }
        cur = RVL.VghLantern__RoofVentRulesLoader__UseRecord(withHinges(H), cfgOff, null);
        {
            const s = S({ w: 2900, d: 2000 });
            const i = Math.min(H.CornerInsetMm, 450 - H.CornerEndClearMm);
            check('off (the stop off): no StationWidthMm or BayWidthsMm sent, HostGlassTopMm still sent, the hinges on the 900 equal bays',
                  s.result.Vents.every(v => !('StationWidthMm' in v.DetailParams) && !('BayWidthsMm' in v.DetailParams) && v.DetailParams.HostGlassTopMm === glassTop && same(hx(v), [-450 + i, 450 - i])),
                  s.result.Vents.map(v => `[${hx(v)}]`).join(' '));
        }
        cur = RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
        {
            // Without the glazing panel layout (a partial Node runner): the key is left off, never typed
            const box = sandboxWith(GEOMETRY.filter(f => !/GlazingPanelLayout/.test(f)).concat(LOADERS));
            await box.VghLantern__AppData__GlazeBarSystemLoader.VghLantern__GlazeBarSystemLoader__LoadIndex();
            await box.VghLantern__AppData__RidgeSystemLoader.VghLantern__RidgeSystemLoader__LoadIndex();
            const br = box.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
            const lantern = lanternOf({ w: 2900, d: 2000 });
            const sk = box.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
            const nb = box.VghLantern__Geometry__RoofVentPlacement.VghLantern__RoofVentPlacement__Solve(lantern, sk, box.VghLantern__Geometry__GlazeBarLayout.VghLantern__GlazeBarLayout__Layout(sk, lantern), br);
            check('a runner without the glazing panel layout sends no HostGlassTopMm (the builder then uses the record\'s own glass), never a typed one',
                  nb.Enabled && nb.Vents.every(v => !('HostGlassTopMm' in v.DetailParams)));
        }
        {
            const code = fs.readFileSync(path.join(MOD, '04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
            check('no typed hinge or glass number in the solve (140, 65, 60, 30.2, 0.5, 30_2071, 35.5, 36)', !/\b140\b|\b30\.2\b|\b35\.5\b|\b36(\.0)?\b|30_2071|\b60\b|CornerInsetMm\s*[:=]\s*[\d.]/.test(code));
        }
    }

    // -- THE OPENER'S OWN REFUSAL (D41, DATUM v1.35) ----------------------------------------------
    // A stored opener the record does not offer, or one it offers with no minimum width, is refused
    // as VentOpenerNotOffered (Detail OpenerType), worded without the stored id, exactly as the
    // Editor's RefusalWords. VentBaysExceedRidgePanes keeps only its own meaning (no allowed count
    // centres on the ridge, or a count with no row in the record); no grid case reaches it with the
    // record as it is, so a fixture record proves it here.
    console.log('\nTHE OPENER\'S OWN REFUSAL (D41)');
    {
        const RVL = withVents.VghLantern__AppData__RoofVentRulesLoader;
        const VP  = withVents.VghLantern__Geometry__RoofVentPlacement;
        const GBL = withVents.VghLantern__Geometry__GlazeBarLayout;
        const editorWords = readJson(path.join(MOD, '20__System__LanternAssembly__EditorMode/Na__LanternEditor__Config.json'))
            .VghLantern__LanternEditor__Config.VghLantern__LanternEditor__Config__Ventilation.RefusalWords.VentOpenerNotOffered;
        RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
        const n = build(withVents, { w: 3000, d: 2000, s: 390, opener: 'none' });
        const barsOf = a => JSON.stringify(a.barSet.Bars);
        const refusedAsOpener = (label, a, opener) => {
            const r = a.barSet.VentPlacement, err = r.Errors[0] || {};
            check(`${label}: VentOpenerNotOffered, Detail OpenerType "${opener}", the Editor's own words (no stored id), no vents, no bar changes, the bars as with no vent`,
                  !r.Enabled && r.Vents.length === 0 && r.BarChanges.length === 0 && r.Errors.length === 1 && err.Code === 'VentOpenerNotOffered'
                  && !!err.Detail && err.Detail.OpenerType === opener && typeof editorWords === 'string' && err.Message === editorWords
                  && err.Message.indexOf(opener) < 0 && barsOf(a) === barsOf(n),
                  `${err.Code}: ${err.Message}`);
        };
        check('the solve publishes VentOpenerNotOffered and keeps VentBaysExceedRidgePanes',
              VP.VGHLANTERN__ROOFVENT__ERR_OPENER_NOT_OFFERED === 'VentOpenerNotOffered' && VP.VGHLANTERN__ROOFVENT__ERR_BAYS_EXCEED === 'VentBaysExceedRidgePanes');
        refusedAsOpener('a stored opener the record does not offer (3000 x 2000 at 390)', build(withVents, { w: 3000, d: 2000, s: 390, opener: 'notoffered' }), 'notoffered');

        // An opener the record offers but gives no minimum width for (fixture record)
        {
            const fixture = JSON.parse(JSON.stringify(record));
            const param = fixture.DetailAssembly__Record__Configurator.Configurator__Parameters.find(q => q.Param__Key === 'OpenerType');
            param.Param__Options.push({ Value: 'remote', Label: 'Remote' });
            const rules = RVL.VghLantern__RoofVentRulesLoader__UseRecord(fixture, ventConfig, null);
            check('fixture: the record offers "remote", with no minimum width for it', !!rules && rules.OpenerTypes.indexOf('remote') >= 0);
            refusedAsOpener('an offered opener with no minimum width (fixture)', build(withVents, { w: 3000, d: 2000, s: 390, bays: 3, opener: 'remote' }), 'remote');
            // A minimum for 1 bay only (rules given straight to the solve, so the request passes): the 3-bay window the
            // request asks for fails on the opener, and its refusal is the opener's, not VentBaysExceedRidgePanes
            const partial = JSON.parse(JSON.stringify(rules));
            partial.MinOverallWidthMmByBays['1'].remote = 5000;
            const lantern = lanternOf({ w: 3000, d: 2000, s: 390, bays: 3, opener: 'remote' });
            const sk = withVents.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
            const g = VP.VghLantern__RoofVentPlacement__Solve(lantern, sk, GBL.VghLantern__GlazeBarLayout__LayoutBase(sk, lantern), partial);
            const ge = g.Errors[0] || {};
            check('a window whose bay count has no minimum for the opener (rules given to the solve, 3 bays asked): VentOpenerNotOffered, Detail OpenerType "remote"',
                  !g.Enabled && g.Errors.length === 1 && ge.Code === 'VentOpenerNotOffered' && !!ge.Detail && ge.Detail.OpenerType === 'remote' && ge.Message === editorWords,
                  `${ge.Code}: ${ge.Message}`);
            RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
        }

        // VentBaysExceedRidgePanes, its own meaning (fixture record): only 2 or 4 bays allowed; 3000 x 2000 at 390 has
        // 3 ridge panes, so 2 bays cannot centre and 4 are more than the ridge has
        {
            const fixture = JSON.parse(JSON.stringify(record));
            fixture.DetailAssembly__Record__Configurator.Configurator__SetOutRules.SetOut__BaysAllowed = [2, 4];
            const rules = RVL.VghLantern__RoofVentRulesLoader__UseRecord(fixture, ventConfig, null);
            const a = build(withVents, { w: 3000, d: 2000, s: 390, bays: 2 });
            const r = a.barSet.VentPlacement, err = r.Errors[0] || {};
            check('VentBaysExceedRidgePanes keeps its own meaning (fixture: 2 or 4 bays only, 3 ridge panes): no vents, no bar changes, the bars as with no vent',
                  !!rules && JSON.stringify(rules.BaysAllowed) === '[2,4]' && !r.Enabled && r.Vents.length === 0 && r.BarChanges.length === 0
                  && r.Errors.length === 1 && err.Code === 'VentBaysExceedRidgePanes' && /centred on this ridge/.test(err.Message) && barsOf(a) === barsOf(n),
                  `${err.Code}: ${err.Message}`);
            RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
        }
    }

    // -- THE KERB LEAF (D29, DATUM v1.47 and v1.49) ------------------------------------------------
    // Each hinge station carries its kerb leaf posed at the pitch (LeafEnvelopeModelMm): from
    // SetOut__Hinges.Leaf* (written by the builder from 30_2071, the canonical vent frame) the tip and
    // the top and bottom of the flat leg, the section as an ordered outline of [down-slope, over-datum]
    // pairs and its extent along the ridge from the station; every point slid ds = s0(theta) -
    // s0(canonical) down the slope, its height unchanged, and taken to the model by the vent's matrix.
    // The fixture is the leaf the Detail Library itself builds at 22.5 (Run07 leaf_section.cjs,
    // 09-Dec-2026; its 27 section points in a fixture order); the posed tips at 10 and 45 are the built
    // leaf's own (within 0.0001 there).
    console.log('\nTHE KERB LEAF (D29 v1.47 and v1.49)');
    {
        const RVL   = withVents.VghLantern__AppData__RoofVentRulesLoader;
        const VP    = withVents.VghLantern__Geometry__RoofVentPlacement;
        const so    = record.DetailAssembly__Record__Configurator.Configurator__SetOutRules;
        const KEYS  = ['LeafTipDownSlopeMm', 'LeafTopOverDatumMm', 'LeafBottomOverDatumMm', 'LeafSectionMm', 'LeafAlongRidgeFromStationMm'];
        const BUILT = {                                                         // <-- FIXTURE: the built leaf at 22.5
            LeafTipDownSlopeMm: 45.9471, LeafTopOverDatumMm: 39.8999, LeafBottomOverDatumMm: 36.3999,
            LeafSectionMm: [[45.9471, 36.3999], [65.4471, 36.3999], [65.4471, 82.4999], [70.2671, 85.9129], [70.5991, 85.6369], [70.9511, 85.3869],
                            [71.3231, 85.1669], [71.7101, 84.9749], [73.3971, 87.4999], [73.3971, 90.5999], [71.7471, 93.5999], [71.4471, 89.9999],
                            [71.3651, 94.8559], [70.8191, 94.5239], [70.3151, 94.1299], [69.8601, 93.6799], [69.4601, 93.1809], [69.1211, 92.6379],
                            [68.8471, 92.0599], [68.1931, 91.8699], [67.9011, 90.2109], [68.0771, 88.5359], [68.7081, 86.9749], [69.7441, 85.6479],
                            [61.9471, 83.9999], [61.9471, 39.8999], [45.9471, 39.8999]],
            LeafAlongRidgeFromStationMm: [-30, 30]
        };
        const onDisk = !!so.SetOut__Hinges && KEYS.every(k => so.SetOut__Hinges[k] !== undefined);
        const near  = (a, b, t) => Math.abs(a - b) <= (t === undefined ? 1e-6 : t);
        const dot   = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        const sub   = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
        const withLeaf = (vals, drop) => { const c = JSON.parse(JSON.stringify(record)); const h = c.DetailAssembly__Record__Configurator.Configurator__SetOutRules.SetOut__Hinges;
                                           Object.assign(h, JSON.parse(JSON.stringify(vals || {}))); (drop || []).forEach(k => delete h[k]); return c; };
        const stationsOf = a => a.barSet.VentPlacement.Vents.reduce((acc, v) => acc.concat(v.Hinges ? v.Hinges.Stations.map(st => ({ v, st })) : []), []);

        // 1. The record as it stands
        {
            const rules = RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
            const all = stationsOf(build(withVents, { w: 3000, d: 2000, s: 390 }));
            const missing = KEYS.filter(k => !so.SetOut__Hinges || so.SetOut__Hinges[k] === undefined);
            if (onDisk) check('the record carries the whole leaf: the rules read it as it is, and every station is posed',
                              !!rules.Hinges && !!rules.Hinges.LeafEnvelope && near(rules.Hinges.LeafEnvelope.TipDownSlopeMm, so.SetOut__Hinges.LeafTipDownSlopeMm)
                              && rules.Hinges.LeafEnvelope.SectionMm.length === so.SetOut__Hinges.LeafSectionMm.length
                              && all.length === 6 && all.every(x => !!x.st.LeafEnvelopeModelMm),
                              JSON.stringify(rules.Hinges && rules.Hinges.LeafEnvelope && { n: rules.Hinges.LeafEnvelope.SectionMm.length, e: rules.Hinges.LeafEnvelope.AlongRidgeFromStationMm }));
            else check(`the record lacks part of the leaf (${missing.join(', ')}): the hinge stations stand, LeafEnvelope null, exactly the missing keys named, every station's LeafEnvelopeModelMm null`,
                       !!rules.Hinges && rules.Hinges.LeafEnvelope === null && missing.every(k => rules.MissingOptional.indexOf('SetOut__Hinges.' + k) >= 0)
                       && KEYS.filter(k => missing.indexOf(k) < 0).every(k => rules.MissingOptional.indexOf('SetOut__Hinges.' + k) < 0)
                       && all.length === 6 && all.every(x => x.st.LeafEnvelopeModelMm === null),
                       rules.MissingOptional.join(', '));
        }

        // 2. The pose, at 10, 22.5 and 45, both slopes, on the seed and on a deep lantern (Left and Right)
        const env   = onDisk ? KEYS.reduce((o, k) => (o[k] = so.SetOut__Hinges[k], o), {}) : BUILT;
        const rules = RVL.VghLantern__RoofVentRulesLoader__UseRecord(withLeaf(env), ventConfig, null);
        const tag   = onDisk ? '' : ' (FIXTURE: the built leaf)';
        const L     = rules.Hinges.LeafEnvelope;
        check(`the rules read the five keys${tag}`, !!L && near(L.TipDownSlopeMm, env.LeafTipDownSlopeMm) && near(L.TopOverDatumMm, env.LeafTopOverDatumMm)
              && near(L.BottomOverDatumMm, env.LeafBottomOverDatumMm) && JSON.stringify(L.SectionMm) === JSON.stringify(env.LeafSectionMm)
              && JSON.stringify(L.AlongRidgeFromStationMm) === JSON.stringify(env.LeafAlongRidgeFromStationMm),
              JSON.stringify(L && { tip: L.TipDownSlopeMm, n: L.SectionMm.length, e: L.AlongRidgeFromStationMm }));
        const canon  = rules.CanonicalPitchDeg * DEG;
        const PINNED = { 10: 33.3672, 22.5: 45.9471, 45: 81.5985 };            // <-- The built leaf's own tip at each pitch (Run07)
        const [x0, x1] = env.LeafAlongRidgeFromStationMm;
        for (const o of [{ w: 3000, d: 2000, s: 390 }, { w: 2000, d: 3000 }]) for (const p of [10, 22.5, 45]) {
            const a = build(withVents, Object.assign({ p }, o));
            const all = stationsOf(a);
            const ds = VP.VghLantern__RoofVentPlacement__S0(rules, p * DEG) - VP.VghLantern__RoofVentPlacement__S0(rules, canon);
            const bad = [];
            all.forEach(({ v, st }) => {
                const e = st.LeafEnvelopeModelMm, Q = v.RidgePointModelMm;
                if (!e) { bad.push(`${v.Id} ${st.DetailXMm}: none`); return; }
                const D = e.DownSlopeModel, N = e.OverDatumModel, X = e.AlongRidgeModel;
                const axis = Math.abs(v.MatrixDetailToModel[0]) > 0.5 ? 0 : 1;   // <-- The model axis the ridge runs along (detail +X's image)
                const sign = X[axis] > 0 ? 1 : -1;
                const onPoint = (pt, aa, hh, along) => near(dot(sub(pt, Q), D), aa) && near(dot(sub(pt, Q), N), hh) && near(pt[axis], along);
                const sectionOk = e.SectionMm.length === env.LeafSectionMm.length
                    && e.SectionMm.every((q, k) => near(q[0], env.LeafSectionMm[k][0] + ds) && near(q[1], env.LeafSectionMm[k][1]))
                    && [0, 1].every(j => e.SectionAtEndsModelMm[j].length === env.LeafSectionMm.length
                        && e.SectionAtEndsModelMm[j].every((pt, k) => onPoint(pt, e.SectionMm[k][0], e.SectionMm[k][1], st.LongAxisMm + sign * (j === 0 ? x0 : x1))));
                const ok = near(e.TipDownSlopeMm, env.LeafTipDownSlopeMm + ds) && near(e.TopOverDatumMm, env.LeafTopOverDatumMm) && near(e.BottomOverDatumMm, env.LeafBottomOverDatumMm)
                    && onPoint(e.TipTopModelMm, e.TipDownSlopeMm, e.TopOverDatumMm, st.LongAxisMm) && onPoint(e.TipBottomModelMm, e.TipDownSlopeMm, e.BottomOverDatumMm, st.LongAxisMm)
                    && sectionOk
                    && near(e.LongAxisExtentMm[0], st.LongAxisMm + Math.min(sign * x0, sign * x1)) && near(e.LongAxisExtentMm[1], st.LongAxisMm + Math.max(sign * x0, sign * x1))
                    && near(dot(D, D), 1, 1e-12) && near(dot(N, N), 1, 1e-12) && near(dot(X, X), 1, 1e-12)
                    && near(dot(D, N), 0, 1e-12) && near(dot(D, X), 0, 1e-12) && near(dot(N, X), 0, 1e-12)
                    && near(-D[2], Math.sin(p * DEG), 1e-12) && N[2] > 0 && (D[0] * N[0] + D[1] * N[1]) > 0
                    && (o.w !== 3000 || onDisk || near(e.TipDownSlopeMm, PINNED[p], 0.001));
                if (!ok) bad.push(`${v.Id} x ${st.DetailXMm}: a ${e.TipDownSlopeMm} section ${sectionOk} extent ${JSON.stringify(e.LongAxisExtentMm)}`);
            });
            check(`${o.w} x ${o.d} at ${p}${tag}: every station posed, tip ${r3(env.LeafTipDownSlopeMm + ds)} down the slope (ds ${r3(ds)}), heights unchanged, the section in the record's order at both ends of ${x0} to ${x1} from the station, the extent along the long axis, off the slope outward${o.w === 3000 && !onDisk ? ', the built leaf\'s tip' : ''}`,
                  all.length === (o.w === 3000 ? 6 : 4) && bad.length === 0, bad.join(' | ') || `${all.length} stations`);   // <-- The seed's two 3-bay vents, the deep lantern's two 2-bay vents
        }

        // 3. A missing or malformed part: the leaf is all or nothing, the stations stand
        const broken = [
            ['no LeafSectionMm',                        withLeaf(env, ['LeafSectionMm']),                                                  'LeafSectionMm'],
            ['a section pair of three numbers',         withLeaf(Object.assign({}, env, { LeafSectionMm: env.LeafSectionMm.slice(0, 26).concat([[1, 2, 3]]) })), 'LeafSectionMm'],
            ['a section of two pairs',                  withLeaf(Object.assign({}, env, { LeafSectionMm: env.LeafSectionMm.slice(0, 2) })),           'LeafSectionMm'],
            ['an extent the wrong way round (30, -30)', withLeaf(Object.assign({}, env, { LeafAlongRidgeFromStationMm: [30, -30] })),                  'LeafAlongRidgeFromStationMm'],
            ['no LeafBottomOverDatumMm',                withLeaf(env, ['LeafBottomOverDatumMm']),                                          'LeafBottomOverDatumMm']
        ];
        broken.forEach(([label, rec, key]) => {
            const r = RVL.VghLantern__RoofVentRulesLoader__UseRecord(rec, ventConfig, null);
            const all = stationsOf(build(withVents, { w: 3000, d: 2000, s: 390 }));
            check(`the leaf with ${label} (FIXTURE): LeafEnvelope null, ${key} named, the hinge stations still set out, every LeafEnvelopeModelMm null`,
                  !!r.Hinges && r.Hinges.LeafEnvelope === null && r.MissingOptional.indexOf('SetOut__Hinges.' + key) >= 0
                  && all.length === 6 && all.every(x => x.st.LeafEnvelopeModelMm === null && typeof x.st.LongAxisMm === 'number'),
                  r.MissingOptional.join(', '));
        });
        check('the pose helper is published and gives null without the leaf or the pose',
              typeof VP.VghLantern__RoofVentPlacement__LeafEnvelope === 'function' && VP.VghLantern__RoofVentPlacement__LeafEnvelope(null, {}, 0) === null
              && VP.VghLantern__RoofVentPlacement__LeafEnvelope(L, null, 0) === null);
        RVL.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);
    }

    // -- ARRANGEMENT PLANNER AND EDITOR BAY CYCLING (11-Dec-2026) ------------------------------
    // Proves ChooseArrangement across Mode01 and Mode02: auto-add prefers even-spaced 2 Bays
    // over awkward dis-spaced triples (Hawkins 4210x3070 @ 380, 4300x3070 @ 410, seed 3000x2000),
    // cycling 1/2/3 Bays switches SetOutMode cleanly, explicit 3-bay override works with a hint,
    // and ControlDescriptors + Section__Ventilation wire it end to end.
    console.log('\nARRANGEMENT PLANNER AND EDITOR BAY CYCLING');
    {
        const editorCfg = readJson(path.join(MOD, '20__System__LanternAssembly__EditorMode/Na__LanternEditor__Config.json'));
        const edBox = sandboxWith(existing(VENT_FILES.concat(FULL, FULL_LOADERS, [
            '02__AppData/VghLantern__AppData__GlazeBarSetOutModes__.js',
            '20__System__LanternAssembly__EditorMode/VghLantern__LanternEditor__Section__Ventilation__.js',
            '20__System__LanternAssembly__EditorMode/VghLantern__LanternEditor__Section__GlazeBars__.js',
            '20__System__LanternAssembly__EditorMode/VghLantern__LanternEditor__Section__FormAndSize__.js',
            '20__System__LanternAssembly__EditorMode/VghLantern__LanternEditor__ControlDescriptors__.js'
        ])));
        edBox.VghLantern__AppCore__ConfigLoader = {
            VghLantern__ConfigLoader__GetSection: (name) => name === 'LanternEditor' ? editorCfg.VghLantern__LanternEditor__Config : {},
            VghLantern__ConfigLoader__RequireNumber: (s, k) => (s && typeof s[k] === 'number') ? s[k] : 0,
            VghLantern__ConfigLoader__RequireString: (s, k) => (s && typeof s[k] === 'string') ? s[k] : '',
            VghLantern__ConfigLoader__RequireBoolean: (s, k) => !!(s && s[k] === true),
            VghLantern__ConfigLoader__RequireArray: (s, k) => (s && Array.isArray(s[k])) ? s[k] : []
        };
        await Promise.all(['GlazeBarSystemLoader', 'BaseFrameSystemLoader', 'RidgeSystemLoader', 'HipSystemLoader'].map(n =>
            edBox['VghLantern__AppData__' + n]['VghLantern__' + n + '__LoadIndex']()));
        edBox.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, null);

        const VP   = edBox.VghLantern__Geometry__RoofVentPlacement;
        const VS   = edBox.VghLantern__LanternEditor__Section__Ventilation;
        const CD   = edBox.VghLantern__LanternEditor__ControlDescriptors;
        const descOf = (lantern, key) => {
            const all = VS.VghLantern__Section__Ventilation__Build(lantern)
                .concat(edBox.VghLantern__LanternEditor__Section__GlazeBars.VghLantern__Section__GlazeBars__Build(lantern))
                .concat(edBox.VghLantern__LanternEditor__Section__FormAndSize.VghLantern__Section__FormAndSize__Build(lantern));
            const raw = all.find(d => d.Key === key);
            return raw ? CD.VghLantern__ControlDescriptors__Normalise(raw) : null;
        };

        // 1. Hawkins 4300 x 3070 @ 410 (Mode01 default): adding Manual Winder auto-picks Mode02 + 2 Bays (clean!)
        const hawkins = lanternOf({ w: 4300, d: 3070, s: 410, mode: 'Mode01', opener: 'none' });
        const addRes  = CD.VghLantern__ControlDescriptors__WriteValue(hawkins, descOf(hawkins, 'ventOpener'), 'manual');
        const addSolv = VS.VghLantern__Section__Ventilation__SolvePlacement(hawkins);
        check('4300 x 3070 @ 410: adding Manual Winder auto-picks Mode02 + 2 Bays with zero dis-spaced bars',
              addRes.DidChange && hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode === 'Mode02'
              && hawkins.Lantern__Ventilation__Config.Lantern__Ventilation__Config__VentBays === 2
              && addSolv.Enabled && addSolv.EffectiveBays === 2 && addSolv.DisSpacedBars === false && addSolv.EdgeBarShiftCount === 0,
              `mode=${hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode} bays=${addSolv.EffectiveBays} disSpaced=${addSolv.DisSpacedBars}`);

        // 2. Clicking 3 Bays overrides cleanly to Mode01 + 3 Bays and shows the even-spacing hint
        const ovRes   = CD.VghLantern__ControlDescriptors__WriteValue(hawkins, descOf(hawkins, 'ventBays'), 3);
        const ovSolv  = VS.VghLantern__Section__Ventilation__SolvePlacement(hawkins);
        const ovHint  = CD.VghLantern__ControlDescriptors__StatusText(descOf(hawkins, 'ventBays'), hawkins);
        check('4300 x 3070 @ 410: clicking 3 Bays toggles Mode01 + 3 Bays on and shows the 2 Bays even-spacing note',
              ovRes.DidChange && hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode === 'Mode01'
              && ovSolv.Enabled && ovSolv.EffectiveBays === 3 && ovSolv.DisSpacedBars === true
              && ovHint.indexOf('Choose 2 Bays for even glaze bar spacing') >= 0,
              `mode=${hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode} bays=${ovSolv.EffectiveBays} hint="${ovHint}"`);

        // 3. Clicking 2 Bays cycles right back to Mode02 + 2 Bays and clears the note
        const backRes  = CD.VghLantern__ControlDescriptors__WriteValue(hawkins, descOf(hawkins, 'ventBays'), 2);
        const backSolv = VS.VghLantern__Section__Ventilation__SolvePlacement(hawkins);
        const backHint = CD.VghLantern__ControlDescriptors__StatusText(descOf(hawkins, 'ventBays'), hawkins);
        check('4300 x 3070 @ 410: clicking 2 Bays cycles back to Mode02 + 2 Bays and clears the status note',
              backRes.DidChange && hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode === 'Mode02'
              && backSolv.EffectiveBays === 2 && backSolv.DisSpacedBars === false && backHint === '',
              `mode=${hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode} hint="${backHint}"`);

        // 4. Clicking 1 Bay on Manual cycles to Mode01 + 1 Bay (410 mm, clean!); switching to ETR promotes to Mode02 + 2 Bays and disables 1 Bay
        const oneRes  = CD.VghLantern__ControlDescriptors__WriteValue(hawkins, descOf(hawkins, 'ventBays'), 1);
        const oneSolv = VS.VghLantern__Section__Ventilation__SolvePlacement(hawkins);
        check('4300 x 3070 @ 410 Manual: clicking 1 Bay cycles cleanly to Mode01 + 1 Bay (410 mm, zero bar moves)',
              oneRes.DidChange && hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode === 'Mode01'
              && oneSolv.Enabled && oneSolv.EffectiveBays === 1 && oneSolv.DisSpacedBars === false,
              `mode=${hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode} bays=${oneSolv.EffectiveBays}`);
        const etrRes  = CD.VghLantern__ControlDescriptors__WriteValue(hawkins, descOf(hawkins, 'ventOpener'), 'etr');
        const etrDis  = CD.VghLantern__ControlDescriptors__DisabledValues(descOf(hawkins, 'ventBays'), hawkins);
        check('4300 x 3070 @ 410: switching Manual 1 Bay to ETR promotes to clean Mode02 + 2 Bays and disables 1 Bay',
              etrRes.DidChange && hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode === 'Mode02'
              && hawkins.Lantern__Ventilation__Config.Lantern__Ventilation__Config__VentBays === 2
              && JSON.stringify(etrDis) === JSON.stringify(['1']),
              `mode=${hawkins.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode} bays=${hawkins.Lantern__Ventilation__Config.Lantern__Ventilation__Config__VentBays} disabled=${JSON.stringify(etrDis)}`);

        // 5. Saved legacy Mode01 + VentBays: 2 (forced to 3 on ETR): DisplayValue shows 3, clicking 2 Bays (same stored value!) aligns to Mode02
        const legacy     = lanternOf({ w: 4300, d: 3070, s: 410, mode: 'Mode01', opener: 'etr', bays: 2 });
        const bayDesc    = descOf(legacy, 'ventBays');
        const shownBefore = bayDesc.DisplayValue(legacy);
        const click2     = CD.VghLantern__ControlDescriptors__WriteValue(legacy, bayDesc, 2);
        const click2Again = CD.VghLantern__ControlDescriptors__WriteValue(legacy, descOf(legacy, 'ventBays'), 2);
        check('saved Mode01 + VentBays 2 (forced 3): DisplayValue shows 3; clicking 2 Bays switches to Mode02; clicking 2 Bays again is a no-op',
              shownBefore === 3 && click2.DidChange === true
              && legacy.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode === 'Mode02'
              && click2Again.DidChange === false,
              `shown=${shownBefore} click2=${click2.DidChange} mode=${legacy.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode} again=${click2Again.DidChange}`);

        // 6. Seed lantern 3000 x 2000 @ 390 and Hawkins 4210 x 3070 @ 380 both auto-pick clean Mode02 + 2 Bays
        for (const [lbl, cfg] of [
            ['seed 3000 x 2000 @ 390', { w: 3000, d: 2000, s: 390, mode: 'Mode01', opener: 'etr' }],
            ['Hawkins 4210 x 3070 @ 380', { w: 4210, d: 3070, s: 380, mode: 'Mode01', opener: 'manual' }]
        ]) {
            const p = VP.VghLantern__RoofVentPlacement__ChooseArrangement(lanternOf(cfg), null, { Intent: 'auto' }, rules);
            check(`${lbl}: ChooseArrangement auto picks Mode02 + 2 Bays with zero dis-spaced bars`,
                  p.Matched && p.SetOutMode === 'Mode02' && p.VentBays === 2 && p.DisSpacedBars === false,
                  `mode=${p.SetOutMode} bays=${p.VentBays} disSpaced=${p.DisSpacedBars}`);
        }

        // 7. Two per side on 4400 x 2000 @ 390 (P=6) and 6000 x 2500 @ 450 3B (P=8) switch Mode01 -> Mode02 cleanly
        const pair6 = VP.VghLantern__RoofVentPlacement__ChooseArrangement(lanternOf({ w: 4400, d: 2000, s: 390, mode: 'Mode01', opener: 'etr', bays: 2, perSide: 2 }), null, { Intent: 'perSide' }, rules);
        check('4400 x 2000 @ 390 2 Per Side: aligns to Mode02 + 2 Bays with zero dis-spaced bars',
              pair6.Matched && pair6.SetOutMode === 'Mode02' && pair6.VentBays === 2 && pair6.DisSpacedBars === false,
              `mode=${pair6.SetOutMode} bays=${pair6.VentBays} disSpaced=${pair6.DisSpacedBars}`);
        const pair8 = VP.VghLantern__RoofVentPlacement__ChooseArrangement(lanternOf({ w: 6000, d: 2500, s: 450, mode: 'Mode01', opener: 'etr', bays: 3, perSide: 2 }), null, { Intent: 'bays', RequestedBays: 3 }, rules);
        check('6000 x 2500 @ 450 2 Per Side 3 Bays: aligns to Mode02 + 3 Bays with zero dis-spaced bars',
              pair8.Matched && pair8.SetOutMode === 'Mode02' && pair8.VentBays === 3 && pair8.DisSpacedBars === false,
              `mode=${pair8.SetOutMode} bays=${pair8.VentBays} disSpaced=${pair8.DisSpacedBars}`);

        // 8. Resizing from P=4 (4700 x 3070 Mode01 2B) to P=3 (4300 x 3070) auto-flips to Mode02 2B; explicit 3B override survives a small tweak; manual SetOutMode is never overridden
        const resizeL = lanternOf({ w: 4700, d: 3070, s: 410, mode: 'Mode01', opener: 'etr', bays: 2 });
        CD.VghLantern__ControlDescriptors__WriteValue(resizeL, descOf(resizeL, 'widthMm'), 4300);
        check('resizing 4700 -> 4300 with clean 2 Bays flips Mode01 -> Mode02 to stay even-spaced',
              resizeL.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode === 'Mode02'
              && resizeL.Lantern__Ventilation__Config.Lantern__Ventilation__Config__VentBays === 2
              && !VS.VghLantern__Section__Ventilation__IsCurrentlyDisSpaced(resizeL));

        const overrideL = lanternOf({ w: 4300, d: 3070, s: 410, mode: 'Mode01', opener: 'etr', bays: 3 });
        CD.VghLantern__ControlDescriptors__WriteValue(overrideL, descOf(overrideL, 'widthMm'), 4260);
        check('resizing 4300 -> 4260 with explicit 3-bay override keeps Mode01 + 3 Bays',
              overrideL.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode === 'Mode01'
              && overrideL.Lantern__Ventilation__Config.Lantern__Ventilation__Config__VentBays === 3);

        const manualModeL = lanternOf({ w: 4300, d: 3070, s: 410, mode: 'Mode02', opener: 'etr', bays: 2 });
        CD.VghLantern__ControlDescriptors__WriteValue(manualModeL, descOf(manualModeL, 'setOutMode'), 'Mode01');
        check('manually clicking Bar Central (Mode01) in Glaze Bars is respected and never overridden',
              manualModeL.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__SetOutMode === 'Mode01');
    }

    console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
    process.exitCode = failures ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
