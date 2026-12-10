// Proves the roof vents in the SketchUp export (Lantern v0.10.20, payload 1.4.0):
// the Detail Library's 44_3001 parts, placed by the vent solve, written into
// the 08__RoofVents assembly with ValeVision 3D interaction and mechanism data;
// and that a lantern without vents exports as before.
//
// Runs the REAL geometry brain, the REAL vent solve and rules loader (fed the
// 44_3001 record from disk), the REAL export chain, and the Detail Library's
// REAL resolve layer on a bundle read from disk. No browser, no server.
//
// WHAT IS ASSERTED
//
//   NO VENT            no 08__RoofVents assembly, no vent tags, rows, groups or
//                      extra axis decimals; the Detail Library is never asked
//   THE FETCH          44_3001, the vent's opener, full (not lean), the 3D vent
//                      config's exclusions; the same list again in params.Exclude;
//                      one resolve per distinct vent DetailParams
//   THE PARTS          one group per vent, GroupAttributes once per group; no
//                      45_, 47_, 44_1004 or 30_2003 part; every definition key
//                      exists; a part both vents carry shares one definition, and
//                      the vents differ only by the rain sensor vent's own parts
//   THE PLACEMENT      every instance is MatrixDetailToModel times the part's own
//                      resolved matrix (0.001 mm, 1e-6 on the axes); axes
//                      orthonormal, det +1; the opposite vent is the first turned
//                      half a turn about the vertical; both ridge directions
//   THE FACES          each definition's face area equals its part's triangle
//                      area; every loop has 3+ distinct corners; no NaN
//   THE PAINT          External faces in the lantern's outside finish, Internal in
//                      its inside finish, glass, lead and mill aluminium on the
//                      lantern's own rows, brass a DataLib row with SsotMaterialId;
//                      every key used is in the table
//   THE TAGS           six vent tags once each, every part on one of them, each used
//   THE OPENERS        ETR and Manual both export
//   THE FALLBACKS      a blocked solve and an unavailable runtime: the assembly is
//                      there, empty, with the reason; the export still succeeds
//   PER-BAR TRIMS      a bar carrying TrimProfileId and VentId exports that trim
//                      and both attributes; the rest keep the lantern's trim
const fs   = require('fs');
const vm   = require('vm');
const path = require('path');
const { pathToFileURL } = require('url');

const APP = path.join(__dirname, '..');
const MOD = path.join(APP, '02__Src__AppModules');
const DL  = path.join(APP, '..', 'Vale__ValeVision__DetailLibrary');
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));

const appConfig = Object.assign({},
    readJson(path.join(MOD, '02__AppData/VghLantern__AppConfig__Main__.json')),
    readJson(path.join(MOD, '02__AppData/Na__PbrMaterials__Config.json')),
    readJson(path.join(MOD, '06__Env3d__ThreeRenderPipeline/Na__Env3d__Config.json')),
    readJson(path.join(MOD, '80__System__SketchUpExport/Na__SketchUpExport__Config.json')));

const ventRulesConfig = readJson(path.join(MOD, '02__AppData/VghLantern__AppData__RoofVentRules__Config__.json'));
const ventRecord      = readJson(path.join(APP, ventRulesConfig.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Source.Source__NodeRecordPath));
const env3dVents      = readJson(path.join(MOD, '06__Env3d__ThreeRenderPipeline/Na__Env3d__RoofVents__Config.json')).VghLantern__Env3d__RoofVents__Config;
const env3dRuntime    = env3dVents.VghLantern__Env3d__RoofVents__Config__Runtime;

const SCRIPTS = [
    '03__AppUtils/VghLantern__AppUtils__DateFormatter__.js',
    '03__AppUtils/VghLantern__AppUtils__UnitConverter__.js',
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
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__SettingOutModel__.js',
    '02__AppData/VghLantern__AppData__AssetRegistry__.js',
    '02__AppData/VghLantern__AppData__ComponentAssetCache__.js',
    '02__AppData/VghLantern__AppData__ComponentIndexLoader__.js',
    '02__AppData/VghLantern__AppData__ProfileIndexLoader__.js',
    '02__AppData/VghLantern__AppData__GlazeBarSystemLoader__.js',
    '02__AppData/VghLantern__AppData__GlazeBarSetOutModes__.js',
    '02__AppData/VghLantern__AppData__BaseFrameSystemLoader__.js',
    '02__AppData/VghLantern__AppData__InteriorJoinerySystemLoader__.js',
    '02__AppData/VghLantern__AppData__RidgeHipDepthTable__.js',
    '02__AppData/VghLantern__AppData__RidgeSystemLoader__.js',
    '02__AppData/VghLantern__AppData__HipSystemLoader__.js',
    '02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js',
    '80__System__SketchUpExport/VghLantern__SketchUpExport__SweepGeometry__.js',
    '80__System__SketchUpExport/VghLantern__SketchUpExport__PartFactory__.js',
    '80__System__SketchUpExport/VghLantern__SketchUpExport__Encoders__BaseAndRoof__.js',
    '80__System__SketchUpExport/VghLantern__SketchUpExport__Encoders__GlazeBars__.js',
    '80__System__SketchUpExport/VghLantern__SketchUpExport__Encoders__RidgeAndHips__.js',
    '80__System__SketchUpExport/VghLantern__SketchUpExport__Encoders__JoineryAndComponents__.js',
    '80__System__SketchUpExport/VghLantern__SketchUpExport__Encoders__SettingOut__.js',
    '80__System__SketchUpExport/VghLantern__SketchUpExport__Encoders__RoofVents__.js',
    '80__System__SketchUpExport/VghLantern__SketchUpExport__PayloadBuilder__.js'
];
const WARMERS = [
    ['VghLantern__AppData__AssetRegistry',               'VghLantern__AssetRegistry__Load'],
    ['VghLantern__AppData__ComponentIndexLoader',        'VghLantern__ComponentIndexLoader__LoadComponentIndex'],
    ['VghLantern__AppData__ProfileIndexLoader',          'VghLantern__ProfileIndexLoader__LoadProfileIndex'],
    ['VghLantern__AppData__GlazeBarSystemLoader',        'VghLantern__GlazeBarSystemLoader__LoadIndex'],
    ['VghLantern__AppData__BaseFrameSystemLoader',       'VghLantern__BaseFrameSystemLoader__LoadIndex'],
    ['VghLantern__AppData__InteriorJoinerySystemLoader', 'VghLantern__InteriorJoinerySystemLoader__LoadIndex'],
    ['VghLantern__AppData__RidgeSystemLoader',           'VghLantern__RidgeSystemLoader__LoadIndex'],
    ['VghLantern__AppData__HipSystemLoader',             'VghLantern__HipSystemLoader__LoadIndex']
];

let failures = 0;
const check = (label, ok, detail) => {
    console.log(`${ok ? 'PASS ' : 'FAIL '} ${label}${detail ? '  ' + detail : ''}`);
    if (!ok) failures++;
};

// -- THE SANDBOX -----------------------------------------------------------------
async function boot(host, browserImports) {
    const state   = { project: { VghLantern__ProjectFile__Metadata: { ProjectCode: 'DEVCHECK', ProjectName: 'RoofVents' } },
                      lantern: null, skeleton: null, barSet: null };
    const sandbox = { console: { log() {}, info() {}, warn() {}, error: console.error },
                      Math, JSON, Date, isNaN, isFinite, parseInt, parseFloat, Number, String, Array, Object, Boolean,
                      RegExp, Error, TypeError, Map, Set, Promise, Infinity, NaN, setTimeout, clearTimeout };
    sandbox.window = sandbox;
    sandbox.VghLantern__AppCore__StateManager = {
        VghLantern__StateManager__GetAppConfig      : () => appConfig,
        VghLantern__StateManager__GetCurrentProject : () => state.project,
        VghLantern__StateManager__GetCurrentLantern : () => state.lantern,
        VghLantern__StateManager__GetSolvedSkeleton : () => state.skeleton,
        VghLantern__StateManager__GetSolvedBarSet   : () => state.barSet,
        VghLantern__StateManager__GetCurrentUser    : () => ({ UserName: 'DevCheck' })
    };
    sandbox.VghLantern__AppCore__ConfigLoader = {
        VghLantern__ConfigLoader__GetSection     : () => ({}),
        VghLantern__ConfigLoader__RequireNumber  : (s, k) => (s && typeof s[k] === 'number') ? s[k] : 0,
        VghLantern__ConfigLoader__RequireString  : (s, k) => (s && typeof s[k] === 'string') ? s[k] : '',
        VghLantern__ConfigLoader__RequireBoolean : (s, k) => !!(s && s[k] === true),
        VghLantern__ConfigLoader__RequireArray   : (s, k) => (s && Array.isArray(s[k])) ? s[k] : []
    };
    sandbox.fetch = (url) => {
        const clean  = String(url || '').split('?')[0].replace(/^\/+/, '');
        const target = path.join(APP, clean);
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
            return Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error('404 ' + clean)) });
        }
        const text = fs.readFileSync(target, 'utf8');
        return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(text), json: () => Promise.resolve(JSON.parse(text)) });
    };
    if (host) sandbox.VghLantern__SketchUpExport__DetailLibraryHost = host;

    vm.createContext(sandbox);
    // browserImports: the scripts' own import() goes through Node's loader, where the resolve hook
    // below maps /detail-library/... to the Detail Library's files on disk, as the browser does.
    const runOpts = (rel) => browserImports ? { filename: rel, importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER } : { filename: rel };
    SCRIPTS.forEach(rel => vm.runInContext(fs.readFileSync(path.join(MOD, rel), 'utf8'), sandbox, runOpts(rel)));
    for (const [mod, fn] of WARMERS) {
        if (sandbox[mod] && typeof sandbox[mod][fn] === 'function') { try { await sandbox[mod][fn](); } catch (e) { /* the export reports it */ } }
    }
    const rules = sandbox.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__UseRecord(
        ventRecord, ventRulesConfig, { ValeId: '44_3001', ContentSha256: 'disk' });
    return { sandbox, state, rules };
}

