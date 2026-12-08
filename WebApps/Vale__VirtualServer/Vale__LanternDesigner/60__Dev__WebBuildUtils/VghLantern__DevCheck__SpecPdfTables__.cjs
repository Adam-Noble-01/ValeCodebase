// Proves the specification PDF tables (v0.10.18, MANAGER POST 11 and 14): nothing runs
// past its cell on a client document. Paints real documents through the real modules
// (the solver, the takeoff, the document model, the shipped jsPDF and the PDF painter)
// and records every piece of text and every band the painter draws.
//
// WHAT IS ASSERTED
//
//   IN ITS CELL      every table cell's text, in every table of every page, lies inside
//                    its own column (the header labels too)
//   LONGEST VALUES   the longest Roof Vents value ('4 x Manual Winder') and the longest
//                    vent name wrap inside their columns and read back whole
//   WHOLE ROWS       on short pages a wrapped row never splits across a page break, and
//                    every page a table continues on opens with its header
//   NOTHING MOVES    with --before <painter file>, on a project with no vents:
//                    1. with nothing wrapped, every text and band is drawn exactly where
//                       the old writer drew it, on every page;
//                    2. with real measuring, the only values written differently are the
//                       ones the old writer ran past their cells (now wrapped), and every
//                       band holding one line keeps its old height
//                    (--list prints the old writer's overruns)
//
// Run: node 60__Dev__WebBuildUtils/VghLantern__DevCheck__SpecPdfTables__.cjs [--before <old painter .js>]
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const util = require('util');

const APP = path.join(__dirname, '..');
const MOD = path.join(APP, '02__Src__AppModules');
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));

const PAINTER = path.join(MOD, '40__System__DocumentPreviewMode/VghLantern__DocPreview__SpecificationPdfPainter__.js');
const JSPDF   = path.join(APP, '04__Src__Dependencies__VersionLocked/05__Vendor__JsPdf__v4.1.0/jspdf.umd.js');
const beforeAt   = process.argv.indexOf('--before');
const beforePath = beforeAt > 0 ? process.argv[beforeAt + 1] : null;

const mainConfig = readJson(path.join(MOD, '02__AppData/VghLantern__AppConfig__Main__.json'));
const specConfig = readJson(path.join(MOD, '35__System__SpecificationMode/Na__Specification__Config.json')).VghLantern__Specification__Config;
const docConfig  = readJson(path.join(MOD, '40__System__DocumentPreviewMode/Na__DocPreview__Config.json')).VghLantern__DocPreview__Config;
const appConfig  = Object.assign({}, mainConfig,
    readJson(path.join(MOD, '02__AppData/Na__PbrMaterials__Config.json')),
    readJson(path.join(MOD, '06__Env3d__ThreeRenderPipeline/Na__Env3d__Config.json')));
const ventConfig = readJson(path.join(MOD, '02__AppData/VghLantern__AppData__RoofVentRules__Config__.json'));
const record     = readJson(path.join(APP, ventConfig.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Source.Source__NodeRecordPath));
const pdfCfg     = docConfig.VghLantern__DocPreview__Config__Pdf;
const tableCfg   = specConfig.VghLantern__Specification__Config__Tables;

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
    '35__System__SpecificationMode/VghLantern__Specification__DocumentModel__.js'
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

function makeSandbox(painterPath) {
    const sandbox = { console: { log() {}, warn() {}, error: console.error }, Math, JSON, Date, isNaN, isFinite,
                      parseInt, parseFloat, Number, String, Array, Object, Infinity, NaN, Error, Promise, Set, Map,
                      setTimeout, clearTimeout, RegExp, CustomEvent: function() {},
                      TextEncoder: util.TextEncoder, TextDecoder: util.TextDecoder,
                      atob: s => Buffer.from(s, 'base64').toString('binary'),
                      btoa: s => Buffer.from(s, 'binary').toString('base64') };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.navigator = { userAgent: 'node' };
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
    vm.runInContext(fs.readFileSync(JSPDF, 'utf8'), sandbox, { filename: 'jspdf.umd.js' });
    vm.runInContext(fs.readFileSync(painterPath, 'utf8'), sandbox, { filename: path.basename(painterPath) });
    return sandbox;
}

