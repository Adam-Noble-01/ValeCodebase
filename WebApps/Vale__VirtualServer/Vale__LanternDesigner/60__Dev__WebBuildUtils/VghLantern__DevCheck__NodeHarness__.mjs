/* =============================================================================
   VGHLANTERN - DEV CHECK | NODE HARNESS
   =============================================================================

   FILE       : VghLantern__DevCheck__NodeHarness__.mjs
   NAMESPACE  : VghLantern
   MODULE     : DevCheck - NodeHarness
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Boot the Lantern Designer headless in Node, for the dev checks
   CREATED    : 04-Dec-2026

   DESCRIPTION:
   - The shared half of the projection dev checks (lesson L105): it puts a
     minimal browser on the global, maps the import map's bare specifiers to the
     vendored files, runs the classic scripts, warms the system indexes, and
     reads the sandbox Master Library's lanterns, plus three variants made in
     memory. Each check imports it and does only its own comparing.
   - Also a Web Worker over node:worker_threads, so the app's real worker pools
     run headless, with switches to take workers away, refuse them, or make one
     die part way through a run.
   - Reads design files and writes nothing.

   ---------------------------------------------------------------------------

   THE LANTERN SET

     Every lantern of every job in the sandbox Master Library (the testing
     server's copies of the demo jobs), then three variants of 3010's Kitchen
     Lantern, changed in memory and never saved:

       PYRAMID     Roof form Pyramid, 3000 x 3000, a finial at the apex.
       HEAVY       Spire finials and the fleur cresting switched on.
       ALTERNATE   The glaze bar hip and the leaded only ridge.

   ---------------------------------------------------------------------------

   THE WORKER

   new Worker(url, { type : 'module' }) starts a worker_threads thread on a small
   bootstrap (a data: URL) that gives it a self with onmessage and postMessage,
   holds any message that arrives before the module has loaded, then imports the
   module the app asked for. Messages and errors come back as the browser's
   events. The modes:

       shim     the worker above
       none     no Worker at all, as a browser without module workers
       refuse   a Worker that throws when made
       fail     the worker above, but each thread dies on its Nth message

   ---------------------------------------------------------------------------

   PUBLIC API:
       ReadCommonArguments(argv, extra)      -> settings, with Library, Job, Lantern, Variants
       Boot()                                -> Promise<{ AppConfig, State }>
       CollectLanterns(settings)             -> [{ Job, Project, Index, Variant, Label }]
       Solve(entry, state, callerName)       -> { Lantern, Skeleton, BarSet }
       ImportProjectedEdges(fileName)        -> Promise<module>
       ImportAppModule(relativePath)         -> Promise<module>
       InstallWorker(mode, failAtMessage)    set the global Worker
       Title(lantern)                        -> the lantern's title

   ---------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.7 - Created: the harness half of the intersect
                 kernel check, shared with the cut lines in the workers check, and
                 the Web Worker over worker_threads.

   ============================================================================= */

import fs       from 'fs';
import path     from 'path';
import vm       from 'vm';
import { register } from 'node:module';
import { Worker as NodeWorker } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'url';

// =============================================================================
// REGION | Dev Check Node Harness
// =============================================================================

