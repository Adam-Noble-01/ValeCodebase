/* =============================================================================
   VALE LANTERN DESIGNER MCP - NODE ENGINE RUNNER
   =============================================================================

   FILE       : Na__LanternDesignerMcp__NodeRunner__Engine__.cjs
   PURPOSE    : Run the shipped Lantern Designer JavaScript modules in Node
                without a browser: project validation, geometry solve, glazing
                panel schedule, quantity takeoff, and SketchUp build payload
                export.
   CREATED    : 25-Nov-2026

   DESCRIPTION:
   - ONE GEOMETRY BRAIN. Every geometric calculation, schema normalisation,
     plan size basis sync, finish sync, and SketchUp build payload goes through
     the real classic scripts in 02__Src__AppModules/. Nothing is re-implemented
     in Python.
   - fetch() is backed by the local filesystem inside Vale__LanternDesigner so
     every system loader (base frame, ridge, hip, glaze bar, interior joinery,
     component and profile libraries) runs its real load and stitch path.
   - Roof vents (08-Dec-2026): the vent rules come from the Detail Library
     record on disk, and the vent geometry from the Detail Library's own
     resolve module and bundle reader, imported from its app folder beside
     this one (never copied). Without them a lantern that asks for a vent
     exports without one, and the payload's Warnings say why.
   - Reads one JSON request object from stdin and writes one JSON reply object
     to stdout. Diagnostics go to stderr only so stdout stays valid JSON.

   ACTIONS:
     catalog          Return app version, valid roof forms, finishes, glazing
                      specs, validation envelope, and seed lantern template.
     normalise        Normalise a full project object (or a single lantern)
                      through ProjectSchemaValidator, PlanSizeBasis and
                      JoineryFinishSync.
     create_project   Build a brand new normalised project JSON seeded from
                      VghLantern__NewProject__SeedLantern__Config.
     solve            Solve one lantern (SkeletonSolver, GlazeBarLayout,
                      GlazingPanelLayout, SettingOutModel, QuantityTakeoff).
     export_sketchup  Run VghLantern__SketchUpExport__PayloadBuilder__Build()
                      and return the complete v1.3.1 SketchUp build payload,
                      suggested filename, part counts, and warnings.

   ============================================================================= */

'use strict';

const fs   = require('fs');
const path = require('path');
const vm   = require('vm');


// -----------------------------------------------------------------------------
// REGION | Constants and Module Lists
// -----------------------------------------------------------------------------

const NA_APP_DIR = path.resolve(__dirname, '..');
const NA_MOD_DIR = path.join(NA_APP_DIR, '02__Src__AppModules');

const NA_MAIN_CONFIG_REL = '02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json';

// Roof vents (08-Dec-2026, Lantern 0.10.20). The rules come from the Detail Library record on disk
// (its Source__NodeRecordPath) and the vent geometry from the Detail Library's own runtime modules,
// imported where they live: never a copy (the SSOT rule).
const NA_VENT_RULES_CONFIG_REL = '02__Src__AppModules/02__AppData/VghLantern__AppData__RoofVentRules__Config__.json';
const NA_VENT_ENV3D_CONFIG_REL = '02__Src__AppModules/06__Env3d__ThreeRenderPipeline/Na__Env3d__RoofVents__Config.json';
const NA_DL_APP_DIR            = path.resolve(NA_APP_DIR, '..', 'Vale__ValeVision__DetailLibrary');
const NA_DL_BUNDLE_FROM_DISK   = '81__Testing__NodeUnitTests/Na__DetailLibrary__BundleFromDisk__.mjs';
const NA_DL_RESOLVE_MODULE     = 'Na__DetailLibrary__SsotRuntime__Resolve__.js';
const NA_DL_MECH_MODULE        = 'Na__DetailLibrary__SsotRuntime__VentMechanism__.js';

const NA_SYSTEM_CONFIG_OVERLAYS = [
    '02__Src__AppModules/02__AppData/VghLantern__AppData__UserMenuConfig__Defaults__.json',
    '02__Src__AppModules/02__AppData/Na__PbrMaterials__Config.json',
    '02__Src__AppModules/05__Env2d__SvgRenderPipeline/Na__Env2d__Config.json',
    '02__Src__AppModules/06__Env3d__ThreeRenderPipeline/Na__Env3d__Config.json',
    '02__Src__AppModules/26__System__CrossSectionView/Na__CrossSection__Config.json',
    '02__Src__AppModules/28__System__MeasureTool3d/Na__Measure3d__Config.json',
    '02__Src__AppModules/08__System__UserLogin/Na__UserLogin__Config.json',
    '02__Src__AppModules/09__System__LaternCreationWizard/Na__CreationWizard__Config.json',
    '02__Src__AppModules/10__System__DocumentManagementMode/Na__DocManagement__Config.json',
    '02__Src__AppModules/11__System__LandingScreen/Na__LandingScreen__Config.json',
    '02__Src__AppModules/12__System__ValeDatabaseApi/Na__ValeDatabase__Config.json',
    '02__Src__AppModules/20__System__LanternAssembly__EditorMode/Na__LanternEditor__Config.json',
    '02__Src__AppModules/20__System__LanternAssembly__EditorMode/Na__LanternEditor__Warnings__.json',
    '02__Src__AppModules/30__System__DrawingEditorMode/Na__DrawingEditor__Config.json',
    '02__Src__AppModules/35__System__SpecificationMode/Na__Specification__Config.json',
    '02__Src__AppModules/37__System__ClientDocumentMode/Na__ClientDocument__Config.json',
    '02__Src__AppModules/38__System__TermsAndConditions/Na__Terms__Config.json',
    '02__Src__AppModules/40__System__DocumentPreviewMode/Na__DocPreview__Config.json',
    '02__Src__AppModules/45__System__PdfDocumentWriter/Na__PdfWriter__Config.json',
    '02__Src__AppModules/80__System__SketchUpExport/Na__SketchUpExport__Config.json',
    '02__Src__AppModules/01__AppCore/Na__InfoTooltip__Config.json'
];

