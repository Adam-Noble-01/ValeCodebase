// =============================================================================
// VALEVISION 3D MCP - THE DRAWING SET, MADE INSIDE THE APP'S PAGE
// =============================================================================
//
// FILE       : Na__ValeVisionMcp__PageDrawings__.js
// PURPOSE    : window.Na__VvMcpDraw, through which the drawing tools make a project's drawing
//              set the way the app's own panels make it: Layout Mode, Layout Editor sheets,
//              viewports on them, sheet markup (text, leaders, dimensions, vectors), and floor
//              plans and elevations with their scenes
// CREATED    : 26-Nov-2026 (64481 Telfer-Smith), ported from TrueVision's
//              Na__TrueVisionMcp__PageDrawings__.js of 18-Nov-2026
//
// DESCRIPTION:
// - Adam, 26-Nov-2026: "If you are lacking any MCP tools for operating ValeVision 3D Layout
//   Editor Check the skills related to TrueVision 3D Layout editor its basically the same app".
//   ValeVision's Layout Editor, plans and elevations are TrueVision's ported, at the same paths
//   with the same exports, so this is TrueVision's helper re-pointed at what differs here.
// - IT ADDS NOTHING TO THE APP. Playwright evaluates it on an agent's headless page, afresh on
//   every call (it holds no state, so an edited copy is used at once). It imports the same module
//   URLs the app did, so it reaches the same instances, and calls their exports in the order the
//   app's own panels call them:
//     Layout Mode      Na__LeLoad__SetLayoutMode, then Na__LeLoad__Save (the Dev section's switch)
//     a sheet          Na__LeModel__CreateSheet, UpdateSheet, SetField, UpdateMarginNotes, Save
//     a viewport       the Viewport panel's Add: the scene's kind and drawing, the default rect,
//                      Na__LeModel__CreateViewport, Na__LeVp2d__CentreOnDrawing, then Save
//     sheet markup     Na__LeModel__CreateAnnotation, CreateLeader, CreateDimension, CreateShape,
//                      as the text, leader, dimension and vector tools write them, then Save
//     a floor plan     Na__FpDev__CreateOne's steps: Na__FpData__CreatePlan, then
//                      Na__FpLink__CreateSceneForPlan with the model measured, and the drawings
//                      block saved (Na__DrawDraft__SaveBlock is Na__DrawData__Save)
//     an elevation     Na__ElevDev__CreateOne's steps, centred on the building as Add Elevation is
// - THE EDITOR LOADS ON FIRST USE (note 15b section 5). Every call goes through the loader's own
//   Na__LeLoad__Require, quietly, so the editor starts exactly as a press would start it and the
//   sheet model, its config and the snapshot renderer are the app's instances.
// - THE MODEL AND THE CAMERA ARE VALEVISION'S. The live model root comes from the Layout Editor's
//   snapshot renderer (ValeVision never starts TrueVision's design-phase library, DR-09, so
//   Na__PhaseLib__IsLiveReady is false here) and the main camera from Na__DrawView__Transitions.
// - A NEW PLAN OR ELEVATION SCENE IS LAYOUT EDITOR ONLY unless asked otherwise: kept for sheets,
//   out of the carousel, so making drawings never changes what a client's carousel shows.
// - EVERY IMPORT IS NAMED ONCE, in PATHS. selfCheck() says which no longer load or no longer
//   export what is used: the first thing to run when the app has moved on.
// - SAVES ARE THE APP'S OWN (Na__LeModel__Save, Na__DrawData__Save). vv3d_open opens only this
//   server's sandbox, so every save lands there; vv3d_promote_to_real makes it real.
//
// FRAMES:
// - Sheet values are paper mm from the sheet's top left, y down. Plan and elevation values are
//   integer mm in three.js axes, Y up. A viewport's pan is drawing mm (note 15b section 6.1).
//
// =============================================================================

