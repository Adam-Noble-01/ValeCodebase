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
//     its type, plane  Elevation__Mode, Na__ElevData__SetFrontCut (the ground cut), and the plane put through a
//                      point or just in front of the building (Na__ElevFrame__GetFrontOfBuildingDistanceMm)
//     an elevation's   the house ground and fades (skill note 15d): its picture's ground line read off the underlay,
//     finish           a whiteout, a 1 pt ground line and gradient fades, Na__LeModel__CreateShape and Arrange
//     sheet edits      Na__LeModel__UpdateLeader, UpdateDimension, UpdateAnnotation, UpdateViewport, SetField, the
//                      Delete calls and Arrange (draw order), then Save
//     cut fills        the cut solids a plan viewport leaves unfilled (true cut against the cap engine's), and
//                      vector fills over them, sent to the back of their layer (Na__LeModel__Arrange)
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
        le       : [LE + '07__Core__SheetData/Na__LayoutEditor__SheetModel__.js', ['Na__LeModel__GetSheets', 'Na__LeModel__GetSheetById', 'Na__LeModel__CreateSheet', 'Na__LeModel__UpdateSheet', 'Na__LeModel__SetField', 'Na__LeModel__UpdateMarginNotes', 'Na__LeModel__CreateViewport', 'Na__LeModel__UpdateViewport', 'Na__LeModel__GetViewportById', 'Na__LeModel__Save', 'Na__LeModel__GetDrawingNumber', 'Na__LeModel__GetDocumentId', 'Na__LeModel__IsCommonFields', 'Na__LeModel__SetCommonFieldValue', 'Na__LeModel__CreateAnnotation', 'Na__LeModel__CreateLeader', 'Na__LeModel__CreateDimension', 'Na__LeModel__CreateShape', 'Na__LeModel__DeleteAnnotation', 'Na__LeModel__DeleteLeader', 'Na__LeModel__DeleteDimension', 'Na__LeModel__DeleteShape', 'Na__LeModel__GetLayers', 'Na__LeModel__Arrange', 'Na__LeModel__UpdateLeader', 'Na__LeModel__UpdateDimension', 'Na__LeModel__UpdateAnnotation']],
        layout   : [LE + '07__Core__SheetData/Na__LayoutEditor__SheetLayout__.js', ['Na__LeLayout__Solve', 'Na__LeLayout__DefaultViewportRect']],
        lecfg    : [LE + '03__Core__Config/Na__LayoutEditor__ConfigState__.js', ['Na__LeCfg__GetViewportSetup']],
        vp2d     : [LE + '20__System__Viewports/Na__LayoutEditor__Viewport2d__.js', ['Na__LeVp2d__CentreOnDrawing']],
        snap     : [LE + '25__System__RenderStyles/Na__LayoutEditor__SnapshotRenderer__.js', ['Na__LeSnap__GetModelRoot']],
        cap      : ['41__System__CrossSectionView/Na__CrossSectionView__CapGeometry.js', ['Na__SectCap__ComputeSectionGeometry']],
        curves   : [LE + '37__System__VectorTools/Na__LayoutEditor__VectorTools__Curves__.js', ['Na__LeVecCurve__CirclePoints', 'Na__LeVecCurve__SegmentsFor', 'Na__LeVecCurve__KIND_CIRCLE']],
        trans    : ['40__System__DrawingViewCore/Na__DrawView__Transitions__.js', ['Na__DrawView__Transitions__GetCamera']],
        fp       : ['42__System__FloorPlanViews/Na__FloorPlan__ProjectJson__Data__.js', ['Na__FpData__GetFloorPlans', 'Na__FpData__CreatePlan']],
        fplink   : ['42__System__FloorPlanViews/Na__FloorPlan__SceneLink__.js', ['Na__FpLink__CreateSceneForPlan', 'Na__FpLink__SyncSceneCamera']],
        fpframe  : ['42__System__FloorPlanViews/Na__FloorPlan__Framing__.js', ['Na__FpFrame__MeasureModel']],
        el       : ['45__System__ElevationViews/Na__Elevation__ProjectJson__Data__.js', ['Na__ElevData__GetElevations', 'Na__ElevData__CreateElevation', 'Na__ElevData__GetAxes', 'Na__ElevData__IsSection', 'Na__ElevData__IsFrontCut', 'Na__ElevData__SetFrontCut', 'Na__ElevData__GetPlaneOriginMm', 'Na__ElevData__SetPlaneOriginMm', 'Na__ElevData__GetPlaneDistanceMm']],
        elcfg    : ['45__System__ElevationViews/Na__Elevation__ConfigState__.js', ['Na__ElevCfg__GetGroundCutClearanceMm']],
        ellink   : ['45__System__ElevationViews/Na__Elevation__SceneLink__.js', ['Na__ElevLink__CreateSceneForElevation']],
        elframe  : ['45__System__ElevationViews/Na__Elevation__Framing__.js', ['Na__ElevFrame__MeasureModel', 'Na__ElevFrame__GetCentredPlaneOriginMm', 'Na__ElevFrame__GetFrontOfBuildingDistanceMm']],
        elname   : ['45__System__ElevationViews/Na__Elevation__AutoName__.js', ['Na__ElevName__SetAuto', 'Na__ElevName__Derive', 'Na__ElevName__ApplyTyped']],
        pbounds  : ['47__System__DrawingPlanes/Na__DrawingPlanes__Bounds__.js', ['Na__PlaneBounds__Measure']],
        pmath    : ['47__System__DrawingPlanes/Na__DrawingPlanes__Maths__.js', ['Na__PlaneMath__ApplySnap', 'Na__PlaneMath__MoveOriginToDistance']],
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
                rotationDeg : v.Viewport__RotationDeg || 0,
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

    // GROUPS AS THEY WERE | the app switches a drawing's carousel group on when it makes the scene. A scene kept for sheets only is
    // no card, so that group would stand empty ("No scenes in this group yet") in every carousel, a client's too (L318; found on the
    // Vale Draftsman's first run for Adam, 15-Dec-2026). Taken before the scene is made, called once it is known to be for sheets only.
    function groupsAsTheyWere(M, config) {
        const were = M.sg.Na__PresentationMode__SceneGroups__GetGroups(config).map((g) => [g, g.PresentationMode__Group__Enabled]);
        return (scene, actions) => {
            if (!scene || scene[LAYOUT_ONLY] !== true) return;
            were.forEach(([g, was]) => {
                if (g.PresentationMode__Group__Enabled === was) return;
                g.PresentationMode__Group__Enabled = was;
                actions.push('group ' + g.PresentationMode__Group__Id + ' left ' + (was ? 'on' : 'off') + ': its scene is for sheets only');
            });
        };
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
            if (finite(spec.rotationDeg)) patch.rotationDeg = spec.rotationDeg;         // <-- Degrees clockwise about the middle of the frame: the whole viewport turns on the paper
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
                        unitsSuffix : item.unitsSuffix, tickLengthMm : item.tickLengthMm, startExtensionMm : item.startExtensionMm, endExtensionMm : item.endExtensionMm,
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
                        dash : item.dash || null, curve, holes, layerId : item.layerId,
                        gradient : (item.gradient && typeof item.gradient === 'object') ? item.gradient : null }, opts));   // <-- Shape__Gradient as the record writes it, for a fade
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

        // FINISH AN ELEVATION | Adam's house standard, skill note 15d: a whiteout below the ground, a 1 pt #333333 ground line
        // above it, and white gradient fades at the ends the frame cuts the building off, all read off the elevation's own
        // picture. Adam, 27-Nov-2026: "Its critical this is the standard accross all of my elevastions drawing draftsmen
        // skills that use TrueVision 3D and ValeVision 3D". replace (default) first takes away an earlier finish of this
        // viewport, his hand-drawn one included; dryRun measures and says what it would draw, writing nothing.
        async elevationFinish(spec) {
            const M = await mods(['loader', 'dd', 'le']);
            await editorReady(M);
            const sheet = findSheet(M, spec.sheet);
            const vp = findViewport(sheet, spec.viewport);
            if (vp.Viewport__Kind !== '2d' || !/^Elevation_/.test(vp.Viewport__DrawingId || '')) throw new Error(vp.Viewport__Id + ' does not show an elevation or section (its drawing is ' + (vp.Viewport__DrawingId || 'none') + ')');
            const frame = vp.Viewport__FrameMm;
            const fx0 = frame.X, fx1 = frame.X + frame.WidthMm, fy0 = frame.Y, fy1 = frame.Y + frame.HeightMm;
            const warnings = [];

            // THE PICTURE | the sheet open, then this viewport's own underlay, as the editor laid it
            await M.loader.Na__LeLoad__Enter(sheet.Sheet__Id);
            const selector = '.na-le-frame[data-na-viewport-id="' + vp.Viewport__Id + '"] img.na-le-frame__underlay';
            const waitMs = (finite(spec.waitS) ? spec.waitS : 240) * 1000;
            const t0 = Date.now();
            let img = null;
            while (Date.now() - t0 < waitMs) {
                img = document.querySelector(selector);
                if (img && img.naturalWidth > 0 && (img.getAttribute('src') || '').length > 1000 && img.complete) break;
                img = null;
                await new Promise((r) => setTimeout(r, 2000));
            }
            if (!img) throw new Error(vp.Viewport__Id + "'s picture did not draw within " + Math.round(waitMs / 1000) + ' s: open the sheet and try again');
            const W = img.naturalWidth, H = img.naturalHeight;
            const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
            const g = canvas.getContext('2d'); g.drawImage(img, 0, 0);
            const px = g.getImageData(0, 0, W, H).data;
            // WHERE THE PICTURE LIES | read off the page, frame against picture: the record's Viewport__ImageMm can be stale
            // (64481 Viewport_001 said 127 mm high on a 133 mm frame its picture fills)
            const fRect = img.closest('.na-le-frame').getBoundingClientRect(), iRect = img.getBoundingClientRect();
            const im = { x : fx0 + (iRect.left - fRect.left) / fRect.width * frame.WidthMm, y : fy0 + (iRect.top - fRect.top) / fRect.height * frame.HeightMm,
                         w : iRect.width / fRect.width * frame.WidthMm, h : iRect.height / fRect.height * frame.HeightMm };
            const toCol = (xMm) => Math.max(0, Math.min(W - 1, Math.round((xMm - im.x) / im.w * W)));
            const toMmY = (row) => im.y + (row + 0.5) / H * im.h;
            const darkMax = finite(spec.darkness) ? spec.darkness : 120;
            const dark = (row, col) => { const i = (row * W + col) * 4; return px[i + 3] > 128 && (px[i] + px[i + 1] + px[i + 2]) / 3 < darkMax; };

            // THE GROUND | each column's lowest dark pixel in the lower part, outliers against a running median dropped, gaps bridged
            const step = 1;
            const raw = [];
            for (let x = fx0 + 0.5; x <= fx1 - 0.5; x += step) {
                const col = toCol(x);
                let found = null;
                for (let row = H - 1; row > H * 0.35; row--) { if (dark(row, col)) { found = row; break; } }
                raw.push([x, found === null ? null : toMmY(found)]);
            }
            const known = raw.filter((p) => p[1] !== null);
            if (known.length < raw.length * 0.5) throw new Error(vp.Viewport__Id + ': no ground line could be read off the picture (fewer than half its columns have one). Is it a ground cut (vv3d_elevation_edit ground_cut)?');
            const median = (a) => { const s = a.slice().sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
            const kept = raw.map((p, i) => {
                if (p[1] === null) return null;
                const near = raw.slice(Math.max(0, i - 6), i + 7).map((q) => q[1]).filter((v) => v !== null);
                return Math.abs(p[1] - median(near)) <= 1.5 ? p : null;              // <-- A foundation line or a stray mark below the ground is not the ground
            });
            const filled = kept.map((p, i) => {
                if (p) return p.slice();
                let a = i - 1; while (a >= 0 && !kept[a]) a--;
                let b = i + 1; while (b < kept.length && !kept[b]) b++;
                const y = (a >= 0 && b < kept.length) ? kept[a][1] + (kept[b][1] - kept[a][1]) * (i - a) / (b - a) : (a >= 0 ? kept[a][1] : kept[b][1]);
                return [raw[i][0], y];
            });
            const dp = (pts, tol) => {
                if (pts.length < 3) return pts;
                const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
                const len = Math.hypot(bx - ax, by - ay) || 1;
                let worst = -1, at = -1;
                for (let k = 1; k < pts.length - 1; k++) { const dd = Math.abs((bx - ax) * (ay - pts[k][1]) - (ax - pts[k][0]) * (by - ay)) / len; if (dd > worst) { worst = dd; at = k; } }
                return worst <= tol ? [pts[0], pts[pts.length - 1]] : dp(pts.slice(0, at + 1), tol).slice(0, -1).concat(dp(pts.slice(at), tol));
            };
            let ground = dp(filled, 0.12).map(([x, y]) => [round2(x), round2(y)]);
            ground[0][0] = fx0; ground[ground.length - 1][0] = fx1;                  // <-- End to end across the frame
            const clipped = filled.filter((p) => p[1] >= fy1 - 0.6).length;
            if (clipped > filled.length * 0.05) warnings.push('the ground runs along the frame bottom for ' + Math.round(clipped * step) + ' mm: deepen the frame (and shift its pan) and run again, or that stretch is the frame edge, not the ground');
            const groundAt = (x) => { for (let k = 1; k < ground.length; k++) if (x <= ground[k][0]) { const [ax, ay] = ground[k - 1], [bx, by] = ground[k]; return ay + (by - ay) * (x - ax) / ((bx - ax) || 1); } return ground[ground.length - 1][1]; };

            // THE FADES | where the picture runs into a side of the frame above the ground, the building is cut off there
            const fadeW = finite(spec.fadeWidthMm) ? spec.fadeWidthMm : 34.4;
            const edgeInk = (side) => {
                const xs = side === 'left' ? [fx0 + 0.3, fx0 + 0.9, fx0 + 1.5] : [fx1 - 0.3, fx1 - 0.9, fx1 - 1.5];
                let ink = 0, rows = 0;
                xs.forEach((x) => { const col = toCol(x); const lastRow = Math.floor((groundAt(x) - 1 - im.y) / im.h * H); for (let row = 0; row < lastRow; row++) { rows++; if (dark(row, col)) ink++; } });
                return rows ? ink / rows : 0;
            };
            let pictureTop = fy0;
            for (let row = 0, hit = false; row < H && !hit; row++) for (let col = 0; col < W; col += 4) { if (dark(row, col)) { pictureTop = toMmY(row); hit = true; break; } }

            // AN EARLIER FINISH | this viewport's whiteouts, ground lines and fades, his hand-drawn ones included, by their signature
            // (never a mask, a hatched or holed shape, a picture or another viewport's)
            const lc = (v) => String(v || '').toLowerCase();
            const earlier = [];
            (sheet.Sheet__Shapes || []).forEach((s) => {
                const p = s.Shape__Points || []; if (p.length < 2) return;
                const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
                const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
                if (bx0 < fx0 - 4 || bx1 > fx1 + 4 || by1 < fy0 || by0 > fy1 + 4) return;
                if ((s.Shape__Holes || []).length || s.Shape__Curve || s.Shape__Image || s.Shape__Area) return;
                const wide = (bx1 - bx0) >= frame.WidthMm * 0.5, low = by0 >= fy0 + frame.HeightMm * 0.4;
                const g2 = s.Shape__Gradient;
                const fadeSide = (g2 && lc(g2.Gradient__StartColour) === '#ffffff' && lc(g2.Gradient__EndColour) === '#ffffff' && (bx1 - bx0) <= frame.WidthMm * 0.3)
                    ? (bx0 <= fx0 + 3 ? 'left' : bx1 >= fx1 - 3 ? 'right' : null) : null;
                const isWhiteout = !g2 && lc(s.Shape__FillColour) === '#ffffff' && s.Shape__Stroked === false && wide && low && by1 >= fy1 - 1;
                const isLine = !g2 && !s.Shape__FillColour && s.Shape__Stroked !== false && lc(s.Shape__StrokeColour) === '#333333' && s.Shape__StrokePt >= 0.7 && s.Shape__StrokePt <= 1.5 && wide && low;
                if (fadeSide) earlier.push({ id : s.Shape__Id, what : fadeSide + ' fade', side : fadeSide });
                else if (isWhiteout) earlier.push({ id : s.Shape__Id, what : 'whiteout' });
                else if (isLine) earlier.push({ id : s.Shape__Id, what : 'ground line' });
            });

            // WHICH ENDS FADE | named, or auto: the ends an earlier finish faded (Adam chose them), else where the picture runs
            // into a side of the frame above the ground
            const ink = { left : round2(edgeInk('left') * 1000) / 1000, right : round2(edgeInk('right') * 1000) / 1000 };
            const want = spec.fades || 'auto';
            const earlierSides = ['left', 'right'].filter((side) => earlier.some((e) => e.side === side));
            let sidesFrom = 'named';
            let sides = want === 'none' ? [] : (want === 'both' ? ['left', 'right'] : (want === 'left' || want === 'right') ? [want] : null);
            if (!sides && spec.replace !== false && earlierSides.length) { sides = earlierSides; sidesFrom = 'the earlier fades'; }
            if (!sides) { sides = ['left', 'right'].filter((side) => ink[side] > 0.004); sidesFrom = 'the picture (ink at the frame edge)'; }
            const fades = sides.map((side) => {
                const x0 = side === 'left' ? fx0 - 0.6 : fx1 + 0.8 - fadeW, x1 = x0 + fadeW;
                const top = Math.max(fy0 - 1, pictureTop - 3);                   // <-- Roof to ground: from just above the picture's highest point, as Adam's are
                let low = -Infinity; for (let x = Math.max(fx0, x0); x <= Math.min(fx1, x1); x += 1) low = Math.max(low, groundAt(x));
                return { side, rect : [round2(x0), round2(top), round2(x1), round2(low + 1.5)], angle : side === 'right' ? 0 : 180 };
            });

            const plan = { ground : { points : ground.length, fromMm : [ground[0][0], ground[0][1]], toMm : ground[ground.length - 1], lowestMm : Math.max(...ground.map((p) => p[1])) },
                           whiteout : [fx0 - 1, round2(Math.min(...ground.map((p) => p[1]))), fx1 + 1, round2(fy1 + 2)], fades, fadeSidesFrom : sidesFrom, edgeInk : ink, warnings };
            if (spec.dryRun === true) return Object.assign({ viewport : vp.Viewport__Id, dryRun : true, wouldRemove : spec.replace === false ? [] : earlier.map((e) => e.id + ' (' + e.what + ')') }, plan);

            // REPLACE | an earlier finish of this viewport, by its signature (never a mask, a hatch-free note box or another viewport's)
            // THE SHEET'S OWN VECTORS OVER THIS FRAME | noted in their order now, put back above the finish after it is drawn. Replacing,
            // the new finish takes the old one's slot: only what lay above its lowest piece goes back above
            const earlierIds = new Set(earlier.map((e) => e.id));
            const allShapes = sheet.Sheet__Shapes || [];
            const slot = (spec.replace !== false && earlier.length) ? Math.min(...allShapes.map((s, i) => earlierIds.has(s.Shape__Id) ? i : Infinity)) : -1;
            const over = allShapes.filter((s, i) => {
                if (earlierIds.has(s.Shape__Id) || i < slot) return false;
                const p = s.Shape__Points || []; if (!p.length) return false;
                const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
                return Math.max(...xs) >= fx0 - 4 && Math.min(...xs) <= fx1 + 4 && Math.max(...ys) >= fy0 - 4 && Math.min(...ys) <= fy1 + 4;
            }).map((s) => s.Shape__Id);

            const removed = [];
            if (spec.replace !== false) earlier.forEach((e) => { if (M.le.Na__LeModel__DeleteShape(sheet, e.id)) removed.push(e.id + ' (' + e.what + ')'); });

            // DRAW | whiteout, then the ground line above it, then the fades over both: each to the front of its layer in turn
            const made = [];
            const put = (points, opts, what) => {
                const s = M.le.Na__LeModel__CreateShape(sheet, points, Object.assign({ layerId : spec.layerId }, opts));
                if (!s) throw new Error('the app made no ' + what);
                M.le.Na__LeModel__Arrange(sheet, 'shape', s.Shape__Id, 'front');
                made.push(s.Shape__Id + ' (' + what + ')');
                return s;
            };
            const whiteTop = [[fx0 - 1, ground[0][1]]].concat(ground, [[fx1 + 1, ground[ground.length - 1][1]]]);
            const whiteout = put(whiteTop.concat([[fx1 + 1, fy1 + 2], [fx0 - 1, fy1 + 2]]), { closed : true, fillColour : '#FFFFFF', fillOpacity : 1, stroked : false }, 'whiteout');
            put(ground, { closed : false, stroked : true, strokePt : 1, strokeColour : '#333333', fillColour : null }, 'ground line');
            fades.forEach((f) => {
                const [x0, y0, x1, y1] = f.rect;
                put([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { closed : true, stroked : false, fillColour : null,
                    gradient : { Gradient__StartColour : '#ffffff', Gradient__StartOpacity : 0, Gradient__EndColour : '#ffffff', Gradient__EndOpacity : 1,
                                 Gradient__BlendPct : 30, Gradient__AngleDeg : f.angle } }, f.side + ' fade');
            });
            // The finish hides the picture, never the sheet's own markup: a round detail's ring and mask, or any other vector over
            // the frame, goes back above it in the order it had (64481 SK001: the detail's ring sat over Adam's whiteout)
            const layerId = whiteout.Shape__LayerId;
            const keptAbove = over.filter((id) => {
                const s = (sheet.Sheet__Shapes || []).find((q) => q.Shape__Id === id);
                if (!s || s.Shape__LayerId !== layerId) return false;
                M.le.Na__LeModel__Arrange(sheet, 'shape', id, 'front');          // <-- false only when it is already the front one
                return true;
            });
            const t = toastCollector();
            const saved = (spec.save === false) ? null : await M.le.Na__LeModel__Save(t.toast);
            return Object.assign({ viewport : vp.Viewport__Id, removed, made, keptAbove, saved, toasts : t.toasts }, plan);
        },

        // CHANGE WHAT IS ON A SHEET | leaders, dimensions and texts by id through the sheet model's own Update calls, viewports'
        // pans and frames, title block fields, deletions and draw order, then one save. Adam, 26-Nov-2026: "Remove the coloured
        // backing from the leader text" (a leader's fill_colour null) and "always have a nice swoop" (its tip and anchor moved).
        async sheetEdit(spec) {
            const M = await mods(['loader', 'dd', 'le']);
            await editorReady(M);
            const sheet = findSheet(M, spec.sheet);
            const done = [];
            const update = (kind, fn, rows) => (Array.isArray(rows) ? rows : []).forEach((row) => {
                if (!row || typeof row.id !== 'string') throw new Error(kind + ': each one needs its id');
                const patch = Object.assign({}, row);
                delete patch.id;
                [['tip', 'tip'], ['anchor', 'anchor'], ['start', 'start'], ['end', 'end'], ['at', 'pos']].forEach(([from, to]) => {
                    if (!(from in patch)) return;
                    if (!point(patch[from])) throw new Error(kind + ' ' + row.id + ': ' + from + ' is [x, y] in paper mm');
                    patch[to + 'XMm'] = patch[from][0]; patch[to + 'YMm'] = patch[from][1];
                    delete patch[from];
                });
                if (!fn(sheet, row.id, patch, true)) throw new Error(kind + ' ' + row.id + ' was not changed: is the id on ' + sheet.Sheet__Id + '?');
                done.push(kind + ' ' + row.id);
            });
            update('leader', M.le.Na__LeModel__UpdateLeader, spec.leaders);
            update('dimension', M.le.Na__LeModel__UpdateDimension, spec.dimensions);
            update('text', M.le.Na__LeModel__UpdateAnnotation, spec.texts);
            (Array.isArray(spec.viewports) ? spec.viewports : []).forEach((row) => {
                const viewport = findViewport(sheet, row.id);
                const patch = {};
                if (row.panMm) { if (!finite(row.panMm.x) || !finite(row.panMm.y)) throw new Error('viewport ' + row.id + ': pan_mm is {x, y}'); patch.pan = { X : row.panMm.x, Y : row.panMm.y }; }
                if (row.frameMm) patch.rect = { X : row.frameMm.x, Y : row.frameMm.y, WidthMm : row.frameMm.width, HeightMm : row.frameMm.height };
                if (finite(row.imageZoom)) patch.imageZoom = row.imageZoom;
                if (row.imageOffsetMm) patch.imageOffset = { X : row.imageOffsetMm.x, Y : row.imageOffsetMm.y };
                if (row.styles && typeof row.styles === 'object') patch.styles = row.styles;
                if (!Object.keys(patch).length) throw new Error('viewport ' + row.id + ': say what changes (pan_mm, frame_mm, image_zoom, image_offset_mm, styles)');
                if (!M.le.Na__LeModel__UpdateViewport(sheet, viewport.Viewport__Id, patch, true)) throw new Error('viewport ' + row.id + ' was not changed');
                done.push('viewport ' + viewport.Viewport__Id);
            });
            Object.keys(spec.fields || {}).forEach((key) => { M.le.Na__LeModel__SetField(sheet, key, spec.fields[key]); done.push('field ' + key); });
            const kinds = { Leader_ : ['leader', M.le.Na__LeModel__DeleteLeader], Dimension_ : ['dimension', M.le.Na__LeModel__DeleteDimension],
                            Dim_ : ['dimension', M.le.Na__LeModel__DeleteDimension],   // <-- The ids the app gives: Dim_001 and Text_001 (MCP 1.3.6; before it a dimension or a text could not be deleted)
                            Annotation_ : ['annotation', M.le.Na__LeModel__DeleteAnnotation], Text_ : ['annotation', M.le.Na__LeModel__DeleteAnnotation],
                            Shape_ : ['shape', M.le.Na__LeModel__DeleteShape] };
            const kindOf = (id) => Object.keys(kinds).find((prefix) => typeof id === 'string' && id.indexOf(prefix) === 0);
            (Array.isArray(spec.delete) ? spec.delete : []).forEach((id) => {
                const prefix = kindOf(id);
                if (!prefix) throw new Error(id + ': delete takes leader, dimension, text (Annotation_) and vector (Shape_) ids');
                if (!kinds[prefix][1](sheet, id)) throw new Error(id + ' is not on ' + sheet.Sheet__Id);
                done.push('deleted ' + id);
            });
            (Array.isArray(spec.order) ? spec.order : []).forEach((row) => {
                const prefix = kindOf(row && row.id);
                if (!prefix || !['back', 'front', 'backward', 'forward'].includes(row.to)) throw new Error('order: {id, to: back, front, backward or forward}');
                const kind = kinds[prefix][0];
                if (!M.le.Na__LeModel__Arrange(sheet, kind, row.id, row.to)) throw new Error(row.id + ' could not go ' + row.to + ' (already there, or its layer is locked)');
                done.push(row.id + ' to the ' + row.to);
            });
            if (!done.length) throw new Error('nothing to change: give leaders, dimensions, texts, viewports, fields, delete or order');
            const t = toastCollector();
            const saved = (spec.save === false) ? null : await M.le.Na__LeModel__Save(t.toast);
            return { sheet : sheet.Sheet__Id, done, saved, toasts : t.toasts, counts : sheetSummary(M, sheet).counts, fields : sheet.Sheet__Fields || {} };
        },

        // CUT FILLS | the cut solids a floor plan viewport leaves unfilled, measured, and drawn as vector fills on request.
        // Adam, 26-Nov-2026: "Several fills are missing on the plan view, using the vector tools draw over thgem and use a
        // lighter grey". The cap engine (Na__SectCap__ComputeSectionGeometry) chains every cut segment into loops and fills
        // them by even-odd nesting; where touching walls meet at shared corners it can walk a whole wall network as one
        // self-crossing loop, read it as a hole and fill none of it (64481: 752 points, 14 repeated corners, 6.9 m2 empty).
        // True cover is each visible mesh's own oriented cut segments, scan-filled by the non-zero rule; a gap is true cover
        // the engine left empty. draw: true makes each gap a filled vector with no stroke, inset from the cut faces so the
        // picture's cut lines stay, sent to the back of the Vectors layer (under masks and dashed lines), one save.
        async cutFills(spec) {
            const M = await mods(['loader', 'dd', 'le', 'snap', 'trans', 'fp', 'cap']);
            const { root } = await requireModel(M);
            let THREE = null;
            try { THREE = await import('three'); } catch (e) { throw new Error('three.js would not load on this page: ' + e); }
            const sheet = findSheet(M, spec.sheet);
            const vp = findViewport(sheet, spec.viewport);
            const plan = (M.fp.Na__FpData__GetFloorPlans() || []).find((p) => p.FloorPlan__Id === vp.Viewport__DrawingId);
            if (!plan) throw new Error(vp.Viewport__Id + ' does not show a floor plan (its drawing is ' + (vp.Viewport__DrawingId || 'none') + '): cut fills are measured on plan viewports');
            const zoom = finite(vp.Viewport__ImageZoom) ? vp.Viewport__ImageZoom : 1;
            const off = vp.Viewport__ImageOffsetMm || { X : 0, Y : 0 };
            if (Math.abs(zoom - 1) > 1e-6 || Math.abs(off.X || 0) > 1e-6 || Math.abs(off.Y || 0) > 1e-6) throw new Error(vp.Viewport__Id + ' has its picture zoomed or offset: cut fills follow an unzoomed plan only');
            const frame = vp.Viewport__FrameMm, scale = vp.Viewport__ScaleDenominator, pan = vp.Viewport__PanMm;
            const cx = frame.X + frame.WidthMm / 2, cy = frame.Y + frame.HeightMm / 2;
            const cutMm = (finite(plan.FloorPlan__FloorDatumMm) ? plan.FloorPlan__FloorDatumMm : 0) + (finite(plan.FloorPlan__CutOffsetMm) ? plan.FloorPlan__CutOffsetMm : 1200);

            // THE GRID | the viewport's frame in plan mm (X, Z), square cells
            let cell = finite(spec.cellMm) && spec.cellMm > 0 ? spec.cellMm : 5;
            const X0 = pan.X - frame.WidthMm / 2 * scale, Z0 = pan.Y - frame.HeightMm / 2 * scale;
            while ((frame.WidthMm * scale / cell) * (frame.HeightMm * scale / cell) > 24e6) cell *= 2;   // <-- A big frame takes coarser cells
            const W = Math.ceil(frame.WidthMm * scale / cell), H = Math.ceil(frame.HeightMm * scale / cell), N = W * H;
            const cap = new Uint8Array(N), tru = new Uint8Array(N);

            // ENGINE COVER | the Cross Sections tool's call, at the plan's cut
            const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), cutMm / 1000);
            const res = M.cap.Na__SectCap__ComputeSectionGeometry(root, plane, { weldToleranceUnits : 0.00025, minLoopAreaUnits2 : 0.0004, maxSegments : 2000000 });
            const cp = res.capPositions || [];
            for (let t = 0; t + 8 < cp.length; t += 9) {
                const ax = cp[t] * 1000, az = cp[t + 2] * 1000, bx = cp[t + 3] * 1000, bz = cp[t + 5] * 1000, qx = cp[t + 6] * 1000, qz = cp[t + 8] * 1000;
                const d = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz);
                if (Math.abs(d) < 1e-9) continue;
                const i0 = Math.max(0, Math.floor((Math.min(ax, bx, qx) - X0) / cell)), i1 = Math.min(W - 1, Math.floor((Math.max(ax, bx, qx) - X0) / cell));
                const j0 = Math.max(0, Math.floor((Math.min(az, bz, qz) - Z0) / cell)), j1 = Math.min(H - 1, Math.floor((Math.max(az, bz, qz) - Z0) / cell));
                for (let j = j0; j <= j1; j++) {
                    const pz = Z0 + (j + 0.5) * cell;
                    for (let i = i0; i <= i1; i++) {
                        const px = X0 + (i + 0.5) * cell;
                        const l1 = ((bz - qz) * (px - qx) + (qx - bx) * (pz - qz)) / d, l2 = ((qz - az) * (px - qx) + (ax - qx) * (pz - qz)) / d;
                        if (l1 >= -1e-6 && l2 >= -1e-6 && 1 - l1 - l2 >= -1e-6) cap[j * W + i] = 1;
                    }
                }
            }

            // TRUE COVER | each visible mesh in the categories, its own segments oriented as the engine orients them
            const cats = new RegExp(spec.categories || 'MainBuildingModel', 'i');
            const skip = new RegExp(spec.exclude || 'Glass|DoorPanel', 'i');
            const topOf = (o) => { let c = o; while (c.parent && c.parent !== root) c = c.parent; return c.name || ''; };
            const yU = cutMm / 1000;
            const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3(), tan = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
            root.updateMatrixWorld(true);
            let meshCount = 0;
            root.traverse((o) => {
                if (!o.isMesh || o.isLine2 || o.isLineSegments2 || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
                for (let c = o; c; c = c.parent) { if (!c.visible || (c.userData && (c.userData.naCrossSectionHelper || c.userData.Na__ModelType === 'linework'))) return; }
                if (!cats.test(topOf(o))) return;
                const matNames = (Array.isArray(o.material) ? o.material : [o.material]).map((m) => (m && m.name) || '').join(' ');
                if (skip.test((o.name || '') + ' ' + ((o.parent && o.parent.name) || '') + ' ' + matNames)) return;
                const g = o.geometry, pos = g.attributes.position, idx = g.index;
                const triCount = idx ? idx.count / 3 : pos.count / 3;
                const segs = [];
                for (let t = 0; t < triCount; t++) {
                    A.fromBufferAttribute(pos, idx ? idx.getX(t * 3) : t * 3).applyMatrix4(o.matrixWorld);
                    B.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 1) : t * 3 + 1).applyMatrix4(o.matrixWorld);
                    C.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 2) : t * 3 + 2).applyMatrix4(o.matrixWorld);
                    const ds = [yU - A.y, yU - B.y, yU - C.y].map((v) => (v > -1e-9 && v < 1e-9) ? 1e-9 : v);
                    if ((ds[0] > 0) === (ds[1] > 0) && (ds[1] > 0) === (ds[2] > 0)) continue;
                    const P = [A, B, C], hits = [];
                    for (let k = 0; k < 3 && hits.length < 2; k++) {
                        const a = k, b = (k + 1) % 3;
                        if ((ds[a] > 0) === (ds[b] > 0)) continue;
                        const f = ds[a] / (ds[a] - ds[b]);
                        hits.push([(P[a].x + (P[b].x - P[a].x) * f) * 1000, (P[a].z + (P[b].z - P[a].z) * f) * 1000]);
                    }
                    if (hits.length !== 2) continue;
                    e1.subVectors(B, A); e2.subVectors(C, A); nn.crossVectors(e1, e2); tan.crossVectors(nn, down);
                    let [p, q] = hits;
                    if ((q[0] - p[0]) * tan.x + (q[1] - p[1]) * tan.z < 0) [p, q] = [q, p];
                    segs.push(p[0], p[1], q[0], q[1]);
                }
                if (!segs.length) return;
                meshCount++;
                let zMin = Infinity, zMax = -Infinity;
                for (let s = 1; s < segs.length; s += 2) { zMin = Math.min(zMin, segs[s]); zMax = Math.max(zMax, segs[s]); }
                const j0 = Math.max(0, Math.floor((zMin - Z0) / cell)), j1 = Math.min(H - 1, Math.floor((zMax - Z0) / cell));
                const xs = [];
                for (let j = j0; j <= j1; j++) {
                    const pz = Z0 + (j + 0.5) * cell;
                    xs.length = 0;
                    for (let s = 0; s < segs.length; s += 4) {
                        const z1 = segs[s + 1], z2 = segs[s + 3];
                        if ((z1 <= pz && z2 > pz) || (z2 <= pz && z1 > pz)) xs.push([segs[s] + (pz - z1) / (z2 - z1) * (segs[s + 2] - segs[s]), z2 > z1 ? 1 : -1]);
                    }
                    if (xs.length < 2) continue;
                    xs.sort((a, b) => a[0] - b[0]);
                    let w = 0;
                    for (let k = 0; k < xs.length - 1; k++) {
                        w += xs[k][1];
                        if (w === 0) continue;                                    // <-- Non-zero rule: overlapping solids stay filled, inside-out ones too
                        const i0 = Math.max(0, Math.ceil((xs[k][0] - X0) / cell - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1][0] - X0) / cell - 0.5));
                        for (let i = i0; i <= i1; i++) tru[j * W + i] = 1;
                    }
                }
            });

            // DISTANCE TO A CUT FACE | chessboard cells to the nearest uncut cell, so fills can stop short of the drawn lines
            const dist = new Uint8Array(N);
            for (let s = 0; s < N; s++) dist[s] = tru[s] ? 255 : 0;
            for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
                const s = j * W + i; if (!dist[s]) continue;
                let d = dist[s];
                if (i > 0) d = Math.min(d, dist[s - 1] + 1);
                if (j > 0) { d = Math.min(d, dist[s - W] + 1); if (i > 0) d = Math.min(d, dist[s - W - 1] + 1); if (i < W - 1) d = Math.min(d, dist[s - W + 1] + 1); }
                dist[s] = Math.min(255, d);
            }
            for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
                const s = j * W + i; if (!dist[s]) continue;
                let d = dist[s];
                if (i < W - 1) d = Math.min(d, dist[s + 1] + 1);
                if (j < H - 1) { d = Math.min(d, dist[s + W] + 1); if (i < W - 1) d = Math.min(d, dist[s + W + 1] + 1); if (i > 0) d = Math.min(d, dist[s + W - 1] + 1); }
                dist[s] = Math.min(255, d);
            }

            // GAPS | true and not engine, grown one cell over the engine's fill (no hairline between them), cut back from the faces
            const insetMm = finite(spec.insetMm) ? spec.insetMm : 0.15;           // <-- Paper mm: half a cut line stays visible
            const insetCells = Math.max(0, Math.round(insetMm * scale / cell));
            const gap = new Uint8Array(N);
            for (let s = 0; s < N; s++) if (tru[s] && (spec.all === true || !cap[s])) gap[s] = 1;   // <-- all: every cut wall, so the plan reads in one grey (Adam, 27-Nov-2026)
            const grown = gap.slice();
            for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
                const s = j * W + i;
                if (gap[s] || !tru[s] || !cap[s]) continue;
                if ((i > 0 && gap[s - 1]) || (i < W - 1 && gap[s + 1]) || (j > 0 && gap[s - W]) || (j < H - 1 && gap[s + W])) grown[s] = 1;
            }
            for (let s = 0; s < N; s++) if (grown[s] && dist[s] <= insetCells) grown[s] = 0;

            // COMPONENTS AND THEIR OUTLINES | 4-connected; boundary edges walked with the fill on the right, right turn at a saddle
            const minAreaPaperMm2 = finite(spec.minAreaMm2) ? spec.minAreaMm2 : 1;
            const minCells = Math.max(1, Math.ceil(minAreaPaperMm2 * scale * scale / (cell * cell)));
            const toPaper = (ci, cj) => [round2(cx + (X0 + ci * cell - pan.X) / scale), round2(cy + (Z0 + cj * cell - pan.Y) / scale)];
            const tol = 0.6;                                                        // <-- Cells: straightens one-cell stairs on a slanted face
            const simplify = (loop) => {
                const n = loop.length;
                const keep = [];
                for (let k = 0; k < n; k++) {
                    const a = loop[(k + n - 1) % n], b = loop[k], c = loop[(k + 1) % n];
                    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) keep.push(b);   // <-- Corners only
                }
                if (keep.length < 4) return keep;
                const dp = (pts) => {
                    if (pts.length < 3) return pts;
                    const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
                    const len = Math.hypot(bx - ax, by - ay) || 1;
                    let worst = -1, at = -1;
                    for (let k = 1; k < pts.length - 1; k++) { const dd = Math.abs((bx - ax) * (ay - pts[k][1]) - (ax - pts[k][0]) * (by - ay)) / len; if (dd > worst) { worst = dd; at = k; } }
                    if (worst <= tol) return [pts[0], pts[pts.length - 1]];
                    return dp(pts.slice(0, at + 1)).slice(0, -1).concat(dp(pts.slice(at)));
                };
                let far = 0, best = -1;
                keep.forEach((p, k) => { const dd = Math.hypot(p[0] - keep[0][0], p[1] - keep[0][1]); if (dd > best) { best = dd; far = k; } });
                const first = dp(keep.slice(0, far + 1)), second = dp(keep.slice(far).concat([keep[0]]));
                return first.slice(0, -1).concat(second.slice(0, -1));
            };
            const signedArea = (pts) => { let a = 0; for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
            const inside = (x, y, pts) => { let c = false; for (let k = 0, m = pts.length - 1; k < pts.length; m = k++) { const [xi, yi] = pts[k], [xj, yj] = pts[m]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

            const fills = [];
            let gapCells = 0;
            for (let s0 = 0; s0 < N; s0++) {
                if (grown[s0] !== 1) continue;
                const cells = [s0]; grown[s0] = 2;
                for (let k = 0; k < cells.length; k++) {
                    const s = cells[k], i = s % W, j = (s - i) / W;
                    if (i > 0 && grown[s - 1] === 1) { grown[s - 1] = 2; cells.push(s - 1); }
                    if (i < W - 1 && grown[s + 1] === 1) { grown[s + 1] = 2; cells.push(s + 1); }
                    if (j > 0 && grown[s - W] === 1) { grown[s - W] = 2; cells.push(s - W); }
                    if (j < H - 1 && grown[s + W] === 1) { grown[s + W] = 2; cells.push(s + W); }
                }
                if (cells.length < minCells) { cells.forEach((s) => { grown[s] = 3; }); continue; }
                gapCells += cells.length;
                // EDGES | E 0, S 1, W 2, N 3; corner id j * (W + 1) + i
                const out = new Map();
                const add = (fi, fj, ti, tj, dir) => { const a = fj * (W + 1) + fi; if (!out.has(a)) out.set(a, []); out.get(a).push({ to : tj * (W + 1) + ti, dir }); };
                const isIn = (i, j) => i >= 0 && j >= 0 && i < W && j < H && grown[j * W + i] === 2;
                let bi0 = W, bi1 = 0, bj0 = H, bj1 = 0;
                cells.forEach((s) => {
                    const i = s % W, j = (s - i) / W;
                    bi0 = Math.min(bi0, i); bi1 = Math.max(bi1, i); bj0 = Math.min(bj0, j); bj1 = Math.max(bj1, j);
                    if (!isIn(i, j - 1)) add(i, j, i + 1, j, 0);
                    if (!isIn(i + 1, j)) add(i + 1, j, i + 1, j + 1, 1);
                    if (!isIn(i, j + 1)) add(i + 1, j + 1, i, j + 1, 2);
                    if (!isIn(i - 1, j)) add(i, j + 1, i, j, 3);
                });
                const loops = [];
                for (const [c0, list] of out) {
                    while (list.length) {
                        const first = list.pop();
                        const loop = [c0];
                        let cur = first.to, dir = first.dir, guard = 0;
                        while (cur !== c0 && guard++ < 4e6) {
                            loop.push(cur);
                            const l = out.get(cur);
                            if (!l || !l.length) break;
                            let k = 0;
                            if (l.length > 1) { k = l.findIndex((e) => e.dir === (dir + 1) % 4); if (k < 0) k = 0; }
                            const e = l.splice(k, 1)[0];
                            cur = e.to; dir = e.dir;
                        }
                        if (cur === c0) loops.push(loop.map((c) => [c % (W + 1), Math.floor(c / (W + 1))]));
                    }
                }
                const shaped = loops.map(simplify).filter((l) => l.length >= 3).map((l) => ({ pts : l, area : signedArea(l) }));
                const outers = shaped.filter((l) => l.area > 0).sort((a, b) => b.area - a.area).map((l) => ({ pts : l.pts, area : l.area, holes : [] }));
                shaped.filter((l) => l.area < 0).forEach((h) => {
                    const [ax, ay] = h.pts[0], [bx, by] = h.pts[1];
                    const mx = (ax + bx) / 2, my = (ay + by) / 2;
                    const host = outers.filter((o) => inside(mx, my, o.pts)).sort((a, b) => a.area - b.area)[0];
                    if (host) host.holes.push(h.pts);
                });
                outers.forEach((o) => fills.push({ cells : cells.length, outer : o.pts.map(([i, j]) => toPaper(i, j)), holes : o.holes.map((h) => h.map(([i, j]) => toPaper(i, j))),
                                                   paperBox : [toPaper(bi0, bj0), toPaper(bi1 + 1, bj1 + 1)].flat() }));
                cells.forEach((s) => { grown[s] = 3; });
            }

            // WHAT THE ENGINE FILLED THAT IS NOT CUT (a self-crossing loop's earcut), for the record
            let extra = 0, trueCells = 0, capCells = 0;
            for (let s = 0; s < N; s++) { trueCells += tru[s]; capCells += cap[s]; if (cap[s] && !tru[s]) extra++; }
            const m2 = (cells) => round2(cells * cell * cell / 1e6);

            // DRAW | one filled vector per outline, holes kept, sent to the back of its layer; replace takes earlier fills away first
            const actions = [], made = [];
            let saved = null; const t = toastCollector();
            if (spec.draw === true) {
                const colour = typeof spec.fillColour === 'string' ? spec.fillColour : '#A0A0A0';
                (Array.isArray(spec.replace) ? spec.replace : []).forEach((id) => { if (M.le.Na__LeModel__DeleteShape(sheet, id)) actions.push('removed ' + id); });
                fills.forEach((f) => {
                    let points = f.outer.slice(); const holes = [];
                    f.holes.forEach((h) => { holes.push(points.length); points = points.concat(h); });
                    const s = M.le.Na__LeModel__CreateShape(sheet, points, { closed : true, fillColour : colour, fillOpacity : 1, stroked : false, holes, layerId : spec.layerId });
                    if (!s) throw new Error('the app made no shape for the fill at ' + JSON.stringify(f.paperBox));
                    if (spec.order !== 'front') M.le.Na__LeModel__Arrange(sheet, 'shape', s.Shape__Id, 'back');
                    made.push(s.Shape__Id);
                });
                if (made.length || actions.length) saved = await M.le.Na__LeModel__Save(t.toast);
            }

            // MAP | grey engine fill, red gaps, green engine fill where nothing is cut; vv3d_screenshot selector #naVvMcpCutFillMap
            const old = document.getElementById('naVvMcpCutFillMap'); if (old) old.remove();
            if (spec.map === true) {
                const step = Math.max(1, Math.ceil(Math.max(W / 1600, H / 900)));
                const mw = Math.ceil(W / step), mh = Math.ceil(H / step);
                const cv = document.createElement('canvas'); cv.id = 'naVvMcpCutFillMap'; cv.width = mw; cv.height = mh;
                cv.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;background:#fff';
                const ctx = cv.getContext('2d'), img = ctx.createImageData(mw, mh);
                for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) {
                    const s = (j * step) * W + i * step;
                    const c = (tru[s] && cap[s]) ? [150, 150, 150] : tru[s] ? [230, 40, 40] : cap[s] ? [40, 180, 60] : [255, 255, 255];
                    img.data.set([c[0], c[1], c[2], 255], (j * mw + i) * 4);
                }
                ctx.putImageData(img, 0, 0);
                document.body.appendChild(cv);
            }

            return { viewport : vp.Viewport__Id, plan : plan.FloorPlan__Id, cutHeightMm : cutMm, cellMm : cell, insetCells, meshes : meshCount,
                     engine : { loops : res.loopCount, openChains : res.openChainCount, aborted : res.aborted === true },
                     coverM2 : { cut : m2(trueCells), engine : m2(capCells), gaps : m2(gapCells), engineNotCut : m2(extra) },
                     fills : fills.map((f) => ({ paperBox : f.paperBox, points : f.outer.length, holes : f.holes.length,
                                                 areaM2 : round2((Math.abs(signedArea(f.outer)) - f.holes.reduce((a, h) => a + Math.abs(signedArea(h)), 0)) * scale * scale / 1e6) })),
                     actions, made, saved, toasts : t.toasts };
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
                const groupsBack = groupsAsTheyWere(M, config);
                const scene = M.fplink.Na__FpLink__CreateSceneForPlan(config, plan, bounds, model.camera.fov);   // <-- An existing scene is kept, its card name followed
                if (!hadScene && scene) actions.push('scene ' + scene.PresentationMode__Scene__Id + ' made');
                else if (hadScene && actions.length) { M.fplink.Na__FpLink__SyncSceneCamera(config, plan, bounds, model.camera.fov); actions.push('scene camera re-framed'); }
                setLayoutOnly(scene, (typeof want.layoutOnly === 'boolean') ? want.layoutOnly : (isNew || !hadScene ? true : undefined), actions);
                groupsBack(scene, actions);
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
            const M = await mods(['loader', 'dd', 'le', 'snap', 'trans', 'el', 'ellink', 'elframe', 'elname', 'elcfg', 'pbounds', 'pmath', 'poverlay', 'sd', 'sg']);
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
                                                                             mode : want.mode === 'section' ? 'section' : undefined, frontCut : want.groundCut === true });
                    if (!elevation) throw new Error('the app made no elevation');
                    M.elname.Na__ElevName__SetAuto(elevation, true);
                    const derived = M.elname.Na__ElevName__Derive(elevation);
                    if (derived !== '') elevation.Elevation__Name = derived;
                    if (want.name) M.elname.Na__ElevName__ApplyTyped(elevation, want.name);
                    actions.push('created');
                }
                if (want.planeInFront === true && measured && measured.box) {                // <-- The ground cut's plane: just in front of the building, as In front of building puts it
                    const clearanceMm = finite(want.clearanceMm) ? want.clearanceMm : M.elcfg.Na__ElevCfg__GetGroundCutClearanceMm();
                    const distanceMm = M.elframe.Na__ElevFrame__GetFrontOfBuildingDistanceMm(measured.box, elevation, clearanceMm);
                    const axesNow = M.el.Na__ElevData__GetAxes(elevation), at = M.el.Na__ElevData__GetPlaneOriginMm(elevation);
                    const moved = M.pmath.Na__PlaneMath__MoveOriginToDistance(at.xMm, at.zMm, axesNow.normalX, axesNow.normalZ, distanceMm);
                    M.el.Na__ElevData__SetPlaneOriginMm(elevation, moved.xMm, moved.zMm);
                    actions.push('plane ' + clearanceMm + ' mm in front of the building');
                }
                const hadScene = !!elevation.Elevation__SceneId && !!(config[SCENES] || []).find((s) => s.PresentationMode__Scene__Id === elevation.Elevation__SceneId);
                const groupsBack = groupsAsTheyWere(M, config);
                const scene = M.ellink.Na__ElevLink__CreateSceneForElevation(config, elevation, M.elframe.Na__ElevFrame__MeasureModel(model.root, model.camera, elevation), model.camera.fov);
                if (!hadScene && scene) actions.push('scene ' + scene.PresentationMode__Scene__Id + ' made');
                setLayoutOnly(scene, (typeof want.layoutOnly === 'boolean') ? want.layoutOnly : (isNew || !hadScene ? true : undefined), actions);
                groupsBack(scene, actions);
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

        // CHANGE AN ELEVATION | its drawing type and its plane, through the record's own setters, saved with the drawings block.
        // Adam, 26-Nov-2026: "add cuts slightly forward of the building on each elevation". groundCut is the ground cut
        // (Elevation__FrontCut: an elevation cut at its plane, white with a ground line); plane 'front_of_building' moves the
        // plane along the view to clear the building's front-most point by clearanceMm (the app's own sum, the Dev menu's
        // In front of building), or {x, z} puts it through that point.
        async elevationEdit(spec) {
            const M = await mods(['loader', 'dd', 'le', 'snap', 'trans', 'el', 'ellink', 'elframe', 'elcfg', 'pbounds', 'pmath', 'poverlay', 'sd', 'sg']);
            const model = await requireModel(M);
            const config = requireConfig(M);
            const all = M.el.Na__ElevData__GetElevations(null);
            const elevation = all.find((e) => e.Elevation__Id === spec.elevation) || all.find((e) => e.Elevation__Name === spec.elevation);
            if (!elevation) throw new Error('no elevation is called ' + spec.elevation + '. Elevations: ' + (all.map((e) => e.Elevation__Id + ' ' + e.Elevation__Name).join(', ') || 'none'));
            if (spec.mode !== undefined && spec.mode !== 'elevation' && spec.mode !== 'section') throw new Error('mode is elevation or section');
            if (spec.mode === 'section' && spec.groundCut === true) throw new Error('a section cuts already: a ground cut is an elevation that cuts at its plane');
            const actions = [];
            const before = { mode : elevation.Elevation__Mode, groundCut : M.el.Na__ElevData__IsFrontCut(elevation), planeDistanceMm : Math.round(M.el.Na__ElevData__GetPlaneDistanceMm(elevation)) };
            if (spec.mode === 'section' || spec.mode === 'elevation') {
                if (elevation.Elevation__Mode !== spec.mode) { elevation.Elevation__Mode = spec.mode; actions.push('mode ' + spec.mode); }
                if (spec.mode === 'section' && M.el.Na__ElevData__IsFrontCut(elevation)) M.el.Na__ElevData__SetFrontCut(elevation, false);
            }
            if (typeof spec.groundCut === 'boolean' && M.el.Na__ElevData__IsFrontCut(elevation) !== spec.groundCut) {
                if (spec.groundCut && M.el.Na__ElevData__IsSection(elevation)) throw new Error(elevation.Elevation__Id + ' is a section: say mode elevation with ground_cut');
                M.el.Na__ElevData__SetFrontCut(elevation, spec.groundCut);
                actions.push('ground cut ' + (spec.groundCut ? 'on' : 'off'));
            }
            let front = null;
            if (spec.plane === 'front_of_building') {
                const measured = M.pbounds.Na__PlaneBounds__Measure(model.root);
                if (!measured || !measured.box) throw new Error('the building could not be measured');
                const clearanceMm = finite(spec.clearanceMm) ? spec.clearanceMm : M.elcfg.Na__ElevCfg__GetGroundCutClearanceMm();
                const distanceMm = M.elframe.Na__ElevFrame__GetFrontOfBuildingDistanceMm(measured.box, elevation, clearanceMm);
                if (!finite(distanceMm)) throw new Error('the front of the building could not be found');
                const axes = M.el.Na__ElevData__GetAxes(elevation);
                const origin = M.el.Na__ElevData__GetPlaneOriginMm(elevation);
                const moved = M.pmath.Na__PlaneMath__MoveOriginToDistance(origin.xMm, origin.zMm, axes.normalX, axes.normalZ, distanceMm);
                M.el.Na__ElevData__SetPlaneOriginMm(elevation, moved.xMm, moved.zMm);
                front = { buildingFrontMm : distanceMm - clearanceMm, clearanceMm, usedFallback : measured.usedFallback === true };
                actions.push('plane ' + distanceMm + ' mm along the view, ' + clearanceMm + ' mm in front of the building');
            } else if (spec.plane && typeof spec.plane === 'object') {
                if (!finite(spec.plane.x) || !finite(spec.plane.z)) throw new Error('plane is front_of_building or {x, z} in mm');
                M.el.Na__ElevData__SetPlaneOriginMm(elevation, spec.plane.x, spec.plane.z);
                actions.push('plane through ' + Math.round(spec.plane.x) + ', ' + Math.round(spec.plane.z));
            } else if (spec.plane !== undefined) {
                throw new Error('plane is front_of_building or {x, z} in mm');
            }
            const groupsWere = M.sg.Na__PresentationMode__SceneGroups__GetGroups(config).map((g) => [g, g.PresentationMode__Group__Enabled]);
            const scene = M.ellink.Na__ElevLink__CreateSceneForElevation(config, elevation, M.elframe.Na__ElevFrame__MeasureModel(model.root, model.camera, elevation), model.camera.fov);
            groupsWere.forEach(([g, was]) => {                                   // <-- Re-framing switches the Elevations group on: an empty group bar in every carousel (L318)
                if (g.PresentationMode__Group__Enabled !== was) { g.PresentationMode__Group__Enabled = was; actions.push('group ' + g.PresentationMode__Group__Id + ' left ' + (was ? 'on' : 'off') + ', as it was'); }
            });
            M.sd.Na__PresentationMode__ProjectJson__BroadcastScenesChanged();
            M.poverlay.Na__PlaneOverlay__Refresh();
            const t = toastCollector();
            const saved = (spec.save === false || !actions.length) ? null : await M.dd.Na__DrawData__Save(t.toast, {});
            return { elevation : elevation.Elevation__Id, actions : actions.length ? actions : ['nothing to change'], before,
                     after : { mode : elevation.Elevation__Mode, groundCut : M.el.Na__ElevData__IsFrontCut(elevation), planeDistanceMm : Math.round(M.el.Na__ElevData__GetPlaneDistanceMm(elevation)),
                               planeOriginMm : M.el.Na__ElevData__GetPlaneOriginMm(elevation) },
                     front, sceneId : scene ? scene.PresentationMode__Scene__Id : null, saved, toasts : t.toasts };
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
