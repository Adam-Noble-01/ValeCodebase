// Proves the roof vent takeoff and schedules (v0.10.18, placement contract v1.1 to
// v1.5) through the real modules: the skeleton solver, the glaze bar layout, the
// rules loader reading the Detail Library's own 44_3001 record from disk, the
// placement solve, the quantity takeoff and the glazing schedule.
//
// WHAT IS ASSERTED
//
//   VENT ROWS        one component row per vent the solve returns, named for the side
//                    the solve used, carrying the Detail Library code and version
//   SENSORS          one rain sensor and thermostat entry per lantern, ETR only (D10)
//   NOT LISTED       a requested vent that cannot be placed leaves a takeoff warning
//                    (pyramid, blocked size, rules unavailable), never a silent gap
//   VERSION          the stamp stored on the lantern wins over the rules' stamp (R16)
//   PROJECT          the works-order roll-up sums like vents across lanterns
//   CUTTING LIST     stopped bars cut shorter and vent trims on rows of their own,
//                    once GlazeBarLayout applies the solve's BarChanges (PENDING
//                    until then, never a FAIL)
//   SCHEDULE CACHE   a vent change rebuilds the glazing schedule
//
// Run: node 60__Dev__WebBuildUtils/VghLantern__DevCheck__VentTakeoff__.cjs
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const APP = path.join(__dirname, '..');
const MOD = path.join(APP, '02__Src__AppModules');
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));

const mainConfig = readJson(path.join(MOD, '02__AppData/VghLantern__AppConfig__Main__.json'));
const specConfig = readJson(path.join(MOD, '35__System__SpecificationMode/Na__Specification__Config.json')).VghLantern__Specification__Config;
const docConfig  = readJson(path.join(MOD, '40__System__DocumentPreviewMode/Na__DocPreview__Config.json')).VghLantern__DocPreview__Config;
const appConfig  = Object.assign({}, mainConfig,
    readJson(path.join(MOD, '02__AppData/Na__PbrMaterials__Config.json')),
    readJson(path.join(MOD, '06__Env3d__ThreeRenderPipeline/Na__Env3d__Config.json')));

const ventConfig = readJson(path.join(MOD, '02__AppData/VghLantern__AppData__RoofVentRules__Config__.json'));
const recordPath = path.join(APP, ventConfig.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Source.Source__NodeRecordPath);
const record     = readJson(recordPath);

const FILES = [
    '02__AppData/VghLantern__AppData__AssetRegistry__.js',
    '02__AppData/VghLantern__AppData__RidgeHipDepthTable__.js',
    '02__AppData/VghLantern__AppData__GlazeBarSystemLoader__.js',
    '02__AppData/VghLantern__AppData__BaseFrameSystemLoader__.js',
    '02__AppData/VghLantern__AppData__RidgeSystemLoader__.js',
    '02__AppData/VghLantern__AppData__HipSystemLoader__.js',
    '02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js',
    '02__AppData/VghLantern__AppData__RoofVentOpenerDiagrams__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofPitchCalculator__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__BaseFrameAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__SkeletonSolver__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazeBarLayout__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazeBarAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__SectionLoopBuilder__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__StretchTools__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__RidgeAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__HipAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__HipApexCowl__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__QuantityTakeoff__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazingPanelLayout__.js',
    '35__System__SpecificationMode/VghLantern__Specification__GlazingSchedule__.js'
];

const SECTIONS = {
    Specification  : specConfig,
    DocPreview     : docConfig,
    GlazingOptions : mainConfig.VghLantern__Glazing__Options__Config
};
const loose = (type, empty) => (block, key) => {
    const value = block ? block[key] : undefined;
    return (type === 'array' ? Array.isArray(value) : typeof value === type) ? value : empty;
};

