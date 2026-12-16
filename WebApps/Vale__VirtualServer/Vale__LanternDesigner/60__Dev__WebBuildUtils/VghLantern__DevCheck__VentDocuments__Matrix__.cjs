// The documents round of the roof vent full test (round 2, MANAGER POST 48, DATUM v1.22,
// MATRIX__FullTest__.md section 2): every case of the matrix's visual set taken through the
// app's own modules, from the design to the PDF pack's table pages, and checked.
//
// THE APP'S OWN MODULES RUN: the solver, the vent placement, the bars, the glazing layout,
// the takeoff, the specification document model, the glazing schedule and its renderer,
// Preview and Send's page state, the specification PDF painter, the shipped jsPDF and the
// application's one PDF writer (footers included). Config is read through strict readers
// that record every key they cannot find. The vent rules come from the Detail Library's
// own 44_3001 record on disk, with its own Identity status.
//
// WHAT IS CHECKED, PER CASE
//
//   ITEMS     one Roof Vent line per vent the solve placed, coded with the record's ValeId,
//             labelled with its id and side; the rain sensor and thermostat once each, coded
//             from the rules, exactly when a vent carries them; no vent line and the solve's
//             own warning for a refused case; the schedule's Roof Vents text ('2 x ETR Vent')
//   WIDTHS    each vent line names the solve's bays and the agreed width (--width-field)
//   PANES     every pane the layout shortens under a vent is in the glazing schedule, never in
//             a type with full-height panes, shorter than the full panes of its face; the
//             schedule's quantities add up to the layout's panes
//   CUTTING   every glaze bar part's rows hold every bar once (the vent bars' own trim rows
//             included), every row's cuts add up to its bar count, and each cut length is a
//             real bar's length
//   TABLES    in every PDF table of every page (summary, specification, cutting list, glazing
//             schedule): every cell's text inside its own column, no text past the page body
//             or into the footer, no two texts overlapping, a header on every page a table
//             continues on
//
// THE PDFS ARE WRITTEN for looking at: one file per case in --out, rendered to pictures by
// VghLantern__DevCheck__VentDocuments__RenderPages__.py.
//
// Run: node 60__Dev__WebBuildUtils/VghLantern__DevCheck__VentDocuments__Matrix__.cjs
//        [--cases <MATRIX__FullTest__Cases__.json>] [--all] [--out <folder>] [--paper A4,A3]
//        [--width-field DetailParams.OverallVentWidthMm] [--only <case id>]
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const util = require('util');
const crypto = require('crypto');

const APP = path.join(__dirname, '..');
const MOD = path.join(APP, '02__Src__AppModules');
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };

const casesPath  = arg('--cases', null);
const outDir     = arg('--out', null);
const papers     = String(arg('--paper', 'A4')).split(',');
const widthField = arg('--width-field', 'DetailParams.OverallVentWidthMm');        // <-- The built width, agreed with VentPlacement (D26 final)
const onlyId     = arg('--only', null);
const allCases   = process.argv.indexOf('--all') > 0;
const placedOnly = process.argv.indexOf('--placed') > 0;                             // <-- With --all: only the cases the matrix solved with a vent
const noPdf      = process.argv.indexOf('--no-pdf') > 0;                             // <-- The Node gates only, for a whole-matrix run

const mainConfig  = readJson(path.join(MOD, '02__AppData/VghLantern__AppConfig__Main__.json'));
const specConfig  = readJson(path.join(MOD, '35__System__SpecificationMode/Na__Specification__Config.json')).VghLantern__Specification__Config;
const docConfig   = readJson(path.join(MOD, '40__System__DocumentPreviewMode/Na__DocPreview__Config.json')).VghLantern__DocPreview__Config;
const writerCfg   = readJson(path.join(MOD, '45__System__PdfDocumentWriter/Na__PdfWriter__Config.json')).VghLantern__PdfWriter__Config;
const appConfig   = Object.assign({}, mainConfig,
    readJson(path.join(MOD, '02__AppData/Na__PbrMaterials__Config.json')),
    readJson(path.join(MOD, '06__Env3d__ThreeRenderPipeline/Na__Env3d__Config.json')));
const ventConfig  = readJson(path.join(MOD, '02__AppData/VghLantern__AppData__RoofVentRules__Config__.json'));
const recordPath  = path.join(APP, ventConfig.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Source.Source__NodeRecordPath);
const recordText  = fs.readFileSync(recordPath, 'utf8');
const record      = JSON.parse(recordText);
const identity    = record.DetailAssembly__Record__Identity || {};
const stamp       = { ValeId: identity.Identity__ValeId, Status: identity.Identity__Status, ApprovedOn: identity.Identity__ApprovedOn || '',
                      ContentSha256: 'sha256:' + crypto.createHash('sha256').update(recordText).digest('hex'), SchemaVersion: 1 };
const seedLantern = mainConfig.VghLantern__NewProject__SeedLantern__Config.VghLantern__NewProject__SeedLantern__Config__LanternTemplate;
const JSPDF       = path.join(APP, '04__Src__Dependencies__VersionLocked/05__Vendor__JsPdf__v4.1.0/jspdf.umd.js');

const FILES = [
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofPitchCalculator__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__SkeletonSolver__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__SectionLoopBuilder__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__StretchTools__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__BaseFrameAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__InteriorJoineryAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazeBarAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__RidgeAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__HipAssembly__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__HipApexCowl__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__RoofVentPlacement__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazeBarLayout__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__GlazingPanelLayout__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__QuantityTakeoff__.js',
    '02__AppData/VghLantern__AppData__AssetRegistry__.js',
    '02__AppData/VghLantern__AppData__ComponentIndexLoader__.js',
    '02__AppData/VghLantern__AppData__GlazeBarSystemLoader__.js',
    '02__AppData/VghLantern__AppData__GlazeBarSetOutModes__.js',
    '02__AppData/VghLantern__AppData__RoofVentOpenerDiagrams__.js',
    '02__AppData/VghLantern__AppData__BaseFrameSystemLoader__.js',
    '02__AppData/VghLantern__AppData__InteriorJoinerySystemLoader__.js',
    '02__AppData/VghLantern__AppData__RidgeHipDepthTable__.js',
    '02__AppData/VghLantern__AppData__RidgeSystemLoader__.js',
    '02__AppData/VghLantern__AppData__HipSystemLoader__.js',
    '02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js',
    '35__System__SpecificationMode/VghLantern__Specification__DocumentModel__.js',
    '35__System__SpecificationMode/VghLantern__Specification__TakeoffTableRenderer__.js',
    '35__System__SpecificationMode/VghLantern__Specification__ScheduleRenderer__.js',
    '35__System__SpecificationMode/VghLantern__Specification__GlazingSchedule__.js',
    '35__System__SpecificationMode/VghLantern__Specification__GlazingScheduleRenderer__.js',
    '35__System__SpecificationMode/VghLantern__Specification__JobNotes__.js',
    '35__System__SpecificationMode/VghLantern__Specification__SectionManager__.js',
    '45__System__PdfDocumentWriter/VghLantern__PdfWriter__Metadata__.js',
    '45__System__PdfDocumentWriter/VghLantern__PdfWriter__Document__.js',
    '40__System__DocumentPreviewMode/VghLantern__DocPreview__DocumentState__.js',
    '40__System__DocumentPreviewMode/VghLantern__DocPreview__DocIssueHandler__.js',
    '40__System__DocumentPreviewMode/VghLantern__DocPreview__PrintDocumentRenderer__.js',
    '40__System__DocumentPreviewMode/VghLantern__DocPreview__SpecificationPdfPainter__.js'
];

