// Proves the modernised factory Specification tab (v0.10.28):
//   - Six Vale factory departments + Project Overview landing page with 11 SVG icons
//   - Saw Mill rough-sawn timber board ladder, width/length allowances & H/W/L sort
//   - Wood Machine Shop finished timber (mitres, long/short edges, 0.5 mm drum
//     sanding per marked face, Seen vs NOT SEEN grading) + Timber Sheet Material
//   - Metal Shop Aluminium Fabrication (mitres, long/short edges, v0.10.27 ridge
//     plumb cuts) + Lead Manufacture (flat unpunched strips & HipApexCowl blank)
//   - Glass Shop interactive 2-pane-per-unit view + editable row descriptions
//   - Paint Shop surface area (#.## m2), provisional paint tins & powder-coat split
//   - Pre-Assembly hardware kit, Shipping preview, lazy caching & schema validation
//   - Zero regression in Preview & Send's SectionManager__DescribeDocument contract
const fs   = require('fs');
const vm   = require('vm');
const path = require('path');

const APP = path.join(__dirname, '..');
const MOD = path.join(APP, '02__Src__AppModules');
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));

const mainConfig = readJson(path.join(MOD, '02__AppData/VghLantern__AppConfig__Main__.json'));
const specConfig = readJson(path.join(MOD, '35__System__SpecificationMode/Na__Specification__Config.json')).VghLantern__Specification__Config;
const ventConfig = readJson(path.join(MOD, '02__AppData/VghLantern__AppData__RoofVentRules__Config__.json'));
const recordPath = path.join(APP, ventConfig.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Source.Source__NodeRecordPath);
const ventRecord = fs.existsSync(recordPath) ? readJson(recordPath) : null;
const appConfig  = Object.assign({}, mainConfig,
    readJson(path.join(MOD, '02__AppData/Na__PbrMaterials__Config.json')),
    readJson(path.join(MOD, '06__Env3d__ThreeRenderPipeline/Na__Env3d__Config.json')));
const factoryCfg = specConfig.VghLantern__Specification__Config__FactoryDepartments;

const FILES = [
    '03__AppUtils/VghLantern__AppUtils__UnitConverter__.js',
    '03__AppUtils/VghLantern__AppUtils__ProjectSchemaValidator__.js',
    '02__AppData/VghLantern__AppData__AssetRegistry__.js',
    '02__AppData/VghLantern__AppData__RidgeHipDepthTable__.js',
    '02__AppData/VghLantern__AppData__GlazeBarSystemLoader__.js',
    '02__AppData/VghLantern__AppData__BaseFrameSystemLoader__.js',
    '02__AppData/VghLantern__AppData__InteriorJoinerySystemLoader__.js',
    '02__AppData/VghLantern__AppData__RidgeSystemLoader__.js',
    '02__AppData/VghLantern__AppData__HipSystemLoader__.js',
    '02__AppData/VghLantern__AppData__RoofVentRulesLoader__.js',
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
    '04__MathUtils__LanternGeometry/VghLantern__Geometry__ManufacturingTakeoff__.js',
    '35__System__SpecificationMode/VghLantern__Specification__DocumentModel__.js',
    '35__System__SpecificationMode/VghLantern__Specification__TakeoffTableRenderer__.js',
    '35__System__SpecificationMode/VghLantern__Specification__ScheduleRenderer__.js',
    '35__System__SpecificationMode/VghLantern__Specification__GlazingSchedule__.js',
    '35__System__SpecificationMode/VghLantern__Specification__GlazingScheduleRenderer__.js',
    '35__System__SpecificationMode/VghLantern__Specification__DiagramPrimitives__.js',
    '35__System__SpecificationMode/VghLantern__Specification__FactorySheets__.js',
    '35__System__SpecificationMode/VghLantern__Specification__JobNotes__.js',
    '35__System__SpecificationMode/VghLantern__Specification__SectionManager__.js'
];

const missingKeys = new Set();
const strict = (type, empty) => (block, key, label) => {
    const value = block ? block[key] : undefined;
    const ok = type === 'array' ? Array.isArray(value) : typeof value === type;
    if (!ok) { missingKeys.add(`${label || '?'} -> ${key}`); return empty; }
    return value;
};

const SECTIONS = {
    Specification  : specConfig,
    GlazingOptions : mainConfig.VghLantern__Glazing__Options__Config
};

function makeLantern(o) {
    return {
        Lantern__Identity__Config: {
            Lantern__Identity__Config__Id        : o.id,
            Lantern__Identity__Config__Title     : o.title,
            Lantern__Identity__Config__Reference : o.ref || ''
        },
        Lantern__Form__Config: {
            Lantern__Form__Config__RoofForm : o.form || 'Hipped Ridge'
        },
        Lantern__Dimensions__Config: {
            Lantern__Dimensions__Config__WidthMm : o.w,
            Lantern__Dimensions__Config__DepthMm : o.d
        },
        Lantern__RoofPitch__Config: {
            Lantern__RoofPitch__Config__PitchDegrees : o.p
        },
        Lantern__BuildersUpstandAndBase__Config: {
            Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm    : 150,
            Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm : 110
        },
        Lantern__GlazingBars__Config: {
            Lantern__GlazingBars__Config__SetOutMode                : o.mode || 'Mode01',
            Lantern__GlazingBars__Config__TargetSpacingMm           : o.s || 400,
            Lantern__GlazingBars__Config__HorizontalTransomEnabled  : !!o.transom,
            Lantern__GlazingBars__Config__TrimOptionId              : o.trimOpt || 'trim01',
            Lantern__GlazingBars__Config__TrimFinish                : o.trimFinish || 'Farrow and Ball Ammonite',
            Lantern__GlazingBars__Config__CapFinish                 : o.capFinish || 'Anthracite Grey'
        },
        Lantern__RidgeAndHips__Config: {
            Lantern__RidgeAndHips__Config__RidgeTypeKey        : o.ridgeTypeKey || 'aluminiumCapped',
            Lantern__RidgeAndHips__Config__CrestingEnabled     : !!o.cresting,
            Lantern__RidgeAndHips__Config__CrestingComponentId : 'VGH_CRS0001'
        },
        Lantern__Finials__Config: {
            Lantern__Finials__Config__FinialEnabled     : o.finial !== false,
            Lantern__Finials__Config__FinialComponentId : 'VGH_FIN0001'
        },
        Lantern__InteriorJoinery__Config: {
            Lantern__InteriorJoinery__Config__CorniceOptionId      : o.cornice !== undefined ? o.cornice : '49_1001',
            Lantern__InteriorJoinery__Config__EavesTrimEnabled     : o.eavesTrim !== false,
            Lantern__InteriorJoinery__Config__CornicePackerEnabled : o.cornice !== '',
            Lantern__InteriorJoinery__Config__CorniceFinish        : o.corniceFinish || o.joineryFinish || 'Farrow and Ball Ammonite',
            Lantern__InteriorJoinery__Config__EavesTrimFinish      : o.joineryFinish || 'Farrow and Ball Ammonite'
        },
        Lantern__Ventilation__Config: {
            Lantern__Ventilation__Config__OpenerType              : o.vents ? 'etr' : 'none',
            Lantern__Ventilation__Config__VentBays                : o.ventBays || 2,
            Lantern__Ventilation__Config__VentsPerSide            : 1,
            Lantern__Ventilation__Config__VentSides               : 'both',
            Lantern__Ventilation__Config__RainSensorAndThermostat : o.vents ? 'on' : 'off'
        },
        Lantern__FinishAndGlazing__Config: {
            Lantern__FinishAndGlazing__Config__FrameFinish        : o.extFinish || 'Anthracite Grey',
            Lantern__FinishAndGlazing__Config__JoineryPaintFinish : o.joineryFinish || 'Farrow and Ball Ammonite',
            Lantern__FinishAndGlazing__Config__GlazingSpec        : o.spec || 'Double Glazed Toughened',
            Lantern__FinishAndGlazing__Config__GlazingTint        : 'Clear'
        },
        Lantern__Notes__Config: {
            Lantern__Notes__Config__SpecNotes           : '',
            Lantern__Notes__Config__SpecRowDescriptions : {}
        }
    };
}