// Exact script order from index.html for the headless compute, data and export chain.
const NA_SCRIPT_MODULES = [
    // Utilities
    '03__AppUtils/VghLantern__AppUtils__DateFormatter__.js',
    '03__AppUtils/VghLantern__AppUtils__UnitConverter__.js',
    '03__AppUtils/VghLantern__AppUtils__ProjectSchemaValidator__.js',
    '03__AppUtils/VghLantern__AppUtils__JoineryFinishSync__.js',

    // Geometry Engine (single geometry brain)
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
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__PlanSizeBasis__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__ConstraintResolver__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__QuantityTakeoff__.js',
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__SettingOutModel__.js',

    // Data Layer (system loaders and asset caches)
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

    // SketchUp Export pipeline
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

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config Loading and Sandbox Boot
// -----------------------------------------------------------------------------

function Na__ReadJsonIfExists(fullPath) {
    if (!fs.existsSync(fullPath)) return null;
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

function Na__LoadMergedAppConfig() {
    const mainPath = path.join(NA_APP_DIR, NA_MAIN_CONFIG_REL);
    const merged = JSON.parse(fs.readFileSync(mainPath, 'utf8'));
    for (const rel of NA_SYSTEM_CONFIG_OVERLAYS) {
        const overlay = Na__ReadJsonIfExists(path.join(NA_APP_DIR, rel));
        if (overlay && typeof overlay === 'object') {
            Object.assign(merged, overlay);
        }
    }
    return merged;
}

function Na__DeriveFinishOptions(pbrConfig) {
    const project = (list) => {
        if (!Array.isArray(list)) return [];
        return list.map((f) => ({
            Name         : f.Name,
            MatCode      : f.MatCode,
            HexColor     : f.HexColor,
            RalReference : f.RalReference || f.PaintReference || '',
            Substrate    : f.Substrate,
            Description  : f.Description,
            IsDefault    : f.IsDefault === true
        }));
    };
    const defaultName = (list) => {
        if (!Array.isArray(list)) return '';
        const found = list.find((f) => f && f.IsDefault === true);
        return found ? (found.Name || '') : '';
    };
    const finishes = (pbrConfig && pbrConfig['VghLantern__PbrMaterials__Config__Finishes']) || [];
    const caps     = (pbrConfig && pbrConfig['VghLantern__PbrMaterials__Config__CapFinishes']) || [];
    const joinery  = (pbrConfig && pbrConfig['VghLantern__PbrMaterials__Config__JoineryFinishes']) || [];
    const defaults = (pbrConfig && pbrConfig['VghLantern__PbrMaterials__Config__FinishDefaults']) || {};

    return {
        'VghLantern__Finish__Options__Config__AvailableFinishes' : project(finishes),
        'VghLantern__Finish__Options__Config__CapFinishes'       : project(caps),
        'VghLantern__Finish__Options__Config__JoineryFinishes'   : project(joinery),
        'VghLantern__Finish__Options__Config__DefaultFinish'     : defaults.DefaultFinishName || '',
        'VghLantern__Finish__Options__Config__DefaultCapFinish'  : defaultName(caps),
        'VghLantern__Finish__Options__Config__DefaultTrimFinish' : defaultName(joinery)
    };
}

function Na__BootSandbox() {
    const appConfig = Na__LoadMergedAppConfig();
    const pbrConfig = appConfig['VghLantern__PbrMaterials__Config'] || {};
    const finishOptions = Na__DeriveFinishOptions(pbrConfig);

    const sections = {
        Application     : appConfig['VghLantern__Application__Config']            || {},
        LanternDefaults : appConfig['VghLantern__Lantern__GlobalDefaults__Config'] || {},
        NewProjectSeed  : appConfig['VghLantern__NewProject__SeedLantern__Config'] || {},
        RoofFormOptions : appConfig['VghLantern__RoofForm__Options__Config']       || {},
        GlazingOptions  : appConfig['VghLantern__Glazing__Options__Config']        || {},
        PbrMaterials    : pbrConfig,
        FinishOptions   : finishOptions,
        Validation      : appConfig['VghLantern__Validation__Config']              || {},
        DataLibraries   : appConfig['VghLantern__DataLibraries__Config']           || {},
        Env2d           : appConfig['VghLantern__Env2d__Config']                   || {},
        Env3d           : appConfig['VghLantern__Env3d__Config']                   || {},
        CrossSection    : appConfig['VghLantern__CrossSection__Config']            || {},
        CreationWizard  : appConfig['VghLantern__CreationWizard__Config']          || {},
        LanternEditor   : appConfig['VghLantern__LanternEditor__Config']           || {},
        EditorWarnings  : appConfig['VghLantern__LanternEditor__Warnings__Config'] || {},
        DrawingEditor   : appConfig['VghLantern__DrawingEditor__Config']           || {},
        Specification   : appConfig['VghLantern__Specification__Config']           || {},
        ClientDocument  : appConfig['VghLantern__ClientDocument__Config']          || {},
        Terms           : appConfig['VghLantern__Terms__Config']                   || {},
        DocPreview      : appConfig['VghLantern__DocPreview__Config']              || {},
        PdfWriter       : appConfig['VghLantern__PdfWriter__Config']               || {}
    };

    const state = {
        project        : null,
        lantern        : null,
        skeleton       : null,
        barSet         : null,
        componentIndex : null,
        profileIndex   : null,
        currentUser    : { code: 'LanternMcp', name: 'Lantern Designer MCP' }
    };

    const silentConsole = {
        log   : (...args) => process.stderr.write('[lantern-engine] ' + args.map(String).join(' ') + '\n'),
        info  : (...args) => process.stderr.write('[lantern-engine] ' + args.map(String).join(' ') + '\n'),
        warn  : (...args) => process.stderr.write('[lantern-engine] WARN: ' + args.map(String).join(' ') + '\n'),
        error : (...args) => process.stderr.write('[lantern-engine] ERROR: ' + args.map(String).join(' ') + '\n')
    };

    const sandbox = {
        console : silentConsole,
        Math, JSON, Date, Number, String, Array, Object, Boolean, RegExp, Error, TypeError, RangeError,
        Map, Set, Promise, Infinity, NaN, isNaN, isFinite, parseInt, parseFloat, setTimeout, clearTimeout
    };
    sandbox.window = sandbox;

    sandbox.VghLantern__AppCore__StateManager = {
        VghLantern__StateManager__GetAppConfig       : () => appConfig,
        VghLantern__StateManager__GetCurrentProject  : () => state.project,
        VghLantern__StateManager__SetCurrentProject  : (p) => { state.project = p; },
        VghLantern__StateManager__GetCurrentLantern  : () => state.lantern,
        VghLantern__StateManager__GetCurrentUser     : () => state.currentUser,
        VghLantern__StateManager__GetSolvedSkeleton  : () => state.skeleton,
        VghLantern__StateManager__GetSolvedBarSet    : () => state.barSet,
        VghLantern__StateManager__SetComponentIndex  : (idx) => { state.componentIndex = idx; },
        VghLantern__StateManager__GetComponentIndex  : () => state.componentIndex,
        VghLantern__StateManager__SetProfileIndex    : (idx) => { state.profileIndex = idx; },
        VghLantern__StateManager__GetProfileIndex    : () => state.profileIndex
    };

    sandbox.VghLantern__AppCore__ConfigLoader = {
        VghLantern__ConfigLoader__GetSection     : (name) => sections[name] || {},
        VghLantern__ConfigLoader__GetMergedConfig: () => appConfig,
        VghLantern__ConfigLoader__RequireNumber  : (s, k) => (s && typeof s[k] === 'number') ? s[k] : 0,
        VghLantern__ConfigLoader__RequireString  : (s, k) => (s && typeof s[k] === 'string') ? s[k] : '',
        VghLantern__ConfigLoader__RequireBoolean : (s, k) => !!(s && s[k] === true),
        VghLantern__ConfigLoader__RequireArray   : (s, k) => (s && Array.isArray(s[k])) ? s[k] : []
    };

    // Filesystem-backed fetch so all system loaders run their exact real paths.
    sandbox.fetch = (url) => {
        const clean = String(url || '').split('?')[0].replace(/^\/+/, '');
        let target = path.join(NA_APP_DIR, clean);
        // Handle API route aliases that point to static indexes in Vale__LanternDesigner.
        if (clean === 'api/component-index') {
            target = path.join(NA_APP_DIR, '05__Data__LanternComponentLibrary/VghLantern__ComponentDataIndex__.json');
        } else if (clean === 'api/profile-index') {
            target = path.join(NA_APP_DIR, '06__Data__LanternProfileLibrary/VghLantern__ProfileDataIndex__.json');
        } else if (clean === 'api/asset-registry') {
            target = path.join(NA_APP_DIR, 'VghLantern__AssetRegistry__.json');
        }
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
            return Promise.resolve({ ok: false, status: 404, text: () => Promise.resolve(''), json: () => Promise.reject(new Error('404 ' + clean)) });
        }
        const text = fs.readFileSync(target, 'utf8');
        return Promise.resolve({
            ok     : true,
            status : 200,
            text   : () => Promise.resolve(text),
            json   : () => Promise.resolve(JSON.parse(text))
        });
    };

    sandbox.VghLantern__SketchUpExport__DetailLibraryHost = Na__DetailLibraryHost();

    vm.createContext(sandbox);
    for (const rel of NA_SCRIPT_MODULES) {
        const full = path.join(NA_MOD_DIR, rel);
        if (!fs.existsSync(full)) {
            throw new Error('Missing Lantern Designer script module: ' + rel);
        }
        vm.runInContext(fs.readFileSync(full, 'utf8'), sandbox, { filename: rel });
    }

    return { sandbox, appConfig, sections, state };
}

// Preload the system indexes that GlazingPanelLayout and encoders consult synchronously.
async function Na__WarmSystemIndexes(sandbox) {
    const loaders = [
        ['VghLantern__AppData__AssetRegistry',              'VghLantern__AssetRegistry__Load'],
        ['VghLantern__AppData__ComponentIndexLoader',       'VghLantern__ComponentIndexLoader__LoadComponentIndex'],
        ['VghLantern__AppData__ProfileIndexLoader',         'VghLantern__ProfileIndexLoader__LoadProfileIndex'],
        ['VghLantern__AppData__GlazeBarSystemLoader',       'VghLantern__GlazeBarSystemLoader__LoadIndex'],
        ['VghLantern__AppData__BaseFrameSystemLoader',      'VghLantern__BaseFrameSystemLoader__LoadIndex'],
        ['VghLantern__AppData__InteriorJoinerySystemLoader','VghLantern__InteriorJoinerySystemLoader__LoadIndex'],
        ['VghLantern__AppData__RidgeSystemLoader',          'VghLantern__RidgeSystemLoader__LoadIndex'],
        ['VghLantern__AppData__HipSystemLoader',            'VghLantern__HipSystemLoader__LoadIndex'],
        ['VghLantern__AppData__BaseFrameSystemLoader',      'VghLantern__BaseFrameSystemLoader__PreloadParts'],         // <-- D44 (DATUM v1.52): the eaves sections the solve's winder check reads synchronously
        ['VghLantern__AppData__InteriorJoinerySystemLoader','VghLantern__InteriorJoinerySystemLoader__PreloadParts']    // <-- D44: every cornice choice's sections, the same
    ];
    for (const [modName, fnName] of loaders) {
        const mod = sandbox[modName];
        if (mod && typeof mod[fnName] === 'function') {
            try {
                await mod[fnName]();
            } catch (err) {
                process.stderr.write('[lantern-engine] preload warning ' + modName + ': ' + err.message + '\n');
            }
        }
    }
    Na__UseVentRulesFromDisk(sandbox);
}

// The vent rules, read from the Detail Library record on disk and handed to the loader, which in
// Node has no API to fetch from. Without them the solve reports the rules unavailable, and a lantern
// that asks for a vent exports without one, with a warning.
function Na__UseVentRulesFromDisk(sandbox) {
    const Rules = sandbox.VghLantern__AppData__RoofVentRulesLoader;
    if (!Rules || typeof Rules.VghLantern__RoofVentRulesLoader__UseRecord !== 'function') return;
    try {
        const config = JSON.parse(fs.readFileSync(path.join(NA_APP_DIR, NA_VENT_RULES_CONFIG_REL), 'utf8'));
        const source = config.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Source;
        const record = JSON.parse(fs.readFileSync(path.join(NA_APP_DIR, source.Source__NodeRecordPath), 'utf8'));
        Rules.VghLantern__RoofVentRulesLoader__UseRecord(record, config, { ValeId: source.Source__ValeId, ContentSha256: '', Source: 'disk' });
    } catch (err) {
        process.stderr.write('[lantern-engine] roof vent rules not loaded: ' + err.message + '\n');
    }
}

// The Detail Library host the roof vent encoder asks for its geometry: the Detail Library's own
// resolve module and its on-disk bundle reader, imported from the Detail Library app folder (a
// sibling of this app) on first use. The fetch always runs first, so the resolve stays synchronous.
function Na__DetailLibraryHost() {
    const { pathToFileURL } = require('url');
    let modules = null;
    const load = async () => {
        if (modules) return modules;
        const env3d   = JSON.parse(fs.readFileSync(path.join(NA_APP_DIR, NA_VENT_ENV3D_CONFIG_REL), 'utf8'));
        const runtime = env3d.VghLantern__Env3d__RoofVents__Config.VghLantern__Env3d__RoofVents__Config__Runtime;
        const folder  = String(runtime.RuntimeFolder || '').split('/').filter(Boolean);
        const disk    = await import(pathToFileURL(path.join(NA_DL_APP_DIR, NA_DL_BUNDLE_FROM_DISK)).href);
        const resolve = await import(pathToFileURL(path.join(NA_DL_APP_DIR, ...folder, NA_DL_RESOLVE_MODULE)).href);
        // D42: the runtime's pure mechanism march, when the runtime has it. Without it
        // PoseVentSuMm answers null and the encoder exports the vents as stored, with its warning.
        const mechPath = path.join(NA_DL_APP_DIR, ...folder, NA_DL_MECH_MODULE);
        const mech     = fs.existsSync(mechPath) ? await import(pathToFileURL(mechPath).href) : null;
        modules = { disk, resolve, mech };
        return modules;
    };
    return {
        FetchBundle: async (valeId) => (await load()).disk.Na__DlTest__BundleFromDisk(valeId),
        ResolveDetailSuMm: (bundle, params) => {
            if (!modules) throw new Error('Detail Library runtime not loaded before the resolve');
            return modules.resolve.Na__DlSsot__ResolveDetailSuMm(bundle, params);
        },
        PoseVentSuMm: (resolved, angleDeg, opts) => {
            if (!modules) throw new Error('Detail Library runtime not loaded before the pose');
            const fn = modules.mech && modules.mech.Na__DlSsot__PoseVentSuMm;
            return typeof fn === 'function' ? fn(resolved, angleDeg, opts) : null;
        }
    };
}

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Shared Helpers (Normalisation, Patching, Solving)
// -----------------------------------------------------------------------------

function Na__TodayStamp(sandbox) {
    const fmt = sandbox.VghLantern__AppUtils__DateFormatter;
    if (fmt && typeof fmt.VghLantern__DateFormatter__FormatDdMmmYyyyHms === 'function') {
        return fmt.VghLantern__DateFormatter__FormatDdMmmYyyyHms(new Date());
    }
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function Na__ApplySeedTemplate(lantern, template) {
    if (!template || typeof template !== 'object') return lantern;
    for (const [blockKey, blockVal] of Object.entries(template)) {
        if (!blockVal || typeof blockVal !== 'object' || Array.isArray(blockVal)) continue;
        if (!lantern[blockKey] || typeof lantern[blockKey] !== 'object') lantern[blockKey] = {};
        for (const [fieldKey, fieldVal] of Object.entries(blockVal)) {
            lantern[blockKey][fieldKey] = JSON.parse(JSON.stringify(fieldVal));
        }
    }
    return lantern;
}

function Na__CreateSeedLantern(sandbox, sections, sortOrder) {
    const seedCfg = sections.NewProjectSeed || {};
    const template = seedCfg['VghLantern__NewProject__SeedLantern__Config__LanternTemplate'] || {};
    const lantern = Na__ApplySeedTemplate({}, template);
    if (!lantern['Lantern__Identity__Config']) lantern['Lantern__Identity__Config'] = {};
    lantern['Lantern__Identity__Config']['Lantern__Identity__Config__Id'] =
        'ltn_' + String(Date.now()).slice(-6) + '_' + String(sortOrder || 0);
    lantern['Lantern__Identity__Config']['Lantern__Identity__Config__SortOrder'] = Number(sortOrder || 0);
    return lantern;
}

function Na__NormaliseProject(sandbox, projectData, sourceLabel) {
    const validator = sandbox.VghLantern__AppUtils__ProjectSchemaValidator;
    const res = validator.VghLantern__SchemaValidator__ValidateAndNormaliseProject(projectData, sourceLabel || 'LanternMcp');
    const out = (res && res.ProjectData) ? res.ProjectData : projectData;

    // Synchronise PlanSizeBasis on every lantern so all three size pairs stay in lockstep.
    const basisMod = sandbox.VghLantern__Geometry__PlanSizeBasis;
    const lanterns = out['VghLantern__ProjectFile__Lanterns'] || [];
    if (basisMod && typeof basisMod.VghLantern__PlanSizeBasis__Sync === 'function') {
        for (const ltn of lanterns) {
            basisMod.VghLantern__PlanSizeBasis__Sync(ltn);
        }
    }
    return { projectData: out, didMutate: !!(res && res.DidMutate), notes: (res && res.Notes) || [] };
}

function Na__SolveOneLantern(sandbox, lantern) {
    const skeleton = sandbox.VghLantern__Geometry__SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
    const barSet = sandbox.VghLantern__Geometry__GlazeBarLayout
        ? sandbox.VghLantern__Geometry__GlazeBarLayout.VghLantern__GlazeBarLayout__Layout(skeleton, lantern)
        : null;
    const panelSet = (sandbox.VghLantern__Geometry__GlazingPanelLayout && barSet)
        ? sandbox.VghLantern__Geometry__GlazingPanelLayout.VghLantern__GlazingPanelLayout__Layout(skeleton, barSet, lantern)
        : null;
    const settingOut = sandbox.VghLantern__Geometry__SettingOutModel
        ? sandbox.VghLantern__Geometry__SettingOutModel.VghLantern__SettingOutModel__Build(skeleton, barSet, lantern)
        : null;
    const takeoff = sandbox.VghLantern__Geometry__QuantityTakeoff
        ? sandbox.VghLantern__Geometry__QuantityTakeoff.VghLantern__QuantityTakeoff__BuildForLantern(skeleton, barSet, lantern)
        : null;

    return { skeleton, barSet, panelSet, settingOut, takeoff };
}

function Na__SummariseSolve(lantern, solved) {
    const { skeleton, barSet, panelSet, settingOut, takeoff } = solved;
    const idCfg   = lantern['Lantern__Identity__Config'] || {};
    const formCfg = lantern['Lantern__Form__Config'] || {};
    const dimCfg  = lantern['Lantern__Dimensions__Config'] || {};
    const finCfg  = lantern['Lantern__FinishAndGlazing__Config'] || {};
    const upCfg   = lantern['Lantern__BuildersUpstandAndBase__Config'] || {};
    const barCfg  = lantern['Lantern__GlazingBars__Config'] || {};
    const joinCfg = lantern['Lantern__InteriorJoinery__Config'] || {};
    const finlCfg = lantern['Lantern__Finials__Config'] || {};
    const meta    = (skeleton && skeleton.Meta) || {};

    const checks = (settingOut && Array.isArray(settingOut.Checks)) ? settingOut.Checks : [];
    const failedChecks = checks.filter((c) => c.Status !== 'pass' && c.Pass !== true);
    const warnings = []
        .concat(Array.isArray(meta.Warnings) ? meta.Warnings : [])
        .concat(barSet && Array.isArray(barSet.Warnings) ? barSet.Warnings : [])
        .concat(panelSet && Array.isArray(panelSet.Warnings) ? panelSet.Warnings : []);

    const panels = (panelSet && Array.isArray(panelSet.Panels)) ? panelSet.Panels : [];
    const panelSummary = panels.map((p) => ({
        Code             : p.Code,
        Side             : p.Side,
        Shape            : p.Shape,
        OverallWidthMm   : p.OverallWidthMm,
        OverallLengthMm  : p.OverallLengthMm,
        AreaSqM          : p.AreaSqM
    }));

    const members = (skeleton && Array.isArray(skeleton.Members)) ? skeleton.Members : [];
    const memberCounts = {};
    for (const m of members) {
        memberCounts[m.Role] = (memberCounts[m.Role] || 0) + 1;
    }

    return {
        Identity: {
            Id        : idCfg['Lantern__Identity__Config__Id'] || '',
            Title     : idCfg['Lantern__Identity__Config__Title'] || '',
            Reference : idCfg['Lantern__Identity__Config__Reference'] || '',
            Quantity  : idCfg['Lantern__Identity__Config__Quantity'] || 1
        },
        Configuration: {
            RoofForm             : formCfg['Lantern__Form__Config__RoofForm'],
            SizeBasis            : dimCfg['Lantern__Dimensions__Config__SizeBasis'] || 'externalUpstand',
            WidthMm              : dimCfg['Lantern__Dimensions__Config__WidthMm'],
            DepthMm              : dimCfg['Lantern__Dimensions__Config__DepthMm'],
            EavesDatumWidthMm    : dimCfg['Lantern__Dimensions__Config__EavesDatumWidthMm'],
            EavesDatumDepthMm    : dimCfg['Lantern__Dimensions__Config__EavesDatumDepthMm'],
            InternalUpstandWidthMm : dimCfg['Lantern__Dimensions__Config__InternalUpstandWidthMm'],
            InternalUpstandDepthMm : dimCfg['Lantern__Dimensions__Config__InternalUpstandDepthMm'],
            PitchDegrees         : meta.PitchDegrees,
            UpstandHeightMm      : upCfg['Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm'],
            UpstandThicknessMm   : upCfg['Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm'],
            FrameHeightMm        : upCfg['Lantern__BuildersUpstandAndBase__Config__FrameHeightMm'],
            SetOutMode           : barCfg['Lantern__GlazingBars__Config__SetOutMode'],
            TargetSpacingMm      : barCfg['Lantern__GlazingBars__Config__TargetSpacingMm'],
            FrameFinish          : finCfg['Lantern__FinishAndGlazing__Config__FrameFinish'],
            CapFinish            : barCfg['Lantern__GlazingBars__Config__CapFinish'],
            JoineryPaintFinish   : finCfg['Lantern__FinishAndGlazing__Config__JoineryPaintFinish'],
            GlazingSpec          : finCfg['Lantern__FinishAndGlazing__Config__GlazingSpec'],
            GlazingTint          : finCfg['Lantern__FinishAndGlazing__Config__GlazingTint'],
            CorniceOptionId      : joinCfg['Lantern__InteriorJoinery__Config__CorniceOptionId'],
            EavesTrimEnabled     : joinCfg['Lantern__InteriorJoinery__Config__EavesTrimEnabled'],
            CornicePackerEnabled : joinCfg['Lantern__InteriorJoinery__Config__CornicePackerEnabled'],
            FinialsEnabled       : finlCfg['Lantern__Finials__Config__Enabled'],
            FinialComponentId    : finlCfg['Lantern__Finials__Config__FinialComponentId']
        },
        SolvedGeometry: {
            WidthMm            : meta.WidthMm,
            DepthMm            : meta.DepthMm,
            PitchDegrees       : meta.PitchDegrees,
            RidgeLengthMm      : meta.RidgeLengthMm,
            RidgeRiseMm        : meta.RidgeRiseMm,
            EavesLevelMm       : meta.EavesLevelMm,
            RidgeLevelMm       : meta.RidgeLevelMm,
            RafterLengthMm     : meta.RafterLengthMm,
            HipLengthMm        : meta.HipLengthMm,
            UpstandHeightMm    : meta.UpstandHeightMm,
            UpstandThicknessMm : meta.UpstandThicknessMm,
            BaseFrameHeightMm  : meta.BaseFrameHeightMm,
            MemberCounts       : memberCounts
        },
        GlazeBars: barSet ? {
            TotalBars      : Array.isArray(barSet.Bars) ? barSet.Bars.length : 0,
            SpacingMm      : barSet.Meta ? barSet.Meta.SpacingMm : null,
            RidgePaneCount : barSet.Meta ? barSet.Meta.RidgePaneCount : null,
            HipEndBars     : barSet.Meta ? barSet.Meta.HipEndBarCount : null,
            SetOutMode     : barSet.Meta ? barSet.Meta.SetOutMode : null
        } : null,
        GlazingPanels: {
            Count       : panels.length,
            TotalAreaSqM: panelSet && panelSet.Meta ? panelSet.Meta.TotalAreaSqM : null,
            MaxPaneSqM  : panelSet && panelSet.Meta ? panelSet.Meta.MaxPaneAreaSqM : null,
            Panels      : panelSummary
        },
        SettingOutChecks: {
            Total  : checks.length,
            Passed : checks.length - failedChecks.length,
            Failed : failedChecks.map((c) => ({ Label: c.Label, DeltaMm: c.DeltaMm }))
        },
        TakeoffSummary: takeoff ? {
            TotalRoofAreaSqM : takeoff.TotalRoofAreaSqM,
            GlazingAreaSqM   : takeoff.GlazingAreaSqM,
            BarCount         : takeoff.BarCount
        } : null,
        Warnings: warnings
    };
}

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Action Handlers
// -----------------------------------------------------------------------------

async function Na__HandleRequest(request) {
    const { sandbox, appConfig, sections, state } = Na__BootSandbox();
    const action = request.action;

    if (action === 'catalog') {
        await Na__WarmSystemIndexes(sandbox);
        const appMeta = sections.Application || {};
        const roofOpts = sections.RoofFormOptions || {};
        const finOpts  = sections.FinishOptions || {};
        const glazOpts = sections.GlazingOptions || {};
        const valOpts  = sections.Validation || {};
        const skpCfg   = appConfig['VghLantern__SketchUpExport__Config__Payload'] || {};

        let corniceOptions = [];
        const joinLoader = sandbox.VghLantern__AppData__InteriorJoinerySystemLoader;
        if (joinLoader && typeof joinLoader.VghLantern__InteriorJoinerySystemLoader__ListCorniceOptions === 'function') {
            corniceOptions = joinLoader.VghLantern__InteriorJoinerySystemLoader__ListCorniceOptions() || [];
        }

        let trimOptions = [];
        const barLoader = sandbox.VghLantern__AppData__GlazeBarSystemLoader;
        if (barLoader && typeof barLoader.VghLantern__GlazeBarSystemLoader__ListTrimOptions === 'function') {
            trimOptions = barLoader.VghLantern__GlazeBarSystemLoader__ListTrimOptions() || [];
        }

        return {
            ok: true,
            appVersion           : appMeta['VghLantern__Application__Config__AppVersion'] || 'unknown',
            sketchUpSchemaVersion: skpCfg['SchemaVersion'] || 'unknown',
            roofForms            : roofOpts['VghLantern__RoofForm__Options__Config__RoofForms'] || [],
            disabledRoofForms    : roofOpts['VghLantern__RoofForm__Options__Config__DisabledRoofForms'] || [],
            exteriorFinishes     : (finOpts['VghLantern__Finish__Options__Config__AvailableFinishes'] || []).map((f) => f.Name),
            joineryFinishes      : (finOpts['VghLantern__Finish__Options__Config__JoineryFinishes'] || []).map((f) => f.Name),
            glazingSpecs         : glazOpts['VghLantern__Glazing__Options__Config__GlazingSpecs'] || [],
            glazingTints         : glazOpts['VghLantern__Glazing__Options__Config__GlazingTints'] || [],
            corniceOptions       : corniceOptions.map((c) => ({ Id: c.Value || c.OptionId || c.ProductCode || '', Name: c.Label || '' })),
            glazeBarTrimOptions  : trimOptions.map((t) => ({ Id: t.Value || t.OptionId || t.ProductCode || '', Name: t.Label || '', DepthMm: t.DepthMm })),
            sizeBases            : ['externalUpstand', 'eavesDatum', 'internalUpstand'],
            setOutModes          : ['Mode01', 'Mode02'],
            validationBounds     : valOpts
        };
    }

    if (action === 'create_project') {
        const metaIn = request.metadata || {};
        const stamp = Na__TodayStamp(sandbox);
        const seedLantern = Na__CreateSeedLantern(sandbox, sections, 0);
        if (request.lanternTitle) {
            seedLantern['Lantern__Identity__Config']['Lantern__Identity__Config__Title'] = String(request.lanternTitle);
        }

        const rawProject = {
            'VghLantern__ProjectFile__Metadata': {
                'VghLantern__ProjectFile__Metadata__ProjectCode'    : String(metaIn.projectCode || ''),
                'VghLantern__ProjectFile__Metadata__ProjectName'    : String(metaIn.projectName || ''),
                'VghLantern__ProjectFile__Metadata__DocumentName'   : String(metaIn.documentName || metaIn.projectName || ''),
                'VghLantern__ProjectFile__Metadata__ClientName'     : String(metaIn.clientName || ''),
                'VghLantern__ProjectFile__Metadata__SiteAddress'    : String(metaIn.siteAddress || ''),
                'VghLantern__ProjectFile__Metadata__DocumentStatus' : String(metaIn.documentStatus || 'Draft'),
                'VghLantern__ProjectFile__Metadata__DateCreated'    : stamp,
                'VghLantern__ProjectFile__Metadata__DateModified'   : stamp,
                'VghLantern__ProjectFile__Metadata__RevisionCode'   : String(metaIn.revisionCode || 'A'),
                'VghLantern__ProjectFile__Metadata__Author'         : String(metaIn.author || ''),
                'VghLantern__ProjectFile__Metadata__LibraryId'      : String(metaIn.libraryId || '')
            },
            'VghLantern__ProjectFile__Lanterns': [seedLantern]
        };

        const normalised = Na__NormaliseProject(sandbox, rawProject, 'CreateProject');
        return {
            ok          : true,
            projectData : normalised.projectData,
            notes       : normalised.notes
        };
    }

    if (action === 'normalise_project') {
        const raw = request.projectData;
        if (!raw || typeof raw !== 'object') {
            throw new Error('normalise_project requires projectData');
        }
        // Optional patch to one lantern before normalising.
        if (request.patchLantern) {
            const p = request.patchLantern;
            const list = Array.isArray(raw['VghLantern__ProjectFile__Lanterns'])
                ? raw['VghLantern__ProjectFile__Lanterns'] : (raw['VghLantern__ProjectFile__Lanterns'] = []);
            let idx = typeof p.index === 'number' ? p.index : 0;
            if (p.addNew) {
                const fresh = Na__CreateSeedLantern(sandbox, sections, list.length);
                list.push(fresh);
                idx = list.length - 1;
            }
            if (idx < 0 || idx >= list.length) {
                throw new Error('Lantern index out of range: ' + idx);
            }
            const target = list[idx];
            const updates = p.updates || {};
            for (const [blockKey, blockVal] of Object.entries(updates)) {
                if (!blockVal || typeof blockVal !== 'object') continue;
                if (!target[blockKey] || typeof target[blockKey] !== 'object') target[blockKey] = {};
                for (const [fieldKey, fieldVal] of Object.entries(blockVal)) {
                    target[blockKey][fieldKey] = fieldVal;
                }
            }
            // Apply finish macro sync if requested (mirrors editor ControlDescriptors).
            const sync = sandbox.VghLantern__AppUtils__JoineryFinishSync;
            if (sync) {
                if (p.syncExteriorFinish) {
                    sync.VghLantern__JoineryFinishSync__ApplyExteriorMacroWrite(target, p.syncExteriorFinish);
                }
                if (p.syncJoineryFinish) {
                    sync.VghLantern__JoineryFinishSync__ApplyMacroWrite(target, p.syncJoineryFinish);
                }
            }
            // Synchronise PlanSizeBasis after dimension or basis edits.
            const basisMod = sandbox.VghLantern__Geometry__PlanSizeBasis;
            if (basisMod && typeof basisMod.VghLantern__PlanSizeBasis__Sync === 'function') {
                basisMod.VghLantern__PlanSizeBasis__Sync(target);
            }
        }

        if (raw['VghLantern__ProjectFile__Metadata']) {
            raw['VghLantern__ProjectFile__Metadata']['VghLantern__ProjectFile__Metadata__DateModified'] = Na__TodayStamp(sandbox);
        }

        const normalised = Na__NormaliseProject(sandbox, raw, 'NormaliseProject');
        return {
            ok          : true,
            projectData : normalised.projectData,
            didMutate   : normalised.didMutate,
            notes       : normalised.notes
        };
    }

    if (action === 'solve') {
        await Na__WarmSystemIndexes(sandbox);
        let project = request.projectData;
        if (!project && request.lantern) {
            project = {
                'VghLantern__ProjectFile__Metadata': {},
                'VghLantern__ProjectFile__Lanterns': [request.lantern]
            };
        }
        if (!project) throw new Error('solve requires projectData or lantern');

        const normalised = Na__NormaliseProject(sandbox, project, 'Solve').projectData;
        const lanterns = normalised['VghLantern__ProjectFile__Lanterns'] || [];
        const idx = Math.max(0, Math.min(lanterns.length - 1, Number(request.lanternIndex || 0)));
        const lantern = lanterns[idx];
        if (!lantern) throw new Error('No lantern at index ' + idx);

        const solved = Na__SolveOneLantern(sandbox, lantern);
        return {
            ok           : true,
            lanternIndex : idx,
            lanternCount : lanterns.length,
            summary      : Na__SummariseSolve(lantern, solved)
        };
    }

    if (action === 'export_sketchup') {
        await Na__WarmSystemIndexes(sandbox);
        const rawProject = request.projectData;
        if (!rawProject || typeof rawProject !== 'object') {
            throw new Error('export_sketchup requires projectData');
        }

        const normalised = Na__NormaliseProject(sandbox, rawProject, 'SketchUpExport').projectData;
        const lanterns = normalised['VghLantern__ProjectFile__Lanterns'] || [];
        const idx = Math.max(0, Math.min(lanterns.length - 1, Number(request.lanternIndex || 0)));
        const lantern = lanterns[idx];
        if (!lantern) throw new Error('No lantern at index ' + idx);

        const solved = Na__SolveOneLantern(sandbox, lantern);
        state.project  = normalised;
        state.lantern  = lantern;
        state.skeleton = solved.skeleton;
        state.barSet   = solved.barSet;

        if (request.exportedBy) {
            state.currentUser = { code: 'LanternMcp', name: String(request.exportedBy) };
        }

        const builder = sandbox.VghLantern__SketchUpExport__PayloadBuilder;
        const built = await builder.VghLantern__SketchUpExport__PayloadBuilder__Build();
        if (!built || !built.Ok) {
            return {
                ok      : false,
                error   : (built && built.Message) || 'SketchUp payload build failed.'
            };
        }

        const payload = built.Payload;
        const summary = Na__SummariseSolve(lantern, solved);

        // Optional direct write to disk inside Node to keep stdout light when exporting large JSONs.
        let bytesWritten = 0;
        let outputPath = null;
        if (request.outputPath) {
            outputPath = path.resolve(String(request.outputPath));
            fs.mkdirSync(path.dirname(outputPath), { recursive: true });
            const jsonText = JSON.stringify(payload, null, 2);
            fs.writeFileSync(outputPath, jsonText, 'utf8');
            bytesWritten = Buffer.byteLength(jsonText, 'utf8');
        }

        const assemblyCounts = (payload.Model && Array.isArray(payload.Model.Assemblies))
            ? payload.Model.Assemblies.map((a) => ({
                Key   : a.Key,
                Name  : a.Name,
                Role  : a.Role || 'model',
                Parts : Array.isArray(a.Parts) ? a.Parts.length : 0
            }))
            : [];

        return {
            ok               : true,
            filename         : built.Filename,
            outputPath       : outputPath,
            bytesWritten     : bytesWritten,
            schemaVersion    : payload.Meta ? payload.Meta.SchemaVersion : '',
            appVersion       : payload.Meta ? payload.Meta.AppVersion : '',
            rootGroupName    : payload.Model ? payload.Model.RootGroupName : '',
            tagCount         : payload.Model && payload.Model.Tags ? payload.Model.Tags.length : 0,
            materialCount    : payload.Model && payload.Model.Materials ? payload.Model.Materials.length : 0,
            definitionCount  : payload.Model && payload.Model.Definitions ? payload.Model.Definitions.length : 0,
            assemblies       : assemblyCounts,
            payloadSummary   : payload.Summary || {},
            solveSummary     : summary,
            payload          : request.returnPayload ? payload : undefined
        };
    }

    throw new Error('Unknown engine action: ' + String(action));
}

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Entry Point (stdin JSON -> stdout JSON)
// -----------------------------------------------------------------------------

(async () => {
    try {
        const chunks = [];
        for await (const chunk of process.stdin) {
            chunks.push(chunk);
        }
        const rawText = Buffer.concat(chunks).toString('utf8').trim();
        const request = rawText ? JSON.parse(rawText) : {};
        const reply = await Na__HandleRequest(request);
        process.stdout.write(JSON.stringify(reply) + '\n');
    } catch (err) {
        process.stdout.write(JSON.stringify({
            ok    : false,
            error : err && err.message ? err.message : String(err),
            stack : err && err.stack ? String(err.stack).split('\n').slice(0, 6) : []
        }) + '\n');
        process.exitCode = 1;
    }
})();

// endregion -------------------------------------------------------------------