function seedLantern(o) {
    const template = appConfig.VghLantern__NewProject__SeedLantern__Config.VghLantern__NewProject__SeedLantern__Config__LanternTemplate;
    const lantern  = JSON.parse(JSON.stringify(template));
    lantern.Lantern__Identity__Config = Object.assign({}, lantern.Lantern__Identity__Config,
        { Lantern__Identity__Config__Id: 'ltn_devcheck', Lantern__Identity__Config__Title: o.title || 'DevCheck' });
    lantern.Lantern__Dimensions__Config.Lantern__Dimensions__Config__WidthMm = o.w;
    lantern.Lantern__Dimensions__Config.Lantern__Dimensions__Config__DepthMm = o.d;
    lantern.Lantern__Form__Config.Lantern__Form__Config__RoofForm = o.form || 'Hipped Ridge';
    lantern.Lantern__RoofPitch__Config.Lantern__RoofPitch__Config__PitchDegrees = o.p || 22.5;
    lantern.Lantern__Ventilation__Config = {
        Lantern__Ventilation__Config__OpenerType              : o.opener || 'none',
        Lantern__Ventilation__Config__VentBays                : o.bays || 2,
        Lantern__Ventilation__Config__RainSensorAndThermostat : 'on',
        Lantern__Ventilation__Config__VentsPerSide            : 1,
        Lantern__Ventilation__Config__VentSides               : 'both'
    };
    return lantern;
}

async function exportLantern(env, lantern, barSetEdit) {
    const sb = env.sandbox;
    env.state.lantern  = lantern;
    env.state.skeleton = sb.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
    env.state.barSet   = sb.VghLantern__Geometry__GlazeBarLayout.VghLantern__GlazeBarLayout__Layout(env.state.skeleton, lantern);
    if (barSetEdit) barSetEdit(env.state.barSet);
    const built = await sb.VghLantern__SketchUpExport__PayloadBuilder.VghLantern__SketchUpExport__PayloadBuilder__Build();
    const solve = sb.VghLantern__Geometry__RoofVentPlacement.VghLantern__RoofVentPlacement__Solve(lantern, env.state.skeleton, env.state.barSet);
    return { built, solve, skeleton: env.state.skeleton, barSet: env.state.barSet };
}

// -- SMALL MATHS --------------------------------------------------------------------
function mul(a, b) {
    const out = new Array(16).fill(0);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return out;
}
const dot   = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const close = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
function loopArea(verts, loop) {
    const n = [0, 0, 0];
    for (let i = 0; i < loop.length; i++) {
        const p = verts[loop[i]], q = verts[loop[(i + 1) % loop.length]];
        n[0] += p[1] * q[2] - p[2] * q[1]; n[1] += p[2] * q[0] - p[0] * q[2]; n[2] += p[0] * q[1] - p[1] * q[0];
    }
    return Math.hypot(n[0], n[1], n[2]) / 2;
}
function defArea(def) {
    let total = 0;
    def.Faces.forEach(f => {
        total += loopArea(def.Vertices, f.Outer);
        (f.Inner || []).forEach(h => { total -= loopArea(def.Vertices, h); });
    });
    return total;
}
function triArea(g3d) {
    const V = g3d.Geometry__VerticesMm || [];
    let total = 0;
    (g3d.Geometry__Faces || []).forEach(f => {
        const ix = f.Face__Indices || [];
        for (let i = 0; i + 2 < ix.length; i += 3) {
            const a = V[ix[i]], b = V[ix[i + 1]], c = V[ix[i + 2]];
            const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
            total += Math.hypot(n[0], n[1], n[2]) / 2;
        }
    });
    return total;
}
const hasNaN = (value) => JSON.stringify(value, (k, v) => (typeof v === 'number' && !isFinite(v)) ? '__NAN__' : v).indexOf('__NAN__') >= 0;