function makeSandbox() {
    const sandbox = { console: { log() {}, warn() {}, error: console.error }, Math, JSON, Date, isNaN, isFinite,
                      parseInt, parseFloat, Number, String, Array, Object, Infinity, NaN, Error, Promise, Set, setTimeout,
                      clearTimeout, RegExp, CustomEvent: function() {} };
    sandbox.window = sandbox;
    sandbox.addEventListener = () => {};
    sandbox.dispatchEvent = () => {};
    sandbox.document = { getElementById: () => null };
    sandbox.VghLantern__AppCore__StateManager = {
        VghLantern__StateManager__GetAppConfig : () => appConfig,
        VghLantern__StateManager__GetState     : () => ({ currentMode: 'Specification' }),
        VghLantern__StateManager__On           : () => {}
    };
    sandbox.VghLantern__AppCore__ConfigLoader = {
        VghLantern__ConfigLoader__GetSection      : name => SECTIONS[name] || null,
        VghLantern__ConfigLoader__GetMergedConfig : () => appConfig,
        VghLantern__ConfigLoader__RequireNumber   : loose('number', 0),
        VghLantern__ConfigLoader__RequireString   : loose('string', ''),
        VghLantern__ConfigLoader__RequireBoolean  : loose('boolean', false),
        VghLantern__ConfigLoader__RequireArray    : loose('array', [])
    };
    sandbox.fetch = (url) => {
        const target = path.join(APP, String(url).split('?')[0]);
        if (!fs.existsSync(target)) return Promise.resolve({ ok: false, status: 404 });
        const text = fs.readFileSync(target, 'utf8');
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(text)) });
    };
    vm.createContext(sandbox);
    FILES.forEach(rel => vm.runInContext(fs.readFileSync(path.join(MOD, rel), 'utf8'), sandbox, { filename: rel }));
    return sandbox;
}

let failures = 0, pending = 0;
const check = (label, ok, detail) => {
    console.log(`${ok ? 'PASS ' : 'FAIL '} ${label}${detail ? '  ' + detail : ''}`);
    if (!ok) failures++;
};
const pend = (label, detail) => { console.log(`PEND  ${label}${detail ? '  ' + detail : ''}`); pending++; };

function lanternOf(o) {
    const vent = {
        Lantern__Ventilation__Config__OpenerType: o.opener === undefined ? 'etr' : o.opener,
        Lantern__Ventilation__Config__VentBays: o.bays || 2,
        Lantern__Ventilation__Config__RainSensorAndThermostat: o.sensors || 'on',
        Lantern__Ventilation__Config__VentsPerSide: o.perSide || 1,
        Lantern__Ventilation__Config__VentSides: o.sides || 'both'
    };
    if (o.stamp) vent.Lantern__Ventilation__Config__DetailLibraryVersion = o.stamp;
    return {
        Lantern__Identity__Config: { Lantern__Identity__Config__Title: o.title || 'Check', Lantern__Identity__Config__Quantity: 1 },
        Lantern__Form__Config: { Lantern__Form__Config__RoofForm: o.form || 'Hipped Ridge' },
        Lantern__Dimensions__Config: { Lantern__Dimensions__Config__WidthMm: o.w, Lantern__Dimensions__Config__DepthMm: o.d },
        Lantern__RoofPitch__Config: { Lantern__RoofPitch__Config__PitchDegrees: o.p || 22.5 },
        Lantern__BuildersUpstandAndBase__Config: { Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm: 150,
                                                   Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm: 110 },
        Lantern__GlazingBars__Config: { Lantern__GlazingBars__Config__SetOutMode: o.mode || 'Mode01',
                                        Lantern__GlazingBars__Config__TargetSpacingMm: o.s || 450,
                                        Lantern__GlazingBars__Config__HorizontalTransomEnabled: false,
                                        Lantern__GlazingBars__Config__TrimOptionId: o.trim || '45_2031' },
        Lantern__FinishAndGlazing__Config: { Lantern__FinishAndGlazing__Config__FrameFinish: 'Anthracite Grey',
                                             Lantern__FinishAndGlazing__Config__JoineryPaintFinish: 'Farrow and Ball Ammonite',
                                             Lantern__FinishAndGlazing__Config__GlazingSpec: 'Double Glazed Toughened',
                                             Lantern__FinishAndGlazing__Config__GlazingTint: 'Clear' },
        Lantern__Ventilation__Config: vent
    };
}