// -- Strict config ------------------------------------------------------------------
const missingKeys = new Set();
const strict = (type, empty) => (block, key, label) => {
    const value = block ? block[key] : undefined;
    const ok = type === 'array' ? Array.isArray(value) : typeof value === type;
    if (!ok) { missingKeys.add(`${label || '?'} -> ${key}`); return empty; }
    return value;
};
const SECTIONS = {
    Specification  : specConfig,
    DocPreview     : docConfig,
    PdfWriter      : writerCfg,
    GlazingOptions : mainConfig.VghLantern__Glazing__Options__Config,
    Terms          : readJson(path.join(MOD, '38__System__TermsAndConditions/Na__Terms__Config.json')).VghLantern__Terms__Config
};
// The terms gate's extra modules, and the committed copies of the files it changed
// (--terms-before <folder>) to show the fault before the fix.
const TERMS_FILES = ['03__AppUtils/VghLantern__AppUtils__DocumentTokens__.js',
                     '38__System__TermsAndConditions/VghLantern__Terms__MarkdownLoader__.js',
                     '38__System__TermsAndConditions/VghLantern__Terms__DocumentModel__.js'];
const termsBefore = arg('--terms-before', null);

// -- The sandbox: the app's modules, jsPDF, and a jsPDF that records what it draws ----
let currentProject = null;
let lastDoc = null;
const written = [];
function makeSandbox(options) {
    options = options || {};
    const sandbox = { console: { log() {}, warn() {}, error: (...a) => console.error('  [app]', ...a) }, Math, JSON, Date, isNaN, isFinite,
                      parseInt, parseFloat, Number, String, Array, Object, Infinity, NaN, Error, Promise, Set, Map, RegExp,
                      setTimeout, clearTimeout, CustomEvent: function() {},
                      TextEncoder: util.TextEncoder, TextDecoder: util.TextDecoder,
                      atob: s => Buffer.from(s, 'base64').toString('binary'),
                      btoa: s => Buffer.from(s, 'binary').toString('base64') };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.navigator = { userAgent: 'node' };
    sandbox.addEventListener = () => {};
    sandbox.dispatchEvent = () => {};
    sandbox.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    sandbox.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
                         createElement: () => ({ style: {}, setAttribute() {}, appendChild() {}, classList: { add() {}, remove() {} } }) };
    sandbox.VghLantern__AppCore__StateManager = {
        VghLantern__StateManager__GetAppConfig      : () => appConfig,
        VghLantern__StateManager__GetCurrentProject : () => currentProject,
        VghLantern__StateManager__GetSolvedSkeleton : () => ({}),
        VghLantern__StateManager__GetState          : () => ({ currentMode: 'DocumentPreview' }),
        VghLantern__StateManager__SetComponentIndex : () => {},
        VghLantern__StateManager__On                : () => {}
    };
    sandbox.VghLantern__AppCore__ConfigLoader = {
        VghLantern__ConfigLoader__GetSection      : name => SECTIONS[name] || null,
        VghLantern__ConfigLoader__GetMergedConfig : () => appConfig,
        VghLantern__ConfigLoader__RequireNumber   : strict('number', 0),
        VghLantern__ConfigLoader__RequireString   : strict('string', ''),
        VghLantern__ConfigLoader__RequireBoolean  : strict('boolean', false),
        VghLantern__ConfigLoader__RequireArray    : strict('array', [])
    };
    sandbox.fetch = (url) => {
        const target = path.join(APP, String(url).split('?')[0]);
        if (!fs.existsSync(target)) return Promise.resolve({ ok: false, status: 404 });
        const text = fs.readFileSync(target, 'utf8');
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(text)), text: () => Promise.resolve(text) });
    };
    vm.createContext(sandbox);
    const failedToLoad = [];
    if (options.fetch) sandbox.fetch = options.fetch(sandbox.fetch);
    FILES.concat(options.extra || []).forEach(rel => {
        const from = (options.overrides && options.overrides[path.basename(rel)]) || path.join(MOD, rel);
        try { vm.runInContext(fs.readFileSync(from, 'utf8'), sandbox, { filename: rel }); }
        catch (e) { failedToLoad.push(`${rel}: ${e.message}`); }
    });
    vm.runInContext(fs.readFileSync(JSPDF, 'utf8'), sandbox, { filename: 'jspdf.umd.js' });

    // The writer makes its document with new window.jspdf.jsPDF(...): hand it a recording
    // proxy, and let save() write the file instead of downloading it.
    const RealJsPdf = sandbox.jspdf.jsPDF;
    sandbox.jspdf = Object.assign({}, sandbox.jspdf, { jsPDF: function(opts) {
        const doc = new RealJsPdf(opts);
        const rec = { page: 1, fontPt: 10, events: [], file: null };
        const proxy = new Proxy(doc, { get(target, key) {
            if (key === '__rec') return rec;
            if (key === 'setFontSize') return function(pt) { rec.fontPt = pt; return target.setFontSize(pt); };
            if (key === 'addPage') return function(...a) { const r = target.addPage(...a); rec.page = target.internal.getNumberOfPages(); return proxy; };
            if (key === 'setPage') return function(p) { rec.page = p; target.setPage(p); return proxy; };
            if (key === 'text') return function(s, x, y, o) {
                const lines = Array.isArray(s) ? s.map(String) : [String(s)];
                lines.forEach((line, k) => rec.events.push({ T: 'text', S: line, X: x, Y: y + k * rec.fontPt * 0.3528 * 1.15, Page: rec.page,
                    Right: !!(o && o.align === 'right'), Centre: !!(o && o.align === 'center'), W: target.getTextWidth(line), H: rec.fontPt * 0.3528 }));
                target.text(s, x, y, o);
                return proxy;
            };
            if (key === 'rect') return function(x, y, w, h, st) { rec.events.push({ T: 'rect', X: x, Y: y, W: w, H: h, Page: rec.page }); target.rect(x, y, w, h, st); return proxy; };
            if (key === 'save') return function(name) {
                lastDoc = proxy;                                          // <-- The document the writer saves, not a measuring one the painter keeps
                if (outDir) { rec.file = path.join(outDir, name); fs.writeFileSync(rec.file, Buffer.from(target.output('arraybuffer'))); }
                return proxy;
            };
            const value = target[key];
            return typeof value === 'function' ? value.bind(target) : value;
        } });
        return proxy;
    } });
    return { sandbox, failedToLoad };
}

let failures = 0, infos = 0;
const results = [];
const check = (caseId, label, ok, detail) => {
    console.log(`${ok ? 'PASS ' : 'FAIL '} ${caseId ? caseId + ' | ' : ''}${label}${detail ? '  ' + detail : ''}`);
    results.push({ Case: caseId, Gate: label, Result: ok ? 'PASS' : 'FAIL', Detail: detail || '' });
    if (!ok) failures++;
};
const info = (caseId, label, detail) => { console.log(`INFO  ${caseId ? caseId + ' | ' : ''}${label}${detail ? '  ' + detail : ''}`); infos++; };