const project = {
    VghLantern__ProjectFile__Metadata: {
        VghLantern__ProjectFile__Metadata__ProjectCode : 'VGH-MFG-01',
        VghLantern__ProjectFile__Metadata__ProjectName : 'Factory Manufacturing Spec Check',
        VghLantern__ProjectFile__Metadata__ClientName  : 'Vale Factory Dev Check'
    },
    VghLantern__ProjectFile__GlobalSettings: {},
    VghLantern__ProjectFile__Lanterns: [
        makeLantern({ id: 'L1', title: 'Standard Hipped Ridge', w: 3000, d: 2000, p: 22.5, corniceFinish: 'Farrow and Ball Pavilion Gray' }),
        makeLantern({ id: 'L2', title: 'Large Orangery Split',  w: 8916, d: 3120, p: 25, s: 440 }),
        makeLantern({ id: 'L3', title: 'Square Pyramid',        w: 2200, d: 2200, p: 30, form: 'Pyramid', mode: 'Mode02' }),
        makeLantern({ id: 'L4', title: 'Leaded No Cornice',     w: 3500, d: 2000, p: 25, ridgeTypeKey: 'leadedOnly', cornice: '', finial: false }),
        makeLantern({ id: 'L5', title: 'Vented Cresting',       w: 5000, d: 2500, p: 25, vents: true, cresting: true }),
        makeLantern({ id: 'L6', title: 'Three-Bay Vented',      w: 5400, d: 2500, p: 22.5, s: 450, mode: 'Mode02', vents: true, ventBays: 3 })
    ]
};

// Minimal mock DOM nodes for SectionManager.Render() landing & parking tests
function makeMockEl(id) {
    const classes = new Set();
    const attrs = {};
    const listeners = {};
    return {
        id,
        innerHTML  : '',
        parentNode : null,
        style      : {},
        children   : [],
        classList  : {
            add(c)       { classes.add(c); },
            remove(c)    { classes.delete(c); },
            contains(c)  { return classes.has(c); },
            toggle(c, f) { const on = f === undefined ? !classes.has(c) : !!f; if (on) classes.add(c); else classes.delete(c); return on; }
        },
        setAttribute(k, v) { attrs[k] = String(v); },
        getAttribute(k)    { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
        hasAttribute(k)    { return Object.prototype.hasOwnProperty.call(attrs, k); },
        removeAttribute(k) { delete attrs[k]; },
        appendChild(child) {
            if (child.parentNode && child.parentNode.children) {
                const idx = child.parentNode.children.indexOf(child);
                if (idx >= 0) child.parentNode.children.splice(idx, 1);
            }
            child.parentNode = this;
            this.children.push(child);
            return child;
        },
        removeChild(child) {
            const idx = this.children.indexOf(child);
            if (idx >= 0) this.children.splice(idx, 1);
            child.parentNode = null;
            return child;
        },
        querySelector()        { return null; },
        querySelectorAll()     { return []; },
        addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
        _dispatch(ev, payload)   { (listeners[ev] || []).forEach(fn => fn(payload)); }
    };
}

function makeSandbox() {
    const domNodes = {
        VghLantern__Specification__Container         : makeMockEl('VghLantern__Specification__Container'),
        VghLantern__Specification__HeaderBlock       : makeMockEl('VghLantern__Specification__HeaderBlock'),
        VghLantern__Specification__SectionsContainer : makeMockEl('VghLantern__Specification__SectionsContainer'),
        VghLantern__Specification__JobNotesContainer : makeMockEl('VghLantern__Specification__JobNotesContainer')
    };
    domNodes.VghLantern__Specification__Container.appendChild(domNodes.VghLantern__Specification__JobNotesContainer);

    const updateCalls = [];
    const sandbox = {
        console: { log() {}, warn() {}, error: console.error },
        Math, JSON, Date, isNaN, isFinite, parseInt, parseFloat, Number, String, Array, Object,
        Infinity, NaN, Error, Promise, Set, setTimeout, clearTimeout,
        CustomEvent: function() {}
    };
    sandbox.window = sandbox;
    sandbox.addEventListener = () => {};
    sandbox.dispatchEvent = () => {};
    const mockBody = makeMockEl('body');
    sandbox.document = {
        body: mockBody,
        createElement: tag => {
            const el = makeMockEl(tag);
            Object.defineProperty(el, 'id', {
                get() { return el._id || ''; },
                set(v) { el._id = v; if (v) domNodes[v] = el; }
            });
            return el;
        },
        getElementById: id => (domNodes[id] && (id !== 'VghLantern__Spec__BubblePopover' || domNodes[id].parentNode)) ? domNodes[id] : null
    };
    sandbox.VghLantern__AppCore__StateManager = {
        VghLantern__StateManager__GetAppConfig       : () => appConfig,
        VghLantern__StateManager__GetCurrentProject  : () => project,
        VghLantern__StateManager__GetSolvedSkeleton  : () => ({}),
        VghLantern__StateManager__GetState           : () => ({ currentMode: 'Specification' }),
        VghLantern__StateManager__On                 : () => {},
        VghLantern__StateManager__UpdateLanternField : (idx, block, field, val) => {
            updateCalls.push({ idx, block, field, val });
            const l = project.VghLantern__ProjectFile__Lanterns[idx];
            if (l) {
                if (!l[block]) l[block] = {};
                l[block][field] = val;
            }
        }
    };
    sandbox.VghLantern__AppCore__ConfigLoader = {
        VghLantern__ConfigLoader__GetSection      : name => SECTIONS[name] || null,
        VghLantern__ConfigLoader__GetMergedConfig : () => appConfig,
        VghLantern__ConfigLoader__RequireNumber   : strict('number', 0),
        VghLantern__ConfigLoader__RequireString   : strict('string', ''),
        VghLantern__ConfigLoader__RequireBoolean  : strict('boolean', false),
        VghLantern__ConfigLoader__RequireArray    : strict('array', [])
    };
    sandbox.fetch = url => {
        const clean  = String(url).split('?')[0];
        const target = path.join(APP, clean);
        if (!fs.existsSync(target)) return Promise.resolve({ ok: false, status: 404 });
        const text = fs.readFileSync(target, 'utf8');
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(text)) });
    };
    vm.createContext(sandbox);
    FILES.forEach(rel => vm.runInContext(fs.readFileSync(path.join(MOD, rel), 'utf8'), sandbox, { filename: rel }));
    return { sb: sandbox, domNodes, updateCalls };
}