(async () => {
    const sb = makeSandbox();
    await Promise.all([
        sb.VghLantern__AppData__GlazeBarSystemLoader.VghLantern__GlazeBarSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__BaseFrameSystemLoader.VghLantern__BaseFrameSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__RidgeSystemLoader.VghLantern__RidgeSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__HipSystemLoader.VghLantern__HipSystemLoader__LoadIndex()
    ]);

    const Rules    = sb.VghLantern__AppData__RoofVentRulesLoader;
    const Solver   = sb.VghLantern__Geometry__SkeletonSolver;
    const Bars     = sb.VghLantern__Geometry__GlazeBarLayout;
    const Vents    = sb.VghLantern__Geometry__RoofVentPlacement;
    const Takeoff  = sb.VghLantern__Geometry__QuantityTakeoff;
    const Schedule = sb.VghLantern__Specification__GlazingSchedule;

    const RULES_STAMP = { ValeId: '44_3001', ContentSha256: 'sha256:0123456789abcdef', ApprovedOn: '', Status: 'Under Review', SchemaVersion: 1 };
    const useRules = () => Rules.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, RULES_STAMP);
    check('rules load from the 44_3001 record', !!useRules());

    const run = (o) => {
        const lantern  = lanternOf(o);
        const skeleton = Solver.VghLantern__SkeletonSolver__Solve(lantern);
        const barSet   = Bars.VghLantern__GlazeBarLayout__Layout(skeleton, lantern);
        const solve    = Vents.VghLantern__RoofVentPlacement__Solve(lantern, skeleton, barSet);
        const takeoff  = Takeoff.VghLantern__QuantityTakeoff__BuildForLantern(skeleton, barSet, lantern);
        const ventRows = takeoff.Components.filter(r => /^roofVent__/.test(r.Key));
        const sensRows = takeoff.Components.filter(r => /^roofVent(RainSensor|Thermostat|SensorAndControl)/.test(r.Key));
        return { lantern, skeleton, barSet, solve, takeoff, ventRows, sensRows };
    };
    const hasWarning = (t, re) => t.takeoff.Warnings.some(w => re.test(w));

    // -- NONE ---------------------------------------------------------------------
    let t = run({ w: 2900, d: 2000, opener: '' });
    check('No Vent: no vent rows, no vent warning', t.ventRows.length === 0 && t.sensRows.length === 0
          && !hasWarning(t, /Roof vent/), JSON.stringify(t.takeoff.Warnings));

    // -- ETR BOTH SIDES -------------------------------------------------------------
    t = run({ w: 2900, d: 2000 });
    check('ETR both: one row per solved vent', t.solve.Enabled && t.ventRows.length === t.solve.Vents.length && t.ventRows.length === 2,
          `${t.ventRows.length} rows, ${t.solve.Vents.length} vents`);
    check('ETR both: rows name the vent and its side', t.ventRows.every((r, i) => r.VentId === t.solve.Vents[i].Id
          && r.Label.indexOf(t.solve.Vents[i].Id) >= 0 && /Front|Back/.test(r.Label)), t.ventRows.map(r => r.Label).join(' | '));
    check('ETR both: Detail Library code and version on each row (the stamp on the data)', t.ventRows.every(r => r.ComponentId === '44_3001'
          && r.DetailLibraryValeId === '44_3001' && r.DetailLibraryStatus === 'Under Review'
          && r.DetailLibraryContentSha256 === 'sha256:0123456789abcdef'), t.ventRows[0] && t.ventRows[0].ComponentName);
    check('ETR both: the printed name is short and says the detail is Under Review (POST 18)', t.ventRows.every(r =>
          /, with Sash Glazing, Detail Library Under Review$/.test(r.ComponentName) && r.ComponentName.indexOf('44_3001') < 0
          && r.ComponentName.indexOf('01234567') < 0), t.ventRows[0] && t.ventRows[0].ComponentName);
    check('ETR both: bays and width from the solve', t.ventRows.every((r, i) => r.ComponentName.indexOf(t.solve.Vents[i].Bays + ' Bay') >= 0
          && r.ComponentName.indexOf(Math.round(t.solve.Vents[i].WidthAcrossOuterBarCentresMm) + ' mm') >= 0));
    check('ETR both: the opener is named as its card names it', t.ventRows.every(r => r.ComponentName.indexOf('etr,') !== 0), t.ventRows[0] && t.ventRows[0].ComponentName);
    check('ETR both: the sash glazing is listed with the vent (D11)', t.ventRows.every(r => /Sash Glazing/.test(r.ComponentName)));
    const sensorVents = t.solve.Vents.filter(v => v.DetailParams && v.DetailParams.ShowSensorsAndControl === 'on').length;
    check('ETR both: only the first vent carries the sensors (D10, the solve)', sensorVents === 1, `${sensorVents}`);
    const rulesNameSensors = !!(Rules.VghLantern__RoofVentRulesLoader__GetRules().SensorAndControl);
    if (rulesNameSensors) {
        check('ETR both: one rain sensor and one thermostat row, coded from the rules', t.sensRows.length === 2
              && t.sensRows.every(r => r.CountEach === 1 && r.ComponentId), t.sensRows.map(r => r.ComponentId).join(', '));
    } else {
        check('ETR both: one sensor and control row, no typed code, and a warning', t.sensRows.length === 1
              && t.sensRows[0].ComponentId === '' && hasWarning(t, /rain sensor and thermostat/));
        pend('sensor and thermostat codes', 'the rules do not carry SensorAndControl yet (asked of VentPlacement)');
    }
    check('ETR both: component total counts every row', t.takeoff.Totals.ComponentCountTotal
          === t.takeoff.Components.reduce((s, r) => s + r.CountTotal, 0));

    check('ETR both: the Lantern Schedule line counts the vents', t.takeoff.Meta.RoofVentsText === '2 x ETR Vent', t.takeoff.Meta.RoofVentsText);
    check('No Vent: the Lantern Schedule line is a dash', run({ w: 2900, d: 2000, opener: '' }).takeoff.Meta.RoofVentsText === '-');

    // -- FRONT ONLY, MANUAL, TWO PER SIDE ---------------------------------------------
    t = run({ w: 2900, d: 2000, sides: 'front' });
    check('Front Only: one vent row, Front', t.ventRows.length === 1 && /Front/.test(t.ventRows[0].Label), t.ventRows.map(r => r.Label).join(' | '));
    t = run({ w: 2900, d: 2000, opener: 'manual' });
    check('Manual: vent rows and no sensor rows', t.ventRows.length === 2 && t.sensRows.length === 0, `${t.ventRows.length} / ${t.sensRows.length}`);
    t = run({ w: 6000, d: 2500, perSide: 2 });
    check('2 per side on 6000 x 2500: four vent rows, one sensor entry', t.ventRows.length === 4 && t.ventRows.length === t.solve.Vents.length
          && (rulesNameSensors ? t.sensRows.length === 2 : t.sensRows.length === 1), `${t.ventRows.length} rows`);
    t = run({ w: 2000, d: 3000, sides: 'left' });
    check('Depth over width, Left Only: the row says Left', t.ventRows.length === 1 && /Left/.test(t.ventRows[0].Label), t.ventRows.map(r => r.Label).join(' | '));

    // -- NOT LISTED ---------------------------------------------------------------------
    t = run({ w: 3000, d: 3000, form: 'Pyramid', mode: 'Mode02' });
    check('Pyramid: no vent rows and a warning', t.ventRows.length === 0 && hasWarning(t, /pyramid/), JSON.stringify(t.takeoff.Warnings));
    t = run({ w: 1900, d: 1500 });
    check('Blocked size (1900 x 1500 ETR): no vent rows and the solve\'s reason', t.ventRows.length === 0
          && t.solve.Errors.length > 0 && hasWarning(t, /Roof vents not listed/), JSON.stringify(t.takeoff.Warnings));
    Rules.VghLantern__RoofVentRulesLoader__Reset();
    t = run({ w: 2900, d: 2000 });
    check('Rules unavailable: no vent rows and a warning', t.ventRows.length === 0 && hasWarning(t, /could not be loaded/), JSON.stringify(t.takeoff.Warnings));
    useRules();

    // -- VERSION (R16) --------------------------------------------------------------------
    const stored = { ValeId: '44_3001', ContentSha256: 'sha256:fedcba9876543210', ApprovedOn: '', Status: 'Approved', SchemaVersion: 1, FetchedOn: '2026-12-08T16:00:00Z' };
    t = run({ w: 2900, d: 2000, stamp: stored });
    check('A stored version stamp wins over the rules\' stamp', t.ventRows.every(r => r.DetailLibraryStatus === 'Approved'
          && r.DetailLibraryContentSha256 === stored.ContentSha256), t.ventRows[0] && t.ventRows[0].DetailLibraryContentSha256);
    check('Approved: the printed name carries no Detail Library note', t.ventRows.every(r => /, with Sash Glazing$/.test(r.ComponentName)),
          t.ventRows[0] && t.ventRows[0].ComponentName);
    // A one-bay vent reads "1 Bay", where the rules allow one bay at all for either opener
    const oneBay = ['etr', 'manual'].map(opener => run({ w: 2900, d: 2000, bays: 1, opener }))
        .filter(x => x.solve.Vents && x.solve.Vents.length && x.solve.Vents[0].Bays === 1);
    if (oneBay.length) {
        check('One bay reads "1 Bay"', oneBay.every(x => x.ventRows.every(r => /, 1 Bay, /.test(r.ComponentName))), oneBay[0].ventRows[0].ComponentName);
    } else {
        console.log('INFO  the vent rules allow no one-bay vent for either opener, so "1 Bay" cannot print today');
    }

    // -- PROJECT ROLL-UP --------------------------------------------------------------------
    const a = run({ w: 2900, d: 2000, title: 'A' }).takeoff, b = run({ w: 2900, d: 2000, title: 'B' }).takeoff;
    const agg = Takeoff.VghLantern__QuantityTakeoff__AggregateProject([a, b]);
    const aggVents = agg.Components.filter(r => /^roofVent__/.test(r.Key));
    check('Two like lanterns: the roll-up sums each vent to 2', aggVents.length === 2 && aggVents.every(r => r.CountTotal === 2),
          aggVents.map(r => r.CountTotal).join(', '));

    // -- CUTTING LIST (stopped bars and vent trims) ----------------------------------------------
    const withVent = run({ w: 4000, d: 2500 }), noVent = run({ w: 4000, d: 2500, opener: '' });
    const changes  = withVent.solve.BarChanges || [];
    const stops    = changes.filter(c => c.Kind === 'Stop');
    const trims    = changes.filter(c => c.Kind === 'TrimOverride');
    const barById  = (set, id) => (set.Bars || []).find(x => x.Id === id);
    const applied  = stops.length > 0 && stops.every(c => {
        const before = barById(noVent.barSet, c.BarId), after = barById(withVent.barSet, c.BarId);
        return before && after && after.LengthMm < before.LengthMm - 1;
    });
    if (stops.length === 0) {
        pend('stopped bars', 'the solve returns no Stop for 4000 x 2500');
    } else if (!applied) {
        pend('stopped bars', `${stops.length} Stop changes not yet applied by GlazeBarLayout (VentPlacement RELEASE 2)`);
    } else {
        const cutsOf = (tk, key) => tk.takeoff.CuttingList.filter(r => r.SectionKey === key).map(r => `${r.CutLengthMm}x${r.CountEach}`).join(' ');
        check('Stopped bars cut shorter: the core cutting list changes', cutsOf(withVent, 'glazeBar__core') !== cutsOf(noVent, 'glazeBar__core'),
              cutsOf(withVent, 'glazeBar__core'));
        const coreRun = tk => (tk.takeoff.Linear.find(r => r.Key === 'glazeBar__core') || {}).LengthMEach || 0;
        check('Stopped bars: the core run is shorter with the vent', coreRun(withVent) < coreRun(noVent), `${coreRun(withVent)} < ${coreRun(noVent)}`);
    }
    const carried = (withVent.barSet.Bars || []).filter(x => x.TrimProfileId && x.TrimProfileId !== '45_2031');
    // The first build lists the vent trim from the loaded index's trim Options (no async load);
    // once the resolved part is cached it must give exactly the same rows.
    const GBS = sb.VghLantern__AppData__GlazeBarSystemLoader;
    const trimRowsOf = tk => JSON.stringify(tk.takeoff.Linear.filter(r => /^glazeBar__trim/.test(r.Key)));
    if (carried.length && typeof GBS.VghLantern__GlazeBarSystemLoader__ResolveTrimPartForAsset === 'function') {
        check('Vent trims: the first build lists them, with no warning', !hasWarning(withVent, /roof vent bars/)
              && /glazeBar__trim__/.test(trimRowsOf(withVent)));
        const firstRows = trimRowsOf(withVent);
        await Promise.all(Array.from(new Set(carried.map(x => x.TrimProfileId))).map(id => GBS.VghLantern__GlazeBarSystemLoader__ResolveTrimPartForAsset(id)));
        const resolvedRows = trimRowsOf(run({ w: 4000, d: 2500 }));
        check('Vent trims: rows do not change once the trim part is resolved (load timing)', resolvedRows === firstRows, resolvedRows === firstRows ? '' : resolvedRows + ' vs ' + firstRows);
    }
    if (trims.length === 0) {
        pend('vent trims', 'the solve returns no TrimOverride for 4000 x 2500');
    } else if (carried.length === 0) {
        pend('vent trims', `${trims.length} TrimOverride changes not yet on the bars (placement v1.4, VentPlacement RELEASE 2)`);
    } else {
        const ids = Array.from(new Set(carried.map(x => x.TrimProfileId)));
        const trimRows = withVent.takeoff.Linear.filter(r => /^glazeBar__trim__/.test(r.Key));
        if (trimRows.length === 0 && hasWarning(withVent, /roof vent bars/)) {
            pend('vent trims', 'the trim helper has not loaded ' + ids.join(', ') + ' (GetTrimPartForAssetSync)');
        } else {
            check('Vent trims: a trim row per vent trim, members match the bars', ids.every(id => {
                const row = trimRows.find(r => r.Key === 'glazeBar__trim__' + id);
                return row && row.ProfileId === id && row.MemberCount === carried.filter(x => x.TrimProfileId === id).length;
            }), trimRows.map(r => `${r.Key} ${r.MemberCount}`).join(', '));
            const main = withVent.takeoff.Linear.find(r => r.Key === 'glazeBar__trim');
            const allBars = (withVent.barSet.Bars || []).filter(x => x.Role !== 'transom').length;
            check('Vent trims: the lantern trim row keeps every other bar', main && main.MemberCount === allBars - carried.length,
                  `${main && main.MemberCount} + ${carried.length} = ${allBars}`);
            check('Vent trims: the cutting list carries the vent trim', withVent.takeoff.CuttingList.some(r => /^glazeBar__trim__/.test(r.SectionKey)));
        }
    }

    // -- GLAZING SCHEDULE CACHE -----------------------------------------------------------------
    const lantern = lanternOf({ w: 2900, d: 2000, opener: '' });
    Schedule.VghLantern__Specification__GlazingSchedule__ForLantern(lantern);
    const n0 = Schedule.VghLantern__Specification__GlazingSchedule__BuildCount();
    Schedule.VghLantern__Specification__GlazingSchedule__ForLantern(lantern);
    const n1 = Schedule.VghLantern__Specification__GlazingSchedule__BuildCount();
    lantern.Lantern__Ventilation__Config = Object.assign({}, lantern.Lantern__Ventilation__Config, { Lantern__Ventilation__Config__OpenerType: 'etr' });
    const vented = Schedule.VghLantern__Specification__GlazingSchedule__ForLantern(lantern);
    const n2 = Schedule.VghLantern__Specification__GlazingSchedule__BuildCount();
    check('Schedule cache: an unchanged lantern is a hit', n1 === n0, `${n0} -> ${n1}`);
    check('Schedule cache: a vent change rebuilds it', n2 === n1 + 1, `${n1} -> ${n2}`);
    Rules.VghLantern__RoofVentRulesLoader__Reset();
    Schedule.VghLantern__Specification__GlazingSchedule__ForLantern(lantern);
    const n3 = Schedule.VghLantern__Specification__GlazingSchedule__BuildCount();
    check('Schedule cache: a change in the vent rules\' state rebuilds it', n3 === n2 + 1, `${n2} -> ${n3}`);
    useRules();
    check('Schedule with a vent builds and stays valid', vented && vented.IsValid === true, vented && vented.Message);

    console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' FAILED'}${pending ? ', ' + pending + ' PENDING (waiting on another release)' : ''}`);
    process.exitCode = failures === 0 ? 0 : 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