// -- A case as a lantern ------------------------------------------------------------
// The matrix's own lantern blocks when it gives them (case.Lantern), else its dimension
// fields over the new-project seed lantern, so every key a real design has is present.
const clone = o => JSON.parse(JSON.stringify(o));
function lanternOfCase(c) {
    if (c.Lantern && typeof c.Lantern === 'object') {
        const l = clone(seedLantern);
        Object.keys(c.Lantern).forEach(block => { l[block] = Object.assign({}, l[block] || {}, c.Lantern[block]); });
        return l;
    }
    const l = clone(seedLantern);
    const set = (block, key, value) => { if (value === undefined || value === null) return; l[block] = l[block] || {}; l[block][block + '__' + key] = value; };
    set('Lantern__Identity__Config', 'Title', c.Title || c.Id);
    set('Lantern__Identity__Config', 'Reference', c.Id);
    set('Lantern__Form__Config', 'RoofForm', c.RoofForm);
    set('Lantern__Dimensions__Config', 'WidthMm', c.WidthMm);
    set('Lantern__Dimensions__Config', 'DepthMm', c.DepthMm);
    set('Lantern__RoofPitch__Config', 'PitchDegrees', c.PitchDeg);
    set('Lantern__GlazingBars__Config', 'SetOutMode', c.SetOutMode);
    set('Lantern__GlazingBars__Config', 'TargetSpacingMm', c.TargetSpacingMm);
    set('Lantern__GlazingBars__Config', 'TrimOptionId', c.TrimOptionId);
    set('Lantern__GlazingBars__Config', 'HorizontalTransomEnabled', c.Transom);
    set('Lantern__Ventilation__Config', 'OpenerType', c.Opener);
    set('Lantern__Ventilation__Config', 'VentBays', c.Bays);
    set('Lantern__Ventilation__Config', 'VentsPerSide', c.VentsPerSide);
    set('Lantern__Ventilation__Config', 'VentSides', c.VentSides);
    set('Lantern__Ventilation__Config', 'RainSensorAndThermostat', c.Sensors);
    return l;
}
const projectOf = (lantern, id) => ({
    VghLantern__ProjectFile__Metadata: { VghLantern__ProjectFile__Metadata__ProjectCode: 'VENT-MATRIX',
                                         VghLantern__ProjectFile__Metadata__ProjectName: 'Roof Vent Documents ' + id,
                                         VghLantern__ProjectFile__Metadata__ClientName: 'Matrix check' },
    VghLantern__ProjectFile__GlobalSettings: {},
    VghLantern__ProjectFile__Lanterns: [lantern]
});

// The cases: the matrix's visual set (or every case with --all), else the dry-run set.
function loadCases() {
    if (!casesPath) {
        return [
            { Id: 'DRY-01', Title: 'No Vent 3000 x 2000', WidthMm: 3000, DepthMm: 2000, Opener: 'none' },
            { Id: 'DRY-02', Title: 'ETR 3000 x 2000 Default', WidthMm: 3000, DepthMm: 2000, Opener: 'etr', Bays: 3 },
            { Id: 'DRY-03', Title: 'ETR 2900 x 2000 Two Bays', WidthMm: 2900, DepthMm: 2000, Opener: 'etr', Bays: 2 },
            { Id: 'DRY-04', Title: 'Manual 4400 x 2000 Front', WidthMm: 4400, DepthMm: 2000, Opener: 'manual', Bays: 2, VentSides: 'front' },
            { Id: 'DRY-05', Title: 'ETR 6000 x 2500 Two Per Side', WidthMm: 6000, DepthMm: 2500, Opener: 'etr', Bays: 2, VentsPerSide: 2 },
            { Id: 'DRY-06', Title: 'Manual 2000 x 4400 Deeper', WidthMm: 2000, DepthMm: 4400, Opener: 'manual', Bays: 2 },
            { Id: 'DRY-07', Title: 'ETR Pyramid 3000 x 3000', WidthMm: 3000, DepthMm: 3000, RoofForm: 'Pyramid', Opener: 'etr', Bays: 2 },
            { Id: 'DRY-08', Title: 'ETR Mode02 4000 x 2500 at 12', WidthMm: 4000, DepthMm: 2500, SetOutMode: 'Mode02', PitchDeg: 12, Opener: 'etr', Bays: 2 },
            { Id: 'DRY-09', Title: 'Manual 90 mm Trim at 40', WidthMm: 4000, DepthMm: 2500, TrimOptionId: '45_2032', PitchDeg: 40, Opener: 'manual', Bays: 3 },
            { Id: 'DRY-10', Title: 'ETR Refused Too Narrow', WidthMm: 1600, DepthMm: 1200, Opener: 'etr', Bays: 3 },
            { Id: 'DRY-11', Title: 'Manual 7000 x 2400 Two Per Side', WidthMm: 7000, DepthMm: 2400, Opener: 'manual', Bays: 2, VentsPerSide: 2 }
        ];
    }
    const raw = readJson(casesPath);

    // VentPlacement's MATRIX__FullTest__Cases__.json (09-Dec-2026): Matrix__Cases keyed by
    // CaseId, the visual set by id in Matrix__VisualSet.CaseIds, and the solve's own
    // outcome per case (Placed, Refused, NoVent, PyramidNoVent) with each vent's id,
    // bays and width. Read into this harness's own case fields; RainSensorAndThermostat
    // is on for every case (its Meta note).
    if (raw && Array.isArray(raw.Matrix__Cases)) {
        const visual = new Set(((raw.Matrix__VisualSet || {}).CaseIds) || []);
        const shapes = {};
        (raw.Matrix__Shapes || []).forEach(s => { shapes[s.Id] = s; });
        const ordered = allCases ? raw.Matrix__Cases
            : ((raw.Matrix__VisualSet || {}).CaseIds || []).map(id => raw.Matrix__Cases.find(c => c.CaseId === id)).filter(Boolean);
        return ordered.filter(c => (allCases || visual.has(c.CaseId)) && (!placedOnly || c.Outcome === 'Placed')).map(c => ({
            Id: c.CaseId, Title: (shapes[c.ShapeId] ? shapes[c.ShapeId].Name + ' ' : '') + c.CaseId,
            WidthMm: c.WidthMm, DepthMm: c.DepthMm, PitchDeg: c.PitchDeg, SetOutMode: c.SetOutMode,
            TargetSpacingMm: c.SpacingMm, TrimOptionId: c.TrimOptionId, Transom: c.TransomEnabled,
            Opener: c.Opener, Bays: c.BaysAsked, VentsPerSide: c.VentsPerSide, VentSides: c.VentSides, Sensors: 'on',
            ExpectRefusal: c.Outcome === 'Refused', Errors: c.Errors, Outcome: c.Outcome,
            Expected: { VentIds: (c.Vents || []).map(v => v.Id), VentWidthsMm: (c.Vents || []).map(v => v.WidthMm),
                        VentBays: (c.Vents || []).map(v => v.Bays), BayWidthsMm: (c.Vents || []).map(v => v.BayWidthsMm || null) },
            MatrixSignature: c.Signature
        }));
    }

    const list = Array.isArray(raw) ? raw : (raw.Cases || raw.VisualSet || Object.values(raw).find(Array.isArray) || []);
    return list.filter(c => allCases || c.Visual === true || c.VisualSet === true || c.IsVisual === true);
}