let failures = 0;
const check = (label, ok, detail) => {
    console.log(`${ok ? 'PASS ' : 'FAIL '} ${label}${detail ? '  ' + detail : ''}`);
    if (!ok) failures++;
};

(async () => {
    const { sb, domNodes } = makeSandbox();

    await Promise.all([
        sb.VghLantern__AppData__GlazeBarSystemLoader.VghLantern__GlazeBarSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__BaseFrameSystemLoader.VghLantern__BaseFrameSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__InteriorJoinerySystemLoader.VghLantern__InteriorJoinerySystemLoader__LoadIndex(),
        sb.VghLantern__AppData__RidgeSystemLoader.VghLantern__RidgeSystemLoader__LoadIndex(),
        sb.VghLantern__AppData__HipSystemLoader.VghLantern__HipSystemLoader__LoadIndex()
    ]);
    if (ventRecord) {
        sb.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__UseRecord(
            ventRecord, ventConfig,
            { ValeId: ventConfig.VghLantern__RoofVentRules__Config.VghLantern__RoofVentRules__Config__Source.Source__ValeId, ContentSha256: 'disk' }
        );
    }

    const FactorySheets   = sb.VghLantern__Specification__FactorySheets;
    const GlazingSchedule = sb.VghLantern__Specification__GlazingSchedule;
    const GlazingRenderer = sb.VghLantern__Specification__GlazingScheduleRenderer;
    const SectionManager  = sb.VghLantern__Specification__SectionManager;
    const SchemaValidator = sb.VghLantern__AppUtils__ProjectSchemaValidator;
    const CowlGeom        = sb.VghLantern__Geometry__HipApexCowl;
    const lanterns        = project.VghLantern__ProjectFile__Lanterns;
    const fBuilds         = () => FactorySheets.VghLantern__Specification__FactorySheets__BuildCount();
    const gBuilds         = () => GlazingSchedule.VghLantern__Specification__GlazingSchedule__BuildCount();

    // -- 1. LAZY BUILD & BACKWARDS-COMPATIBLE DESCRIBE DOCUMENT ----------------
    check('loading every module builds zero factory sheets and zero glazing schedules',
        fBuilds() === 0 && gBuilds() === 0, `(factory=${fBuilds()}, glazing=${gBuilds()})`);

    const described = SectionManager.VghLantern__Specification__SectionManager__DescribeDocument();
    check('DescribeDocument keeps Preview & Send contract intact and builds zero factory sheets',
        described.HasContent === true && described.SectionsHtml.length > 200 && fBuilds() === 0 && gBuilds() === 0,
        `(factory=${fBuilds()}, glazing=${gBuilds()}, htmlLen=${described.SectionsHtml.length})`);

    // -- 2. HEADER OVERVIEW DOCK, JOB STATUS, CHRONOLOGICAL 3x2 GRID & 19 SVGS -
    SectionManager.VghLantern__Specification__SectionManager__Render();
    const headerHtml  = domNodes.VghLantern__Specification__HeaderBlock.innerHTML;
    const landingHtml = domNodes.VghLantern__Specification__SectionsContainer.innerHTML;
    const deptDefs    = factoryCfg.Departments || [];
    const expectedGridKeys = ['timberShop', 'metalShop', 'glassShop', 'paintShop', 'preAssembly', 'shipping'];
    const headerOk = headerHtml.indexOf('data-vghlantern-spec-dept="overview"') !== -1 &&
                     headerHtml.indexOf('VghLantern__Spec__HeaderMetaRow') !== -1 &&
                     headerHtml.indexOf('VghLantern__Spec__StatusBadge--') !== -1 &&
                     headerHtml.indexOf('id="VghLantern__Spec__StatusSelect"') !== -1 &&
                     landingHtml.indexOf('data-vghlantern-spec-dept="overview"') === -1;
    const gridPos = expectedGridKeys.map(k => landingHtml.indexOf(`data-vghlantern-spec-dept="${k}"`));
    const gridOrdered = gridPos.every(p => p !== -1) && gridPos.every((p, idx) => idx === 0 || p > gridPos[idx - 1]);
    const stepsOk = ['01', '02', '03', '04', '05', '06'].every(s => landingHtml.indexOf(`VghLantern__Spec__DeptStep">${s}<`) !== -1);
    const directJumpsOk    = ['sawMill', 'woodMachineShop', 'aluminiumMetalwork', 'leadwork'].every(
        sk => landingHtml.indexOf(`data-vghlantern-spec-jump-sub="${sk}"`) !== -1
    );
    const noFooterArrows   = landingHtml.indexOf('\u2192') === -1;
    check('splash header docks Project Overview + status badge + single-row meta; landing grid renders chronological 3x2 (01..06), 4 jumps & zero footer arrows',
        headerOk && gridOrdered && stepsOk && directJumpsOk && noFooterArrows && fBuilds() === 0 && gBuilds() === 0,
        `(headerOk=${headerOk}, ordered=${gridOrdered}, steps=${stepsOk}, directJumps=${directJumpsOk}, noArrows=${noFooterArrows}, factory=${fBuilds()}, glazing=${gBuilds()})`);

    const iconsBase = factoryCfg.IconsBasePath || '';
    const navBase   = factoryCfg.NavIconsBasePath || '';
    const iconPaths = [];
    if (factoryCfg.AllDeptsNavIconFile) iconPaths.push(navBase + factoryCfg.AllDeptsNavIconFile);
    deptDefs.forEach(d => {
        if (d.IconFile)    iconPaths.push(iconsBase + d.IconFile);
        if (d.NavIconFile) iconPaths.push(navBase + d.NavIconFile);
        (d.SubDepartments || []).forEach(sd => { if (sd.IconFile) iconPaths.push(iconsBase + sd.IconFile); });
    });
    const missingIcons = iconPaths.filter(rel => !fs.existsSync(path.join(APP, rel)));
    check('all 19 bespoke SVG icons (11 department + 8 minimal nav toolbar) exist on disk',
        iconPaths.length === 19 && missingIcons.length === 0,
        `(${iconPaths.length} icons, missing=${missingIcons.length}${missingIcons.length ? ': ' + missingIcons.join(', ') : ''})`);

    // -- 3. CACHE REUSE & NOTE-EDIT ISOLATION ----------------------------------
    const l0 = lanterns[0];
    FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('timberShop', 'sawMill', l0, 0);
    check('opening Saw Mill builds Lantern 1 takeoff once', fBuilds() === 1, `(builds=${fBuilds()})`);

    FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('timberShop', 'woodMachineShop', l0, 0);
    FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('metalShop', 'aluminiumMetalwork', l0, 0);
    FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('metalShop', 'leadwork', l0, 0);
    FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('paintShop', '', l0, 0);
    FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('preAssembly', '', l0, 0);
    FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('shipping', '', l0, 0);
    check('switching across all 7 department/sub-department views for the same lantern reuses the cache',
        fBuilds() === 1, `(builds=${fBuilds()})`);

    l0.Lantern__Notes__Config.Lantern__Notes__Config__SpecRowDescriptions['timber__headBeam__frontBack'] = 'Check knot-free stock';
    FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('timberShop', 'sawMill', l0, 0);
    check('editing a row Description note does NOT rebuild or invalidate the manufacturing cache',
        fBuilds() === 1, `(builds=${fBuilds()})`);

    // 3b. Clicking location-map bubbles renders live vector Profile SVG in popover with zero extra builds
    SectionManager.VghLantern__Specification__SectionManager__Init();
    function clickMockBubble(code, name) {
        const b = makeMockEl('g');
        b.classList.add('VghLantern__Spec__MapBubble');
        b.setAttribute('data-vghlantern-bubble-code', code);
        b.setAttribute('data-vghlantern-bubble-name', name);
        b.setAttribute('data-vghlantern-bubble-detail', 'Test detail');
        b.closest = sel => sel === '.VghLantern__Spec__MapBubble' ? b : null;
        domNodes.VghLantern__Specification__SectionsContainer._dispatch('click', { target: b, stopPropagation() {} });
        const pop = sb.document.getElementById('VghLantern__Spec__BubblePopover');
        return pop ? pop.innerHTML : '';
    }
    const popAl = clickMockBubble('AL01', 'Glaze Bar Core');
    const popDt = clickMockBubble('DT01', 'Octagonal Ridge Block');
    const popLd = clickMockBubble('LD01', 'Base Cover Flashing');
    check('clicking AL, DT & LD bubbles renders live Profile SVG inside popover with zero extra builds',
        fBuilds() === 1 &&
        popAl.indexOf('VghLantern__Spec__BubblePopoverSvg') !== -1 && popAl.indexOf('<span>PROFILE</span>') !== -1 &&
        popDt.indexOf('VghLantern__Spec__BubblePopoverSvg') !== -1 &&
        popLd.indexOf('VghLantern__Spec__BubblePopoverSvg') !== -1,
        `(builds=${fBuilds()})`);

    const origPitch = l0.Lantern__RoofPitch__Config.Lantern__RoofPitch__Config__PitchDegrees;
    l0.Lantern__RoofPitch__Config.Lantern__RoofPitch__Config__PitchDegrees = 26;
    FactorySheets.VghLantern__Specification__FactorySheets__ForLantern(l0);
    check('changing lantern pitch invalidates and rebuilds that lantern', fBuilds() === 2, `(builds=${fBuilds()})`);
    l0.Lantern__RoofPitch__Config.Lantern__RoofPitch__Config__PitchDegrees = origPitch;

    // -- 4. FULL 5-LANTERN ARCHITECTURAL MATRIX CHECKS -------------------------
    const boardLadder = factoryCfg.TimberRules.StandardBoardThicknessesMm;
    const minHeightAllow = factoryCfg.TimberRules.MinHeightPlaningAllowanceMm;
    const widthAllow     = factoryCfg.TimberRules.WidthPlaningAllowanceMm;
    const lenAllow       = factoryCfg.TimberRules.LengthRawTrimAllowanceMm;
    const sandPass       = factoryCfg.TimberRules.DrumSandingPassMm;

    lanterns.forEach((lantern, idx) => {
        const title = lantern.Lantern__Identity__Config.Lantern__Identity__Config__Title;
        const mfg   = FactorySheets.VghLantern__Specification__FactorySheets__ForLantern(lantern);

        check(`${title}: manufacturing takeoff builds cleanly`, !!mfg && mfg.TimberRoughSawn.length > 0 &&
            mfg.TimberFinished.length > 0 && mfg.AluminiumFabrication.length > 0 && mfg.LeadManufacture.length > 0,
            `(timber=${mfg.TimberFinished.length}, sheet=${mfg.TimberSheetMaterial.Items.length}, alu=${mfg.AluminiumFabrication.length}, lead=${mfg.LeadManufacture.length}, hw=${mfg.PreAssembly.length})`);

        // 4a. Saw Mill rough-sawn rules & strict H DESC / W DESC / L DESC sort
        let sawRulesOk = true;
        let sawSortOk  = true;
        let badSawNote = '';
        for (let i = 0; i < mfg.TimberRoughSawn.length; i++) {
            const r = mfg.TimberRoughSawn[i];
            const minNeed = Math.ceil(Math.max(r.FinalThicknessMm, r.PreSandThicknessMm)) + minHeightAllow;
            const expectedRawW = Math.ceil(Math.max(r.FinalWidthMm, r.PreSandWidthMm)) + widthAllow;
            const onLadder = boardLadder.indexOf(r.RawThicknessMm) !== -1 || r.RawThicknessMm >= boardLadder[boardLadder.length - 1];
            if (!(r.RawThicknessMm >= minNeed && onLadder && r.RawWidthMm === expectedRawW && r.RawLengthMm === r.BlankLengthMm + lenAllow)) {
                sawRulesOk = false;
                badSawNote = `${r.Code} final=${r.FinalThicknessMm}x${r.FinalWidthMm} raw=${r.RawThicknessMm}x${r.RawWidthMm}x${r.RawLengthMm} blank=${r.BlankLengthMm}`;
            }
            if (i > 0) {
                const prev = mfg.TimberRoughSawn[i - 1];
                if (r.RawThicknessMm > prev.RawThicknessMm ||
                    (r.RawThicknessMm === prev.RawThicknessMm && r.RawWidthMm > prev.RawWidthMm) ||
                    (r.RawThicknessMm === prev.RawThicknessMm && r.RawWidthMm === prev.RawWidthMm && r.RawLengthMm > prev.RawLengthMm)) {
                    sawSortOk = false;
                }
            }
        }
        check(`${title}: Saw Mill board ladder, +10 width/length allowances & H/W/L descending sort`,
            sawRulesOk && sawSortOk, badSawNote || `(${mfg.TimberRoughSawn.length} rows)`);

        // 4b. Unique codes across EVERY class (ST, DT, PT, SM, AL, LD, HW)
        const allCodes = []
            .concat(mfg.TimberFinished.map(x => x.Code))
            .concat(mfg.TimberSheetMaterial.Items.map(x => x.Code))
            .concat(mfg.AluminiumFabrication.map(x => x.Code))
            .concat(mfg.LeadManufacture.map(x => x.Code))
            .concat(mfg.PreAssembly.map(x => x.Code));
        const uniqueCodes = new Set(allCodes);
        const validPrefix = allCodes.every(c => /^(ST|DT|PT|SM|AL|LD|HW)\d{2,}$/.test(c));
        check(`${title}: every part code is unique and uses approved Vale prefixes`,
            allCodes.length === uniqueCodes.size && validPrefix,
            `(${allCodes.length} unique codes)`);

        // 4c. Finished Timber: Seen vs NOT SEEN, 0.5 mm drum sanding, long >= short edges
        const sandOk = mfg.TimberFinished.every(r => {
            if (!r.Seen) {
                return r.GradeLabel === 'NOT SEEN' && r.SandPassCount === 0 &&
                       Math.abs(r.PreSandThicknessMm - r.FinalThicknessMm) < 1e-6 && r.Paintable === false;
            }
            const hPasses = (r.SandFaces && r.SandFaces.Top ? 1 : 0) + (r.SandFaces && r.SandFaces.Bottom ? 1 : 0);
            const expectedPre = Math.round((r.FinalThicknessMm + (hPasses * sandPass)) * 10) / 10;
            return r.GradeLabel === 'SEEN' && Math.abs(r.PreSandThicknessMm - expectedPre) < 1e-6;
        });
        const timberEdgesOk = mfg.TimberFinished.every(r => r.LongEdgeMm >= r.ShortEdgeMm && r.ShortEdgeMm > 0 &&
            (r.CutKind === 'square' || r.CutKind === 'octBlock' || r.LongEdgeMm > r.ShortEdgeMm));
        const hasUnseen = mfg.TimberFinished.some(r => r.Seen === false);
        const hasSanded = mfg.TimberFinished.some(r => r.SandPassCount > 0);
        check(`${title}: Finished Timber Seen/NOT SEEN grading, 0.5 mm drum sanding & mitred Long > Short edges`,
            sandOk && timberEdgesOk && hasUnseen && hasSanded,
            `(sanded=${mfg.TimberFinished.filter(r => r.SandPassCount > 0).length}, notSeen=${mfg.TimberFinished.filter(r => !r.Seen).length})`);

        // 4d. Aluminium Fabrication: valid edges + ridge plumb, compound hip jack & ridge V-mitre checks
        const aluEdgesOk = mfg.AluminiumFabrication.every(r => r.LongEdgeMm >= r.ShortEdgeMm && r.ShortEdgeMm > 0);
        const isHipped   = lantern.Lantern__Form__Config.Lantern__Form__Config__RoofForm !== 'Pyramid';
        const hasRidgePlumbCore  = mfg.AluminiumFabrication.some(r => r.ProfileId === '45_2011' && r.CutKind === 'plumbOneEnd' && r.LongEdgeMm > r.ShortEdgeMm);
        const hasCompoundHipJack = mfg.AluminiumFabrication.some(r => r.ProfileId === '45_2011' && r.CutKind === 'compoundHip' && r.LongEdgeMm > r.ShortEdgeMm);
        const hasRidgeVMitre     = mfg.AluminiumFabrication.some(r => r.ProfileId === '47_2001' && r.CutKind === 'vMitrePlanBoth' && r.LongEdgeMm > r.ShortEdgeMm);
        check(`${title}: Aluminium edges valid${isHipped ? ' & 45_2011 plumb/compoundHip + 47_2001 V-mitre cuts present' : ' & 45_2011 compoundHip jack cuts present'}`,
            aluEdgesOk && hasCompoundHipJack && (!isHipped || (hasRidgePlumbCore && hasRidgeVMitre)));

        // 4e. Lead Manufacture: flat unpunched fold leg sum + HipApexCowl blank
        const foldSumOk = mfg.LeadManufacture.filter(r => r.ShapeKind === 'flatFoldStrip').every(r => {
            const sum = (r.FoldLegs || []).reduce((acc, lg) => acc + Number(lg.WidthMm || 0), 0);
            return sum === r.FlatWidthMm && r.FlatAreaSqM > 0 && r.EstWeightKg > 0;
        });
        const cowlRow = mfg.LeadManufacture.find(r => r.ShapeKind === 'flatCowlBlank');
        const cowlOk  = !!cowlRow && !!cowlRow.BlankOutline && cowlRow.BlankOutline.Points.length >= 48 && cowlRow.BlankOutline.AreaSqMm > 10000;
        check(`${title}: Lead flat fold legs sum to girth & HipApexCowl flat unpunched blank is valid`,
            foldSumOk && cowlOk,
            cowlRow ? `(cowl ${cowlRow.FlatWidthMm} x ${cowlRow.FlatLengthMm} mm, area ${(cowlRow.BlankOutline.AreaSqMm / 1e6).toFixed(4)} m2)` : '(missing cowl)');

        // 4f. Paint Shop: area > 0, tins >= 1, powder-coat excluded from wet tins
        const paint = mfg.PaintSchedule;
        const paintOk = paint.TotalAreaSqM > 0 && paint.EstimatedTins >= 1 &&
            paint.Items.every(it => it.SourceCode.indexOf('AL') !== 0) &&
            paint.PowderCoatItems.length > 0;
        check(`${title}: Paint Shop area (#.## m2), provisional tins & powder-coat separation`,
            paintOk, `(area=${paint.TotalAreaSqM.toFixed(2)} m2, tins=${paint.EstimatedTins}, powder=${paint.PowderCoatItems.length})`);

        // 4g. HTML & SVG cleanliness across every interactive department view
        const renderedViews = [
            FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('timberShop', 'sawMill', lantern, idx),
            FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('timberShop', 'woodMachineShop', lantern, idx),
            FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('metalShop', 'aluminiumMetalwork', lantern, idx),
            FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('metalShop', 'leadwork', lantern, idx),
            FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('paintShop', '', lantern, idx),
            FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('preAssembly', '', lantern, idx),
            FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('shipping', '', lantern, idx),
            GlazingRenderer.VghLantern__Specification__GlazingScheduleRenderer__BuildDepartmentHtml(lantern, idx)
        ];
        const joined = renderedViews.join('\n');
        const badTokens = /\bNaN\b|\bundefined\b|\bInfinity\b/.test(joined);
        const svgOpen   = (joined.match(/<svg[\s>]/g) || []).length;
        const svgClose  = (joined.match(/<\/svg>/g) || []).length;
        const hasInputs = (joined.match(/data-vghlantern-row-desc-key="/g) || []).length;
        const has2Pane  = renderedViews[7].indexOf('Glass Panels (2x)') !== -1 || renderedViews[7].indexOf('Glass Panels (3x)') !== -1;
        const hasLocSvg = renderedViews[1].indexOf('VghLantern__Spec__LocationPlanSvg') !== -1 &&
                          renderedViews[2].indexOf('VghLantern__Spec__LocationPlanSvg') !== -1 &&
                          renderedViews[3].indexOf('VghLantern__Spec__LocationPlanSvg') !== -1;
        const hasInteractiveBubbles = renderedViews[1].indexOf('data-vghlantern-bubble-code="') !== -1 &&
                                      renderedViews[2].indexOf('data-vghlantern-bubble-code="') !== -1 &&
                                      renderedViews[3].indexOf('data-vghlantern-bubble-code="') !== -1 &&
                                      renderedViews[7].indexOf('data-vghlantern-bubble-code="') !== -1 &&
                                      renderedViews[1].indexOf('data-vghlantern-spec-row-code="') !== -1 &&
                                      renderedViews[2].indexOf('data-vghlantern-spec-row-code="') !== -1 &&
                                      renderedViews[3].indexOf('data-vghlantern-spec-row-code="') !== -1 &&
                                      renderedViews[7].indexOf('data-vghlantern-spec-row-code="') !== -1;
        check(`${title}: all 8 department/sub-department views render clean HTML, interactive bubbles, row links & balanced SVG`,
            !badTokens && svgOpen > 10 && svgOpen === svgClose && hasInputs >= 15 && has2Pane && hasLocSvg && hasInteractiveBubbles,
            `(svgs=${svgOpen}, descInputs=${hasInputs}, locPlans=${hasLocSvg}, interactiveBubbles=${hasInteractiveBubbles})`);

        // 4g-bis. Profile cross-section column & 3D mini-isometric Cut & Mitre diagrams
        const Prim = sb.VghLantern__Specification__DiagramPrimitives;
        const dCfg = factoryCfg.Diagrams || {};
        const timberProfileCells = (renderedViews[1].match(/VghLantern__Spec__ProfileSvg/g) || []).length;
        const aluProfileCells    = (renderedViews[2].match(/VghLantern__Spec__ProfileSvg/g) || []).length;
        const hasProfileHeaders  = />Profile<\/th>/.test(renderedViews[1]) && />Profile<\/th>/.test(renderedViews[2]);
        let diagBoundsOk = true, diagBadNote = '';
        function verifyCellDiag(diag, tag) {
            if (!diag || !(diag.WidthMm > 0) || !(diag.HeightMm > 0) || !Array.isArray(diag.Primitives) || diag.Primitives.length < 3) {
                diagBoundsOk = false; diagBadNote = tag + ':empty'; return;
            }
            diag.Primitives.forEach(pr => {
                if (Array.isArray(pr.Points)) {
                    pr.Points.forEach(pt => {
                        if (!isFinite(pt[0]) || !isFinite(pt[1]) || pt[0] < -0.5 || pt[0] > diag.WidthMm + 0.5 || pt[1] < -0.5 || pt[1] > diag.HeightMm + 0.5) {
                            diagBoundsOk = false; diagBadNote = `${tag}:pt(${pt[0].toFixed(1)},${pt[1].toFixed(1)})`;
                        }
                    });
                } else if (pr.Kind === 'Text') {
                    if (!isFinite(pr.X) || !isFinite(pr.BaselineY) || pr.X < 0.5 || pr.X > diag.WidthMm - 0.5 || pr.BaselineY < 1.8 || pr.BaselineY > diag.HeightMm - 0.6) {
                        diagBoundsOk = false; diagBadNote = `${tag}:txt(${pr.X.toFixed(1)},${pr.BaselineY.toFixed(1)} "${pr.Text}")`;
                    }
                }
            });
        }
        mfg.TimberFinished.forEach(it => {
            verifyCellDiag(Prim.VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram(it, dCfg, dCfg.TimberFillColour), it.Code + ':prof');
            verifyCellDiag(Prim.VghLantern__Specification__DiagramPrimitives__BuildCutBarDiagram(it, dCfg, dCfg.TimberFillColour), it.Code + ':iso');
        });
        mfg.AluminiumFabrication.forEach(it => {
            verifyCellDiag(Prim.VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram(it, dCfg, dCfg.AluminiumFillColour), it.Code + ':prof');
            verifyCellDiag(Prim.VghLantern__Specification__DiagramPrimitives__BuildCutBarDiagram(it, dCfg, dCfg.AluminiumFillColour), it.Code + ':iso');
        });
        check(`${title}: Profile column & 3D mini-isometric Cut & Mitre diagrams fit viewBox cleanly`,
            hasProfileHeaders && timberProfileCells === mfg.TimberFinished.length && aluProfileCells === mfg.AluminiumFabrication.length && diagBoundsOk,
            diagBadNote || `(timberProfiles=${timberProfileCells}, aluProfiles=${aluProfileCells})`);

        // 4h. Location Plans (Wood Machine Shop A+B, Aluminium Metalwork A+B, Leadwork):
        //     EVERY SINGLE MEMBER INSTANCE coded (PlacedCodes[code] === row.Qty),
        //     TrueVision cubic S-curve splines present, ZERO overlapping bubbles & ZERO out-of-bounds
        function verifyPlanGroup(plans, expectedRows, label) {
            if (!Array.isArray(plans) || plans.length === 0 || plans.some(p => !p || !Array.isArray(p.Placed))) {
                return { ok: false, note: label + ' missing' };
            }
            const mergedCounts = {};
            let overlaps = 0;
            let outOfBox = 0;
            let totalPlaced = 0;
            let totalSplines = 0;
            plans.forEach(plan => {
                totalPlaced += plan.Placed.length;
                totalSplines += (plan.Primitives || []).filter(pr => pr.Kind === 'Path' && /\bC\b/.test(pr.D || '')).length;
                Object.keys(plan.PlacedCodes || {}).forEach(c => {
                    mergedCounts[c] = (mergedCounts[c] || 0) + plan.PlacedCodes[c];
                });
                for (let a = 0; a < plan.Placed.length; a++) {
                    const pA = plan.Placed[a];
                    if (pA.Cx - pA.R < -0.1 || pA.Cx + pA.R > plan.WidthMm + 0.1 || pA.Cy - pA.R < -0.1 || pA.Cy + pA.R > plan.HeightMm + 0.1) outOfBox++;
                    for (let b = a + 1; b < plan.Placed.length; b++) {
                        const pB = plan.Placed[b];
                        if (Math.hypot(pA.Cx - pB.Cx, pA.Cy - pB.Cy) < pA.R + pB.R + 0.4) overlaps++;
                    }
                }
            });
            const expectedByCode = {};
            expectedRows.forEach(r => { expectedByCode[r.Code] = (expectedByCode[r.Code] || 0) + Number(r.Qty || 0); });
            const mismatches = Object.keys(expectedByCode).filter(c => (mergedCounts[c] || 0) !== expectedByCode[c])
                .map(c => `${c}:${mergedCounts[c] || 0}/${expectedByCode[c]}`);
            return {
                ok   : mismatches.length === 0 && overlaps === 0 && outOfBox === 0 && totalSplines > 0,
                note : `${label}(${totalPlaced}b, ${totalSplines}spl, diff=${mismatches.join(',') || '0'}, ovl=${overlaps}, oob=${outOfBox})`
            };
        }
        const timberBundle = Prim.VghLantern__Specification__DiagramPrimitives__BuildTimberLocationPlan(mfg, dCfg);
        const aluBundle    = Prim.VghLantern__Specification__DiagramPrimitives__BuildAluminiumLocationPlan(mfg, dCfg);
        const leadPlan     = Prim.VghLantern__Specification__DiagramPrimitives__BuildLeadLocationPlan(mfg, dCfg);
        const pTimber      = verifyPlanGroup(timberBundle.Plans, mfg.TimberFinished.concat(mfg.TimberSheetMaterial.Items), 'Timber');
        const pAlu         = verifyPlanGroup(aluBundle.Plans, mfg.AluminiumFabrication, 'Alu');
        const pLead        = verifyPlanGroup([leadPlan], mfg.LeadManufacture, 'Lead');
        check(`${title}: Timber, Aluminium & Lead location plans code EVERY member instance (1:1 Qty) with splines & zero overlaps`,
            pTimber.ok && pAlu.ok && pLead.ok, `${pTimber.note}; ${pAlu.note}; ${pLead.note}`);
    });

    // -- 5. VARIANT-SPECIFIC ARCHITECTURAL ASSERTIONS --------------------------
    // 5a. Standard Hipped Ridge with separate Cornice finish splits Paint Shop into 2 colours
    const stdMfg = FactorySheets.VghLantern__Specification__FactorySheets__ForLantern(lanterns[0]);
    check('Standard Hipped Ridge: custom Cornice finish splits Paint Shop into 2 finish colour orders',
        stdMfg.PaintSchedule.GroupsByFinish.length === 2 && stdMfg.PaintSchedule.EstimatedTins >= 2,
        `(${stdMfg.PaintSchedule.GroupsByFinish.map(g => g.Finish + ': ' + g.AreaSqM.toFixed(2) + ' m2').join('; ')})`);

    // 5b. Large Orangery (8916 mm) respects Vale Timber Shop 16-Dec-2026 stock lengths & splits IN 2 cleanly
    const largeMfg = FactorySheets.VghLantern__Specification__FactorySheets__ForLantern(lanterns[1]);
    const splitItems = largeMfg.TimberRoughSawn.filter(r => r.SplitCount >= 2);
    const allWithinStock = largeMfg.TimberRoughSawn.every(r => r.RawLengthMm <= r.StockMaxLengthMm);
    const largeRidge = largeMfg.TimberRoughSawn.find(r => r.RowKey === 'timber__ridgeBeam');
    const largeHead  = largeMfg.TimberRoughSawn.find(r => r.ProfileId === '46_1001' && r.SideLabel === 'Long Sides');
    const stdGlaze   = stdMfg.TimberRoughSawn.find(r => r.RowKey.indexOf('timber__glazeBarTrim__') === 0);
    const sawHtml    = FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment('timberShop', 'sawMill', lanterns[1], 1);
    check('Large Orangery (8916 mm): every timber line stays <= its per-species stock max length & splits long runs cleanly',
        allWithinStock && splitItems.length >= 2 &&
        splitItems.every(r => r.RawLengthMm <= r.StockMaxLengthMm && /^IN \d+$/.test(r.SplitNote)) &&
        !!largeRidge && largeRidge.RawThicknessMm === 63 && largeRidge.StockMaxLengthMm === 5700 && largeRidge.StockInYard === true &&
        !!largeHead && largeHead.RawThicknessMm === 125 && largeHead.StockInYard === false && /Buy-in/i.test(largeHead.StockNote) &&
        !!stdGlaze && stdGlaze.Species === 'Douglas Fir' && stdGlaze.RawThicknessMm === 50 && stdGlaze.StockMaxLengthMm === 5100 && stdGlaze.StockInYard === true &&
        sawHtml.indexOf('YARD STOCK') !== -1 && sawHtml.indexOf('16-Dec-2026') !== -1 && sawHtml.indexOf('PROVISIONAL') === -1,
        `(${splitItems.length} split lines; ridge=${largeRidge ? largeRidge.RawLengthMm + '/' + largeRidge.StockMaxLengthMm + 'mm' : 'none'}; glaze=${stdGlaze ? stdGlaze.StockMaxLengthMm + 'mm' : 'none'})`);

    // 5b. Square Pyramid collapses perimeter to Qty=4, omits ridge, produces circular cowl blank
    const pyrMfg   = FactorySheets.VghLantern__Specification__FactorySheets__ForLantern(lanterns[2]);
    const pyrHead  = pyrMfg.TimberFinished.find(r => r.ProfileId === '46_1001');
    const pyrRidge = pyrMfg.TimberFinished.find(r => r.ProfileId === '47_2011');
    const pyrCowl  = pyrMfg.LeadManufacture.find(r => r.ShapeKind === 'flatCowlBlank');
    check('Square Pyramid: Qty=4 perimeter collapse, zero ridge timber, 360-deg circular cowl blank',
        !!pyrHead && pyrHead.Qty === 4 && !pyrRidge && !!pyrCowl && pyrCowl.IsApex === true &&
        Math.abs(pyrCowl.FlatWidthMm - pyrCowl.FlatLengthMm) <= 2,
        `(headQty=${pyrHead ? pyrHead.Qty : 0}, cowl=${pyrCowl ? pyrCowl.FlatWidthMm + 'x' + pyrCowl.FlatLengthMm : 'none'})`);

    // 5c. Leaded Only Ridge + No Cornice omits capping, ridge end caps, cornice & ply cornice packer
    const leadNoCornice = FactorySheets.VghLantern__Specification__FactorySheets__ForLantern(lanterns[3]);
    const hasCapping    = leadNoCornice.AluminiumFabrication.some(r => r.ProfileId === '47_2201');
    const hasCapBlock   = leadNoCornice.TimberFinished.some(r => r.ProfileId === '47_2202');
    const hasRidgeEndCap= leadNoCornice.PreAssembly.some(r => r.AssetId === '47_1011');
    const hasCornice    = leadNoCornice.TimberFinished.some(r => r.RowKey.indexOf('cornice') !== -1);
    const hasPlyPacker  = leadNoCornice.TimberSheetMaterial.Items.some(r => r.ProfileId === '49_1021');
    const hasHipCapPly  = leadNoCornice.TimberSheetMaterial.Items.some(r => r.ProfileId === '48_2111');
    check('Leaded Only + No Cornice: omits capping, capping block, ridge end caps, cornice & ply cornice packer (keeps hip cap ply)',
        !hasCapping && !hasCapBlock && !hasRidgeEndCap && !hasCornice && !hasPlyPacker && hasHipCapPly);

    // 5d. Vented + Cresting lantern includes vents, cresting & vent apron note on ridge lead
    const ventMfg    = FactorySheets.VghLantern__Specification__FactorySheets__ForLantern(lanterns[4]);
    const hasVentHw  = ventMfg.PreAssembly.some(r => r.Category === 'Ventilation Assembly');
    const hasCrestHw = ventMfg.PreAssembly.some(r => r.RowKey === 'hw__cresting');
    const ventLead   = ventMfg.LeadManufacture.find(r => r.RowKey === 'lead__ridgeFlashing');
    check('Vented + Cresting lantern: includes vents & cresting in Pre-Assembly and notes vent apron zone on ridge lead',
        hasVentHw && hasCrestHw && !!ventLead && /vent/i.test(ventLead.FabricationNote),
        ventLead ? `("${ventLead.FabricationNote}")` : '');

    // 5e. Glass Shop roof vent glazing: 2x panes of DIFFERENT lengths per vent unit (605 mm outer vs 513 mm inner, 92 mm step)
    const ventSched2 = GlazingSchedule.VghLantern__Specification__GlazingSchedule__ForLanternIndex(4);
    const ventHtml2  = GlazingRenderer.VghLantern__Specification__GlazingScheduleRenderer__BuildDepartmentHtml(lanterns[4], 4);
    const ventBubbles2 = ventSched2.DepartmentPlan.Primitives.filter(p => p.Kind === 'Circle' && /^ventPane__/.test(p.Ref || ''));
    const ventRow2   = ventSched2.VentRows[0];
    check('2-Bay Vented lantern: Glass Shop schedules 4 vent sash units (8 panes, 605 outer vs 513 inner) & bubbles all 4 on DepartmentPlan',
        ventSched2.VentPanelCount === 4 && ventSched2.VentRows.length === 1 && !!ventRow2 &&
        ventRow2.LengthText === '605' && ventRow2.InnerLengthText === '513' && ventRow2.OversailText === '92' &&
        ventRow2.ThicknessText === '20.4 mm' && ventBubbles2.length === 4 &&
        ventHtml2.indexOf('Vent Sash') !== -1 && ventHtml2.indexOf('605 x ') !== -1 && ventHtml2.indexOf('513 x ') !== -1,
        ventRow2 ? `(${ventRow2.Code}: qty=${ventRow2.Quantity}, outer=${ventRow2.LengthText}x${ventRow2.WidthText}, inner=${ventRow2.InnerLengthText}x${ventRow2.WidthText}, bubbles=${ventBubbles2.length})` : '(none)');

    // 5f. 3-Bay Vented lantern produces 2 distinct vent glass widths (wider centre bay vs narrower outer bays)
    const ventSched3 = GlazingSchedule.VghLantern__Specification__GlazingSchedule__ForLanternIndex(5);
    const ventBubbles3 = ventSched3.DepartmentPlan.Primitives.filter(p => p.Kind === 'Circle' && /^ventPane__/.test(p.Ref || ''));
    const ventWidths3  = ventSched3.VentRows.map(r => Number(r.WidthText));
    check('3-Bay Vented lantern: Glass Shop separates wider centre bay from outer bays (6 units, 2 types, 605 vs 513 mm)',
        ventSched3.VentPanelCount === 6 && ventSched3.VentRows.length === 2 && ventBubbles3.length === 6 &&
        ventWidths3[0] > ventWidths3[1] + 50 && ventSched3.VentRows.every(r => r.LengthText === '605' && r.InnerLengthText === '513'),
        `(rows=${ventSched3.VentRows.map(r => r.Code + ':' + r.Quantity + 'x(' + r.LengthText + '/' + r.InnerLengthText + 'x' + r.WidthText + ')').join(', ')})`);

    // -- 6. HIP APEX COWL FLAT BLANK DIRECT CHECK ------------------------------
    const ridgeBlank = CowlGeom.VghLantern__HipApexCowl__FlatBlankOutline(false, 72);
    const apexBlank  = CowlGeom.VghLantern__HipApexCowl__FlatBlankOutline(true, 72);
    check('HipApexCowl.FlatBlankOutline returns valid horseshoe (ridge) and circular (pyramid) flat blanks',
        ridgeBlank.Points.length === 72 && ridgeBlank.WidthMm > 300 && ridgeBlank.WidthMm < 400 &&
        ridgeBlank.LengthMm > 240 && ridgeBlank.LengthMm < 320 &&
        apexBlank.Points.length === 72 && Math.abs(apexBlank.WidthMm - apexBlank.LengthMm) < 1 && apexBlank.AreaSqMm > 100000,
        `(ridge=${Math.round(ridgeBlank.WidthMm)}x${Math.round(ridgeBlank.LengthMm)} mm, apex=${Math.round(apexBlank.WidthMm)}x${Math.round(apexBlank.LengthMm)} mm)`);

    // -- 7. PROJECT SCHEMA VALIDATOR NORMALISES ROW DESCRIPTIONS ---------------
    const rawProj = {
        VghLantern__ProjectFile__Metadata: { VghLantern__ProjectFile__Metadata__ProjectCode: 'VGH-TEST' },
        VghLantern__ProjectFile__Lanterns: [
            {
                Lantern__Notes__Config: {
                    Lantern__Notes__Config__SpecNotes: 'Main note',
                    Lantern__Notes__Config__SpecRowDescriptions: {
                        'timber__ridgeBeam': 'Prime clear grade',
                        'bad__nonString': 12345,
                        'too__long': 'X'.repeat(450),
                        'empty__val': ''
                    }
                }
            },
            {}
        ]
    };
    const normRes = SchemaValidator.VghLantern__SchemaValidator__ValidateAndNormaliseProject(rawProj, 'devcheck');
    const norm    = normRes.ProjectData;
    const d0   = norm.VghLantern__ProjectFile__Lanterns[0].Lantern__Notes__Config.Lantern__Notes__Config__SpecRowDescriptions;
    const d1   = norm.VghLantern__ProjectFile__Lanterns[1].Lantern__Notes__Config.Lantern__Notes__Config__SpecRowDescriptions;
    check('ProjectSchemaValidator normalises SpecRowDescriptions (keeps valid, caps 300 chars, drops junk/empty, defaults {})',
        d0['timber__ridgeBeam'] === 'Prime clear grade' &&
        !('bad__nonString' in d0) &&
        !('empty__val' in d0) &&
        d0['too__long'].length === 300 &&
        typeof d1 === 'object' && Object.keys(d1).length === 0);

    // -- 8. STRICT CONFIG CHECK ------------------------------------------------
    check('no config key read during specification checks is missing',
        missingKeys.size === 0, missingKeys.size ? `(${[...missingKeys].join('; ')})` : '');

    console.log(`\n${failures ? failures + ' FAILED' : 'All passed'}`);
    process.exit(failures ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