(async () => {
    const t0   = Date.now();
    const disk = await import(pathToFileURL(path.join(DL, '81__Testing__NodeUnitTests/Na__DetailLibrary__BundleFromDisk__.mjs')).href);
    const res  = await import(pathToFileURL(path.join(DL, '02__Src__AppModules/80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__Resolve__.js')).href);
    // D42: the runtime's own mechanism march, which both hosts below hand the encoder, as the MCP runner's does.
    const mech = await import(pathToFileURL(path.join(DL, '02__Src__AppModules/80__System__SsotSharedRuntime/Na__DetailLibrary__SsotRuntime__VentMechanism__.js')).href);

    // The bundle the API sends for the export's request (?opener= and ?exclude=; the export never asks
    // for a lean one): apply_opener_filter, then apply_exclude, as DetailLibrary__Api__SsotPayload__.py
    // does them, the detail's own record kept (the builder's own test builds it the same way). This is
    // what the browser export gets, not the full bundle on disk: below about 21 degrees the builder then
    // works from its ring-only stand-ins, and a check on the full bundle alone never saw it fail (board
    // POST 42).
    const servedBundle = (valeId, opts) => {
        const b    = disk.Na__DlTest__BundleFromDisk(valeId);
        const refs = (b.record.DetailAssembly__Record__Configurator || {}).Configurator__OpenerAssetRefs;
        if (refs && opts.opener) {
            const keep = new Set([].concat(refs.common || [], refs[opts.opener] || []));
            Object.keys(refs).filter(k => k !== 'common' && k !== opts.opener && Array.isArray(refs[k]))
                .forEach(k => refs[k].forEach(r => { if (!keep.has(r)) delete b.assets[r]; }));
        }
        const ex      = opts.exclude || {};
        const entries = (ex.RefPrefixes || []).concat(ex.ValeIds || []);
        Object.keys(b.assets).forEach(id => { if (id !== valeId && entries.some(e => id.indexOf(e) === 0)) delete b.assets[id]; });
        return b;
    };
    const fetchCalls = [], resolveCalls = [];
    const bundleCache = {};
    const host = {
        FetchBundle: async (valeId, opts) => {
            fetchCalls.push({ valeId, opts: JSON.parse(JSON.stringify(opts)) });
            const key = valeId + '|' + JSON.stringify(opts);
            if (!bundleCache[key]) bundleCache[key] = servedBundle(valeId, opts);
            return bundleCache[key];
        },
        ResolveDetailSuMm: (bundle, params) => {
            resolveCalls.push(JSON.parse(JSON.stringify(params)));
            return res.Na__DlSsot__ResolveDetailSuMm(bundle, params);
        },
        PoseVentSuMm: (resolved, angleDeg, opts) => mech.Na__DlSsot__PoseVentSuMm(resolved, angleDeg, opts)
    };
    const env = await boot(host);
    // The full bundle on disk, as the MCP runner reads it: the same export must come out of both.
    const fullCache = {};
    const envFull   = await boot({
        FetchBundle       : async (valeId) => fullCache[valeId] || (fullCache[valeId] = disk.Na__DlTest__BundleFromDisk(valeId)),
        ResolveDetailSuMm : (bundle, params) => res.Na__DlSsot__ResolveDetailSuMm(bundle, params),
        PoseVentSuMm      : (resolved, angleDeg, opts) => mech.Na__DlSsot__PoseVentSuMm(resolved, angleDeg, opts)
    });
    check('the vent rules load from the 44_3001 record', !!env.rules);

    const ventAssembly = (payload) => payload.Model.Assemblies.find(a => a.Key === 'roofVents');
    const ventTagKeys  = appConfig.VghLantern__SketchUpExport__Config__RoofVents.Tags.map(t => t.Key);

    // -- NO VENT ----------------------------------------------------------------------
    const plain = await exportLantern(env, seedLantern({ w: 3000, d: 2000 }));
    check('a lantern without vents exports', plain.built.Ok === true);
    check('schema version is 1.4.0', plain.built.Payload.Meta.SchemaVersion === '1.4.0', plain.built.Payload.Meta.SchemaVersion);
    const pm = plain.built.Payload.Model;
    check('no vent: no 08__RoofVents assembly', !ventAssembly(plain.built.Payload), pm.Assemblies.map(a => a.Name).join(' '));
    check('no vent: no vent tag', !pm.Tags.some(t => ventTagKeys.indexOf(t.Key) >= 0));
    check('no vent: no vent material row', !pm.Materials.some(m => /^roofVentFinish__|^MAT\d/.test(m.Key)));
    check('no vent: no instance carries a group or a long axis',
        pm.Assemblies.every(a => a.Parts.every(p => p.Kind !== 'instance' ||
            (!('GroupKey' in p) && [p.Transform.XAxis, p.Transform.YAxis, p.Transform.ZAxis].every(ax => ax.every(v => Math.round(v * 1000) === v * 1000))))));
    check('no vent: the Detail Library was never asked', fetchCalls.length === 0 && resolveCalls.length === 0);

    // -- TWO VENTS, RIDGE ALONG X ------------------------------------------------------
    const wide  = await exportLantern(env, seedLantern({ w: 4000, d: 2500, opener: 'etr' }));
    const wm    = wide.built.Payload.Model;
    const wa    = ventAssembly(wide.built.Payload);
    check('ETR lantern exports', wide.built.Ok === true, (wide.built.Payload.Summary.Warnings || []).join(' | '));
    check('ETR: the solve places two vents', wide.solve.Vents.length === 2, wide.solve.Vents.map(v => v.Id + ':' + v.Side).join(' '));
    check('ETR: 08__RoofVents is the last assembly, SortOrder 80', !!wa && wm.Assemblies[wm.Assemblies.length - 1] === wa && wa.SortOrder === 80);
    check('ETR: vent parts exported', wa && wa.Parts.length > 0, wa ? `${wa.Parts.length} parts` : '');

    const ex = { RefPrefixes: env3dRuntime.ExcludeRefPrefixes, ValeIds: env3dRuntime.ExcludeValeIds, NodeUids: env3dRuntime.ExcludeNodeUids };
    check('the 3D config names its three exclusion lists (prefixes, Vale IDs, node uids)',
        [ex.RefPrefixes, ex.ValeIds, ex.NodeUids].every(Array.isArray), `${(ex.NodeUids || []).length} node uid(s)`);
    check('the fetch asks for 44_3001, the opener, a full bundle and the exclusions',
        fetchCalls.length > 0 && fetchCalls.every(c => c.valeId === env3dRuntime.AssemblyValeId && c.opts.opener === 'etr' && c.opts.lean === false &&
            JSON.stringify(c.opts.exclude) === JSON.stringify(ex)), JSON.stringify(fetchCalls[0] && fetchCalls[0].opts));
    // One resolve per distinct DetailParams: the vents differ when only one carries
    // the rain sensor and control (ShowSensorsAndControl), so two here, never one per part.
    const distinctParams = new Set(wide.solve.Vents.map(v => JSON.stringify(v.DetailParams)));
    const stripRuntime   = (q) => { const c = Object.assign({}, q); delete c.Exclude; delete c.IncludeEdgeLines; return JSON.stringify(c); };
    check('one resolve per distinct vent DetailParams, each with the exclusions and edge lines',
        resolveCalls.length === distinctParams.size &&
        resolveCalls.every(q => JSON.stringify(q.Exclude) === JSON.stringify(ex) && q.IncludeEdgeLines === true && distinctParams.has(stripRuntime(q))),
        `${resolveCalls.length} resolve(s), ${distinctParams.size} distinct DetailParams, ${wide.solve.Vents.length} vents`);

    const ventIds = wide.solve.Vents.map(v => v.Id);
    const groups  = {};
    wa.Parts.forEach(p => { (groups[p.GroupKey] = groups[p.GroupKey] || []).push(p); });
    check('one ADR__RoofVentFixture group per vent, named for its side',
        Object.keys(groups).sort().join() === ventIds.slice().sort().join() &&
        Object.values(groups).every(list => /^ADR__RoofVentFixture__(Front|Back|Left|Right)__\d+$/.test(list[0].GroupName) &&
            list.every(p => p.GroupName === list[0].GroupName)),
        Object.values(groups).map(l => l[0].GroupName).join(' '));
    check('GroupAttributes and GroupInteraction once per vent group',
        Object.values(groups).every(list =>
            list.filter(p => p.GroupAttributes).length === 1 && !!list[0].GroupAttributes &&
            list.filter(p => p.GroupInteraction).length === 1 && !!list[0].GroupInteraction));
    const banned = wa.Parts.filter(p => {
        const id = String(p.Attributes.RefValeId || p.Attributes.ValeId);
        return ex.RefPrefixes.some(pre => id.indexOf(pre) === 0) || ex.ValeIds.some(v => id.split('__')[0] === v);
    });
    check('no part of an excluded prefix or Vale ID (' + ex.RefPrefixes.concat(ex.ValeIds).join(' ') + ')', banned.length === 0,
        banned.slice(0, 3).map(p => p.Name).join(' '));

    const defs = {};
    wm.Definitions.forEach(d => { defs[d.Key] = d; });
    check('definition keys are unique', Object.keys(defs).length === wm.Definitions.length);
    check('every vent instance names a definition', wa.Parts.every(p => !!defs[p.DefinitionKey]));
    // The same Detail Library node shares one definition across vents; the vents differ
    // only by the parts of the vent that carries the rain sensor and control.
    const nodeDefs = ventIds.map(id => { const o = {}; groups[id].forEach(p => { o[p.Attributes.DetailNodeUid] = p.DefinitionKey; }); return o; });
    const sharedNodes  = Object.keys(nodeDefs[0]).filter(k => k in nodeDefs[1]);
    const splitDefs    = sharedNodes.filter(k => nodeDefs[0][k] !== nodeDefs[1][k]);
    const sensorOn     = wide.solve.Vents.map(v => v.DetailParams.ShowSensorsAndControl === 'on');
    const extraOn      = [0, 1].map(i => Object.keys(nodeDefs[i]).filter(k => !(k in nodeDefs[1 - i])));
    check('a part both vents carry shares one definition', splitDefs.length === 0 && sharedNodes.length > 0,
        `${sharedNodes.length} shared nodes, ${splitDefs.length} split; ${new Set(wa.Parts.map(p => p.DefinitionKey)).size} definitions for ${wa.Parts.length} parts`);
    check('the vents differ only by the sensor vent\'s own parts',
        [0, 1].every(i => extraOn[i].length === 0 || (sensorOn[i] && !sensorOn[1 - i])),
        ventIds.map((id, i) => `${id} sensor ${sensorOn[i] ? 'on' : 'off'} +${extraOn[i].length} (${extraOn[i].join(' ')})`).join(', '));
    check('no NaN in the vent parts or definitions', !hasNaN(wa) && !hasNaN(wm.Definitions.filter(d => d.Key.indexOf('DL__') === 0)));

    // -- THE PLACEMENT ------------------------------------------------------------------
    const bundle   = disk.Na__DlTest__BundleFromDisk(env3dRuntime.AssemblyValeId);
    const resolved = res.Na__DlSsot__ResolveDetailSuMm(bundle, Object.assign({}, wide.solve.Vents[0].DetailParams, { Exclude: ex }));

    // -- THE EXCLUSIONS REACH SKETCHUP (D2, D3, D24 and D25, the host parts and group) ---------
    // Read from the 3D config, never a list here: every Vale ID and node uid it leaves out is really
    // in the record (so a renamed node fails here rather than coming back quietly), and no node the
    // resolve left out, nor any node below it, is exported.
    const exUids  = new Set();
    const perId   = {};
    const perUid  = {};
    const countOf = (v, one) => res.Na__DlSsot__ResolveDetailSuMm(bundle, Object.assign({}, v.DetailParams, { Exclude: one })).Excluded.length;
    wide.solve.Vents.forEach(v => {
        res.Na__DlSsot__ResolveDetailSuMm(bundle, Object.assign({}, v.DetailParams, { Exclude: ex })).Excluded.forEach(u => exUids.add(u));
        ex.ValeIds.forEach(id   => { perId[id]   = Math.max(perId[id]   || 0, countOf(v, { ValeIds: [id] })); });
        ex.NodeUids.forEach(uid => { perUid[uid] = Math.max(perUid[uid] || 0, countOf(v, { NodeUids: [uid] })); });
    });
    const leaked = wa.Parts.filter(p => exUids.has(p.Attributes.DetailNodeUid));
    check('the exclusions reach SketchUp: each excluded Vale ID and node uid is in the record, and none of it is exported',
        ex.ValeIds.every(id => perId[id] > 0) && ex.NodeUids.every(uid => perUid[uid] > 0) && exUids.size > 0 && leaked.length === 0,
        ex.ValeIds.map(id => id + ':' + perId[id]).concat(ex.NodeUids.map(uid => uid + ':' + perUid[uid])).join(' ') +
        ` nodes; ${exUids.size} left out in all, ${leaked.length} exported`);

    // D42 + Step 04 (1.4.0): each visible part sits at the runtime's own pose for the config's export
    // angle (shut). With IncludeHiddenMechanismLinks true, stowed ETR chain links 02..16 also travel
    // flagged HiddenClosedRuntime true at their marched canonical 0-degree chain positions.
    const poseAngle    = appConfig.VghLantern__SketchUpExport__Config__RoofVents.ExportPoseAngleDeg;
    const includeLinks = appConfig.VghLantern__SketchUpExport__Config__RoofVents.IncludeHiddenMechanismLinks === true;
    const pose         = mech.Na__DlSsot__PoseVentSuMm(resolved, poseAngle);
    const byUid        = {};
    resolved.Leaves.forEach(l => { byUid[l.Uid] = l; });
    let worstOrigin = 0, worstAxis = 0, notOrtho = 0, badDet = 0;
    wide.solve.Vents.forEach(v => {
        groups[v.Id].forEach(p => {
            const pn = pose.Nodes[p.Attributes.DetailNodeUid];
            const t  = p.Transform;
            if (pn && pn.Visible !== false) {
                const m = mul(v.MatrixDetailToModel, pn.MatrixSuMm);
                worstOrigin = Math.max(worstOrigin, ...t.Origin.map((x, i) => Math.abs(x - m[12 + i])));
                worstAxis   = Math.max(worstAxis, ...[0, 1, 2].map(c => Math.max(...[0, 1, 2].map(i => Math.abs([t.XAxis, t.YAxis, t.ZAxis][c][i] - m[c * 4 + i])))));
            }
            const X = t.XAxis, Y = t.YAxis, Z = t.ZAxis;
            if (Math.abs(dot(X, X) - 1) > 1e-6 || Math.abs(dot(Y, Y) - 1) > 1e-6 || Math.abs(dot(Z, Z) - 1) > 1e-6 ||
                Math.abs(dot(X, Y)) > 1e-6 || Math.abs(dot(Y, Z)) > 1e-6 || Math.abs(dot(Z, X)) > 1e-6) notOrtho++;
            if (Math.abs(dot(cross(X, Y), Z) - 1) > 1e-6) badDet++;
        });
    });
    check('every visible part is MatrixDetailToModel times its posed matrix (PoseVentSuMm at the export angle)', worstOrigin <= 0.0005 + 1e-9 && worstAxis <= 1e-6,
        `angle ${poseAngle}; worst origin ${worstOrigin.toExponential(2)} mm, worst axis ${worstAxis.toExponential(2)}`);
    const shownLeaves = resolved.Leaves.filter(l => l.Geometry3d && pose.Nodes[l.Uid] && pose.Nodes[l.Uid].Visible !== false).map(l => l.Uid).sort();
    const hiddenUids  = new Set(resolved.Leaves.filter(l => pose.Nodes[l.Uid] && pose.Nodes[l.Uid].Visible === false).map(l => l.Uid));
    const hiddenParts = wa.Parts.filter(p => hiddenUids.has(p.Attributes.DetailNodeUid));
    const notShown    = [], notOut = [], badHiddenFlags = [];
    wide.solve.Vents.forEach(v => {                                   // <-- Each vent its own resolve: only one carries the rain sensor
        const rv    = res.Na__DlSsot__ResolveDetailSuMm(bundle, Object.assign({}, v.DetailParams, { Exclude: ex }));
        const pv    = mech.Na__DlSsot__PoseVentSuMm(rv, poseAngle);
        const shown = new Set(rv.Leaves.filter(l => l.Geometry3d && pv.Nodes[l.Uid] && pv.Nodes[l.Uid].Visible !== false).map(l => l.Uid));
        const visOut = new Set(groups[v.Id].filter(p => p.HiddenClosedRuntime !== true).map(p => p.Attributes.DetailNodeUid));
        visOut.forEach(u => { if (!shown.has(u)) notShown.push(u); });
        shown.forEach(u => { if (!visOut.has(u)) notOut.push(u); });
        groups[v.Id].forEach(p => {
            const isPoseHidden = pv.Nodes[p.Attributes.DetailNodeUid] && pv.Nodes[p.Attributes.DetailNodeUid].Visible === false;
            if (isPoseHidden && !(includeLinks && p.HiddenClosedRuntime === true && p.InteractionRole === 'mechanism')) badHiddenFlags.push(p.Attributes.DetailNodeUid);
            if (!isPoseHidden && p.HiddenClosedRuntime === true) badHiddenFlags.push(p.Attributes.DetailNodeUid);
        });
    });
    const sameShown = notShown.length === 0 && notOut.length === 0 && badHiddenFlags.length === 0;
    check('visible parts match PoseVentSuMm exactly, and stowed ETR chain links carry HiddenClosedRuntime true',
        sameShown && hiddenUids.size > 0 && (includeLinks ? hiddenParts.length === hiddenUids.size * wide.solve.Vents.length : hiddenParts.length === 0),
        `${hiddenUids.size} stowed per vent at ${poseAngle} deg, ${hiddenParts.length} exported across ${wide.solve.Vents.length} vents; ${shownLeaves.length} visible on first vent`);
    // The pose moves only the mechanism's own parts: every other node keeps the resolve's matrix exactly.
    const mechUids = new Set(pose.Parts.map(q => q.Uid));
    const moved    = resolved.Leaves.filter(l => !mechUids.has(l.Uid) && JSON.stringify(pose.Nodes[l.Uid].MatrixSuMm) !== JSON.stringify(l.MatrixSuMm));
    check('at shut the pose moves no part outside the mechanism (bit for bit)', moved.length === 0,
        `${pose.Parts.length} mechanism parts; ${moved.length} other parts moved ${moved.slice(0, 3).map(l => l.Uid).join(' ')}`);
    check('every part axis set is orthonormal with det +1', notOrtho === 0 && badDet === 0, `${notOrtho} not orthonormal, ${badDet} bad det`);
    const A = wide.solve.Vents[0].MatrixDetailToModel, B = wide.solve.Vents[1].MatrixDetailToModel;
    const rz = [-1, 0, 0, 0,  0, -1, 0, 0,  0, 0, 1, 0,  0, 0, 0, 1];
    const turned = mul(rz, A);
    check('the opposite vent is the first turned half a turn about the vertical', close(turned.slice(0, 11), B.slice(0, 11), 1e-9),
        `${wide.solve.Vents[0].Side} and ${wide.solve.Vents[1].Side}`);

    // -- THE FACES ----------------------------------------------------------------------
    let worstArea = 0, badLoops = 0, checkedDefs = 0;
    const leafByDef = {};
    groups[ventIds[0]].forEach(p => { if (!leafByDef[p.DefinitionKey]) leafByDef[p.DefinitionKey] = byUid[p.Attributes.DetailNodeUid]; });
    Object.keys(leafByDef).forEach(k => {
        const d = defs[k], leaf = leafByDef[k];
        const want = triArea(leaf.Geometry3d), got = defArea(d);
        worstArea = Math.max(worstArea, Math.abs(got - want) / Math.max(want, 1e-9));
        d.Faces.forEach(f => [f.Outer].concat(f.Inner || []).forEach(loop => { if (new Set(loop).size !== loop.length || loop.length < 3) badLoops++; }));
        checkedDefs++;
    });
    check('each definition\'s face area equals its part\'s triangle area', worstArea < 1e-4, `${checkedDefs} definitions, worst ${(worstArea * 100).toFixed(5)} %`);
    check('every loop has three or more distinct corners', badLoops === 0, `${badLoops} bad`);
    const triCount = Object.values(leafByDef).reduce((n, l) => n + (l.Geometry3d.Geometry__Faces || []).reduce((m, f) => m + (f.Face__Indices || []).length / 3, 0), 0);
    const faceCount = Object.keys(leafByDef).reduce((n, k) => n + defs[k].Faces.length, 0);
    console.log(`      ${triCount} triangles became ${faceCount} SketchUp faces; ${wa.Attributes.FallbackFaceClusters} cluster(s) kept as triangles; ${wa.Attributes.BakedParts} baked part(s)`);

    // -- THE PAINT ----------------------------------------------------------------------
    const rows = {};
    wm.Materials.forEach(m => { rows[m.Key] = m; });
    const keysUsed = new Set();
    wa.Parts.forEach(p => { if (p.MaterialKey) keysUsed.add(p.MaterialKey); });
    Object.keys(leafByDef).forEach(k => defs[k].Faces.forEach(f => { if (f.MaterialKey) keysUsed.add(f.MaterialKey); }));
    check('every material key a vent uses is in the table', [...keysUsed].every(k => !!rows[k]), [...keysUsed].filter(k => !rows[k]).join(' '));
    // The vent's painted faces must land on the very SketchUp materials the bars use:
    // the importer reuses a material by NAME, so the names are compared, not the keys.
    const finishKeys = appConfig.VghLantern__SketchUpExport__Config__FinishMaterials;
    const outName    = rows[finishKeys.FrameFinishKey]   ? rows[finishKeys.FrameFinishKey].Name   : '(no bar frame row)';
    const inName     = rows[finishKeys.JoineryFinishKey] ? rows[finishKeys.JoineryFinishKey].Name : '(no bar joinery row)';
    // A part counts for a source material when that material paints most of its
    // AREA, as the encoder weighs it (a glass pane has more thin edge faces, in
    // another material, than glass faces).
    const faceArea = (V, ix) => {
        let a = 0;
        for (let i = 0; i + 2 < ix.length; i += 3) {
            const p = V[ix[i]], q = V[ix[i + 1]], r = V[ix[i + 2]];
            const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
            a += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
        }
        return a;
    };
    const paintOf  = (srcKey) => {
        const names = new Set();
        groups[ventIds[0]].forEach(p => {
            const leaf = byUid[p.Attributes.DetailNodeUid];
            const V    = leaf.Geometry3d.Geometry__VerticesMm || [];
            const recs = leaf.Geometry3d.Geometry__Faces || [];
            const count = {};
            recs.forEach(r => { count[r.Face__Material] = (count[r.Face__Material] || 0) + faceArea(V, r.Face__Indices || []); });
            const top = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
            if (top === srcKey) names.add(rows[p.MaterialKey] ? rows[p.MaterialKey].Name : '(none)');
        });
        return [...names];
    };
    const ext = paintOf('MAT312__Paint__ValeCard__Anthracite'), int = paintOf('MAT310__Paint__ValeCard__ValeWhite');
    check("External parts take the bars' frame finish material", ext.length > 0 && ext.every(n => n === outName), ext.join(' ') + ' want ' + outName);
    check("Internal parts take the bars' joinery finish material", int.length > 0 && int.every(n => n === inName), int.join(' ') + ' want ' + inName);
    const glass = paintOf('MAT101__Glass__ClearDefault'), lead = paintOf('MAT621__Metal__Sheet__WeatheredLead'), mill = paintOf('MAT622__Metal__Extrusion__MillAluminium');
    check("glass, lead and mill aluminium parts take the lantern's own rows (glass and lead present)",
        glass.length > 0 && lead.length > 0 &&
        glass.every(n => n === rows.glazing.Name) && lead.every(n => n === rows.leadFlashing.Name) && mill.every(n => n === rows.millAluminium.Name),
        `glass [${glass}] lead [${lead}] mill [${mill}]`);
    const brass = rows['MAT612__Metal__Ironmongery__Brass'];
    check('brass is a DataLib row with SsotMaterialId', !!brass && brass.SsotMaterialId === 'MAT612__Metal__Ironmongery__Brass');
    // The GLB builder reads materials from faces only: a part whose own material is an
    // SSOT swatch (the glass, the DataLib metals) must carry it on every painted face.
    const ssotRow   = (k) => !!(rows[k] && rows[k].SsotMaterialId);
    const ssotParts = wa.Parts.filter(p => ssotRow(p.MaterialKey));
    const bareFaces = ssotParts.reduce((n, p) => n + defs[p.DefinitionKey].Faces.filter(f => !f.Hidden && !f.MaterialKey).length, 0);
    check('SSOT swatches sit on the faces of glass and DataLib parts', ssotParts.length > 0 && bareFaces === 0 &&
        ssotParts.some(p => p.MaterialKey === 'glazing'),
        `${ssotParts.length} parts (${new Set(ssotParts.map(p => p.MaterialKey)).size} swatches), ${bareFaces} face(s) left to the instance`);
    const finishBare = wa.Parts.filter(p => rows[p.MaterialKey] && /^VGH__(Finish|Joinery)__/.test(rows[p.MaterialKey].Name))
        .some(p => defs[p.DefinitionKey].Faces.some(f => !f.MaterialKey));
    check('finish swatches stay on the instance, as on the bars', finishBare);

    // -- THE TAGS -----------------------------------------------------------------------
    check('six vent tags, once each', ventTagKeys.every(k => wm.Tags.filter(t => t.Key === k).length === 1));
    check('every vent part is on a vent tag', wa.Parts.every(p => ventTagKeys.indexOf(p.TagKey) >= 0));
    const perTag = {};
    wa.Parts.forEach(p => { perTag[p.TagKey] = (perTag[p.TagKey] || 0) + 1; });
    check('every vent tag is used', ventTagKeys.every(k => perTag[k] > 0), JSON.stringify(perTag));

    // -- RIDGE ALONG Y --------------------------------------------------------------------
    const deep = await exportLantern(env, seedLantern({ w: 2500, d: 4000, opener: 'etr' }));
    const da   = ventAssembly(deep.built.Payload);
    check('ridge along Y: vents on the Left and Right', deep.solve.Vents.length === 2 && deep.solve.Vents.every(v => v.Side === 'left' || v.Side === 'right'),
        deep.solve.Vents.map(v => v.Id + ':' + v.Side).join(' '));
    check('ridge along Y: parts exported in two groups', !!da && da.Parts.length === wa.Parts.length && new Set(da.Parts.map(p => p.GroupKey)).size === 2);

    // -- THREE PITCHES (board POST 40) -----------------------------------------------------------
    // The vent is built at the lantern's own pitch (DetailParams.PitchDeg) and set by a matrix that
    // turns only about the vertical. At 12, 22.5 and 40 degrees: the payload carries the pitch, every
    // part is the pitched resolve's own, nothing left out comes across (the pitch-derived __CFG_P
    // copies included), and the kerb sits on its bars as it does at 22.5, where it was gated.
    const baseId    = (id) => String(id || '').split('__')[0];
    const leftOut   = (o) => [o.ValeId, o.RefValeId, o.AssetId].some(id =>
        ex.ValeIds.indexOf(baseId(id)) >= 0 || ex.RefPrefixes.some(pre => String(id || '').indexOf(pre) === 0));
    const canonical = env.rules.CanonicalPitchDeg;
    const seating   = (model, va, vent, pitchDeg) => {
        const dmap    = {};
        model.Definitions.forEach(d => { dmap[d.Key] = d; });
        const toWorld = (p) => { const t = p.Transform; return dmap[p.DefinitionKey].Vertices.map(v =>
            [0, 1, 2].map(i => t.Origin[i] + t.XAxis[i] * v[0] + t.YAxis[i] * v[1] + t.ZAxis[i] * v[2])); };
        const M  = vent.MatrixDetailToModel, P = env.rules.RidgeDatumPointSuMm;
        const Q  = [0, 1, 2].map(i => M[i] * P[0] + M[4 + i] * P[1] + M[8 + i] * P[2] + M[12 + i]);   // <-- The ridge point on the eaves datum plane
        const r  = [M[0], M[1], M[2]], up = [M[4], M[5], M[6]], a = pitchDeg * Math.PI / 180;
        const n  = [0, 1, 2].map(i => -up[i] * Math.sin(a) + (i === 2 ? Math.cos(a) : 0));             // <-- Square to the slope, outward and up
        const s  = [0, 1, 2].map(i =>  up[i] * Math.cos(a) + (i === 2 ? Math.sin(a) : 0));             // <-- Up the slope
        const at = (w) => { const d = [w[0] - Q[0], w[1] - Q[1], w[2] - Q[2]]; return { u: dot(d, r), s: dot(d, s), d: dot(d, n) }; };
        const kerbParts = va.Parts.filter(p => p.GroupKey === vent.Id && /^SWP-KERB/.test(p.Attributes.DetailNodeUid))
            .map(p => ({ uid: p.Attributes.DetailNodeUid, pts: toWorld(p).map(at) }));
        const kerb = kerbParts.map(k => k.pts).flat();
        if (!kerb.length) return null;
        const lo = (k) => Math.min(...kerb.map(q => q[k])), hi = (k) => Math.max(...kerb.map(q => q[k]));
        // The bars are prisms in world points, end to end along the slope, so a bar's top is the
        // same all along it: take the bars on this vent's slope that run under the kerb.
        const bars  = model.Assemblies.find(x => x.Key === 'glazeBars').Parts
            .filter(p => p.Kind === 'prism' && p.Attributes.SlopeKey === vent.SlopeKey)
            .map(p => p.PointsA.concat(p.PointsB).map(at))
            .filter(pts => pts.some(q => q.u >= lo('u') && q.u <= hi('u')) &&
                Math.min(...pts.map(q => q.s)) <= hi('s') && Math.max(...pts.map(q => q.s)) >= lo('s'))
            .flat();
        if (!bars.length) return null;
        const barTop = Math.max(...bars.map(q => q.d));
        // Each kerb part's lowest and highest point over the bar top, square to the slope.
        const offsets = {};
        kerbParts.forEach(k => { offsets[k.uid] = [Math.min(...k.pts.map(q => q.d)) - barTop, Math.max(...k.pts.map(q => q.d)) - barTop]; });
        return { barTop, offsets };
    };
    const pitchRuns = {};
    for (const pitch of [12, canonical, 40]) {
        resolveCalls.length = 0;
        const run  = await exportLantern(env, seedLantern({ w: 4000, d: 2500, opener: 'etr', p: pitch }));
        const pm2  = run.built.Payload.Model, pa = ventAssembly(run.built.Payload);
        const ga   = pa ? pa.Parts.filter(p => p.GroupAttributes).map(p => JSON.parse(p.GroupAttributes.DetailParams).PitchDeg) : [];
        check(`at ${pitch} degrees: the payload carries the lantern's pitch (Lantern.PitchDegrees, each vent's DetailParams, each resolve)`,
            run.built.Ok === true && !!pa && pa.Parts.length > 0 && run.built.Payload.Lantern.PitchDegrees === pitch &&
            ga.length === run.solve.Vents.length && ga.every(v => v === pitch) && resolveCalls.length > 0 && resolveCalls.every(q => q.PitchDeg === pitch),
            `${pa ? pa.Parts.length : 0} parts; Lantern ${run.built.Payload.Lantern.PitchDegrees}, vents [${ga}], resolves [${resolveCalls.map(q => q.PitchDeg)}]`);
        // Every part is the pitched resolve's own leaf, set by its vent's matrix.
        let worstO = 0, worstA = 0, missing = 0;
        const leftUids = new Set();
        let copies = 0;
        const copyNames = new Set();
        run.solve.Vents.forEach(v => {
            const rz   = res.Na__DlSsot__ResolveDetailSuMm(bundle, Object.assign({}, v.DetailParams, { Exclude: ex }));
            rz.Excluded.forEach(u => leftUids.add(u));
            const leaf = {};
            rz.Leaves.forEach(l => { leaf[l.Uid] = l; });
            const pz   = mech.Na__DlSsot__PoseVentSuMm(rz, appConfig.VghLantern__SketchUpExport__Config__RoofVents.ExportPoseAngleDeg);
            pa.Parts.filter(p => p.GroupKey === v.Id).forEach(p => {
                const l = leaf[p.Attributes.DetailNodeUid];
                if (!l || !pz.Nodes[l.Uid]) { missing++; return; }
                if (pz.Nodes[l.Uid].Visible === false) {
                    if (!(includeLinks && p.HiddenClosedRuntime === true && p.InteractionRole === 'mechanism')) missing++;
                    return;
                }
                const m = mul(v.MatrixDetailToModel, pz.Nodes[l.Uid].MatrixSuMm), t = p.Transform;
                worstO = Math.max(worstO, ...t.Origin.map((x, i) => Math.abs(x - m[12 + i])));
                worstA = Math.max(worstA, ...[0, 1, 2].map(c => Math.max(...[0, 1, 2].map(i => Math.abs([t.XAxis, t.YAxis, t.ZAxis][c][i] - m[c * 4 + i])))));
            });
            // The record unexcluded: the left-out parts the builder makes pitch copies of at this pitch.
            res.Na__DlSsot__ResolveDetailSuMm(bundle, Object.assign({}, v.DetailParams)).Leaves
                .filter(l => /__CFG_P/.test(String(l.AssetId)) && leftOut(l)).forEach(l => { copies++; copyNames.add(l.AssetId); });
        });
        check(`at ${pitch} degrees: every part is MatrixDetailToModel times its pitched leaf, posed`, missing === 0 && worstO <= 0.0005 + 1e-9 && worstA <= 1e-6,
            `${missing} without a leaf, worst origin ${worstO.toExponential(2)} mm, worst axis ${worstA.toExponential(2)}`);
        const leaked2 = pa.Parts.filter(p => leftUids.has(p.Attributes.DetailNodeUid) || leftOut(p.Attributes));
        check(`at ${pitch} degrees: nothing left out comes across, its pitch copies included (${ex.RefPrefixes.concat(ex.ValeIds).join(' ')}, ${ex.NodeUids.join(' ')})`,
            leaked2.length === 0 && leftUids.size > 0 && (pitch === canonical || copies > 0),
            `${copies} left-out pitch copies in the unexcluded record (${[...copyNames].slice(0, 4).join(' ')}); ${leftUids.size} nodes left out; ${leaked2.length} exported`);
        pitchRuns[pitch] = run.solve.Vents.map(v => seating(pm2, pa, v, pitch));
    }

    // The bundle the API sends and the full bundle on disk give the same SketchUp vents, part for
    // part and face for face, at each pitch and for both openers (board POST 42: the fault at 12
    // degrees lived only in the served bundle).
    const ventPick = (run) => {
        const va   = ventAssembly(run.built.Payload);
        const used = new Set(va ? va.Parts.map(p => p.DefinitionKey) : []);
        return { parts: va ? va.Parts.length : 0, text: JSON.stringify({
            Parts       : va ? va.Parts : null,
            Attributes  : va ? va.Attributes : null,
            Definitions : run.built.Payload.Model.Definitions.filter(d => used.has(d.Key)),
            Warnings    : (run.built.Payload.Summary.Warnings || []).filter(w => /vent/i.test(w))
        }) };
    };
    for (const opener of ['etr', 'manual']) {
        const rows = [];
        let same = true;
        for (const pitch of [12, canonical, 40]) {
            const served = ventPick(await exportLantern(env,     seedLantern({ w: 4000, d: 2500, opener, p: pitch })));
            const full   = ventPick(await exportLantern(envFull, seedLantern({ w: 4000, d: 2500, opener, p: pitch })));
            same = same && served.parts > 0 && served.text === full.text;
            rows.push(`${pitch}: ${served.parts} parts served, ${full.parts} full, ${served.text === full.text ? 'identical' : 'DIFFERENT'}`);
        }
        check(`${opener}: the bundle the API sends gives the same vents as the full bundle at 12, ${canonical} and 40 degrees`, same, rows.join('; '));
    }
    // Every kerb part keeps its height over the bar tops, at both its lowest and its highest point,
    // so the kerb sits on its bars exactly as at the canonical pitch.
    const seat0 = pitchRuns[canonical];
    [12, 40].forEach(pitch => {
        const got = pitchRuns[pitch];
        let worst = 0, parts = 0, bad = 0;
        got.forEach((g, i) => {
            if (!g || !seat0[i]) { bad++; return; }
            Object.keys(seat0[i].offsets).forEach(uid => {
                const a = seat0[i].offsets[uid], b = g.offsets[uid];
                if (!b) { bad++; return; }
                parts++;
                worst = Math.max(worst, Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
            });
        });
        // Relative, not absolute: the heights are taken square to the slope from the highest bar
        // point under the kerb, and compared with the canonical pitch's (the seat itself is the
        // 3D stage's measure, board POST 39).
        check(`at ${pitch} degrees: the kerb sits on its bars as at ${canonical} (every kerb part at the same height over the bars)`,
            bad === 0 && parts > 0 && worst <= 0.05,
            `${parts} kerb parts over ${got.length} vents, worst change ${worst.toFixed(4)} mm against ${canonical} degrees`);
    });

    // -- MANUAL OPENER --------------------------------------------------------------------
    fetchCalls.length = 0;
    const manual = await exportLantern(env, seedLantern({ w: 4000, d: 2500, opener: 'manual' }));
    const ma     = ventAssembly(manual.built.Payload);
    check('Manual: the fetch asks for the manual opener', fetchCalls.length > 0 && fetchCalls.every(c => c.opts.opener === 'manual'));
    check('Manual: vent parts exported', !!ma && ma.Parts.length > 0, ma ? `${ma.Parts.length} parts` : '');

    // -- VALEVISION 1.4.0 INTERACTION & COUPLED MECHANISM KINEMATICS ----------------------
    const basisDet = (X, Y, Z) => dot(cross(X, Y), Z);
    const isOrthoBasis = (X, Y, Z) =>
        Math.abs(dot(X, X) - 1) <= 1e-6 && Math.abs(dot(Y, Y) - 1) <= 1e-6 && Math.abs(dot(Z, Z) - 1) <= 1e-6 &&
        Math.abs(dot(X, Y)) <= 1e-6 && Math.abs(dot(Y, Z)) <= 1e-6 && Math.abs(dot(Z, X)) <= 1e-6 &&
        Math.abs(basisDet(X, Y, Z) - 1) <= 1e-6;
    const rotVec = (v, axis, deg) => {
        const rad = deg * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad), k = cross(axis, v), d = dot(axis, v) * (1 - c);
        return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
    };
    const checkInteractionRun = (label, run, expectedOpener) => {
        const va = ventAssembly(run.built.Payload);
        const byVent = {};
        va.Parts.forEach(p => { (byVent[p.GroupKey] = byVent[p.GroupKey] || []).push(p); });

        let allHingesOk = true, allMechGroupsOk = true, allRolesOk = true, allCanonOk = true;
        const details = [];

        run.solve.Vents.forEach(v => {
            const parts = byVent[v.Id] || [];
            const gi    = parts[0] && parts[0].GroupInteraction;
            if (!gi) { allHingesOk = false; return; }

            const Xh = gi.DownSlopeUnit, Yh = gi.OutwardNormalUnit, Zh = gi.HingeAxisUnit;
            const openedSlope = rotVec(Xh, Zh, gi.OpeningAngleDeg);
            const liftsSkyward = openedSlope[2] > Xh[2] + 0.15 && Yh[2] > 0.7;
            const hingeOk =
                gi.AdrName === parts[0].GroupName &&
                /^ADR__RoofVentFixture__(Front|Back|Left|Right)__\d+$/.test(gi.AdrName) &&
                gi.ModName === `MOD001__ROT__${gi.AngleToken}-Deg__RoofVentSash` &&
                gi.AngleToken === '17p5' &&
                gi.OpeningAngleDeg === 17.5 &&
                gi.KerbGroupName === 'Kerb__Stationary' &&
                gi.RotName === 'ROT001__RotationPoint__RoofVentHingeCentre' &&
                gi.OpenerType === expectedOpener &&
                Math.abs(gi.HingeSpanMm - v.WidthAcrossOuterBarCentresMm) <= 0.001 &&
                isOrthoBasis(Xh, Yh, Zh) &&
                liftsSkyward;
            if (!hingeOk) allHingesOk = false;

            const gm = gi.Mechanism;
            const mechTypeWanted = expectedOpener === 'etr' ? 'EtrChainActuatorLinkage' : 'ManualScrewjackLinkage';
            const mechGroupOk = !!gm &&
                gm.Type === mechTypeWanted &&
                gm.PivTrunnionName === 'PIV001__Mechanism__TrunnionBasis' &&
                gm.PivClevisName === 'PIV002__Mechanism__ClevisClosed' &&
                Array.isArray(gm.TrunnionPivotMm) && gm.TrunnionPivotMm.length === 3 &&
                Array.isArray(gm.ClevisClosedMm) && gm.ClevisClosedMm.length === 3 &&
                isOrthoBasis(gm.AxisT, gm.BasisU, gm.BasisV);
            if (!mechGroupOk) allMechGroupsOk = false;

            const kerbParts = parts.filter(p => p.InteractionRole === 'fixedKerb');
            const sashParts = parts.filter(p => p.InteractionRole === 'movingSash');
            const mechParts = parts.filter(p => p.InteractionRole === 'mechanism');
            const clevisCode = expectedOpener === 'etr' ? '30_2056' : '30_2064';
            const kerbMountCodes = expectedOpener === 'etr' ? ['30_2051', '30_2052'] : ['30_2061'];

            const partitionOk =
                kerbParts.length + sashParts.length + mechParts.length === parts.length &&
                kerbParts.length > 0 && sashParts.length > 0 && mechParts.length > 0 &&
                sashParts.some(p => p.Attributes.ValeId === clevisCode) &&
                !mechParts.some(p => p.Attributes.ValeId === clevisCode) &&
                kerbMountCodes.every(code => kerbParts.some(p => p.Attributes.ValeId === code)) &&
                kerbParts.concat(sashParts).every(p => !('MechNodeName' in p) && !('MechCanonicalTransform' in p));
            if (!partitionOk) allRolesOk = false;

            mechParts.forEach(p => {
                const ct = p.MechCanonicalTransform;
                if (!ct || typeof p.MechNodeName !== 'string' || typeof p.HiddenClosedRuntime !== 'boolean' ||
                    !isOrthoBasis(ct.XAxis, ct.YAxis, ct.ZAxis)) {
                    allCanonOk = false;
                }
            });

            const mechByName = {};
            mechParts.forEach(p => { mechByName[p.MechNodeName] = p; });

            if (expectedOpener === 'etr') {
                const linkNames = Array.from({ length: 16 }, (_, idx) => 'MCH__ETR__ChainLink__' + (idx + 1 < 10 ? '0' : '') + (idx + 1));
                const hasAllEtr = !!mechByName.MCH__ETR__Casing && !!mechByName.MCH__ETR__LeadNose &&
                    linkNames.every(n => !!mechByName[n]) && mechParts.length === 18;
                const visEtrOk = hasAllEtr &&
                    mechByName.MCH__ETR__Casing.HiddenClosedRuntime === false &&
                    mechByName.MCH__ETR__LeadNose.HiddenClosedRuntime === false &&
                    mechByName.MCH__ETR__ChainLink__01.HiddenClosedRuntime === false &&
                    linkNames.slice(1).every(n => mechByName[n].HiddenClosedRuntime === true) &&
                    close(mechByName.MCH__ETR__LeadNose.MechCanonicalTransform.Origin, gm.ClevisClosedMm, 0.002);
                let marchOk = hasAllEtr;
                if (hasAllEtr) {
                    const ySu = mechByName.MCH__ETR__ChainLink__01.MechCanonicalTransform.YAxis;   // <-- SketchUp +Y_canon = -dChain0
                    for (let idx = 1; idx < 16; idx++) {
                        const prev = mechByName[linkNames[idx - 1]].MechCanonicalTransform.Origin;
                        const curr = mechByName[linkNames[idx]].MechCanonicalTransform.Origin;
                        const step = [curr[0] - prev[0], curr[1] - prev[1], curr[2] - prev[2]];
                        if (!close(step, [ySu[0] * 11.5, ySu[1] * 11.5, ySu[2] * 11.5], 0.003)) marchOk = false;
                        if (!close(mechByName[linkNames[idx]].Transform.XAxis, mechByName.MCH__ETR__ChainLink__01.Transform.XAxis, 1e-7)) marchOk = false;
                    }
                }
                if (!hasAllEtr || !visEtrOk || !marchOk) allCanonOk = false;
            } else {
                const hasCoreMan = !!mechByName.MCH__MAN__Barrel && !!mechByName.MCH__MAN__OuterSpindle &&
                    (!gm.HasInnerStage || !!mechByName.MCH__MAN__InnerSpindle);
                const visManOk = hasCoreMan &&
                    mechParts.every(p => p.HiddenClosedRuntime === false && /^MCH__MAN__(Barrel|OuterSpindle|InnerSpindle|SwivelHead)$/.test(p.MechNodeName)) &&
                    close(mechByName.MCH__MAN__OuterSpindle.MechCanonicalTransform.Origin, gm.ClevisClosedMm, 0.002) &&
                    (!mechByName.MCH__MAN__InnerSpindle || close(mechByName.MCH__MAN__InnerSpindle.MechCanonicalTransform.Origin, gm.ClevisClosedMm, 0.002)) &&
                    (!mechByName.MCH__MAN__SwivelHead || close(mechByName.MCH__MAN__SwivelHead.MechCanonicalTransform.Origin, gm.ClevisClosedMm, 0.002));
                if (!hasCoreMan || !visManOk) allCanonOk = false;
            }

            details.push(`${gi.AdrName} (kerb:${kerbParts.length} sash:${sashParts.length} mech:${mechParts.length} pivot:[${gi.HingePivotMm.join(',')}] axis:[${Zh.join(',')}])`);
        });

        check(`${label}: GroupInteraction hinge basis orthonormal det +1, AngleToken 17p5, and +17.5 deg lifts sash skyward`, allHingesOk, details.join(' | '));
        check(`${label}: GroupInteraction.Mechanism carries PIV001/PIV002 and orthonormal det +1 sagittal basis`, allMechGroupsOk);
        check(`${label}: InteractionRole cleanly partitions fixedKerb, movingSash (with SashClevis) and mechanism`, allRolesOk);
        check(`${label}: every mechanism part carries valid MechNodeName, HiddenClosedRuntime and det +1 MechCanonicalTransform`, allCanonOk);
    };
    checkInteractionRun('ETR Front/Back (1.4.0)', wide, 'etr');
    checkInteractionRun('ETR Left/Right (1.4.0)', deep, 'etr');
    checkInteractionRun('Manual Front/Back (1.4.0)', manual, 'manual');

    // -- BLOCKED ----------------------------------------------------------------------------
    fetchCalls.length = 0;
    resolveCalls.length = 0;
    const blocked = await exportLantern(env, seedLantern({ w: 1500, d: 1500, form: 'Pyramid', opener: 'etr' }));
    const ba      = ventAssembly(blocked.built.Payload);
    const bw      = blocked.built.Payload.Summary.Warnings || [];
    check('blocked: the export still succeeds', blocked.built.Ok === true);
    check('blocked: the vent assembly is there, empty, with the config\'s pyramid notice', !!ba && ba.Parts.length === 0 &&
        bw.indexOf(appConfig.VghLantern__SketchUpExport__Config__RoofVents.Notices.PyramidNoVent) >= 0, bw.filter(w => /vent/i.test(w)).join(' | '));
    check('blocked: the Detail Library was never asked for a pyramid', blocked.solve.IsPyramid === true && blocked.solve.Vents.length === 0 &&
        fetchCalls.length === 0 && resolveCalls.length === 0);

    // -- RUNTIME UNAVAILABLE ------------------------------------------------------------------
    const bare  = await boot(null);
    const gone  = await exportLantern(bare, seedLantern({ w: 4000, d: 2500, opener: 'etr' }));
    const ga    = ventAssembly(gone.built.Payload);
    const gw    = gone.built.Payload.Summary.Warnings || [];
    check('runtime unavailable: the export still succeeds', gone.built.Ok === true);
    check('runtime unavailable: the vent assembly is empty with the notice', !!ga && ga.Parts.length === 0 &&
        gw.indexOf(appConfig.VghLantern__SketchUpExport__Config__RoofVents.Notices.RuntimeUnavailable) >= 0, gw.filter(w => /vent/i.test(w)).join(' | '));

    // -- THE BROWSER PATH: NO HOST, THE ENCODER'S OWN IMPORTS ------------------------------------
    // VALIDATOR, 08-Dec-2026: the app exported no vents, because the encoder imported a loader name
    // the 3D config never had ('undefined'), and every check here injected a host, so none ran that
    // path. Here no host is given: the encoder imports the runtime's Loader and Resolve itself, by the
    // names in its config, from the base URL and folder in the 3D config; the real Loader asks for the
    // bundle, and the request is answered with the bundle as the API sends it (servedBundle). The vents
    // must equal the host path's.
    const DL_BASE = env3dRuntime.DetailLibraryBaseUrl + '/';
    const imported = [], requested = [];
    const Module   = require('module');
    let canImport  = typeof Module.registerHooks === 'function' && !!(vm.constants && vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER);
    if (canImport) {
        Module.registerHooks({
            resolve(specifier, context, next) {
                if (String(specifier).indexOf(DL_BASE) !== 0) return next(specifier, context);
                imported.push(specifier);
                return { url: pathToFileURL(path.join(DL, specifier.slice(DL_BASE.length))).href, shortCircuit: true };
            }
        });
    }
    check('browser path: Node can run the encoder\'s own import() (module.registerHooks, Node 22.15 or later)', canImport, process.version);
    if (canImport) {
        const realFetch = globalThis.fetch;
        globalThis.fetch = async (url) => {
            const u = new URL(String(url), 'http://devcheck.local');
            requested.push(u.pathname + u.search);
            const m = u.pathname.match(/\/api\/library\/bundle\/([^/]+)$/);
            if (!m) return { ok: false, status: 404, json: async () => ({ ok: false, error: '404 ' + u.pathname }) };
            const list = (u.searchParams.get('exclude') || '').split(',').filter(Boolean);
            return { ok: true, status: 200, json: async () => servedBundle(decodeURIComponent(m[1]), { opener: u.searchParams.get('opener'), exclude: { RefPrefixes: list } }) };
        };
        try {
            const real  = await boot(null, true);
            const rows  = [];
            let same    = true;
            for (const opener of ['etr', 'manual']) {
                for (const pitch of [12, canonical]) {
                    const viaImport = ventPick(await exportLantern(real, seedLantern({ w: 4000, d: 2500, opener, p: pitch })));
                    const viaHost   = ventPick(await exportLantern(env,  seedLantern({ w: 4000, d: 2500, opener, p: pitch })));
                    same = same && viaImport.parts > 0 && viaImport.text === viaHost.text;
                    rows.push(`${opener} ${pitch}: ${viaImport.parts} parts${viaImport.text === viaHost.text ? '' : ' DIFFERENT'}`);
                }
            }
            const ventSettings = appConfig.VghLantern__SketchUpExport__Config__RoofVents;
            const wantMods     = [ventSettings.LoaderModuleFile, ventSettings.ResolveModuleFile, ventSettings.VentMechanismModuleFile].map(f => env3dRuntime.DetailLibraryBaseUrl + env3dRuntime.RuntimeFolder + f);
            const bundleAsks   = requested.filter(r => /\/api\/library\/bundle\//.test(r));
            check('browser path: the encoder imports the runtime\'s Loader, Resolve and VentMechanism by its config\'s names, and nothing else by a wrong name',
                wantMods.every(w => imported.indexOf(w) >= 0) && imported.every(s => !/undefined|null/.test(s)),
                [...new Set(imported)].map(s => s.split('/').pop()).join(' '));
            check('browser path: the real Loader asks the API for 44_3001 with the opener and the exclusions, never lean',
                bundleAsks.length > 0 && bundleAsks.every(r => r.indexOf('/api/library/bundle/' + env3dRuntime.AssemblyValeId + '?') >= 0 &&
                    /[?&]opener=(etr|manual)/.test(r) && /[?&]exclude=/.test(r) && !/[?&]lean=/.test(r)),
                bundleAsks.slice(0, 2).join(' | '));
            check('browser path: the vents equal the host path\'s, ETR and Manual, at 12 and ' + canonical + ' degrees', same, rows.join('; '));

            // A three-bay vent: the MCP runner's own lantern (3000 x 2000) asks for two bays, but two
            // cannot centre on its ridge, so placement takes three ('Centring', D5). Its extra parts
            // (the third hinge pair, bay 3's glass, seals and foams, the second mullion's cap, bead and
            // foams, and ETR's three-bay actuator bracket) must reach SketchUp on the app's own path:
            // the browser path, the bundle the API sends and the full bundle (the runner's) must agree.
            const three = [];
            let threeSame = true;
            for (const opener of ['etr', 'manual']) {
                const lantern   = () => seedLantern({ w: 3000, d: 2000, opener, p: canonical, bays: 2 });
                const runImport = await exportLantern(real, lantern());
                const viaImport = ventPick(runImport);
                const viaServed = ventPick(await exportLantern(env,     lantern()));
                const viaFull   = ventPick(await exportLantern(envFull, lantern()));
                const s         = runImport.solve;
                threeSame = threeSame && s.RequestedBays === 2 && s.EffectiveBays === 3 && viaImport.parts > 0 &&
                    viaImport.text === viaServed.text && viaImport.text === viaFull.text;
                three.push(`${opener}: asked ${s.RequestedBays}, placed ${s.EffectiveBays} (${s.BaysForcedReason}), ${viaImport.parts} parts` +
                    (viaImport.text === viaServed.text && viaImport.text === viaFull.text ? '' : ' DIFFERENT'));
            }
            check('browser path: a three-bay vent (3000 x 2000, the MCP runner\'s lantern) gives the same vents as the bundle the API sends and the full bundle',
                threeSame, three.join('; '));

            // The VALIDATOR's FAIL, kept as a regression: a config without a module name must fail
            // loudly (the vent notice, no vents), and must never ask for ".../undefined".
            const before = imported.length;
            const saved  = ventSettings.LoaderModuleFile;
            let nameless;
            try {
                delete ventSettings.LoaderModuleFile;
                nameless = await exportLantern(await boot(null, true), seedLantern({ w: 4000, d: 2500, opener: 'etr' }));
            } finally {
                ventSettings.LoaderModuleFile = saved;
            }
            const na = ventAssembly(nameless.built.Payload);
            const nw = nameless.built.Payload.Summary.Warnings || [];
            check('browser path: with no LoaderModuleFile the export still succeeds, with no vents and the notice, and nothing named undefined is asked for',
                nameless.built.Ok === true && !!na && na.Parts.length === 0 && nw.indexOf(ventSettings.Notices.RuntimeUnavailable) >= 0 &&
                    imported.slice(before).every(s => !/undefined|null/.test(s)) && requested.every(r => !/undefined|null/.test(r)),
                nw.filter(w => /vent/i.test(w)).join(' | '));
        } finally {
            globalThis.fetch = realFetch;
        }
    }

    // -- WARNING WORDS: JSON TRUMPS JS ----------------------------------------------------------
    // Every vent warning's words live in the config's Notices; no script of the SketchUp export
    // types any of them (a typed copy had drifted from the JSON: VALIDATOR, 08-Dec-2026).
    const ventNotices = appConfig.VghLantern__SketchUpExport__Config__RoofVents.Notices;
    const exportDir   = path.join(MOD, '80__System__SketchUpExport');
    const exportCode  = fs.readdirSync(exportDir).filter(f => /\.(js|mjs|cjs)$/.test(f))
        .map(f => ({ File: f, Text: fs.readFileSync(path.join(exportDir, f), 'utf8') }));
    const typedCopies = [];
    Object.keys(ventNotices).forEach(k => exportCode.forEach(c => {
        if (c.Text.indexOf(String(ventNotices[k]).trim()) >= 0) typedCopies.push(k + ' in ' + c.File);
    }));
    const orForms     = exportCode.filter(c => /notices\.[A-Za-z]+\s*\|\|/.test(c.Text)).map(c => c.File);
    check('warning words: all ' + Object.keys(ventNotices).length + ' notices come from the config, none typed in the ' + exportCode.length + ' export scripts',
        Object.keys(ventNotices).length > 0 && typedCopies.length === 0 && orForms.length === 0, typedCopies.concat(orForms).join(' | '));

    // A page or runner without the vent encoder still exports, and says why in the config's words.
    const encoderGlobal = env.sandbox.VghLantern__SketchUpExport__Encoders__RoofVents;
    let unloaded;
    env.sandbox.VghLantern__SketchUpExport__Encoders__RoofVents = null;      // <-- delete does not reach a vm global
    try {
        unloaded = await exportLantern(env, seedLantern({ w: 3000, d: 2000, opener: 'etr' }));
    } finally {
        env.sandbox.VghLantern__SketchUpExport__Encoders__RoofVents = encoderGlobal;
    }
    const uw = unloaded.built.Payload.Summary.Warnings || [];
    check('encoder not loaded: the export succeeds, no vent assembly, the config\'s EncoderNotLoaded notice',
        unloaded.built.Ok === true && !ventAssembly(unloaded.built.Payload) && uw.indexOf(ventNotices.EncoderNotLoaded) >= 0,
        uw.filter(w => /vent/i.test(w)).join(' | '));

    // -- PER-BAR TRIMS --------------------------------------------------------------------------
    const Loader = env.sandbox.VghLantern__AppData__GlazeBarSystemLoader;
    const real   = typeof Loader.VghLantern__GlazeBarSystemLoader__ResolveTrimPartForAsset === 'function';
    const trimId = '45_2032';
    if (!real) {
        const lanternParts = await Loader.VghLantern__GlazeBarSystemLoader__ResolveParts(seedLantern({ w: 3000, d: 2000 }));
        const base = lanternParts.find(p => p.AssetId === '45_2031') || lanternParts[lanternParts.length - 1];
        Loader.VghLantern__GlazeBarSystemLoader__ResolveTrimPartForAsset = async (assetId) =>
            Object.assign({}, base, { AssetId: assetId, PartName: 'Vent trim (dev check stub)' });
    }
    let changed = [];
    const trims = await exportLantern(env, seedLantern({ w: 3000, d: 2000 }), (barSet) => {
        changed = barSet.Bars.slice(0, 2).map(b => b.Id);
        barSet.Bars.slice(0, 2).forEach(b => { b.TrimProfileId = trimId; b.VentId = 'VNT-TEST'; });
    });
    const barParts = trims.built.Payload.Model.Assemblies.find(a => a.Key === 'glazeBars').Parts;
    const trimFor  = id => barParts.filter(p => p.Attributes.PartRole === 'glazeBarTrim' && p.Attributes.BarId === id);
    check(`per-bar trim: the two changed bars export ${trimId} with TrimProfileId and VentId (${real ? 'real helper' : 'stub helper'})`,
        changed.every(id => trimFor(id).length > 0 && trimFor(id).every(p => p.Attributes.PartCode === trimId && p.Attributes.TrimProfileId === trimId && p.Attributes.VentId === 'VNT-TEST')));
    const others = barParts.filter(p => p.Attributes.PartRole === 'glazeBarTrim' && changed.indexOf(p.Attributes.BarId) < 0);
    check('per-bar trim: every other bar keeps the lantern\'s trim and no vent attributes',
        others.length > 0 && others.every(p => p.Attributes.PartCode !== trimId && !('TrimProfileId' in p.Attributes) && !('VentId' in p.Attributes)));

    console.log(`\n${failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    process.exitCode = failures === 0 ? 0 : 1;
})().catch(err => { console.error(err); process.exitCode = 1; });