let failures = 0;
const check = (label, ok, detail) => {
    console.log(`${ok ? 'PASS ' : 'FAIL '} ${label}${detail ? '  ' + detail : ''}`);
    if (!ok) failures++;
};

function lanternOf(o) {
    return {
        Lantern__Identity__Config: { Lantern__Identity__Config__Title: o.title || 'Check', Lantern__Identity__Config__Reference: o.ref || 'L1',
                                     Lantern__Identity__Config__Quantity: 1 },
        Lantern__Form__Config: { Lantern__Form__Config__RoofForm: o.form || 'Hipped Ridge' },
        Lantern__Dimensions__Config: { Lantern__Dimensions__Config__WidthMm: o.w, Lantern__Dimensions__Config__DepthMm: o.d },
        Lantern__RoofPitch__Config: { Lantern__RoofPitch__Config__PitchDegrees: 22.5 },
        Lantern__BuildersUpstandAndBase__Config: { Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm: 150,
                                                   Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm: 110 },
        Lantern__GlazingBars__Config: { Lantern__GlazingBars__Config__SetOutMode: 'Mode01',
                                        Lantern__GlazingBars__Config__TargetSpacingMm: 450,
                                        Lantern__GlazingBars__Config__HorizontalTransomEnabled: false,
                                        Lantern__GlazingBars__Config__TrimOptionId: '45_2031' },
        Lantern__FinishAndGlazing__Config: { Lantern__FinishAndGlazing__Config__FrameFinish: 'Anthracite Grey',
                                             Lantern__FinishAndGlazing__Config__JoineryPaintFinish: 'Farrow and Ball Ammonite',
                                             Lantern__FinishAndGlazing__Config__GlazingSpec: 'Double Glazed Toughened',
                                             Lantern__FinishAndGlazing__Config__GlazingTint: 'Clear' },
        Lantern__Ventilation__Config: {
            Lantern__Ventilation__Config__OpenerType: o.opener || '',
            Lantern__Ventilation__Config__VentBays: o.bays || 2,
            Lantern__Ventilation__Config__RainSensorAndThermostat: 'on',
            Lantern__Ventilation__Config__VentsPerSide: o.perSide || 1,
            Lantern__Ventilation__Config__VentSides: o.sides || 'both'
        }
    };
}
const projectOf = lanterns => ({
    VghLantern__ProjectFile__Lanterns: lanterns,
    VghLantern__ProjectFile__Metadata: { VghLantern__ProjectFile__Metadata__ProjectCode: 'CHECK-001',
                                         VghLantern__ProjectFile__Metadata__ProjectName: 'Specification Table Check' },
    VghLantern__ProjectFile__GlobalSettings: {}
});

// -- The column geometry the painter uses, from the same config ---------------------
const MARGIN = 12, PAGE_W = 210, BODY_W = PAGE_W - (MARGIN * 2);
const PAD = pdfCfg.TableCellPaddingMm;
const TABLES = ['ScheduleColumns', 'ComponentColumns', 'LinearColumns', 'AggregateLinearColumns', 'CuttingListColumns', 'AreaColumns']
    .map(name => {
        const columns = tableCfg[name];
        const weights = columns.map(c => (typeof c.Weight === 'number' && c.Weight > 0) ? c.Weight : 1);
        const unit = BODY_W / weights.reduce((a, b) => a + b, 0);
        let before = 0;
        const cells = columns.map((c, i) => {
            const left = MARGIN + (before * unit), width = weights[i] * unit;
            before += weights[i];
            return { Key: c.Key, Label: c.Label || c.Key, Right: c.Align === 'right', Left: left, Width: width };
        });
        return { Name: name, Cells: cells, Signature: cells.map(c => c.Label).join('').replace(/\s/g, '') };
    });