// -- The PDF tables: which table a text belongs to, and is it inside its column -----
const PAD = docConfig.VghLantern__DocPreview__Config__Pdf.TableCellPaddingMm;
const tableCfg = specConfig.VghLantern__Specification__Config__Tables;
function tablesFor(bodyWidthMm, marginMm, glazingColumns, glazingPad) {
    const tables = ['ScheduleColumns', 'ComponentColumns', 'LinearColumns', 'AggregateLinearColumns', 'CuttingListColumns', 'AreaColumns'].map(name => {
        const columns = tableCfg[name];
        const weights = columns.map(c => (typeof c.Weight === 'number' && c.Weight > 0) ? c.Weight : 1);
        const unit = bodyWidthMm / weights.reduce((a, b) => a + b, 0);
        let before = 0;
        const cells = columns.map((c, i) => {
            const left = marginMm + (before * unit), width = weights[i] * unit;
            before += weights[i];
            return { Key: c.Key, Label: c.Label || c.Key, Right: c.Align === 'right', Left: left, Width: width };
        });
        return { Name: name, Cells: cells, Pad: PAD, Signature: cells.map(c => c.Label).join('').replace(/\s/g, '') };
    });
    if (glazingColumns) {
        let left = marginMm;
        const cells = glazingColumns.map(c => { const cell = { Key: c.Key, Label: c.Label || '', Right: c.Align === 'right', Left: left, Width: c.WidthMm }; left += c.WidthMm; return cell; });
        tables.push({ Name: 'GlazingColumns', Cells: cells, Pad: glazingPad, Signature: cells.map(c => c.Label).join('').replace(/\s/g, '') });
    }
    return tables;
}
const near = (a, b) => Math.abs(a - b) < 1e-6;
function walkTables(rec, tables, spanning) {
    const ev = rec.events;
    const spans = new Set(spanning || []);   // <-- Texts drawn across columns by design (the glazing total's label)
    const out = { Cells: 0, Overflows: [], IntoPadding: [], Orphans: [], Tables: [], CellTexts: new Set(), BrokenWords: [] };
    let table = null, headerPage = 0;
    for (let i = 0; i < ev.length; i++) {
        const e = ev[i];
        if (e.T === 'rect') {
            for (const t of tables) {
                let acc = '', j = i + 1;
                while (j < ev.length && ev[j].T === 'text' && acc.length < t.Signature.length) { acc += ev[j].S.replace(/\s/g, ''); j++; }
                if (acc === t.Signature) {
                    table = t; headerPage = e.Page; out.Tables.push(`${t.Name}@p${e.Page}`);
                    const words = new Set(t.Cells.map(cell => cell.Label).join(' ').split(/\s+/));
                    for (let k = i + 1; k < j; k++) {
                        ev[k].Header = true;
                        const broken = ev[k].S.split(/\s+/).filter(w => w && !words.has(w));
                        if (broken.length) out.BrokenWords.push(`${t.Name} header p${ev[k].Page} "${ev[k].S}"`);
                    }
                    break;
                }
            }
            continue;
        }
        if (!table || e.T !== 'text') continue;
        if (spans.has(e.S)) {
            const first = table.Cells[0], last = table.Cells[table.Cells.length - 1];
            const from = e.Right ? e.X - e.W : e.X, to = e.Right ? e.X : e.X + e.W;
            if (from < first.Left + table.Pad - 1e-6 || to > last.Left + last.Width - table.Pad + 1e-6) out.Overflows.push(`${table.Name} p${e.Page} "${e.S}" outside the table`);
            continue;
        }
        const c =table.Cells.findIndex(cell => cell.Right ? near(e.X, cell.Left + cell.Width - table.Pad) : near(e.X, cell.Left + table.Pad));
        if (c < 0) continue;
        const cell = table.Cells[c];
        const from = e.Right ? e.X - e.W : e.X, to = e.Right ? e.X : e.X + e.W;
        out.Cells++;
        out.CellTexts.add(i);
        if (from < cell.Left - 1e-6 || to > cell.Left + cell.Width + 1e-6) {
            out.Overflows.push(`${table.Name}.${cell.Key} p${e.Page} "${e.S}" ${from.toFixed(1)} to ${to.toFixed(1)} mm, cell ${cell.Left.toFixed(1)} to ${(cell.Left + cell.Width).toFixed(1)}`);
        } else if (from < cell.Left + table.Pad - 1e-6 || to > cell.Left + cell.Width - table.Pad + 1e-6) {
            out.IntoPadding.push(`${table.Name}.${cell.Key} p${e.Page} "${e.S}"`);
        }
        if (!e.Header && e.Page !== headerPage) out.Orphans.push(`${table.Name}.${cell.Key} "${e.S}" on page ${e.Page}, header on ${headerPage}`);
    }
    return out;
}

// Anywhere on any page: inside the page body, above the footer, and never on another text.
function pageChecks(rec, page, footer) {
    const texts = rec.events.filter(e => e.T === 'text');
    const outside = [], overlaps = [];
    const footerTop = page.HeightMm - footer.InsetYMm - footer.FontSizePt * 0.3528 - 1;
    texts.forEach(e => {
        const from = e.Right ? e.X - e.W : (e.Centre ? e.X - e.W / 2 : e.X), to = from + e.W;
        e.Box = { L: from, R: to, T: e.Y - e.H * 0.8, B: e.Y + e.H * 0.25 };
        const isFooter = e.Y > footerTop + 1e-6 && (e.S === footer.FooterText || /^Page \d+ of \d+$/.test(e.S));
        e.IsFooter = isFooter;
        if (from < page.MarginMm - 0.5 || to > page.WidthMm - page.MarginMm + 0.5) outside.push(`p${e.Page} "${e.S}" ${from.toFixed(1)} to ${to.toFixed(1)} mm`);
        if (!isFooter && e.Box.B > footerTop) outside.push(`p${e.Page} "${e.S}" baseline ${e.Y.toFixed(1)} mm, into the footer (${footerTop.toFixed(1)})`);
        if (e.Box.T < 0) outside.push(`p${e.Page} "${e.S}" above the page`);
    });
    for (let i = 0; i < texts.length; i++) {
        for (let j = i + 1; j < texts.length; j++) {
            const a = texts[i], b = texts[j];
            if (a.Page !== b.Page || !a.S.trim() || !b.S.trim()) continue;
            const ox = Math.min(a.Box.R, b.Box.R) - Math.max(a.Box.L, b.Box.L);
            const oy = Math.min(a.Box.B, b.Box.B) - Math.max(a.Box.T, b.Box.T);
            if (ox > 0.3 && oy > 0.3 * Math.min(a.H, b.H)) overlaps.push(`p${a.Page} "${a.S}" on "${b.S}"`);
        }
    }
    return { outside, overlaps, pages: Math.max(0, ...rec.events.map(e => e.Page)) };
}

// -- The width a vent line shows: the agreed field ------------------------------------
function ventWidth(vent) {
    const parts = widthField.split('.');
    let v = parts[0] === 'Vent' ? vent : (parts[0] === 'DetailParams' ? vent.DetailParams : vent);
    for (let i = 1; i < parts.length; i++) v = v == null ? undefined : v[parts[i]];
    return Number(v);
}