(() => {
    const ROOT = new URL('02__Src__AppModules/', document.baseURI).href;
    const LE   = '51__System__LayoutEditor/';
    const load = (rel) => import(ROOT + rel);

    const PATHS = {
        loader   : [LE + '01__Core__Loader/Na__LayoutEditor__Loader__.js', ['Na__LeLoad__Require', 'Na__LeLoad__Enter', 'Na__LeLoad__Leave', 'Na__LeLoad__SetLayoutMode', 'Na__LeLoad__IsLayoutModeOn', 'Na__LeLoad__IsAvailable', 'Na__LeLoad__IsEditable', 'Na__LeLoad__IsActive', 'Na__LeLoad__Save']],
        dd       : ['40__System__DrawingViewCore/Na__DrawView__ProjectData__.js', ['Na__DrawData__IsLoaded', 'Na__DrawData__GetProjectCode', 'Na__DrawData__Save', 'Na__DrawData__IsFloorPlanScene', 'Na__DrawData__IsElevationScene', 'Na__DrawData__SCENE_PLAN_ID_KEY', 'Na__DrawData__SCENE_ELEVATION_ID_KEY', 'Na__DrawData__GetCommonFields']],
        le       : [LE + '07__Core__SheetData/Na__LayoutEditor__SheetModel__.js', ['Na__LeModel__GetSheets', 'Na__LeModel__GetSheetById', 'Na__LeModel__CreateSheet', 'Na__LeModel__UpdateSheet', 'Na__LeModel__SetField', 'Na__LeModel__UpdateMarginNotes', 'Na__LeModel__CreateViewport', 'Na__LeModel__UpdateViewport', 'Na__LeModel__GetViewportById', 'Na__LeModel__Save', 'Na__LeModel__GetDrawingNumber', 'Na__LeModel__GetDocumentId', 'Na__LeModel__IsCommonFields', 'Na__LeModel__SetCommonFieldValue', 'Na__LeModel__CreateAnnotation', 'Na__LeModel__CreateLeader', 'Na__LeModel__CreateDimension', 'Na__LeModel__CreateShape', 'Na__LeModel__DeleteAnnotation', 'Na__LeModel__DeleteLeader', 'Na__LeModel__DeleteDimension', 'Na__LeModel__DeleteShape', 'Na__LeModel__GetLayers']],
        layout   : [LE + '07__Core__SheetData/Na__LayoutEditor__SheetLayout__.js', ['Na__LeLayout__Solve', 'Na__LeLayout__DefaultViewportRect']],
        lecfg    : [LE + '03__Core__Config/Na__LayoutEditor__ConfigState__.js', ['Na__LeCfg__GetViewportSetup']],
        vp2d     : [LE + '20__System__Viewports/Na__LayoutEditor__Viewport2d__.js', ['Na__LeVp2d__CentreOnDrawing']],
        snap     : [LE + '25__System__RenderStyles/Na__LayoutEditor__SnapshotRenderer__.js', ['Na__LeSnap__GetModelRoot']],
        curves   : [LE + '37__System__VectorTools/Na__LayoutEditor__VectorTools__Curves__.js', ['Na__LeVecCurve__CirclePoints', 'Na__LeVecCurve__SegmentsFor', 'Na__LeVecCurve__KIND_CIRCLE']],
        trans    : ['40__System__DrawingViewCore/Na__DrawView__Transitions__.js', ['Na__DrawView__Transitions__GetCamera']],
        fp       : ['42__System__FloorPlanViews/Na__FloorPlan__ProjectJson__Data__.js', ['Na__FpData__GetFloorPlans', 'Na__FpData__CreatePlan']],
        fplink   : ['42__System__FloorPlanViews/Na__FloorPlan__SceneLink__.js', ['Na__FpLink__CreateSceneForPlan', 'Na__FpLink__SyncSceneCamera']],
        fpframe  : ['42__System__FloorPlanViews/Na__FloorPlan__Framing__.js', ['Na__FpFrame__MeasureModel']],
        el       : ['45__System__ElevationViews/Na__Elevation__ProjectJson__Data__.js', ['Na__ElevData__GetElevations', 'Na__ElevData__CreateElevation', 'Na__ElevData__GetAxes']],
        ellink   : ['45__System__ElevationViews/Na__Elevation__SceneLink__.js', ['Na__ElevLink__CreateSceneForElevation']],
        elframe  : ['45__System__ElevationViews/Na__Elevation__Framing__.js', ['Na__ElevFrame__MeasureModel', 'Na__ElevFrame__GetCentredPlaneOriginMm']],
        elname   : ['45__System__ElevationViews/Na__Elevation__AutoName__.js', ['Na__ElevName__SetAuto', 'Na__ElevName__Derive', 'Na__ElevName__ApplyTyped']],
        pbounds  : ['47__System__DrawingPlanes/Na__DrawingPlanes__Bounds__.js', ['Na__PlaneBounds__Measure']],
        pmath    : ['47__System__DrawingPlanes/Na__DrawingPlanes__Maths__.js', ['Na__PlaneMath__ApplySnap']],
        poverlay : ['47__System__DrawingPlanes/Na__DrawingPlanes__Overlay__.js', ['Na__PlaneOverlay__GetSnap', 'Na__PlaneOverlay__Refresh']],
        sd       : ['21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js', ['Na__PresentationMode__ProjectJson__GetActiveConfig', 'Na__PresentationMode__ProjectJson__BroadcastScenesChanged', 'Na__PresentationMode__ProjectJson__IsLayoutEditorOnlyScene']],
        sg       : ['21__System__PresentationMode/Na__PresentationMode__SceneGroups__Data__.js', ['Na__PresentationMode__SceneGroups__GetGroups', 'Na__PresentationMode__SceneGroups__GetEnabledGroups']]
    };

    const SCENES      = 'PresentationMode__SavedCameraScenes__Scenes';
    const LAYOUT_ONLY = 'PresentationMode__Scene__LayoutEditorOnly';          // <-- Na__PresentationMode__LAYOUT_ONLY_KEY: kept for sheets, out of the carousel

    async function mods(names) {
        const out = {};
        for (const name of names) out[name] = await load(PATHS[name][0]);
        return out;
    }

    const finite = (v) => typeof v === 'number' && Number.isFinite(v);
    const point  = (v) => Array.isArray(v) && v.length === 2 && v.every(finite);
    const round2 = (v) => Math.round(v * 100) / 100;

    // A RECORD, BRIEFLY | its plain values, and a count for each list
    function brief(record) {
        const out = {};
        Object.keys(record || {}).forEach((key) => {
            const value = record[key];
            if (Array.isArray(value)) out[key] = value.length + ' item(s)';
            else if (value && typeof value === 'object') out[key] = JSON.parse(JSON.stringify(value));
            else out[key] = value;
        });
        return out;
    }

    function toastCollector() {
        const toasts = [];
        return { toasts, toast : (message, isError) => toasts.push((isError ? 'ERROR: ' : '') + String(message)) };
    }

    function sheetSummary(M, sheet) {
        return {
            id : sheet.Sheet__Id, name : sheet.Sheet__Name, number : M.le.Na__LeModel__GetDrawingNumber(sheet), documentId : M.le.Na__LeModel__GetDocumentId(sheet),
            order : sheet.Sheet__Order, paperSize : sheet.Sheet__PaperSize, orientation : sheet.Sheet__Orientation, titleBlockStyle : sheet.Sheet__TitleBlockStyle,
            drawingType : sheet.Sheet__DrawingType || 'architectural', lineweights : sheet.Sheet__Lineweights || null,
            fields : sheet.Sheet__Fields || {}, marginNotes : sheet.Sheet__MarginNotes || null,
            layers : (sheet.Sheet__Layers || []).map((l) => ({ id : l.Layer__Id, name : l.Layer__Name, type : l.Layer__Type })),
            viewports : (sheet.Sheet__Viewports || []).map((v) => ({
                id : v.Viewport__Id, kind : v.Viewport__Kind, name : v.Viewport__Name, drawingId : v.Viewport__DrawingId, sceneId : v.Viewport__SceneId,
                scale : v.Viewport__ScaleDenominator, frameMm : v.Viewport__FrameMm, panMm : v.Viewport__PanMm, styles : v.Viewport__Styles,
                imageZoom : v.Viewport__ImageZoom || 1, imageOffsetMm : v.Viewport__ImageOffsetMm || null, showFrame : v.Viewport__ShowFrame !== false,
                showScaleLabel : v.Viewport__ShowScaleLabel, compositeWeights : v.Viewport__CompositeWeights || null, locked : v.Viewport__Locked === true,
                snapshot : v.Viewport__SnapshotAsset ? (v.Viewport__SnapshotAsset.Asset__Path || null) : null
            })),
            counts : { annotations : (sheet.Sheet__Annotations || []).length, dimensions : (sheet.Sheet__Dimensions || []).length,
                       leaders : (sheet.Sheet__Leaders || []).length, shapes : (sheet.Sheet__Shapes || []).length }
        };
    }

    // THE EDITOR, LOADED AS A PRESS LOADS IT | quietly, through the loader's own Require
    async function editorReady(M) {
        if (!M.dd.Na__DrawData__IsLoaded()) throw new Error('the drawings have not loaded on this page yet: wait for the project to finish loading');
        const editor = await M.loader.Na__LeLoad__Require({ quiet : true });
        if (!editor) throw new Error('the Layout Editor could not be loaded on this page (its config has it off, or this is a client link)');
        return editor;
    }

    function findSheet(M, wanted) {
        const sheets = M.le.Na__LeModel__GetSheets();
        const sheet = sheets.find((s) => s.Sheet__Id === wanted) || sheets.find((s) => s.Sheet__Name === wanted)
            || sheets.find((s) => M.le.Na__LeModel__GetDrawingNumber(s) === wanted);
        if (!sheet) throw new Error('no sheet is called ' + wanted + '. Sheets: ' + (sheets.map((s) => s.Sheet__Id + ' ' + s.Sheet__Name).join(', ') || 'none'));
        return sheet;
    }

    function findViewport(sheet, wanted) {
        const all = sheet.Sheet__Viewports || [];
        const viewport = all.find((v) => v.Viewport__Id === wanted) || all.find((v) => v.Viewport__Name === wanted)
            || all.find((v) => v.Viewport__DrawingId === wanted) || all.find((v) => v.Viewport__SceneId === wanted);
        if (!viewport) throw new Error(sheet.Sheet__Id + ' has no viewport ' + wanted + '. Its viewports: ' + (all.map((v) => v.Viewport__Id + ' ' + (v.Viewport__Name || v.Viewport__DrawingId || v.Viewport__SceneId)).join(', ') || 'none'));
        return viewport;
    }

    // THE LIVE MODEL ROOT AND THE MAIN CAMERA | as the Dev menu's plan and elevation editors hold them
    async function requireModel(M) {
        await editorReady(M);                                                   // <-- The snapshot renderer is given the model root when the editor starts
        const root = M.snap.Na__LeSnap__GetModelRoot(null);
        if (!root) throw new Error('the live model root is not there');
        let meshes = 0;
        root.traverse((node) => { if (node.isMesh) meshes++; });
        if (!meshes) throw new Error('the model holds no geometry yet: plans and elevations are framed from the model, as the Dev menu frames them. Wait for the model, then try again');
        const camera = M.trans.Na__DrawView__Transitions__GetCamera();
        if (!camera) throw new Error('the app has no camera yet: has the project finished loading?');
        return { root, camera };
    }

    // THE PRESENTATION CONFIG | the live one, as the Dev menu takes it; none loaded is refused, as Add Plan refuses
    function requireConfig(M) {
        const config = M.sd.Na__PresentationMode__ProjectJson__GetActiveConfig();
        if (!config) throw new Error('no presentation scene config is loaded on this page, so a drawing has nowhere to keep its scene (the Dev menu says the same)');
        return config;
    }

    function groupRows(M, config) {
        const all = config[SCENES] || [];
        const enabled = new Set(M.sg.Na__PresentationMode__SceneGroups__GetEnabledGroups(config).map((g) => g.PresentationMode__Group__Id));
        return M.sg.Na__PresentationMode__SceneGroups__GetGroups(config).map((g) => {
            const id = g.PresentationMode__Group__Id;
            const own = all.filter((s) => s.PresentationMode__Scene__GroupId === id);
            return { id, name : g.PresentationMode__Group__Name, enabled : enabled.has(id), scenes : own.length,
                     layoutOnly : own.filter((s) => s[LAYOUT_ONLY] === true).length };
        });
    }

    // A SCENE'S LAYOUT EDITOR ONLY FLAG | true sets it, false clears it (absent means false)
    function setLayoutOnly(scene, on, actions) {
        if (!scene) return;
        const id = scene.PresentationMode__Scene__Id;
        if (on === true && scene[LAYOUT_ONLY] !== true) { scene[LAYOUT_ONLY] = true; actions.push('scene ' + id + ' layout editor only'); }
        if (on === false && scene[LAYOUT_ONLY] === true) { delete scene[LAYOUT_ONLY]; actions.push('scene ' + id + ' back in the carousel'); }
    }

    // CIRCLE POINTS | as the Circle tool writes them (Na__LeVecCircle__Write)
    function circlePoints(M, centre, radiusMm, segments) {
        const n = finite(segments) ? segments : M.curves.Na__LeVecCurve__SegmentsFor(radiusMm, 0.01, 24, 360);
        return M.curves.Na__LeVecCurve__CirclePoints(centre[0], centre[1], radiusMm, n, 0);
    }

    window.Na__VvMcpDraw = {

        // WHICH OF THE IMPORTS THESE HELPERS RELY ON STILL WORK
        async selfCheck() {
            const out = {};
            for (const [name, [rel, needs]] of Object.entries(PATHS)) {
                try {
                    const m = await load(rel);
                    const missing = needs.filter((n) => m[n] === undefined);
                    out[name] = missing.length ? { ok : false, path : rel, missing } : { ok : true };
                } catch (error) {
                    out[name] = { ok : false, path : rel, error : String(error).slice(0, 300) };
                }
            }
            return out;
        },

        // WHAT THE PAGE HOLDS | Layout Mode, sheets, plans, elevations and the scene groups, saved or not
        async read() {
            const M = await mods(['loader', 'dd', 'le', 'fp', 'el', 'sd', 'sg']);
            await editorReady(M);
            const config = M.sd.Na__PresentationMode__ProjectJson__GetActiveConfig();
            return {
                projectCode : M.dd.Na__DrawData__GetProjectCode(),
                layoutMode : { on : M.loader.Na__LeLoad__IsLayoutModeOn(), offered : M.loader.Na__LeLoad__IsAvailable(), editable : M.loader.Na__LeLoad__IsEditable(),
                               open : M.loader.Na__LeLoad__IsActive() },
                commonFields : M.dd.Na__DrawData__GetCommonFields(),
                sheets : M.le.Na__LeModel__GetSheets().map((s) => sheetSummary(M, s)),
                floorPlans : M.fp.Na__FpData__GetFloorPlans(null).map(brief),
                elevations : M.el.Na__ElevData__GetElevations(null).map(brief),
                presentation : config ? {
                    groups : groupRows(M, config),
                    drawingScenes : (config[SCENES] || []).filter((s) => M.dd.Na__DrawData__IsFloorPlanScene(s) || M.dd.Na__DrawData__IsElevationScene(s))
                        .map((s) => ({ id : s.PresentationMode__Scene__Id, name : s.PresentationMode__Scene__Name, groupId : s.PresentationMode__Scene__GroupId || null,
                                       layoutOnly : s[LAYOUT_ONLY] === true })),
                    scenes : (config[SCENES] || []).length
                } : null
            };
        },

        // LAYOUT MODE | the project's switch that offers the Drawings tab (D65); saved as the Dev section saves it
        async layoutMode(spec) {
            const M = await mods(['loader', 'dd', 'le']);
            await editorReady(M);
            const before = M.loader.Na__LeLoad__IsLayoutModeOn();
            let after = before;
            if (typeof spec.enabled === 'boolean' && spec.enabled !== before) after = M.loader.Na__LeLoad__SetLayoutMode(spec.enabled);
            const t = toastCollector();
            const saved = (after !== before && spec.save !== false) ? await M.loader.Na__LeLoad__Save(t.toast) : null;
            return { before, after, saved, toasts : t.toasts, offered : M.loader.Na__LeLoad__IsAvailable() };
        },

        // A SHEET | made, or the one of that name brought to the spec; saved as Save Sheets saves
        async sheetCreate(spec) {
            const M = await mods(['loader', 'dd', 'le']);
            await editorReady(M);
            const name = String(spec.name || '').trim();
            if (!name) throw new Error('a sheet needs a name');
            let sheet = spec.ifExists === 'new' ? null : M.le.Na__LeModel__GetSheets().find((s) => s.Sheet__Name === name) || null;
            const created = !sheet;
            const actions = [];
            if (!sheet) {
                sheet = M.le.Na__LeModel__CreateSheet({ name, paperSize : spec.paperSize || null, orientation : spec.orientation || null,
                                                        titleBlockStyle : spec.titleBlockStyle || null, drawingType : spec.drawingType || undefined });
                if (!sheet) throw new Error('the app made no sheet');
                actions.push('created ' + sheet.Sheet__Id);
            }
            const patch = {};
            if (!created) {
                if (spec.paperSize && spec.paperSize !== sheet.Sheet__PaperSize) patch.paperSize = spec.paperSize;
                if (spec.orientation && spec.orientation !== sheet.Sheet__Orientation) patch.orientation = spec.orientation;
                if (spec.titleBlockStyle && spec.titleBlockStyle !== sheet.Sheet__TitleBlockStyle) patch.titleBlockStyle = spec.titleBlockStyle;
                if (spec.drawingType && spec.drawingType !== (sheet.Sheet__DrawingType || 'architectural')) patch.drawingType = spec.drawingType;
            }
            if (spec.lineweights) {
                const held = sheet.Sheet__Lineweights || {};
                const lw = {};
                if (finite(spec.lineweights.viewportPt) && spec.lineweights.viewportPt !== held.ViewportPt) lw.viewportPt = spec.lineweights.viewportPt;
                if (finite(spec.lineweights.dimensionPt) && spec.lineweights.dimensionPt !== held.DimensionPt) lw.dimensionPt = spec.lineweights.dimensionPt;
                if (Object.keys(lw).length) patch.lineweights = lw;                       // <-- Only what differs: a re-run changes nothing
            }
            if (Object.keys(patch).length) { M.le.Na__LeModel__UpdateSheet(sheet, patch); actions.push('updated ' + Object.keys(patch).join(', ')); }
            Object.keys(spec.fields || {}).forEach((key) => {
                const value = spec.fields[key];
                if ((key === 'Client' || key === 'SiteAddress') && M.le.Na__LeModel__IsCommonFields(sheet)) {   // <-- On Common, the pack's value: what the title block shows
                    const text = (typeof value === 'string') ? value.trim() : '';
                    if (text !== M.dd.Na__DrawData__GetCommonFields()[key]) { M.le.Na__LeModel__SetCommonFieldValue(sheet, key, text); actions.push('pack ' + key); }
                    return;
                }
                const held = (sheet.Sheet__Fields || {})['Sheet__Fields__' + key];
                if (value === null ? held !== undefined : held !== String(value)) { M.le.Na__LeModel__SetField(sheet, key, value); actions.push('field ' + key); }
            });
            if (spec.marginNotes) {
                const held = sheet.Sheet__MarginNotes || {};
                const keys = { enabled : 'Enabled', widthMm : 'WidthMm', heading : 'Heading', textSizeMm : 'TextSizeMm', includeGeneral : 'IncludeGeneral', groupHeadings : 'GroupHeadings' };
                const notes = {};
                Object.keys(spec.marginNotes).forEach((key) => { if (keys[key] && spec.marginNotes[key] !== held[keys[key]]) notes[key] = spec.marginNotes[key]; });
                if (Object.keys(notes).length) { M.le.Na__LeModel__UpdateMarginNotes(sheet, notes); actions.push('margin notes ' + Object.keys(notes).join(', ')); }
            }
            const t = toastCollector();
            const saved = (spec.save === false) ? null : await M.le.Na__LeModel__Save(t.toast);
            return { created, actions, saved, toasts : t.toasts, sheet : sheetSummary(M, sheet) };
        },

        // A VIEWPORT | for a floor plan, an elevation or a scene, as the Viewport panel's Add makes one, then the spec's
        // scale, frame, pan, styles and (for a 3D picture) zoom and offset
        async viewportAdd(spec) {
            const M = await mods(['loader', 'dd', 'le', 'layout', 'lecfg', 'vp2d', 'fp', 'el', 'sd']);
            await editorReady(M);
            const sheet = findSheet(M, spec.sheet);
            const config = M.sd.Na__PresentationMode__ProjectJson__GetActiveConfig();
            const scenes = (config && Array.isArray(config[SCENES])) ? config[SCENES] : [];
            let scene = null, kind = null, drawingId = null, drawingName = null;
            if (spec.scene) {
                scene = scenes.find((s) => s.PresentationMode__Scene__Id === spec.scene) || scenes.find((s) => s.PresentationMode__Scene__Name === spec.scene) || null;
                if (!scene) throw new Error('no scene is called ' + spec.scene + '. Scenes: ' + scenes.map((s) => s.PresentationMode__Scene__Id + ' ' + s.PresentationMode__Scene__Name).join(', '));
            }
            if (spec.drawing) {
                const plans = M.fp.Na__FpData__GetFloorPlans(null), elevations = M.el.Na__ElevData__GetElevations(null);
                const plan = plans.find((p) => p.FloorPlan__Id === spec.drawing) || plans.find((p) => p.FloorPlan__Name === spec.drawing) || null;
                const elevation = plan ? null : (elevations.find((e) => e.Elevation__Id === spec.drawing) || elevations.find((e) => e.Elevation__Name === spec.drawing) || null);
                if (!plan && !elevation) throw new Error('no floor plan or elevation is called ' + spec.drawing + '. Plans: ' + (plans.map((p) => p.FloorPlan__Id + ' ' + p.FloorPlan__Name).join(', ') || 'none')
                                                        + '; elevations: ' + (elevations.map((e) => e.Elevation__Id + ' ' + e.Elevation__Name).join(', ') || 'none'));
                drawingId = plan ? plan.FloorPlan__Id : elevation.Elevation__Id;
                drawingName = plan ? plan.FloorPlan__Name : elevation.Elevation__Name;
                const sceneId = plan ? plan.FloorPlan__SceneId : elevation.Elevation__SceneId;
                if (!scene && sceneId) scene = scenes.find((s) => s.PresentationMode__Scene__Id === sceneId) || null;
                kind = '2d';
            } else if (scene) {
                if (M.dd.Na__DrawData__IsFloorPlanScene(scene)) { kind = '2d'; drawingId = scene[M.dd.Na__DrawData__SCENE_PLAN_ID_KEY]; }
                else if (M.dd.Na__DrawData__IsElevationScene(scene)) { kind = '2d'; drawingId = scene[M.dd.Na__DrawData__SCENE_ELEVATION_ID_KEY]; }
                else kind = '3d';
            } else {
                throw new Error('say what the viewport shows: drawing (a floor plan or elevation, by id or name) or scene (by id or name)');
            }
            if (kind === '2d' && !scene && spec.unlinked !== true) {
                throw new Error(drawingId + ' has no scene yet. A plan or elevation gets its scene when it is made with the model loaded: run vv3d_plan_create or vv3d_elevation_create once the model is in (it links an existing one), or pass unlinked: true for a placeholder that draws once it is linked');
            }
            const sceneId = scene ? scene.PresentationMode__Scene__Id : null;
            const style = spec.style || {};
            let viewport = spec.ifExists === 'new' ? null : (sheet.Sheet__Viewports || []).find((v) => (drawingId ? v.Viewport__DrawingId === drawingId : v.Viewport__SceneId === sceneId)
                                                                                              && (!spec.name || v.Viewport__Name === spec.name)) || null;
            const created = !viewport;
            const frame = spec.frameMm || style.frameMm || null;
            if (!viewport) {
                let rect = frame;
                if (!rect) {
                    const setup = M.lecfg.Na__LeCfg__GetViewportSetup();
                    rect = M.layout.Na__LeLayout__DefaultViewportRect(M.layout.Na__LeLayout__Solve(sheet), setup.defaultWidthMm, setup.defaultHeightMm);
                }
                viewport = M.le.Na__LeModel__CreateViewport(sheet, { kind, sceneId, drawingId, modelSourceId : spec.modelSourceId || null,
                                                                     name : spec.name || '', rect, scaleDenominator : finite(spec.scale) ? spec.scale : style.scaleDenominator });
                if (!viewport) throw new Error('the app made no viewport');
            }
            const patch = {};
            if (!created) {
                if (frame) patch.rect = frame;
                if (finite(spec.scale)) patch.scaleDenominator = spec.scale;
                if (typeof spec.name === 'string' && spec.name !== viewport.Viewport__Name) patch.name = spec.name;
                if (sceneId && viewport.Viewport__SceneId !== sceneId) patch.sceneId = sceneId;
            }
            ['styles', 'compositeWeights', 'showScaleLabel', 'showFrame', 'markupMode', 'locked', 'modelLayers'].forEach((key) => {
                const value = (spec[key] !== undefined) ? spec[key] : style[key];
                if (value !== undefined && value !== null) patch[key] = value;
            });
            if (finite(spec.imageZoom)) patch.imageZoom = spec.imageZoom;
            if (spec.imageOffsetMm && finite(spec.imageOffsetMm.X) && finite(spec.imageOffsetMm.Y)) patch.imageOffset = { X : spec.imageOffsetMm.X, Y : spec.imageOffsetMm.Y };
            if (Object.keys(patch).length) M.le.Na__LeModel__UpdateViewport(sheet, viewport.Viewport__Id, patch);
            let centred = null;
            if (kind === '2d' && spec.centre !== false && (created || spec.centre === true) && !spec.panMm) {
                try { centred = M.vp2d.Na__LeVp2d__CentreOnDrawing(sheet, viewport); }
                catch (error) { centred = 'not centred: ' + String(error).slice(0, 200); }
            }
            if (kind === '2d' && spec.panMm && finite(spec.panMm.X) && finite(spec.panMm.Y)) {   // <-- Drawing mm at the window's centre, Y down: after any centring, so it wins
                M.le.Na__LeModel__UpdateViewport(sheet, viewport.Viewport__Id, { pan : { X : spec.panMm.X, Y : spec.panMm.Y } });
                centred = 'panned to ' + spec.panMm.X + ', ' + spec.panMm.Y;
            }
            const t = toastCollector();
            const saved = (spec.save === false) ? null : await M.le.Na__LeModel__Save(t.toast);
            const after = sheetSummary(M, sheet).viewports.find((v) => v.id === viewport.Viewport__Id);
            return { created, kind, drawingId, drawingName, sceneId, centred, saved, toasts : t.toasts, viewport : after,
                     note : (kind === '2d' && !sceneId) ? 'a placeholder: it draws once ' + drawingId + ' has its scene' : undefined };
        },

        // SHEET MARKUP | text, leaders, dimensions and vectors written as the editor's own tools write them, in paper mm.
        // clear first removes every text, leader, dimension and vector on the sheet (the sandbox only ever sees this).
        async markupAdd(spec) {
            const M = await mods(['loader', 'dd', 'le', 'curves']);
            await editorReady(M);
            const sheet = findSheet(M, spec.sheet);
            const actions = [];
            if (spec.clear === true) {
                const counts = { text : 0, leader : 0, dimension : 0, shape : 0 };
                (sheet.Sheet__Annotations || []).slice().forEach((a) => { if (M.le.Na__LeModel__DeleteAnnotation(sheet, a.Annotation__Id)) counts.text++; });
                (sheet.Sheet__Leaders || []).slice().forEach((l) => { if (M.le.Na__LeModel__DeleteLeader(sheet, l.Leader__Id)) counts.leader++; });
                (sheet.Sheet__Dimensions || []).slice().forEach((d) => { if (M.le.Na__LeModel__DeleteDimension(sheet, d.Dimension__Id)) counts.dimension++; });
                (sheet.Sheet__Shapes || []).slice().forEach((s) => { if (M.le.Na__LeModel__DeleteShape(sheet, s.Shape__Id)) counts.shape++; });
                actions.push('cleared ' + JSON.stringify(counts));
            }
            const made = [];
            (spec.items || []).forEach((item, index) => {
                const label = (item.label || item.kind || 'item') + ' ' + (index + 1);
                if (item.kind === 'text') {
                    if (!point(item.at) || typeof item.text !== 'string') throw new Error(label + ': text needs at [x, y] and text');
                    const a = M.le.Na__LeModel__CreateAnnotation(sheet, item.at[0], item.at[1], { text : item.text, sizeMm : item.sizeMm, fontWeight : item.fontWeight,
                                                                                                  colour : item.colour, align : item.align, rotationDeg : item.rotationDeg,
                                                                                                  layerId : item.layerId });
                    if (!a) throw new Error(label + ': the app made no text');
                    made.push({ kind : 'text', id : a.Annotation__Id, label : item.label || null });
                } else if (item.kind === 'leader') {
                    if (!point(item.tip) || !point(item.anchor)) throw new Error(label + ': a leader needs tip [x, y] and anchor [x, y]');
                    const l = M.le.Na__LeModel__CreateLeader(sheet, { x : item.tip[0], y : item.tip[1] }, { x : item.anchor[0], y : item.anchor[1] }, {
                        type : item.type || 'text', text : item.text, textSizeMm : item.textSizeMm, fontWeight : item.fontWeight, textColour : item.textColour,
                        lineColour : item.lineColour, linePt : item.linePt, lineStyle : item.lineStyle, endpointFilled : item.endpointFilled,
                        endpointSizeMm : item.endpointSizeMm, bubbleSizeMm : item.bubbleSizeMm, fillColour : item.fillColour, layerId : item.layerId });
                    if (!l) throw new Error(label + ': the app made no leader');
                    made.push({ kind : 'leader', id : l.Leader__Id, label : item.label || null });
                } else if (item.kind === 'dimension') {
                    if (!point(item.start) || !point(item.end)) throw new Error(label + ': a dimension needs start [x, y] and end [x, y]');
                    const viewport = item.viewport ? findViewport(sheet, item.viewport) : null;
                    const d = M.le.Na__LeModel__CreateDimension(sheet, { x : item.start[0], y : item.start[1] }, { x : item.end[0], y : item.end[1] }, {
                        viewportId : viewport ? viewport.Viewport__Id : null, offsetMm : item.offsetMm, textSizeMm : item.textSizeMm, colour : item.colour,
                        terminator : item.terminator, orientation : item.orientation, overrideText : item.overrideText, precision : item.precision,
                        atScale : (typeof item.atScale === 'boolean') ? item.atScale : (viewport ? true : undefined), roundUp : item.roundUp === true,
                        linePt : item.linePt, layerId : item.layerId });
                    if (!d) throw new Error(label + ': the app made no dimension');
                    made.push({ kind : 'dimension', id : d.Dimension__Id, label : item.label || null, viewportId : d.Dimension__ViewportId || null });
                } else if (item.kind === 'shape' || item.kind === 'circle' || item.kind === 'mask') {
                    let points = null, holes = [], curve = null, opts = {};
                    if (item.kind === 'shape') {
                        if (!Array.isArray(item.points) || item.points.length < 2 || !item.points.every(point)) throw new Error(label + ': a shape needs points [[x, y], ...]');
                        points = item.points;
                        holes = Array.isArray(item.holes) ? item.holes : [];
                    } else if (item.kind === 'circle') {
                        if (!point(item.centre) || !finite(item.radiusMm) || item.radiusMm <= 0) throw new Error(label + ': a circle needs centre [x, y] and radius_mm');
                        points = circlePoints(M, item.centre, item.radiusMm, item.segments);
                        curve = { Curve__Kind : M.curves.Na__LeVecCurve__KIND_CIRCLE };
                    } else {                                                             // <-- A paper-coloured frame with a round hole: everything of the pictures under it outside the circle is hidden
                        const r = item.rectMm;
                        if (!r || ![r.x, r.y, r.width, r.height].every(finite) || !point(item.centre) || !finite(item.radiusMm)) throw new Error(label + ': a mask needs rect_mm {x, y, width, height}, centre [x, y] and radius_mm');
                        const outer = [[r.x, r.y], [r.x + r.width, r.y], [r.x + r.width, r.y + r.height], [r.x, r.y + r.height]];
                        points = outer.concat(circlePoints(M, item.centre, item.radiusMm, item.segments));
                        holes = [outer.length];
                        opts = { fillColour : item.fillColour || '#FFFFFF', fillOpacity : 1, stroked : false };
                    }
                    const s = M.le.Na__LeModel__CreateShape(sheet, points, Object.assign({
                        closed : item.kind !== 'shape' || item.closed === true, strokeColour : item.strokeColour, strokePt : item.strokePt,
                        fillColour : (typeof item.fillColour === 'string') ? item.fillColour : null, fillOpacity : item.fillOpacity, stroked : item.stroked !== false,
                        dash : item.dash || null, curve, holes, layerId : item.layerId }, opts));
                    if (!s) throw new Error(label + ': the app made no shape');
                    made.push({ kind : item.kind, id : s.Shape__Id, label : item.label || null, holes : s.Shape__Holes || null });
                } else {
                    throw new Error(label + ': kind is text, leader, dimension, shape, circle or mask');
                }
            });
            const t = toastCollector();
            const saved = (spec.save === false) ? null : await M.le.Na__LeModel__Save(t.toast);
            return { actions, made, saved, toasts : t.toasts, counts : sheetSummary(M, sheet).counts };
        },

        // FLOOR PLANS WITH THEIR SCENES | made, or linked and re-framed, as the Dev menu's Add Plan makes them; saved with the drawings block
        async planCreate(spec) {
            const M = await mods(['loader', 'dd', 'le', 'snap', 'trans', 'fp', 'fplink', 'fpframe', 'poverlay', 'sd', 'sg']);
            const model = await requireModel(M);
            const config = requireConfig(M);
            const bounds = M.fpframe.Na__FpFrame__MeasureModel(model.root, model.camera);
            if (!bounds) throw new Error('the model measured empty');
            const rows = [];
            for (const want of spec.plans || []) {
                const plans = M.fp.Na__FpData__GetFloorPlans(null);
                let plan = (want.id && plans.find((p) => p.FloorPlan__Id === want.id)) || plans.find((p) => p.FloorPlan__Name === want.name) || null;
                const actions = [];
                const isNew = !plan;
                if (!plan) {
                    if (!want.name) throw new Error('a new floor plan needs a name');
                    plan = M.fp.Na__FpData__CreatePlan(config, { name : want.name, floorDatumMm : want.floorDatumMm, cutOffsetMm : want.cutOffsetMm, viewDepthMm : want.viewDepthMm });
                    if (!plan) throw new Error('the app made no floor plan');
                    actions.push('created');
                } else {
                    if (finite(want.floorDatumMm) && want.floorDatumMm !== plan.FloorPlan__FloorDatumMm) { plan.FloorPlan__FloorDatumMm = want.floorDatumMm; actions.push('datum ' + want.floorDatumMm); }
                    if (finite(want.cutOffsetMm) && want.cutOffsetMm !== plan.FloorPlan__CutOffsetMm) { plan.FloorPlan__CutOffsetMm = want.cutOffsetMm; actions.push('cut ' + want.cutOffsetMm); }
                    if (finite(want.viewDepthMm) && want.viewDepthMm > 0 && want.viewDepthMm !== plan.FloorPlan__ViewDepthMm) { plan.FloorPlan__ViewDepthMm = want.viewDepthMm; actions.push('view depth ' + want.viewDepthMm); }
                    if (want.name && want.id && want.name !== plan.FloorPlan__Name) { plan.FloorPlan__Name = want.name; actions.push('renamed'); }
                }
                const hadScene = !!plan.FloorPlan__SceneId && !!(config[SCENES] || []).find((s) => s.PresentationMode__Scene__Id === plan.FloorPlan__SceneId);
                const scene = M.fplink.Na__FpLink__CreateSceneForPlan(config, plan, bounds, model.camera.fov);   // <-- An existing scene is kept, its card name followed
                if (!hadScene && scene) actions.push('scene ' + scene.PresentationMode__Scene__Id + ' made');
                else if (hadScene && actions.length) { M.fplink.Na__FpLink__SyncSceneCamera(config, plan, bounds, model.camera.fov); actions.push('scene camera re-framed'); }
                setLayoutOnly(scene, (typeof want.layoutOnly === 'boolean') ? want.layoutOnly : (isNew || !hadScene ? true : undefined), actions);
                rows.push({ actions : actions.length ? actions : ['already there'], plan : brief(plan), sceneId : scene ? scene.PresentationMode__Scene__Id : null,
                            groupId : scene ? scene.PresentationMode__Scene__GroupId || null : null, layoutOnly : !!(scene && scene[LAYOUT_ONLY] === true) });
            }
            M.sd.Na__PresentationMode__ProjectJson__BroadcastScenesChanged();          // <-- Or the new card stays invisible all session
            M.poverlay.Na__PlaneOverlay__Refresh();
            const t = toastCollector();
            const saved = (spec.save === false) ? null : await M.dd.Na__DrawData__Save(t.toast, {});
            return { plans : rows, saved, toasts : t.toasts, groups : groupRows(M, config) };
        },

        // ELEVATIONS WITH THEIR SCENES | the azimuths asked for, centred on the building as Add Elevation centres them, or
        // on the plane origin given; a section when mode is section
        async elevationCreate(spec) {
            const M = await mods(['loader', 'dd', 'le', 'snap', 'trans', 'el', 'ellink', 'elframe', 'elname', 'pbounds', 'pmath', 'poverlay', 'sd', 'sg']);
            const model = await requireModel(M);
            const config = requireConfig(M);
            let centre = null;
            const measured = M.pbounds.Na__PlaneBounds__Measure(model.root);
            if (measured && measured.box) {
                const snap = M.poverlay.Na__PlaneOverlay__GetSnap();
                centre = { xMm : M.pmath.Na__PlaneMath__ApplySnap(((measured.box.min.x + measured.box.max.x) / 2) * 1000, snap),
                           zMm : M.pmath.Na__PlaneMath__ApplySnap(((measured.box.min.z + measured.box.max.z) / 2) * 1000, snap) };
            } else {
                centre = M.elframe.Na__ElevFrame__GetCentredPlaneOriginMm(M.elframe.Na__ElevFrame__MeasureModel(model.root, model.camera, null));
            }
            if (!centre) throw new Error('the building could not be measured');
            const wants = Array.isArray(spec.elevations) ? spec.elevations : [];
            if (!wants.length) throw new Error('say which elevations: elevations [{azimuth_deg, name}]');
            const unaimed = wants.filter((want) => !finite(want.azimuthDeg));
            if (unaimed.length) throw new Error('each elevation needs azimuth_deg (0 stands to the model\'s north, -Z in three.js, 90 to +X, 180 to +Z); ' + unaimed.length + ' had none');   // <-- Before anything is made
            const rows = [];
            for (const want of wants) {
                const all = M.el.Na__ElevData__GetElevations(null);
                let elevation = (want.name && all.find((e) => e.Elevation__Name === want.name)) || null;
                const actions = [];
                const isNew = !elevation;
                const origin = (want.planeOriginMm && finite(want.planeOriginMm.x) && finite(want.planeOriginMm.z)) ? { xMm : want.planeOriginMm.x, zMm : want.planeOriginMm.z } : centre;
                if (!elevation) {
                    elevation = M.el.Na__ElevData__CreateElevation(config, { azimuthDeg : want.azimuthDeg, originXMm : origin.xMm, originZMm : origin.zMm, viewDepthMm : want.viewDepthMm,
                                                                             mode : want.mode === 'section' ? 'section' : undefined });
                    if (!elevation) throw new Error('the app made no elevation');
                    M.elname.Na__ElevName__SetAuto(elevation, true);
                    const derived = M.elname.Na__ElevName__Derive(elevation);
                    if (derived !== '') elevation.Elevation__Name = derived;
                    if (want.name) M.elname.Na__ElevName__ApplyTyped(elevation, want.name);
                    actions.push('created');
                }
                const hadScene = !!elevation.Elevation__SceneId && !!(config[SCENES] || []).find((s) => s.PresentationMode__Scene__Id === elevation.Elevation__SceneId);
                const scene = M.ellink.Na__ElevLink__CreateSceneForElevation(config, elevation, M.elframe.Na__ElevFrame__MeasureModel(model.root, model.camera, elevation), model.camera.fov);
                if (!hadScene && scene) actions.push('scene ' + scene.PresentationMode__Scene__Id + ' made');
                setLayoutOnly(scene, (typeof want.layoutOnly === 'boolean') ? want.layoutOnly : (isNew || !hadScene ? true : undefined), actions);
                const axes = M.el.Na__ElevData__GetAxes(elevation);
                rows.push({ actions : actions.length ? actions : ['already there'], elevation : brief(elevation), sceneId : scene ? scene.PresentationMode__Scene__Id : null,
                            groupId : scene ? scene.PresentationMode__Scene__GroupId || null : null, layoutOnly : !!(scene && scene[LAYOUT_ONLY] === true),
                            viewerSide : { normalX : round2(axes.normalX), normalZ : round2(axes.normalZ) } });
            }
            M.sd.Na__PresentationMode__ProjectJson__BroadcastScenesChanged();
            M.poverlay.Na__PlaneOverlay__Refresh();
            const t = toastCollector();
            const saved = (spec.save === false) ? null : await M.dd.Na__DrawData__Save(t.toast, {});
            return { centreMm : centre, elevations : rows, saved, toasts : t.toasts, groups : groupRows(M, config) };
        },

        // OPEN OR LEAVE A SHEET | as a drawing tab's press opens it (Layout Mode must be on and the sheet must exist)
        async sheetShow(spec) {
            const M = await mods(['loader', 'dd', 'le']);
            await editorReady(M);
            if (spec.leave === true) return { left : M.loader.Na__LeLoad__Leave(), open : M.loader.Na__LeLoad__IsActive() };
            const sheet = spec.sheet ? findSheet(M, spec.sheet) : null;
            const entered = await M.loader.Na__LeLoad__Enter(sheet ? sheet.Sheet__Id : undefined);
            return { entered : entered === true || entered === undefined ? M.loader.Na__LeLoad__IsActive() : entered, open : M.loader.Na__LeLoad__IsActive(),
                     offered : M.loader.Na__LeLoad__IsAvailable(), sheet : sheet ? sheet.Sheet__Id : null };
        }
    };
    return true;
})();