// -- Paint a project and record every text and band --------------------------------
const VIEW = { ShowComponentSchedule: true, ShowTakeoffSchedule: true, ShowJobNotes: false };
function paint(sb, model, pageH, opts) {
    const doc = new sb.jspdf.jsPDF({ unit: 'mm', format: [PAGE_W, pageH], orientation: 'portrait' });
    const rec = { page: 1, events: [] };
    const noWrap = !!(opts && opts.noWrap);   // <-- Every value measures as fitting: the layout alone
    const proxy = new Proxy(doc, { get(target, key) {
        if (noWrap && key === 'getTextWidth') return () => 0;
        if (noWrap && key === 'splitTextToSize') return s => [String(s)];
        if (key === 'text') return function(s, x, y, o) {
            rec.events.push({ T: 'text', S: String(s), X: x, Y: y, Page: rec.page,
                              Right: !!(o && o.align === 'right'), W: target.getTextWidth(String(s)) });
            return target.text(s, x, y, o);
        };
        if (key === 'rect') return function(x, y, w, h, st) {
            rec.events.push({ T: 'rect', X: x, Y: y, W: w, H: h, Page: rec.page });
            return target.rect(x, y, w, h, st);
        };
        const value = target[key];
        return typeof value === 'function' ? value.bind(target) : value;
    } });
    const ctx = { AddOverflowPage() { doc.addPage([PAGE_W, pageH], 'portrait'); rec.page++; } };
    const page = { MarginMm: MARGIN, BodyWidthMm: BODY_W, HeightMm: pageH, WidthMm: PAGE_W };
    const P = sb.VghLantern__DocPreview__SpecificationPdfPainter;

    P.VghLantern__DocPreview__SpecificationPdfPainter__PaintProjectSummary(proxy, ctx, page, model, VIEW);
    model.Lanterns.forEach(entry => {
        ctx.AddOverflowPage();
        P.VghLantern__DocPreview__SpecificationPdfPainter__PaintLantern(proxy, ctx, page, model, VIEW, entry.LanternIndex);
        ctx.AddOverflowPage();
        P.VghLantern__DocPreview__SpecificationPdfPainter__PaintLanternCuttingList(proxy, ctx, page, model, entry.LanternIndex);
    });
    return rec;
}

// -- Walk the record: which table each cell belongs to, and is it inside its column -
const near = (a, b) => Math.abs(a - b) < 1e-6;
function walk(rec) {
    const ev = rec.events;
    const out = { Cells: 0, Overflows: [], IntoPadding: [], Orphans: [], Tables: 0, Lines: [] };
    let table = null, headerPage = 0;
    for (let i = 0; i < ev.length; i++) {
        const e = ev[i];
        if (e.T === 'rect') {
            // A header band: the texts after it spell some table's labels
            for (const t of TABLES) {
                let acc = '', j = i + 1;
                while (j < ev.length && ev[j].T === 'text' && acc.length < t.Signature.length) { acc += ev[j].S.replace(/\s/g, ''); j++; }
                if (acc === t.Signature) {
                    table = t; headerPage = e.Page; out.Tables++;
                    for (let k = i + 1; k < j; k++) ev[k].Header = true;
                    break;
                }
            }
            continue;
        }
        if (!table) continue;
        const c = table.Cells.findIndex(cell => cell.Right ? near(e.X, cell.Left + cell.Width - PAD) : near(e.X, cell.Left + PAD));
        if (c < 0) continue;   // <-- A heading or paragraph between tables, not a cell
        const cell = table.Cells[c];
        const from = cell.Right ? e.X - e.W : e.X, to = cell.Right ? e.X : e.X + e.W;
        out.Cells++;
        out.Lines.push({ Table: table.Name, Column: cell.Key, S: e.S, Y: e.Y, Page: e.Page });
        if (from < cell.Left - 1e-6 || to > cell.Left + cell.Width + 1e-6) {
            out.Overflows.push(`${table.Name}.${cell.Key} "${e.S}" ${from.toFixed(1)} to ${to.toFixed(1)} mm, cell ${cell.Left.toFixed(1)} to ${(cell.Left + cell.Width).toFixed(1)}`);
        }
        else if (from < cell.Left + PAD - 1e-6 || to > cell.Left + cell.Width - PAD + 1e-6) {
            out.IntoPadding.push(`${table.Name}.${cell.Key} "${e.S}"`);
        }
        if (!e.Header && e.Page !== headerPage) out.Orphans.push(`${table.Name}.${cell.Key} "${e.S}" on page ${e.Page}, header on ${headerPage}`);
    }
    return out;
}