// -- TERMS: an export from Preview and Send never fails on a terms library that is served --
// The VALIDATOR saw "The standard terms library could not be read" block one export in
// four with every file served 200, from Preview and Send without a visit to Client
// Document. Replayed here: the terms files are served after a delay, the mode opens
// (the view state is built) and the export's issue check runs at once, then again once
// the files have had time to land; and with one file truly missing.
async function termsGate(label, overrides) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const run = async (missing) => {
        const { sandbox } = makeSandbox({ extra: TERMS_FILES, overrides,
            fetch: inner => url => /07__Data__TermsAndConditionsLibrary/.test(String(url))
                ? sleep(40).then(() => missing && String(url).indexOf(missing) >= 0 ? { ok: false, status: 404 } : inner(url))
                : inner(url) });
        currentProject = projectOf(lanternOfCase({ Id: 'TERMS', WidthMm: 3000, DepthMm: 2000, Opener: 'none' }), 'TERMS');
        const State = sandbox.VghLantern__DocPreview__DocumentState, Issues = sandbox.VghLantern__DocPreview__DocIssueHandler;
        const say = () => { const list = Issues.VghLantern__DocPreview__DocIssueHandler__Collect().filter(i => /terms library/i.test(i.Message));
                            return { blocked: Issues.VghLantern__DocPreview__DocIssueHandler__IsExportBlocked(), text: list.map(i => i.Severity + ': ' + i.Message).join(' | ') }; };
        State.VghLantern__DocPreview__DocumentState__GetViewState();                // <-- Preview and Send opens
        const atOnce = say();
        await sleep(400);
        return { atOnce, landed: say() };
    };
    const served = await run(null);
    const gone   = await run('VghLantern__Terms__02__Payment__.txt');
    console.log(`
== TERMS ${label}
   at once: ${served.atOnce.blocked ? 'BLOCKED' : 'clear'} ${served.atOnce.text}
   landed:  ${served.landed.blocked ? 'BLOCKED' : 'clear'} ${served.landed.text}
   one file missing: ${gone.landed.blocked ? 'BLOCKED' : 'clear'} ${gone.landed.text}`);
    return { served, gone };
}