// -----------------------------------------------------------------------------
// REGION | Paths and Lists
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Where Things Are
    // ------------------------------------------------------------
    const APP_DIR      =  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const MOD_DIR      =  path.join(APP_DIR, '02__Src__AppModules');
    const VENDOR_DIR   =  path.join(APP_DIR, '04__Src__Dependencies__VersionLocked');
    const FAKE_ORIGIN  =  'http://vghlantern.local/';                         // <-- Relative URLs are resolved against this, then mapped back to the app folder

    const MAIN_CONFIG_REL  =  '02__Src__AppModules/02__AppData/VghLantern__AppConfig__Main__.json';

    // The overlay list and the script order are the Lantern Designer MCP's
    // (96__Dev__McpServer__Python\Na__LanternDesignerMcp__NodeRunner__Engine__.cjs),
    // which keeps them in index.html order. The SketchUp export scripts are left
    // out: nothing staged here needs them.
    const SYSTEM_CONFIG_OVERLAYS  =  [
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

    const SCRIPT_MODULES  =  [
        '03__AppUtils/VghLantern__AppUtils__DateFormatter__.js',
        '03__AppUtils/VghLantern__AppUtils__UnitConverter__.js',
        '03__AppUtils/VghLantern__AppUtils__ProjectSchemaValidator__.js',
        '03__AppUtils/VghLantern__AppUtils__JoineryFinishSync__.js',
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
        '02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js'
    ];

    // The MCP's list names LoadComponentIndex and LoadProfileIndex, which no
    // longer exist (it skips a missing loader silently). The real names are below,
    // and a missing one stops the check.
    const INDEX_LOADERS  =  [
        [ 'VghLantern__AppData__AssetRegistry',               'VghLantern__AssetRegistry__Load' ],
        [ 'VghLantern__AppData__ComponentIndexLoader',        'VghLantern__ComponentIndexLoader__LoadIndex' ],
        [ 'VghLantern__AppData__ProfileIndexLoader',          'VghLantern__ProfileIndexLoader__LoadIndex' ],
        [ 'VghLantern__AppData__GlazeBarSystemLoader',        'VghLantern__GlazeBarSystemLoader__LoadIndex' ],
        [ 'VghLantern__AppData__BaseFrameSystemLoader',       'VghLantern__BaseFrameSystemLoader__LoadIndex' ],
        [ 'VghLantern__AppData__InteriorJoinerySystemLoader', 'VghLantern__InteriorJoinerySystemLoader__LoadIndex' ],
        [ 'VghLantern__AppData__RidgeSystemLoader',           'VghLantern__RidgeSystemLoader__LoadIndex' ],
        [ 'VghLantern__AppData__HipSystemLoader',             'VghLantern__HipSystemLoader__LoadIndex' ]
    ];
    // ------------------------------------------------------------


    // FUNCTION | Read the Arguments Every Check Shares, and Its Own
    // ------------------------------------------------------------
    // extra maps a flag to a handler(settings, nextValue) returning true when the
    // flag took a value. Anything unknown stops the check.
    export function VghLantern__DevCheck__NodeHarness__ReadCommonArguments(argv, extra) {
        const settings  =  {
            Library  : path.join(process.env.LOCALAPPDATA || '', 'VghLantern__TestServer', 'Sandbox', 'Vale__Projects__MasterLibrary'),
            Job      : '',
            Lantern  : '',
            Variants : true
        };
        const handlers  =  extra || {};

        for (let i = 2; i < argv.length; i++) {
            const flag  =  argv[i];
            if (flag === '--library')          { settings.Library   =  argv[++i]; }
            else if (flag === '--job')         { settings.Job       =  argv[++i]; }
            else if (flag === '--lantern')     { settings.Lantern   =  argv[++i]; }
            else if (flag === '--no-variants') { settings.Variants  =  false; }
            else if (Object.prototype.hasOwnProperty.call(handlers, flag)) {
                if (handlers[flag](settings, argv[i + 1]) === true) i++;
            }
            else { throw new Error('Unknown argument: ' + flag); }
        }

        return settings;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Headless Browser Surface (Lesson L105)
// -----------------------------------------------------------------------------

    // FUNCTION | Map the Import Map's Bare Specifiers to the Vendored Files
    // ------------------------------------------------------------
    // The same table as index.html's import map, entry for entry (the Projector
    // reaches clipper2-js through three-edge-projection's index). Vendored .js
    // files carry ES module syntax without a package.json saying so, so every .js
    // under the app folder is loaded as a module (the classic scripts are never
    // imported; they run in vm).
    function VghLantern__DevCheck__NodeHarness__RegisterHooks() {
        const vendored  =  function(folder, file) {
            return pathToFileURL(path.join(VENDOR_DIR, folder, file)).href;
        };
        const exact  =  {
            'three'                        : vendored('01__Vendor__ThreeJs__v0.184.0', 'build/three.module.js'),
            'three/webgpu'                 : vendored('01__Vendor__ThreeJs__v0.184.0', 'build/three.webgpu.js'),
            'three/tsl'                    : vendored('01__Vendor__ThreeJs__v0.184.0', 'build/three.tsl.js'),
            'three-mesh-bvh'               : vendored('02__Vendor__ThreeMeshBvh__v0.9.9', 'src/index.js'),
            'three-mesh-bvh/worker'        : vendored('02__Vendor__ThreeMeshBvh__v0.9.9', 'src/workers/index.js'),
            'three-mesh-bvh/webgpu'        : vendored('02__Vendor__ThreeMeshBvh__v0.9.9', 'src/webgpu/index.js'),
            'clipper2-js'                  : vendored('03__Vendor__Clipper2Js__v0.9.0', 'fesm2020/clipper2-js.mjs'),
            'three-edge-projection'        : vendored('04__Vendor__ThreeEdgeProjection__v0.0.10', 'src/index.js'),
            'three-edge-projection/worker' : vendored('04__Vendor__ThreeEdgeProjection__v0.0.10', 'src/worker/index.js'),
            'three-edge-projection/webgpu' : vendored('04__Vendor__ThreeEdgeProjection__v0.0.10', 'src/webgpu/index.js')
        };
        const prefix  =  {
            'three/addons/' : pathToFileURL(path.join(VENDOR_DIR, '01__Vendor__ThreeJs__v0.184.0', 'examples', 'jsm')).href + '/'
        };
        const appUrl  =  pathToFileURL(APP_DIR).href + '/';

        const source  =  [
            'const EXACT  = ' + JSON.stringify(exact) + ';',
            'const PREFIX = ' + JSON.stringify(prefix) + ';',
            'const APP    = ' + JSON.stringify(appUrl) + ';',
            'export async function resolve(specifier, context, nextResolve) {',
            '    if (Object.prototype.hasOwnProperty.call(EXACT, specifier)) return { url : EXACT[specifier], shortCircuit : true };',
            '    const keys = Object.keys(PREFIX);',
            '    for (let k = 0; k < keys.length; k++) {',
            '        if (specifier.indexOf(keys[k]) === 0) return { url : PREFIX[keys[k]] + specifier.slice(keys[k].length), shortCircuit : true };',
            '    }',
            '    return nextResolve(specifier, context);',
            '}',
            'export async function load(url, context, nextLoad) {',
            '    if (url.indexOf(APP) === 0 && /\\.js$/.test(url)) return nextLoad(url, Object.assign({}, context, { format : "module" }));',
            '    return nextLoad(url, context);',
            '}'
        ].join('\n');

        register('data:text/javascript,' + encodeURIComponent(source));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Inert Element
    // ------------------------------------------------------------
    // Enough of an element for module top levels and the procedural textures: a
    // 2D context that hands out pixel buffers and ignores what is put back.
    function VghLantern__DevCheck__NodeHarness__InertElement(tagName) {
        return {
            tagName   : String(tagName || '').toUpperCase(),
            width     : 0,
            height    : 0,
            style     : {},
            dataset   : {},
            children  : [],
            classList : {
                add      : function() {},
                remove   : function() {},
                toggle   : function() { return false; },
                contains : function() { return false; }
            },
            appendChild          : function(child) { return child; },
            removeChild          : function(child) { return child; },
            addEventListener     : function() {},
            removeEventListener  : function() {},
            setAttribute         : function() {},
            getAttribute         : function() { return null; },
            querySelector        : function() { return null; },
            querySelectorAll     : function() { return []; },
            getBoundingClientRect: function() { return { left : 0, top : 0, right : 0, bottom : 0, width : 0, height : 0, x : 0, y : 0 }; },
            getContext           : function() {
                return {
                    createImageData : function(width, height) {
                        return { width : width, height : height, data : new Uint8ClampedArray(width * height * 4) };
                    },
                    getImageData : function(x, y, width, height) {
                        return { width : width, height : height, data : new Uint8ClampedArray(width * height * 4) };
                    },
                    putImageData : function() {},
                    fillRect     : function() {},
                    drawImage    : function() {}
                };
            }
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Map a Fetched URL Back to a File in the App Folder
    // ------------------------------------------------------------
    function VghLantern__DevCheck__NodeHarness__AppPathForUrl(url) {
        let clean  =  String(url || '');
        if (clean.indexOf(FAKE_ORIGIN) === 0) clean  =  clean.slice(FAKE_ORIGIN.length);

        clean  =  clean.split('?')[0].split('#')[0].replace(/^\.\//, '').replace(/^\/+/, '');
        clean  =  decodeURIComponent(clean);

        // The API routes the browser asks for, answered by their static indexes
        // as the Lantern Designer MCP answers them.
        if (clean === 'api/component-index') return path.join(APP_DIR, '05__Data__LanternComponentLibrary', 'VghLantern__ComponentDataIndex__.json');
        if (clean === 'api/profile-index')   return path.join(APP_DIR, '06__Data__LanternProfileLibrary', 'VghLantern__ProfileDataIndex__.json');
        if (clean === 'api/asset-registry')  return path.join(APP_DIR, 'VghLantern__AssetRegistry__.json');

        return path.join(APP_DIR, clean);
    }
    // ------------------------------------------------------------


    // FUNCTION | Put a Minimal Browser on the Global
    // ------------------------------------------------------------
    function VghLantern__DevCheck__NodeHarness__InstallBrowserSurface() {
        globalThis.window            =  globalThis;
        globalThis.self              =  globalThis;
        globalThis.devicePixelRatio  =  1;
        globalThis.location          =  { href : FAKE_ORIGIN, origin : FAKE_ORIGIN.slice(0, -1), pathname : '/', search : '', hash : '' };

        globalThis.addEventListener     =  function() {};
        globalThis.removeEventListener  =  function() {};
        globalThis.matchMedia           =  function() {
            return { matches : false, addEventListener : function() {}, removeEventListener : function() {} };
        };

        globalThis.requestAnimationFrame  =  function(callback) {
            return setTimeout(function() { callback(performance.now()); }, 0);
        };
        globalThis.cancelAnimationFrame   =  function(handle) { clearTimeout(handle); };

        globalThis.document  =  {
            body                : VghLantern__DevCheck__NodeHarness__InertElement('body'),
            documentElement     : VghLantern__DevCheck__NodeHarness__InertElement('html'),
            createElement       : function(tagName) { return VghLantern__DevCheck__NodeHarness__InertElement(tagName); },
            createElementNS     : function(ns, tagName) { return VghLantern__DevCheck__NodeHarness__InertElement(tagName); },
            getElementById      : function() { return null; },
            querySelector       : function() { return null; },
            querySelectorAll    : function() { return []; },
            addEventListener    : function() {},
            removeEventListener : function() {}
        };

        // Request accepts only absolute URLs in Node; the browser resolves relative
        // ones against the page. Give them the fake origin, which fetch strips.
        const NodeRequest  =  globalThis.Request;
        globalThis.Request  =  function(input, init) {
            let target  =  input;
            if (typeof target === 'string' && !/^[a-z][a-z0-9+.-]*:/i.test(target)) {
                target  =  FAKE_ORIGIN + target.replace(/^\.\//, '').replace(/^\/+/, '');
            }
            return new NodeRequest(target, init);
        };

        const NodeResponse  =  globalThis.Response;
        globalThis.fetch  =  function(input) {
            const url     =  (typeof input === 'string') ? input : ((input && input.url) ? input.url : String(input));
            const target  =  VghLantern__DevCheck__NodeHarness__AppPathForUrl(url);

            if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
                return Promise.resolve(new NodeResponse('', { status : 404 }));
            }
            return Promise.resolve(new NodeResponse(fs.readFileSync(target), { status : 200 }));
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | The Merged App Config, as the Browser Assembles It
    // ------------------------------------------------------------
    function VghLantern__DevCheck__NodeHarness__LoadAppConfig() {
        const merged  =  JSON.parse(fs.readFileSync(path.join(APP_DIR, MAIN_CONFIG_REL), 'utf8'));

        for (let i = 0; i < SYSTEM_CONFIG_OVERLAYS.length; i++) {
            const full  =  path.join(APP_DIR, SYSTEM_CONFIG_OVERLAYS[i]);
            if (!fs.existsSync(full)) continue;

            const overlay  =  JSON.parse(fs.readFileSync(full, 'utf8'));
            if (overlay && typeof overlay === 'object') Object.assign(merged, overlay);
        }

        return merged;
    }
    // ------------------------------------------------------------


    // FUNCTION | State Manager and Config Loader Stand Ins, Then the Classic Scripts
    // ------------------------------------------------------------
    // The stand ins are the Lantern Designer MCP's. The scripts run in THIS context
    // (not a vm sandbox) because the Env3d modules read them from window.
    function VghLantern__DevCheck__NodeHarness__BootClassicScripts(appConfig, state) {
        globalThis.VghLantern__AppCore__StateManager  =  {
            VghLantern__StateManager__GetAppConfig      : function() { return appConfig; },
            VghLantern__StateManager__GetCurrentProject : function() { return state.Project; },
            VghLantern__StateManager__SetCurrentProject : function(project) { state.Project  =  project; },
            VghLantern__StateManager__GetCurrentLantern : function() { return state.Lantern; },
            VghLantern__StateManager__GetCurrentUser    : function() { return { code : 'DevCheck', name : 'Projection Dev Check' }; },
            VghLantern__StateManager__GetSolvedSkeleton : function() { return state.Skeleton; },
            VghLantern__StateManager__GetSolvedBarSet   : function() { return state.BarSet; },
            VghLantern__StateManager__SetComponentIndex : function(index) { state.ComponentIndex  =  index; },
            VghLantern__StateManager__GetComponentIndex : function() { return state.ComponentIndex; },
            VghLantern__StateManager__SetProfileIndex   : function(index) { state.ProfileIndex  =  index; },
            VghLantern__StateManager__GetProfileIndex   : function() { return state.ProfileIndex; }
        };

        globalThis.VghLantern__AppCore__ConfigLoader  =  {
            VghLantern__ConfigLoader__GetSection      : function() { return {}; },
            VghLantern__ConfigLoader__GetMergedConfig : function() { return appConfig; },
            VghLantern__ConfigLoader__RequireNumber   : function(s, k) { return (s && typeof s[k] === 'number') ? s[k] : 0; },
            VghLantern__ConfigLoader__RequireString   : function(s, k) { return (s && typeof s[k] === 'string') ? s[k] : ''; },
            VghLantern__ConfigLoader__RequireBoolean  : function(s, k) { return !!(s && s[k] === true); },
            VghLantern__ConfigLoader__RequireArray    : function(s, k) { return (s && Array.isArray(s[k])) ? s[k] : []; }
        };

        for (let i = 0; i < SCRIPT_MODULES.length; i++) {
            const full  =  path.join(MOD_DIR, SCRIPT_MODULES[i]);
            vm.runInThisContext(fs.readFileSync(full, 'utf8'), { filename : full });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Warm the System Indexes the Builders Read Synchronously
    // ------------------------------------------------------------
    async function VghLantern__DevCheck__NodeHarness__WarmIndexes() {
        for (let i = 0; i < INDEX_LOADERS.length; i++) {
            const owner  =  globalThis[INDEX_LOADERS[i][0]];
            const load   =  owner ? owner[INDEX_LOADERS[i][1]] : null;
            if (typeof load !== 'function') throw new Error('Index loader missing: ' + INDEX_LOADERS[i].join('.'));
            await load();
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Boot Everything a Staged Lantern Needs
    // ------------------------------------------------------------
    // The hooks, the browser surface, the merged config, the classic scripts and
    // the indexes, in that order. Install the Worker (InstallWorker) before
    // importing any module that makes workers.
    export async function VghLantern__DevCheck__NodeHarness__Boot() {
        VghLantern__DevCheck__NodeHarness__RegisterHooks();
        VghLantern__DevCheck__NodeHarness__InstallBrowserSurface();

        const appConfig  =  VghLantern__DevCheck__NodeHarness__LoadAppConfig();
        const state      =  { Project : null, Lantern : null, Skeleton : null, BarSet : null, ComponentIndex : null, ProfileIndex : null };

        VghLantern__DevCheck__NodeHarness__BootClassicScripts(appConfig, state);
        await VghLantern__DevCheck__NodeHarness__WarmIndexes();

        return { AppConfig : appConfig, State : state };
    }
    // ------------------------------------------------------------


    // FUNCTION | Import an App Module by Its Path Under 02__Src__AppModules
    // ------------------------------------------------------------
    export function VghLantern__DevCheck__NodeHarness__ImportAppModule(relativePath) {
        return import(pathToFileURL(path.join(MOD_DIR, relativePath)).href);
    }
    // ------------------------------------------------------------


    // FUNCTION | Import One of the Projected Edges Modules
    // ------------------------------------------------------------
    export function VghLantern__DevCheck__NodeHarness__ImportProjectedEdges(fileName) {
        return VghLantern__DevCheck__NodeHarness__ImportAppModule(path.join('27__System__ProjectedEdges2d', fileName));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | A Web Worker Over worker_threads
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Worker Thread's Bootstrap
    // ------------------------------------------------------------
    // A data: URL module, so the shim needs no file of its own. It holds messages
    // that arrive while the app's worker module is still loading, then hands them
    // over in order. FailAt above zero makes the thread throw on that message, which
    // is how a worker dying part way through a run is staged.
    const WORKER_BOOTSTRAP  =  [
        'import { parentPort, workerData } from "node:worker_threads";',
        'globalThis.self = globalThis;',
        'const held = [];',
        'let loaded = false;',
        'let seen = 0;',
        'self.postMessage = function(message, transfer) { parentPort.postMessage(message, transfer || []); };',
        'const deliver = function(data) { if (typeof self.onmessage === "function") self.onmessage({ data : data }); };',
        'parentPort.on("message", function(data) {',
        '    seen++;',
        '    if (workerData.FailAt > 0 && seen === workerData.FailAt) throw new Error("DevCheck: this worker was told to die on message " + seen);',
        '    if (!loaded) { held.push(data); return; }',
        '    deliver(data);',
        '});',
        'await import(workerData.Url);',
        'loaded = true;',
        'for (let i = 0; i < held.length; i++) deliver(held[i]);',
        'held.length = 0;'
    ].join('\n');
    // ------------------------------------------------------------


    // FUNCTION | Set the Global Worker for This Run
    // ------------------------------------------------------------
    // Must run before the app's worker pool is imported only in the sense that the
    // pool checks typeof Worker each time it decides; it reads the global late, so
    // installing first is simply the safe order.
    export function VghLantern__DevCheck__NodeHarness__InstallWorker(mode, failAtMessage) {
        if (mode === 'none') {
            delete globalThis.Worker;
            return;
        }

        if (mode === 'refuse') {
            globalThis.Worker  =  function() {
                throw new Error('DevCheck: this run refuses to make workers');
            };
            return;
        }

        if (mode !== 'shim' && mode !== 'fail') {
            throw new Error('Unknown worker mode: ' + mode);
        }

        const bootstrapUrl  =  new URL('data:text/javascript,' + encodeURIComponent(WORKER_BOOTSTRAP));
        const failAt        =  (mode === 'fail') ? (failAtMessage || 2) : 0;

        const ShimWorker  =  function(url) {
            const shim     =  this;
            const target   =  (url instanceof URL) ? url.href : String(url);

            shim.onmessage   =  null;
            shim.onerror     =  null;
            shim.Listeners   =  { message : [], error : [] };
            shim.Thread      =  new NodeWorker(bootstrapUrl, { workerData : { Url : target, FailAt : failAt } });

            shim.Thread.on('message', function(data) {
                const event  =  { data : data };
                if (typeof shim.onmessage === 'function') shim.onmessage(event);
                shim.Listeners.message.slice().forEach(function(listener) { listener(event); });
            });

            shim.Thread.on('error', function(error) {
                const event  =  { message : (error && error.message) ? error.message : String(error), error : error };
                if (typeof shim.onerror === 'function') shim.onerror(event);
                shim.Listeners.error.slice().forEach(function(listener) { listener(event); });
            });
        };

        ShimWorker.prototype.postMessage  =  function(message, transfer) {
            this.Thread.postMessage(message, Array.isArray(transfer) ? transfer : []);
        };
        ShimWorker.prototype.addEventListener  =  function(type, listener) {
            if (this.Listeners[type]) this.Listeners[type].push(listener);
        };
        ShimWorker.prototype.removeEventListener  =  function(type, listener) {
            const list  =  this.Listeners[type];
            if (!list) return;
            const at  =  list.indexOf(listener);
            if (at >= 0) list.splice(at, 1);
        };
        ShimWorker.prototype.terminate  =  function() {
            this.Thread.terminate();
        };

        globalThis.Worker  =  ShimWorker;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Lantern Set
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Lantern's Title for the Report
    // ------------------------------------------------------------
    export function VghLantern__DevCheck__NodeHarness__Title(lantern) {
        const identity  =  lantern['Lantern__Identity__Config'] || {};
        return String(identity['Lantern__Identity__Config__Title'] || identity['Lantern__Identity__Config__Id'] || '(untitled)');
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Lantern in the Library, Then the Variants
    // ------------------------------------------------------------
    export function VghLantern__DevCheck__NodeHarness__CollectLanterns(settings) {
        const found  =  [];
        let   kitchen  =  null;

        const years  =  fs.readdirSync(settings.Library).filter(function(name) { return /^ValeProjects__\d{4}$/.test(name); }).sort();
        for (let y = 0; y < years.length; y++) {
            const yearDir  =  path.join(settings.Library, years[y]);
            const jobs     =  fs.readdirSync(yearDir).sort();

            for (let j = 0; j < jobs.length; j++) {
                const designDir  =  path.join(yearDir, jobs[j], 'LanternDesigner', 'UserData__LanternDesign');
                if (!fs.existsSync(designDir)) continue;

                const files  =  fs.readdirSync(designDir).filter(function(name) { return /^VghLantern__ProjectFile__.*\.json$/.test(name); }).sort();
                for (let f = 0; f < files.length; f++) {
                    const project   =  JSON.parse(fs.readFileSync(path.join(designDir, files[f]), 'utf8'));
                    const lanterns  =  project['VghLantern__ProjectFile__Lanterns'] || [];

                    for (let l = 0; l < lanterns.length; l++) {
                        const entry  =  { Job : jobs[j], Project : project, Index : l, Variant : '' };
                        entry.Label  =  jobs[j] + ' | ' + VghLantern__DevCheck__NodeHarness__Title(lanterns[l]);
                        if (!kitchen && /Kitchen/i.test(VghLantern__DevCheck__NodeHarness__Title(lanterns[l])) && jobs[j].indexOf('3010') === 0) {
                            kitchen  =  entry;
                        }
                        found.push(entry);
                    }
                }
            }
        }

        if (settings.Variants) {
            const base  =  kitchen || found[0];
            if (!base) throw new Error('No lanterns found under ' + settings.Library);

            found.push(VghLantern__DevCheck__NodeHarness__Variant(base, 'PYRAMID', function(lantern) {
                lantern['Lantern__Form__Config']['Lantern__Form__Config__RoofForm']              =  'Pyramid';
                lantern['Lantern__Dimensions__Config']['Lantern__Dimensions__Config__WidthMm']   =  3000;
                lantern['Lantern__Dimensions__Config']['Lantern__Dimensions__Config__DepthMm']   =  3000;
                lantern['Lantern__Finials__Config']['Lantern__Finials__Config__Enabled']         =  true;
                lantern['Lantern__Finials__Config']['Lantern__Finials__Config__PlaceAtApex']     =  true;
            }));
            found.push(VghLantern__DevCheck__NodeHarness__Variant(base, 'HEAVY', function(lantern) {
                lantern['Lantern__Finials__Config']['Lantern__Finials__Config__Enabled']                  =  true;
                lantern['Lantern__Finials__Config']['Lantern__Finials__Config__FinialComponentId']        =  '50_2001';
                lantern['Lantern__RidgeAndHips__Config']['Lantern__RidgeAndHips__Config__CrestingEnabled']     =  true;
                lantern['Lantern__RidgeAndHips__Config']['Lantern__RidgeAndHips__Config__CrestingComponentId'] =  'VGH_CRS0001';
            }));
            found.push(VghLantern__DevCheck__NodeHarness__Variant(base, 'ALTERNATE', function(lantern) {
                lantern['Lantern__RidgeAndHips__Config']['Lantern__RidgeAndHips__Config__HipTypeKey']    =  'glazeBarHip';
                lantern['Lantern__RidgeAndHips__Config']['Lantern__RidgeAndHips__Config__RidgeTypeKey']  =  'leadedOnly';
            }));
        }

        return found.filter(function(entry) {
            if (settings.Job && entry.Job.indexOf(settings.Job) < 0) return false;
            if (settings.Lantern && entry.Label.toLowerCase().indexOf(settings.Lantern.toLowerCase()) < 0) return false;
            return true;
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Variant: a Deep Copy of One Lantern, Changed in Memory
    // ------------------------------------------------------------
    function VghLantern__DevCheck__NodeHarness__Variant(base, name, change) {
        const project  =  JSON.parse(JSON.stringify(base.Project));
        const lantern  =  project['VghLantern__ProjectFile__Lanterns'][base.Index];
        change(lantern);

        project['VghLantern__ProjectFile__Lanterns']  =  [ lantern ];
        return {
            Job     : base.Job,
            Project : project,
            Index   : 0,
            Variant : name,
            Label   : name + ' (from ' + base.Label + ')'
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Normalise, Solve and Lay Out One Lantern, and Make It Current
    // ------------------------------------------------------------
    // What the app does before it draws: the schema validator's normalising pass,
    // the plan size basis, the skeleton solve and the glaze bar layout. The state
    // the stand ins read is pointed at the result.
    export function VghLantern__DevCheck__NodeHarness__Solve(entry, state, callerName) {
        const Validator  =  globalThis.VghLantern__AppUtils__ProjectSchemaValidator;
        const Basis      =  globalThis.VghLantern__Geometry__PlanSizeBasis;
        const Solver     =  globalThis.VghLantern__Geometry__SkeletonSolver;
        const BarLayout  =  globalThis.VghLantern__Geometry__GlazeBarLayout;

        const normalised  =  Validator.VghLantern__SchemaValidator__ValidateAndNormaliseProject(entry.Project, callerName);
        const project     =  (normalised && normalised.ProjectData) ? normalised.ProjectData : entry.Project;
        const lantern     =  project['VghLantern__ProjectFile__Lanterns'][entry.Index];
        Basis.VghLantern__PlanSizeBasis__Sync(lantern);

        const skeleton  =  Solver.VghLantern__SkeletonSolver__Solve(lantern);
        const barSet    =  BarLayout.VghLantern__GlazeBarLayout__Layout(skeleton, lantern);

        state.Project   =  project;
        state.Lantern   =  lantern;
        state.Skeleton  =  skeleton;
        state.BarSet    =  barSet;

        return { Lantern : lantern, Skeleton : skeleton, BarSet : barSet };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

// endregion -------------------------------------------------------------------