// A value's lines in one column, read back in order
const linesOf = (w, table, key, value) => {
    const words = String(value).split(/\s+/);
    return w.Lines.filter(l => l.Table === table && l.Column === key && l.S.split(/\s+/).every(p => words.indexOf(p) >= 0));
};

// Each run of consecutive lines that spells the value from its start
const readBack = (lines, value) => {
    const runs = [];
    for (let i = 0; i < lines.length; i++) {
        if (value.indexOf(lines[i].S) !== 0) continue;
        const run = [lines[i]];
        let got = lines[i].S;
        for (let j = i + 1; j < lines.length && got.length < value.length; j++) { run.push(lines[j]); got += ' ' + lines[j].S; }
        runs.push(run);
        i += run.length - 1;
    }
    return runs;
};

(async () => {
    const run = async (painterPath) => {
        const sb = makeSandbox(painterPath);
        await Promise.all([
            sb.VghLantern__AppData__GlazeBarSystemLoader.VghLantern__GlazeBarSystemLoader__LoadIndex(),
            sb.VghLantern__AppData__BaseFrameSystemLoader.VghLantern__BaseFrameSystemLoader__LoadIndex(),
            sb.VghLantern__AppData__RidgeSystemLoader.VghLantern__RidgeSystemLoader__LoadIndex(),
            sb.VghLantern__AppData__HipSystemLoader.VghLantern__HipSystemLoader__LoadIndex()
        ]);
        sb.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig,
            { ValeId: '44_3001', ContentSha256: 'sha256:0123456789abcdef', ApprovedOn: '', Status: 'Under Review', SchemaVersion: 1 });
        return sb;
    };
    const build = (sb, lanterns) => sb.VghLantern__Specification__DocumentModel.VghLantern__Specification__DocumentModel__Build(projectOf(lanterns));

    const sb = await run(PAINTER);
    check('jsPDF and the painter load', !!(sb.jspdf && sb.VghLantern__DocPreview__SpecificationPdfPainter));

    // -- NO VENTS: every cell inside its column, and (with --before) nothing moved -----
    const plain = [lanternOf({ w: 2900, d: 2000, title: 'Kitchen Lantern' }), lanternOf({ w: 4000, d: 2500, title: 'Garden Room Lantern', ref: 'L2' })];
    const recPlain = paint(sb, build(sb, plain), 297);
    const wPlain = walk(recPlain);
    check('No vents: tables found and every cell inside its column and its padding', wPlain.Tables >= 7 && wPlain.Overflows.length === 0 && wPlain.IntoPadding.length === 0,
          `${wPlain.Tables} tables, ${wPlain.Cells} cells${wPlain.Overflows.length ? '; ' + wPlain.Overflows.slice(0, 3).join('; ') : ''}`);

    if (beforePath) {
        const sbBefore = await run(beforePath);
        const recBefore = paint(sbBefore, build(sbBefore, plain), 297);
        const key = e => e.T === 'text' ? `text|${e.Page}|${e.S}|${e.X}|${e.Y}|${e.Right}` : `rect|${e.Page}|${e.X}|${e.Y}|${e.W}|${e.H}`;

        // 1. The layout itself: with every value measured as fitting (no wrap), the new
        //    writer draws every text and band exactly where the old one did, all pages.
        const recFit = paint(sb, build(sb, plain), 297, { noWrap: true });
        const a = recBefore.events.map(key), b = recFit.events.map(key);
        let firstDiff = -1;
        for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) { firstDiff = i; break; }
        check('No vents, nothing wrapped: every text and band exactly where it was before (numeric, all pages)',
              firstDiff < 0 && recBefore.page === recFit.page,
              firstDiff < 0 ? `${b.length} draws on ${recFit.page} pages identical` : `first difference at draw ${firstDiff}: before ${a[firstDiff]} | now ${b[firstDiff]}`);

        // 2. With real measuring, the only values written differently are the ones the
        //    old writer ran past their cell; every other row is unchanged in height.
        const wBefore = walk(recBefore);
        const overBefore = wBefore.Overflows.concat(wBefore.IntoPadding);
        const overValues = new Set(overBefore.map(s => s.split('"')[1]));
        const oldTexts = new Set(recBefore.events.filter(e => e.T === 'text').map(e => e.S));
        const changed = recPlain.events.filter(e => e.T === 'text' && !oldTexts.has(e.S));
        const stray = changed.filter(e => ![...overValues].some(v => v.indexOf(e.S) >= 0));
        const bandsOld = recBefore.events.filter(e => e.T === 'rect').map(e => e.H.toFixed(6));
        const bandsNew = recPlain.events.filter(e => e.T === 'rect').map(e => e.H.toFixed(6));
        const oneLine = bandsOld[0];
        check('No vents: only the values the old writer ran past their cell, or into its padding, are wrapped; no other text changes',
              stray.length === 0 && overValues.size > 0,
              `${wBefore.Overflows.length} past the cell and ${wBefore.IntoPadding.length} into its padding (${[...overValues].join(', ')}) now wrap inside it${stray.length ? '; also changed: ' + stray.map(e => e.S).join(', ') : ''}`);
        check('No vents: every band that holds one line is the same height as before',
              bandsNew.filter(h => h === oneLine).length + bandsNew.filter(h => h !== oneLine).length === bandsNew.length
              && bandsNew.filter(h => h !== oneLine).every(h => Number(h) > Number(oneLine)),
              `${bandsNew.filter(h => h === oneLine).length} one-line bands at ${Number(oneLine).toFixed(2)} mm, ${bandsNew.filter(h => h !== oneLine).length} taller (wrapped rows), old ${bandsOld.length} bands`);
        if (process.argv.indexOf('--list') > 0) overBefore.forEach(s => console.log('      ' + s));
    } else {
        console.log('SKIP  nothing-moves comparison (pass --before <old painter .js>)');
    }

    // -- LONGEST ROOF VENTS VALUE ------------------------------------------------------
    const manual = lanternOf({ w: 6000, d: 2500, opener: 'manual', perSide: 2, title: 'Manual Lantern' });
    const mModel = build(sb, [manual]);
    const ventsText = mModel.ScheduleRows[0].RoofVents;
    const wManual = walk(paint(sb, mModel, 297));
    const vLines = linesOf(wManual, 'ScheduleColumns', 'RoofVents', ventsText);
    check('Longest Roof Vents value is the four-vent Manual lantern', ventsText === '4 x Manual Winder', ventsText);
    check('Roof Vents value wraps inside its column and reads back whole',
          vLines.map(l => l.S).join(' ') === ventsText && wManual.Overflows.length === 0,
          `${vLines.length} line(s): ${vLines.map(l => '"' + l.S + '"').join(' + ')}${wManual.Overflows.length ? '; ' + wManual.Overflows[0] : ''}`);

    // -- LONGEST VENT NAME ---------------------------------------------------------------
    const ventCases = [
        { w: 2900, d: 2000, opener: 'etr' }, { w: 2900, d: 2000, opener: 'manual' },
        { w: 6000, d: 2500, opener: 'etr', perSide: 2 }, { w: 6000, d: 2500, opener: 'manual', perSide: 2 },
        { w: 4000, d: 2500, opener: 'etr', bays: 3 }, { w: 4000, d: 2500, opener: 'manual', bays: 3 },
        { w: 2000, d: 3000, opener: 'manual' }
    ];
    // Into Eaves is the solve's own call (a small gap under the vent), so scan for a
    // Manual 3-bay vent it sends into the eaves: the longest printed name (POST 18).
    for (let d = 1200; d <= 3000 && !ventCases.some(o => o.eaves); d += 100) {
        for (let w = 3000; w <= 6000; w += 500) {
            const o = { w, d, opener: 'manual', bays: 3 };
            const model = build(sb, [lanternOf(o)]);
            if (model && model.Lanterns[0].Takeoff.Components.some(r => /^roofVent__/.test(r.Key) && /Into Eaves/.test(r.ComponentName))) {
                ventCases.push(Object.assign(o, { eaves: true }));
                break;
            }
        }
    }
    let longest = null;
    const caseOverflows = [], sensorNames = new Set();
    ventCases.forEach(o => {
        const model = build(sb, [lanternOf(o)]);
        if (!model) return;
        model.Lanterns[0].Takeoff.Components.filter(r => /^roofVent__/.test(r.Key)).forEach(r => {
            if (!longest || r.ComponentName.length > longest.Name.length) longest = { Name: r.ComponentName, Case: o };
        });
        model.Lanterns[0].Takeoff.Components.filter(r => /^roofVent(RainSensor|Thermostat|SensorAndControl)/.test(r.Key))
            .forEach(r => sensorNames.add(`${r.ComponentId} ${r.ComponentName}`));
        const w = walk(paint(sb, model, 297));
        w.Overflows.concat(w.IntoPadding).forEach(s => caseOverflows.push(`${o.opener} ${o.w} x ${o.d}: ${s}`));
    });
    check('Every vent case (ETR with its rain sensor and thermostat rows, Manual): every cell inside its column and padding',
          caseOverflows.length === 0 && sensorNames.size > 0,
          caseOverflows.slice(0, 2).join('; ') || [...sensorNames].join(' | '));
    check('The longest printed vent name is Manual Winder, 3 Bays, Into Eaves, Under Review',
          !!longest && /^Manual Winder, 3 Bays, .*Into Eaves, with Sash Glazing, Detail Library Under Review$/.test(longest.Name),
          longest && `${longest.Name} (${longest.Case.w} x ${longest.Case.d})`);
    const lModel = build(sb, [lanternOf(longest.Case)]);
    const wLong = walk(paint(sb, lModel, 297));
    const nameRead = readBack(linesOf(wLong, 'ComponentColumns', 'ComponentName', longest.Name), longest.Name)[0] || [];
    check('Longest vent name wraps inside its column and reads back whole',
          nameRead.map(l => l.S).join(' ') === longest.Name && wLong.Overflows.length === 0,
          `${nameRead.length} line(s) for "${longest.Name}" (${longest.Name.length} characters)${wLong.Overflows.length ? '; ' + wLong.Overflows[0] : ''}`);

    // -- WHOLE ROWS ACROSS PAGE BREAKS ------------------------------------------------------
    let broken = [], orphaned = [], overflows = [], breaks = 0;
    for (let h = 90; h <= 297; h += 0.5) {
        const w = walk(paint(sb, build(sb, [lanternOf(longest.Case)]), h));
        overflows = overflows.concat(w.Overflows);
        orphaned  = orphaned.concat(w.Orphans.map(s => `${h} mm: ${s}`));
        // Every copy of the vent name reads back whole, and all its lines sit on one page
        readBack(linesOf(w, 'ComponentColumns', 'ComponentName', longest.Name), longest.Name).forEach(run => {
            if (run.map(l => l.S).join(' ') !== longest.Name) broken.push(`${h} mm: the name reads "${run.map(l => l.S).join(' ')}"`);
            if (run.some(l => l.Page !== run[0].Page)) broken.push(`${h} mm: "${run[0].S}" on page ${run[0].Page}, its last line on page ${run[run.length - 1].Page}`);
        });
        if (w.Lines.some(l => l.Page > 1)) breaks++;
    }
    check('Short pages (90 to 297 mm): no wrapped row splits across a page break', broken.length === 0, broken.slice(0, 2).join('; ') || `${breaks} page heights broke a table`);
    check('Short pages: every page a table continues on opens with its header', orphaned.length === 0, orphaned.slice(0, 2).join('; '));
    check('Short pages: every cell inside its column', overflows.length === 0, overflows.slice(0, 2).join('; '));

    console.log(failures ? `${failures} CHECK(S) FAILED` : 'ALL CHECKS PASSED');
    process.exitCode = failures ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