(async () => {
    if (outDir) fs.mkdirSync(outDir, { recursive: true });
    if (termsBefore) {
        const o = {}; fs.readdirSync(termsBefore).forEach(f => { o[f] = path.join(termsBefore, f); });
        await termsGate('BEFORE (the committed files)', o);
    }
    {
        const t = await termsGate('NOW', null);
        check('', 'TERMS a served library never reads as missing, at once or after it lands', !/could not be read/.test(t.served.atOnce.text + t.served.landed.text), t.served.atOnce.text || 'no terms issue');
        check('', 'TERMS once the files land the export is not held by the terms', !t.served.landed.blocked && !t.served.landed.text, t.served.landed.text || 'clear');
        check('', 'TERMS a file not yet read holds the export as loading, never prints the terms empty', !t.served.atOnce.text || (t.served.atOnce.blocked && /still loading/.test(t.served.atOnce.text)), t.served.atOnce.text || 'already landed');
        check('', 'TERMS a file truly missing still blocks as could not be read, naming it', t.gone.landed.blocked && /could not be read[\s\S]*Payment/.test(t.gone.landed.text), t.gone.landed.text);
    }
    const { sandbox: sb, failedToLoad } = makeSandbox();
    check('', 'Every module loads', failedToLoad.length === 0, failedToLoad.join('; '));
    // Every index is waited for whatever happens to the others: a first case solved
    // before the glaze bar index lands has no bar parts and an empty cutting list.
    const loads = await Promise.allSettled([
        sb.VghLantern__AppData__GlazeBarSystemLoader.VghLantern__GlazeBarSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__BaseFrameSystemLoader.VghLantern__BaseFrameSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__RidgeSystemLoader.VghLantern__RidgeSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__HipSystemLoader.VghLantern__HipSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__InteriorJoinerySystemLoader && sb.VghLantern__AppData__InteriorJoinerySystemLoader.VghLantern__InteriorJoinerySystemLoader__LoadIndex
            ? sb.VghLantern__AppData__InteriorJoinerySystemLoader.VghLantern__InteriorJoinerySystemLoader__LoadIndex() : null,
        sb.VghLantern__AppData__ComponentIndexLoader && sb.VghLantern__AppData__ComponentIndexLoader.VghLantern__ComponentIndexLoader__LoadIndex
            ? sb.VghLantern__AppData__ComponentIndexLoader.VghLantern__ComponentIndexLoader__LoadIndex() : null
    ].filter(Boolean));
    const loadErrors = loads.filter(r => r.status === 'rejected').map(r => r.reason && r.reason.message);
    check('', 'The system indexes load', loadErrors.length === 0, loadErrors.join('; ') || `${loads.length} indexes`);
    const rules = sb.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__UseRecord(record, ventConfig, stamp);
    check('', 'The vent rules load from the 44_3001 record', !!rules, `${stamp.ValeId} ${stamp.Status} record ${record.DetailAssembly__Record__Meta.Meta__Version}`);

    const Placement = sb.VghLantern__Geometry__RoofVentPlacement;
    const Solver    = sb.VghLantern__Geometry__SkeletonSolver;
    const Bars      = sb.VghLantern__Geometry__GlazeBarLayout;
    const Layout    = sb.VghLantern__Geometry__GlazingPanelLayout;
    const SpecModel = sb.VghLantern__Specification__DocumentModel;
    const Glazing   = sb.VghLantern__Specification__GlazingSchedule;
    const GRender   = sb.VghLantern__Specification__GlazingScheduleRenderer;
    const DocState  = sb.VghLantern__DocPreview__DocumentState;
    const Painter   = sb.VghLantern__DocPreview__SpecificationPdfPainter;
    const Writer    = sb.VghLantern__PdfWriter__Document;
    const footer    = writerCfg.VghLantern__PdfWriter__Config__Footer;
    const sensorRefs = rules && rules.SensorAndControl;

    // --project-ridge: one project of several lanterns, the project sheet's merged ridge cut rows printed
    // (D43: a cut-back may reorder T01 and T02 across lanterns, but a datum length must never sit beside a
    // cut length). Gable is not solved yet and degrades to a hipped solve with a warning: it is included so
    // the sheet shows what a gabled lantern gives today.
    if (process.argv.indexOf('--project-ridge') > 0) {
        const parts = [
            { Id: 'PRJ-A', Title: 'Hipped 3000 x 2000 at 22.5', WidthMm: 3000, DepthMm: 2000, PitchDeg: 22.5, Opener: 'none' },
            { Id: 'PRJ-B', Title: 'Gable 2900 x 2000 at 22.5',  WidthMm: 2900, DepthMm: 2000, PitchDeg: 22.5, RoofForm: 'Gable', Opener: 'none' },
            { Id: 'PRJ-C', Title: 'Hipped 2950 x 2000 at 30',   WidthMm: 2950, DepthMm: 2000, PitchDeg: 30,   Opener: 'none' },
            { Id: 'PRJ-D', Title: 'Hipped 3060 x 2000 at 15',   WidthMm: 3060, DepthMm: 2000, PitchDeg: 15,   Opener: 'none' }
        ];
        const lanterns = parts.map(lanternOfCase);
        const project = projectOf(lanterns[0], 'PRJ-RIDGE');
        project.VghLantern__ProjectFile__Lanterns = lanterns;
        currentProject = project;
        const model = SpecModel.VghLantern__Specification__DocumentModel__Build(project);
        model.Lanterns.forEach((e, i) => {
            const sk = Solver.VghLantern__SkeletonSolver__Solve(lanterns[i]);
            const ridge = (sk.Members || []).filter(m => m.Role === 'ridge').map(m => Math.round(m.LengthMm));
            console.log('LANTERN', parts[i].Id, parts[i].Title, 'ridge datum', ridge.join(',') || '-', 'warnings', (sk.Warnings || []).length);
            (e.Takeoff.CuttingList || []).filter(r => /^ridge__/.test(r.SectionKey || '')).forEach(r =>
                console.log('  LANTERNCUT', parts[i].Id, r.SectionKey, r.TypeRef, r.CutLengthMm, r.CountEach));
        });
        const agg = model.Aggregate;
        if (!agg) { console.log('NO PROJECT AGGREGATE'); process.exit(1); }
        agg.CuttingList.filter(r => /^ridge__/.test(r.SectionKey || '')).forEach(r =>
            console.log('PROJECTCUT', r.SectionKey, r.TypeRef, r.CutLengthMm, r.CountTotal));
        process.exit(0);
    }

    const cases = loadCases().filter(c => !onlyId || c.Id === onlyId || c.CaseId === onlyId);
    check('', 'Cases to run', cases.length > 0, `${cases.length} case(s) from ${casesPath ? path.basename(casesPath) + (allCases ? ' (all)' : ' (visual set)') : 'the dry-run set'}; width field ${widthField}; paper ${papers.join(', ')}`);

    for (const c of cases) {
        const id = String(c.Id || c.CaseId);
        const lantern = lanternOfCase(c);
        currentProject = projectOf(lantern, id);

        // -- The solve, as every document reads it -------------------------------
        const skeleton = Solver.VghLantern__SkeletonSolver__Solve(lantern);
        const barSet   = Bars.VghLantern__GlazeBarLayout__Layout(skeleton, lantern);
        const panelSet = Layout.VghLantern__GlazingPanelLayout__Layout(skeleton, barSet, lantern);
        const requested = Placement.VghLantern__RoofVentPlacement__IsVentRequested(lantern);
        const solve    = requested ? Placement.VghLantern__RoofVentPlacement__Solve(lantern, skeleton, barSet) : null;
        const vents    = (solve && solve.Enabled && Array.isArray(solve.Vents)) ? solve.Vents : [];
        const model    = SpecModel.VghLantern__Specification__DocumentModel__Build(currentProject);
        const entry    = model && model.Lanterns && model.Lanterns[0];
        if (!entry || !entry.Takeoff) { check(id, 'The specification model builds', false, 'no lantern entry'); continue; }
        const takeoff  = entry.Takeoff;
        if (process.argv.indexOf('--dump') > 0) {
            const pv = panelSet.Panels.find(p => p.UnderVentId) || panelSet.Panels[0];
            console.log('PANEL', JSON.stringify(pv).slice(0, 1500));
            console.log('BAR', JSON.stringify(barSet.Bars.find(b => b.VentId) || barSet.Bars[0]).slice(0, 900));
            const core = takeoff.Linear.find(r => r.Key === 'glazeBar__core');
            console.log('CORE', JSON.stringify(core).slice(0, 1500));
            console.log('CUTROW', JSON.stringify(takeoff.CuttingList[0]).slice(0, 600));
        }
        // --ridge-rows: one line per ridge row (takeoff and cutting list), for the D43 before and after list.
        if (process.argv.indexOf('--ridge-rows') > 0) {
            takeoff.Linear.filter(r => /^(ridge|hip)__/.test(r.Key)).forEach(r =>
                console.log('RIDGEROW', id, r.Key, r.RunMmEach, r.MemberCount));
            (takeoff.CuttingList || []).filter(r => /^(ridge|hip)__/.test(r.Key || '')).forEach(r =>
                console.log('RIDGECUT', id, r.Key, r.CutLengthMm, r.CountEach));
        }
        const comps    = takeoff.Components;
        const ventRows = comps.filter(r => /^roofVent__/.test(r.Key));
        const sensRows = comps.filter(r => /^roofVent(RainSensor|Thermostat|SensorAndControl)/.test(r.Key));
        const qty      = takeoff.Meta.Quantity;
        const expectedRefusal = c.ExpectRefusal === true || (Array.isArray(c.Errors) && c.Errors.length > 0) || !!c.ErrorCode;
        const summary  = vents.map(v => `${v.Id} ${v.Bays}b ${ventWidth(v).toFixed(1)}`).join(', ') || (requested ? 'refused: ' + ((solve && solve.Errors || []).map(e => e.Code || e).join(',')) : 'no vent');
        console.log(`\n== ${id} ${c.Title || ''} (${summary})`);

        // -- ITEMS ---------------------------------------------------------------
        check(id, 'ITEMS one Roof Vent line per placed vent, coded ' + stamp.ValeId,
              ventRows.length === vents.length && ventRows.every(r => r.ComponentId === stamp.ValeId && r.CountEach === 1 && r.CountTotal === qty),
              `${ventRows.length} line(s) for ${vents.length} vent(s)`);
        const labelsOk = vents.every((v, i) => ventRows[i] && ventRows[i].VentId === v.Id &&
              ventRows[i].Label === 'Roof Vent ' + v.Id + (v.Side ? ', ' + v.Side.charAt(0).toUpperCase() + v.Side.slice(1) : ''));
        check(id, 'ITEMS each line labelled with its vent id and the side the solve used', labelsOk,
              ventRows.map(r => r.Label).join(' | '));
        const sensorsWanted = vents.some(v => v.DetailParams && v.DetailParams.ShowSensorsAndControl === 'on');
        const sensorsOk = sensorsWanted
            ? sensRows.length === 2 && sensorRefs && sensRows.some(r => r.ComponentId === sensorRefs.RainSensor.ValeId && r.CountTotal === qty)
                                                  && sensRows.some(r => r.ComponentId === sensorRefs.Thermostat.ValeId && r.CountTotal === qty)
            : sensRows.length === 0;
        check(id, `ITEMS rain sensor and thermostat ${sensorsWanted ? 'once each, coded from the rules' : 'absent'}`, sensorsOk,
              sensRows.map(r => `${r.ComponentId} ${r.ComponentName}`).join(' | ') || 'none');
        const openerName = vents.length ? ventRows[0] && ventRows[0].VentOpenerName : '';
        const ventsText = entry.Takeoff.Meta.RoofVentsText;
        const scheduleRow = (model.ScheduleRows || [])[0] || {};
        check(id, 'ITEMS the schedule\'s Roof Vents value', vents.length ? (ventsText === `${vents.length} x ${openerName}` && scheduleRow.RoofVents === ventsText)
                                                                       : (ventsText === '-' && scheduleRow.RoofVents === '-'),
              `"${scheduleRow.RoofVents}"`);
        if (requested && !vents.length) {
            const warned = (takeoff.Warnings || []).concat(model.Warnings || []).some(w => /vent/i.test(w));
            check(id, 'ITEMS a refused vent lists nothing and says why', ventRows.length === 0 && warned,
                  (takeoff.Warnings || []).filter(w => /vent/i.test(w)).join(' | ').slice(0, 200));
        }
        if (expectedRefusal) check(id, 'ITEMS the case the matrix marks as refused is refused', requested && vents.length === 0, summary);
        if (c.Expected && Array.isArray(c.Expected.VentIds)) {
            const got  = vents.map(v => `${v.Id}/${v.Bays}`).join(' ');
            const want = c.Expected.VentIds.map((v, i) => `${v}/${c.Expected.VentBays[i]}`).join(' ');
            check(id, 'ITEMS the vents the documents list are the matrix\'s (id and bays)', got === want, `documents "${got}", matrix "${want}" (${c.Outcome})`);
        }

        // -- WIDTHS --------------------------------------------------------------
        if (vents.length) {
            const bad = [];
            vents.forEach((v, i) => {
                const r = ventRows[i]; if (!r) return;
                const w = Math.round(ventWidth(v));
                const bays = Number(v.Bays);
                const want = `, ${bays} ${bays === 1 ? 'Bay' : 'Bays'}, ${w} mm`;
                if (r.ComponentName.indexOf(want) < 0) bad.push(`${v.Id}: "${r.ComponentName}" wants "${want}"`);
                const bw = (v.DetailParams && v.DetailParams.BayWidthsMm) || v.BayWidthsMm;
                if (Array.isArray(bw)) {
                    const sum = bw.reduce((a, b) => a + Number(b), 0);
                    if (Math.abs(sum - ventWidth(v)) > 0.05) bad.push(`${v.Id}: bay widths ${bw.join('+')} = ${sum.toFixed(2)} against ${ventWidth(v).toFixed(2)}`);
                    if (bw.length !== bays) bad.push(`${v.Id}: ${bw.length} bay widths for ${bays} bays`);
                }
                if (c.Expected && Array.isArray(c.Expected.VentWidthsMm) && c.Expected.VentWidthsMm[i] != null
                    && Math.abs(Number(c.Expected.VentWidthsMm[i]) - ventWidth(v)) > 0.5) bad.push(`${v.Id}: matrix expects ${c.Expected.VentWidthsMm[i]}`);
                const wantBays = c.Expected && c.Expected.BayWidthsMm && c.Expected.BayWidthsMm[i];
                if (Array.isArray(wantBays) && Array.isArray(bw) && (wantBays.length !== bw.length || wantBays.some((w, k) => Math.abs(Number(w) - Number(bw[k])) > 0.05)))
                    bad.push(`${v.Id}: bay widths ${bw.join('+')}, matrix ${wantBays.join('+')}`);
            });
            check(id, 'WIDTHS each line names its bays and its width (' + widthField + ')', bad.length === 0,
                  bad.join('; ') || ventRows.map(r => r.ComponentName).join(' | '));
        }

        // -- PANES ---------------------------------------------------------------
        const schedule = Glazing.VghLantern__Specification__GlazingSchedule__ForLanternIndex(0);
        const panels = panelSet ? panelSet.Panels : [];
        const under = panels.filter(p => p.UnderVentId);
        const beside = panels.filter(p => p.BesideVentId);
        const qtySum = (schedule.Rows || []).reduce((a, r) => a + Number(r.Quantity || 0), 0);
        check(id, 'PANES the schedule lists every pane the layout has', schedule.IsValid && schedule.PanelCount === panels.length && qtySum === panels.length,
              `${panels.length} panes, ${schedule.Rows.length} types, quantities add to ${qtySum}`);
        if (vents.length) {
            const bad = [];
            const types = panelSet.Types || [];
            vents.forEach(v => {
                const mine = under.filter(p => p.UnderVentId === v.Id);
                if (!mine.length && !v.IntoEaves) bad.push(`${v.Id}: no shortened pane under it`);
            });
            under.forEach(p => {
                const type = types.find(t => (t.PanelIds || []).indexOf(p.Id) >= 0);
                if (!type) { bad.push(`pane ${p.Id} (under ${p.UnderVentId}) in no type`); return; }
                const mixed = (type.PanelIds || []).map(pid => panels.find(q => q.Id === pid)).filter(q => q && !q.UnderVentId);
                if (mixed.length) bad.push(`type ${type.Code} mixes the shortened pane ${p.Id} with ${mixed.length} full pane(s)`);
                const full = panels.filter(q => !q.UnderVentId && !q.BesideVentId && q.FaceIndex === p.FaceIndex && q.SlopeKey === p.SlopeKey);
                const fullLen = Math.max(0, ...full.map(q => Number(q.LengthMm) || 0));
                if (fullLen && !(Number(p.LengthMm) < fullLen - 1)) bad.push(`pane ${p.Id} ${Number(p.LengthMm).toFixed(0)} is not shorter than its face's full panes (${fullLen.toFixed(0)})`);
                const row = (schedule.Rows || []).find(r => r.Code === type.Code);
                if (!row) bad.push(`type ${type.Code} missing from the schedule`);
            });
            check(id, 'PANES every pane under a vent is shortened, in a type of its own, and scheduled', bad.length === 0,
                  bad.slice(0, 4).join('; ') || `${under.length} shortened pane(s) in ${new Set(under.map(p => (types.find(t => (t.PanelIds || []).indexOf(p.Id) >= 0) || {}).Code)).size} type(s); ${beside.length} full-height pane(s) beside a vent edge`);
        } else {
            check(id, 'PANES no pane under or beside a vent', under.length === 0 && beside.length === 0, `${under.length} under, ${beside.length} beside`);
        }

        // -- CUTTING -------------------------------------------------------------
        const allBars = (barSet && barSet.Bars) || [];
        const nonTransom = allBars.filter(b => b && b.Role !== 'transom');
        const lin = takeoff.Linear;
        const cutBad = [];
        ['core', 'cap', 'trim'].forEach(part => {
            const rows = lin.filter(r => r.Key === 'glazeBar__' + part || r.Key.indexOf('glazeBar__' + part + '__') === 0);
            const members = rows.reduce((a, r) => a + r.MemberCount, 0);
            if (rows.length && members !== nonTransom.filter(b => (Number(b.LengthMm) || 0) > 0).length && members !== nonTransom.length)
                cutBad.push(`${part}: rows hold ${members} bars, the layout has ${nonTransom.length}`);
        });
        lin.filter(r => Array.isArray(r.CutTypes)).forEach(r => {
            const n = r.CutTypes.reduce((a, t) => a + t.CountEach, 0);
            if (n !== r.MemberCount) cutBad.push(`${r.Key}: cuts add to ${n}, ${r.MemberCount} members`);
        });
        const trimOverride = new Set(nonTransom.filter(b => b.TrimProfileId).map(b => String(b.TrimProfileId)));
        const lanternTrim = lantern.Lantern__GlazingBars__Config.Lantern__GlazingBars__Config__TrimOptionId;
        trimOverride.delete(lanternTrim);
        trimOverride.forEach(asset => {
            const row = lin.find(r => r.Key === 'glazeBar__trim__' + asset);
            const n = nonTransom.filter(b => String(b.TrimProfileId) === asset).length;
            if (!row) cutBad.push(`no trim row for the vent bars' ${asset}`);
            else if (row.MemberCount !== n) cutBad.push(`trim ${asset}: ${row.MemberCount} listed, ${n} bars carry it`);
        });
        const cutRows = takeoff.CuttingList;
        const cutCount = cutRows.reduce((a, r) => a + r.CountEach, 0);
        const linCount = lin.filter(r => Array.isArray(r.CutTypes)).reduce((a, r) => a + r.CutTypes.reduce((b, t) => b + t.CountEach, 0), 0);
        if (cutCount !== linCount) cutBad.push(`cutting list ${cutCount} pieces, sections ${linCount}`);
        if (!cutRows.length || !lin.some(r => r.Key === 'glazeBar__core')) cutBad.push(`the cutting list is empty or has no glaze bars (${cutRows.length} rows)`);
        check(id, 'CUTTING every bar once, every cut counted' + (trimOverride.size ? ', the vent bars\' own trim listed' : ''), cutBad.length === 0,
              cutBad.slice(0, 4).join('; ') || `${cutRows.length} cut rows, ${cutCount} pieces${trimOverride.size ? '; vent trim ' + [...trimOverride].join(',') : ''}`);

        // -- CUT LENGTHS: core and cap recomputed from the solved bars ------------------
        // Each bar is cut at its own length plus its eaves extension (BaseFrameAssembly)
        // and, for the aluminium core meeting the ridge, its ridge plumb-cut long-point
        // delta (GlazeBarAssembly), rounded to the mm.
        const Frame = sb.VghLantern__Geometry__BaseFrameAssembly;
        const BarAsm = sb.VghLantern__Geometry__GlazeBarAssembly;
        const eavesLevel = (skeleton.Meta || {}).EavesLevelMm;
        const lenBad = [];
        ['core', 'cap'].forEach(part => {
            const row = lin.find(r => r.Key === 'glazeBar__' + part);
            if (!row) { lenBad.push(`no ${part} row`); return; }
            const want = {};
            nonTransom.forEach(b => {
                const ridgeDelta = (BarAsm && typeof BarAsm.VghLantern__GlazeBarAssembly__RidgePlumbLengthDeltaMm === 'function')
                    ? BarAsm.VghLantern__GlazeBarAssembly__RidgePlumbLengthDeltaMm(part, b)
                    : 0;
                const L = (Number(b.LengthMm) || 0) + Frame.VghLantern__BaseFrameAssembly__PartLengthDeltaMm(part, b, eavesLevel, 0) + ridgeDelta;
                if ((Number(b.LengthMm) || 0) <= 0) return;
                const k = Math.round(L); want[k] = (want[k] || 0) + 1;
            });
            const got = {};
            (row.CutTypes || []).forEach(t => { got[t.LengthMm] = (got[t.LengthMm] || 0) + t.CountEach; });
            const keys = new Set(Object.keys(want).concat(Object.keys(got)));
            keys.forEach(k => { if ((want[k] || 0) !== (got[k] || 0)) lenBad.push(`${part} ${k} mm: solve ${want[k] || 0}, listed ${got[k] || 0}`); });
        });
        check(id, 'CUT LENGTHS every core and cap cut matches a solved bar (length plus eaves and ridge cuts)', lenBad.length === 0,
              lenBad.slice(0, 4).join('; ') || `${nonTransom.length} bars`);

        // -- MIN PANE: no pane narrower than the glaze bar layout's own minimum ---------
        const minPane = Bars.VGHLANTERN__GLAZEBAR__MIN_PANE_WIDTH_MM;
        const paneW = p => { const xs = (p.Outline2d || []).map(q => q.x); return xs.length ? Math.max(...xs) - Math.min(...xs) : 0; };
        const narrow = panels.filter(p => paneW(p) < minPane - 0.5);
        const widths = panels.map(paneW);
        check(id, `MIN PANE every pane at least ${minPane} mm wide`, typeof minPane === 'number' && narrow.length === 0,
              narrow.slice(0, 4).map(p => `${p.Id} ${p.Code} ${paneW(p).toFixed(1)}${p.UnderVentId ? ' under ' + p.UnderVentId : ''}`).join('; ')
              || `narrowest ${widths.length ? Math.min(...widths).toFixed(1) : '-'} mm`);

        // -- The PDF pack's table pages, through the app's own writer ----------------
        if (!noPdf)
        for (const paper of papers) {
            DocState.VghLantern__DocPreview__DocumentState__SetPaperSize(paper);
            const page = DocState.VghLantern__DocPreview__DocumentState__DescribePage();
            const viewState = DocState.VghLantern__DocPreview__DocumentState__GetViewState
                ? DocState.VghLantern__DocPreview__DocumentState__GetViewState()
                : { ShowComponentSchedule: true, ShowTakeoffSchedule: true, ShowJobNotes: false };
            const pages = [
                Painter.VghLantern__DocPreview__SpecificationPdfPainter__BuildProjectSummaryPage(page, model, viewState),
                Painter.VghLantern__DocPreview__SpecificationPdfPainter__BuildLanternPage(page, model, viewState, 0),
                Painter.VghLantern__DocPreview__SpecificationPdfPainter__BuildLanternCuttingListPage(page, model, 0),
                Painter.VghLantern__DocPreview__SpecificationPdfPainter__BuildLanternGlazingSchedulePage(page, model, 0)
            ].filter(Boolean);
            lastDoc = null;
            const fileName = `${id}__${paper}__TablePages__.pdf`;
            const ok = await Writer.VghLantern__PdfWriter__Document__Write(pages, { Filename: fileName });
            const rec = lastDoc && lastDoc.__rec;
            if (!ok || !rec) { check(id, `TABLES ${paper}: the writer writes the pack's table pages`, false, `wrote ${ok}`); continue; }
            if (rec.file) written.push(rec.file);
            const gCols = GRender.VghLantern__Specification__GlazingScheduleRenderer__ResolveColumns(page.BodyWidthMm);
            const gMetrics = GRender.VghLantern__Specification__GlazingScheduleRenderer__PageMetrics ? GRender.VghLantern__Specification__GlazingScheduleRenderer__PageMetrics(page) : null;
            const gPad = gMetrics && typeof gMetrics.CellPaddingMm === 'number' ? gMetrics.CellPaddingMm : PAD;
            const w = walkTables(rec, tablesFor(page.BodyWidthMm, page.MarginMm, gCols, gPad), [schedule.TotalLabel]);
            const pc = pageChecks(rec, page, footer);
            const names = new Set(w.Tables.map(t => t.split('@')[0]));
            check(id, `TABLES ${paper}: every table drawn (summary, components, sections, cutting list, glazing)`,
                  ['ScheduleColumns', 'ComponentColumns', 'LinearColumns', 'CuttingListColumns', 'GlazingColumns'].every(n => names.has(n)),
                  `${w.Tables.length} table header(s) on ${pc.pages} page(s): ${[...names].join(', ')}`);
            check(id, `TABLES ${paper}: every cell's text inside its column and its padding`, w.Overflows.length === 0 && w.IntoPadding.length === 0,
                  w.Overflows.concat(w.IntoPadding).slice(0, 3).join('; ') || `${w.Cells} cells`);
            check(id, `TABLES ${paper}: no text past the page body, into the footer or on another text`, pc.outside.length === 0 && pc.overlaps.length === 0,
                  pc.outside.concat(pc.overlaps).slice(0, 3).join('; ') || `${rec.events.filter(e => e.T === 'text').length} texts`);
            check(id, `TABLES ${paper}: a header on every page a table continues on`, w.Orphans.length === 0, w.Orphans.slice(0, 2).join('; '));
            check(id, `TABLES ${paper}: no header label broken inside a word`, w.BrokenWords.length === 0, [...new Set(w.BrokenWords.map(s => s.replace(/ p\d+ /, ' ')))].slice(0, 4).join('; '));
            const ventNamesPrinted = ventRows.every(r => {
                const words = r.ComponentName.split(/\s+/);
                const printed = rec.events.filter(e => e.T === 'text' && e.S.split(/\s+/).every(p => words.indexOf(p) >= 0)).map(e => e.S).join(' ');
                return printed.indexOf(r.ComponentName) >= 0;
            });
            check(id, `TABLES ${paper}: every vent line's name printed whole`, ventNamesPrinted, ventRows.map(r => r.ComponentName).join(' | ') || 'no vent');
        }
    }

    if (missingKeys.size) check('', 'No config key the documents read is missing', false, [...missingKeys].join('; '));
    else check('', 'No config key the documents read is missing', true);
    if (outDir) {
        fs.writeFileSync(path.join(outDir, 'RESULTS__VentDocuments__.json'), JSON.stringify({ Cases: casesPath, WidthField: widthField, Papers: papers,
            Failures: failures, Results: results, Pdfs: written.map(f => path.basename(f)) }, null, 2));
        console.log(`\n${written.length} PDF(s) written to ${outDir}`);
    }
    console.log(failures ? `${failures} CHECK(S) FAILED` : 'ALL CHECKS PASSED');
    process.exitCode = failures ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
