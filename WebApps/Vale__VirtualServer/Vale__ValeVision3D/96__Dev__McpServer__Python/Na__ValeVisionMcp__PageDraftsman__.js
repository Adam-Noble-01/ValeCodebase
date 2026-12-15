// =============================================================================
// VALEVISION 3D MCP - THE DRAFTSMAN'S SURVEY, MADE INSIDE THE APP'S PAGE
// =============================================================================
//
// FILE       : Na__ValeVisionMcp__PageDraftsman__.js
// PURPOSE    : window.Na__VvMcpDraft, through which the Vale Draftsman tools measure the loaded
//              model for a Vale standard drawing (the new building, the house it stands against,
//              the base it is set out to, how tall everything is along each run), read what a
//              sheet already holds, so a note is never laid over another, and find the garden's
//              lines a plan shows, so those its frame cuts can be whited out
// CREATED    : 15-Dec-2026 (the directors' demonstration)
//
// DESCRIPTION:
// - Adam, 15-Dec-2026: "the agent to open ValeVision 3D , build the views it needs, enable layout
//   editor and build a 2d drawing". Where each view goes on the sheet is sums on what this file
//   measures; the making is left to Na__ValeVisionMcp__PageDrawings__.js, which makes plans,
//   elevations, sheets and markup the way the app's own panels make them.
// - IT ADDS NOTHING TO THE APP AND CHANGES NOTHING. Playwright evaluates it on an agent's page,
//   afresh on every call. It only reads: the live model root, the drawings, the scenes, a sheet.
// - EVERYTHING IS MEASURED IN THE FRONT'S OWN FRAME. Given the azimuth the front elevation is
//   seen from, u runs along that elevation's picture (left to right), w comes towards the viewer
//   (down the page on the plan under it) and y is height. The sums that lay a sheet out then read
//   the same whichever way the model faces.
// - THE NEW BUILDING IS NAMED BY THE MODEL. A category whose name holds MainBuildingModel__Proposed
//   is the new work (a Max Model splits it: ProposedWalls, ProposedRoofs, ProposedDoors...; a
//   whitecard has the one). MainBuildingModel__Existing is the house. Furniture, decor and
//   fixtures are new work too, but they are dressing: the building is measured without them.
// - THE BASE IS A CUT, NOT A BOX. Vale dimension the base, the masonry a builder sets out, and a
//   bounding box takes in every cill and eaves that oversails it. The walls are cut level at three
//   heights just above the floor and each cut's extent is given, so the sums can take the one the
//   three agree on.
// - HEIGHTS ARE KEPT IN STRIPS ALONG BOTH RUNS, from every triangle's edges, so the height an
//   elevation needs is known for any length of building it is asked to show.
// - LINEWORK IS NOT GEOMETRY. The app's fat lines (LineSegments2) are meshes whose position
//   attribute is one unit quad: measured as solids they put a corner of every box at the origin.
//
// FRAMES:
// - A box is { u : [min, max], w : [min, max], y : [min, max] }, integer mm. axes gives the way
//   back: world X = u * rightX + w * towardX, world Z = u * rightZ + w * towardZ (three.js, Y up).
// - A paper size's drawing area and everything of a sheet are paper mm from the top left, y down.
//
// =============================================================================

(() => {
    const ROOT = new URL('02__Src__AppModules/', document.baseURI).href;
    const LE   = '51__System__LayoutEditor/';
    const load = (rel) => import(ROOT + rel);

    const PATHS = {
        loader  : LE + '01__Core__Loader/Na__LayoutEditor__Loader__.js',
        dd      : '40__System__DrawingViewCore/Na__DrawView__ProjectData__.js',
        le      : LE + '07__Core__SheetData/Na__LayoutEditor__SheetModel__.js',
        snap    : LE + '25__System__RenderStyles/Na__LayoutEditor__SnapshotRenderer__.js',
        layout  : LE + '07__Core__SheetData/Na__LayoutEditor__SheetLayout__.js',
        leadgeo : LE + '15__Core__Markup/Na__LayoutEditor__LeaderGeometry__.js',
        fp      : '42__System__FloorPlanViews/Na__FloorPlan__ProjectJson__Data__.js',
        el      : '45__System__ElevationViews/Na__Elevation__ProjectJson__Data__.js',
        sd      : '21__System__PresentationMode/Na__PresentationMode__ProjectJson__SceneData.js',
        sg      : '21__System__PresentationMode/Na__PresentationMode__SceneGroups__Data__.js',
        nav     : LE + '10__Core__SheetSurface/Na__LayoutEditor__Navigation__.js'
    };

    const SCENES      = 'PresentationMode__SavedCameraScenes__Scenes';
    const LAYOUT_ONLY = 'PresentationMode__Scene__LayoutEditorOnly';
    const PROPOSED    = /MainBuildingModel__Proposed/i;
    const EXISTING    = /MainBuildingModel__Existing/i;
    const DRESSING    = /Furniture|Decor|Fixtures/i;                            // <-- New work, but not the building

    async function mods(names) {
        const out = {};
        for (const name of names) out[name] = await load(PATHS[name]);
        return out;
    }

    const finite = (v) => typeof v === 'number' && Number.isFinite(v);
    const r1     = (v) => Math.round(v * 10) / 10;

    // THE EDITOR, LOADED AS A PRESS LOADS IT | quietly, through the loader's own Require: nothing of the editor is imported before it
    async function editorReady(M) {
        if (!M.dd.Na__DrawData__IsLoaded()) throw new Error('the drawings have not loaded on this page yet: wait for the project to finish loading');
        let editor = null;
        for (let attempt = 0; attempt < 3 && !editor; attempt++) {              // <-- A load can fail once when the page is still fetching (seen on a busy test rig): the loader lets it be asked again
            if (attempt) await new Promise((done) => setTimeout(done, 2500));
            editor = await M.loader.Na__LeLoad__Require({ quiet : true });
        }
        if (!editor) throw new Error('the Layout Editor could not be loaded on this page after three tries (its config has it off, this is a client link, or its files did not arrive: read the page errors)');
        return editor;
    }

    // THE FRONT'S OWN FRAME | u along the front elevation's picture, w towards its viewer; the app's azimuth is where the viewer stands
    function frameOf(azimuthDeg) {
        const a = (azimuthDeg * Math.PI) / 180;
        const tidy = (v) => (Math.abs(v) < 1e-9 ? 0 : (Math.abs(Math.abs(v) - 1) < 1e-9 ? Math.sign(v) : v));
        return { rightX : tidy(-Math.cos(a)), rightZ : tidy(-Math.sin(a)), towardX : tidy(Math.sin(a)), towardZ : tidy(-Math.cos(a)) };
    }

    // A BOX IN THAT FRAME | mm
    function newBox() { return { u : [Infinity, -Infinity], w : [Infinity, -Infinity], y : [Infinity, -Infinity], n : 0 }; }
    function grow(box, u, w, y) {
        if (u < box.u[0]) box.u[0] = u;
        if (u > box.u[1]) box.u[1] = u;
        if (w < box.w[0]) box.w[0] = w;
        if (w > box.w[1]) box.w[1] = w;
        if (y < box.y[0]) box.y[0] = y;
        if (y > box.y[1]) box.y[1] = y;
        box.n++;
    }
    function join(into, box) {
        if (!box.n) return;
        grow(into, box.u[0], box.w[0], box.y[0]);
        grow(into, box.u[1], box.w[1], box.y[1]);
    }
    function boxOut(box) {
        if (!box || !box.n) return null;
        return { u : [Math.round(box.u[0]), Math.round(box.u[1])], w : [Math.round(box.w[0]), Math.round(box.w[1])], y : [Math.round(box.y[0]), Math.round(box.y[1])] };
    }

    // HEIGHTS IN STRIPS | the highest point any edge reaches inside each strip of a run: exact, because a flat face is highest on its edges
    function newStrips(stepMm) { return { step : stepMm, u : new Map(), w : new Map() }; }
    function stripEdge(map, step, a0, y0, a1, y1) {
        if (a1 < a0) { const ta = a0; a0 = a1; a1 = ta; const ty = y0; y0 = y1; y1 = ty; }
        const span = a1 - a0;
        const last = Math.floor(a1 / step);
        for (let k = Math.floor(a0 / step); k <= last; k++) {
            let top = Math.max(y0, y1);
            if (span > 0) {
                const lo = Math.max(a0, k * step), hi = Math.min(a1, (k + 1) * step);
                top = Math.max(y0 + (((y1 - y0) * (lo - a0)) / span), y0 + (((y1 - y0) * (hi - a0)) / span));
            }
            const had = map.get(k);
            if (had === undefined || top > had) map.set(k, top);
        }
    }
    function stripsOut(strips) {
        const one = (map) => {
            if (!map.size) return null;
            const keys = Array.from(map.keys()).sort((a, b) => a - b);
            const first = keys[0], last = keys[keys.length - 1];
            const top = [];
            for (let key = first; key <= last; key++) top.push(map.has(key) ? Math.round(map.get(key)) : null);
            return { startMm : first * strips.step, stepMm : strips.step, top };
        };
        return { u : one(strips.u), w : one(strips.w) };
    }

    // IS THIS SOLID GEOMETRY | the app's fat linework is a mesh too, and it is not
    function isSolid(node) {
        return node.isMesh === true && !!node.geometry && node.isLineSegments2 !== true && node.isLine2 !== true && node.geometry.isInstancedBufferGeometry !== true;
    }

    // EVERY TRIANGLE OF A CATEGORY THAT SHOWS | world metres; an instanced mesh is not walked (its box is taken instead)
    function eachTriangle(THREE, part, visit) {
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        let meshes = 0;
        part.traverseVisible((node) => {
            if (!isSolid(node) || node.isInstancedMesh) return;
            const position = node.geometry.attributes && node.geometry.attributes.position;
            if (!position) return;
            meshes++;
            const index = node.geometry.index;
            const count = index ? index.count : position.count;
            const matrix = node.matrixWorld;
            for (let i = 0; i + 2 < count; i += 3) {
                a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
                b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(matrix);
                c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(matrix);
                visit(a, b, c);
            }
        });
        return meshes;
    }

    // A CATEGORY'S BOX, THE QUICK WAY | three's own boxes of its solid meshes, their corners put into the frame
    function quickBox(THREE, part, F) {
        const box = newBox();
        const one = new THREE.Box3();
        part.traverseVisible((node) => {
            if (!isSolid(node)) return;
            one.setFromObject(node);
            if (one.isEmpty()) return;
            for (let i = 0; i < 8; i++) {
                const x = (i & 1 ? one.max.x : one.min.x) * 1000, y = (i & 2 ? one.max.y : one.min.y) * 1000, z = (i & 4 ? one.max.z : one.min.z) * 1000;
                grow(box, (x * F.rightX) + (z * F.rightZ), (x * F.towardX) + (z * F.towardZ), y);
            }
        });
        return box;
    }

    window.Na__VvMcpDraft = {

        // THE MODEL, MEASURED FOR A DRAWING | what is new, what is the house, the base, and the heights along each run
        async survey(spec) {
            spec = spec || {};
            const M = await mods(['loader', 'dd']);
            await editorReady(M);
            Object.assign(M, await mods(['snap', 'layout', 'fp', 'el', 'sd', 'sg']));   // <-- Editor modules only once the loader has brought the editor in
            const root = M.snap.Na__LeSnap__GetModelRoot(null);                   // <-- The snapshot renderer is given the model root when the editor starts
            if (!root) throw new Error('the live model root is not there');
            const THREE = await import('three');
            const started = performance.now();
            root.updateMatrixWorld(true);

            const azimuth = finite(spec.frontAzimuthDeg) ? spec.frontAzimuthDeg : 180;
            const F = frameOf(azimuth);
            const stepMm = finite(spec.stepMm) && spec.stepMm >= 50 ? spec.stepMm : 250;
            const boxes  = { building : newBox(), proposal : newBox(), existing : newBox() };
            const strips = { building : newStrips(stepMm), existing : newStrips(stepMm) };
            const parts = [], structure = [];

            root.children.forEach((part) => {
                const kind = PROPOSED.test(part.name) ? 'proposal' : (EXISTING.test(part.name) ? 'existing' : 'context');
                const row = { name : part.name, kind, visible : part.visible !== false };
                if (kind === 'context' || !row.visible) { parts.push(row); return; }
                row.structural = kind === 'proposal' && !DRESSING.test(part.name);
                if (kind === 'proposal' && !row.structural) {
                    const quick = quickBox(THREE, part, F);
                    row.box = boxOut(quick);
                    join(boxes.proposal, quick);
                    parts.push(row);
                    return;
                }
                const own = newBox();
                const into = kind === 'existing' ? strips.existing : strips.building;
                const pu = [0, 0, 0], pw = [0, 0, 0], py = [0, 0, 0];
                row.meshes = eachTriangle(THREE, part, (a, b, c) => {
                    const tri = [a, b, c];
                    for (let i = 0; i < 3; i++) {
                        const x = tri[i].x * 1000, z = tri[i].z * 1000;
                        pu[i] = (x * F.rightX) + (z * F.rightZ);
                        pw[i] = (x * F.towardX) + (z * F.towardZ);
                        py[i] = tri[i].y * 1000;
                        grow(own, pu[i], pw[i], py[i]);
                    }
                    for (let i = 0; i < 3; i++) {
                        const j = (i + 1) % 3;
                        stripEdge(into.u, stepMm, pu[i], py[i], pu[j], py[j]);
                        stripEdge(into.w, stepMm, pw[i], py[i], pw[j], py[j]);
                    }
                });
                row.box = boxOut(own);
                if (kind === 'existing') join(boxes.existing, own);
                else { join(boxes.building, own); join(boxes.proposal, own); structure.push(part); }
                parts.push(row);
            });
            if (!boxes.building.n) {
                throw new Error('the model has no new building to draw: no category is named MainBuildingModel__Proposed. Its categories: ' + (parts.map((p) => p.name).join(', ') || 'none'));
            }

            // THE BASE | the walls where the model has walls of their own, else the whole building, cut level just above the floor
            const named = (pattern) => structure.filter((part) => pattern.test(part.name));
            const walls = named(/Walls/i);
            const cutParts = walls.length ? walls : structure;
            const lowest = boxes.building.y[0];
            const floorMm = finite(spec.floorDatumMm) ? spec.floorDatumMm : (lowest <= 150 ? 0 : Math.round(lowest));   // <-- GFFL 0 is the app's own convention; a raised building starts at its foot
            const heights = (Array.isArray(spec.cutHeightsMm) && spec.cutHeightsMm.length ? spec.cutHeightsMm : [150, 300, 450]).map((above) => floorMm + above);
            const cuts = heights.map((heightMm) => ({ heightMm, faces : 0, box : newBox() }));
            cutParts.forEach((part) => eachTriangle(THREE, part, (a, b, c) => {
                const lo = Math.min(a.y, b.y, c.y) * 1000, hi = Math.max(a.y, b.y, c.y) * 1000;
                if (lo === hi) return;
                cuts.forEach((cut) => {
                    if (lo > cut.heightMm || hi < cut.heightMm) return;
                    cut.faces++;
                    const h = cut.heightMm / 1000;
                    [[a, b], [b, c], [c, a]].forEach(([p, q]) => {
                        if ((p.y - h) * (q.y - h) > 0 || p.y === q.y) return;
                        const t = (h - p.y) / (q.y - p.y);
                        const x = (p.x + ((q.x - p.x) * t)) * 1000, z = (p.z + ((q.z - p.z) * t)) * 1000;
                        grow(cut.box, (x * F.rightX) + (z * F.rightZ), (x * F.towardX) + (z * F.towardZ), cut.heightMm);
                    });
                });
            }));

            const unionOf = (list) => { const box = newBox(); list.forEach((part) => join(box, quickBox(THREE, part, F))); return boxOut(box); };
            const roofs = named(/Roofs/i), doors = named(/Doors/i), windows = named(/Windows/i);

            // THE PAPER | what the Layout Editor leaves to draw on, per size, with the Vale strip
            const papers = {};
            ['A3', 'A2', 'A1'].forEach((size) => {
                const solved = M.layout.Na__LeLayout__Solve({ Sheet__PaperSize : size, Sheet__Orientation : 'landscape', Sheet__TitleBlockStyle : 'modern', Sheet__Viewports : [] });
                papers[size] = { page : [solved.Page.WidthMm, solved.Page.HeightMm],
                                 drawing : { x : solved.Drawing.X, y : solved.Drawing.Y, width : solved.Drawing.WidthMm, height : solved.Drawing.HeightMm } };
            });

            // WHAT IS ALREADY DRAWN | plans and elevations, and the 3D scenes a visual could show
            const plans = (M.fp.Na__FpData__GetFloorPlans(null) || []).map((p) => ({
                id : p.FloorPlan__Id, name : p.FloorPlan__Name, floorDatumMm : p.FloorPlan__FloorDatumMm, cutOffsetMm : p.FloorPlan__CutOffsetMm, sceneId : p.FloorPlan__SceneId || null }));
            const elevations = (M.el.Na__ElevData__GetElevations(null) || []).map((e) => ({
                id : e.Elevation__Id, name : e.Elevation__Name, azimuthDeg : e.Elevation__AzimuthDeg, mode : e.Elevation__Mode, groundCut : e.Elevation__FrontCut === true,
                sceneId : e.Elevation__SceneId || null }));
            const config = M.sd.Na__PresentationMode__ProjectJson__GetActiveConfig();
            const groups = (M.sg.Na__PresentationMode__SceneGroups__GetGroups(config) || []);
            const groupName = (id) => { const g = groups.find((row) => row.PresentationMode__Group__Id === id); return g ? g.PresentationMode__Group__Name : null; };
            const scenes = ((config && Array.isArray(config[SCENES])) ? config[SCENES] : [])
                .filter((s) => !M.dd.Na__DrawData__IsFloorPlanScene(s) && !M.dd.Na__DrawData__IsElevationScene(s))
                .map((s) => ({ id : s.PresentationMode__Scene__Id, name : s.PresentationMode__Scene__Name, group : groupName(s.PresentationMode__Scene__GroupId) || null,
                               layoutOnly : s[LAYOUT_ONLY] === true }));

            return {
                frontAzimuthDeg : azimuth, axes : F, parts,
                building : boxOut(boxes.building),
                proposal : boxOut(boxes.proposal),
                existing : boxOut(boxes.existing),
                floorMm,
                base     : { from : cutParts.map((part) => part.name), cuts : cuts.map((cut) => ({ heightMm : cut.heightMm, faces : cut.faces, box : boxOut(cut.box) })) },
                roofs    : roofs.length ? unionOf(roofs) : null,
                doors    : doors.length ? unionOf(doors) : null,
                windows  : windows.length ? unionOf(windows) : null,
                heights  : { building : stripsOut(strips.building), existing : stripsOut(strips.existing) },
                papers, plans, elevations, scenes,
                tookMs   : Math.round(performance.now() - started)
            };
        },

        // WHAT A SHEET HOLDS | every text, leader, dimension and vector with the paper box it covers, so a new note is laid clear of them
        async sheetItems(spec) {
            const M = await mods(['loader', 'dd']);
            await editorReady(M);
            Object.assign(M, await mods(['le', 'leadgeo']));                      // <-- Editor modules only once the loader has brought the editor in
            const sheets = M.le.Na__LeModel__GetSheets();
            const sheet = sheets.find((s) => s.Sheet__Id === spec.sheet) || sheets.find((s) => s.Sheet__Name === spec.sheet)
                || sheets.find((s) => M.le.Na__LeModel__GetDrawingNumber(s) === spec.sheet);
            if (!sheet) throw new Error('no sheet is called ' + spec.sheet + '. Sheets: ' + (sheets.map((s) => s.Sheet__Id + ' ' + s.Sheet__Name).join(', ') || 'none'));
            const boxOfPoints = (points) => {
                let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
                points.forEach((p) => {
                    if (p[0] < x0) x0 = p[0];
                    if (p[0] > x1) x1 = p[0];
                    if (p[1] < y0) y0 = p[1];
                    if (p[1] > y1) y1 = p[1];
                });
                return [r1(x0), r1(y0), r1(x1), r1(y1)];
            };
            const leaders = (sheet.Sheet__Leaders || []).map((l) => {
                let box = null;
                try {
                    const head = M.leadgeo.Na__LeLeadGeo__Head(l);                 // <-- The app's own sum of where the note's text lies
                    if (head && head.box) box = [r1(head.box.X), r1(head.box.Y), r1(head.box.X + head.box.WidthMm), r1(head.box.Y + head.box.HeightMm)];
                } catch (error) { box = null; }
                return { id : l.Leader__Id, type : l.Leader__Type, text : l.Leader__Text, tip : [r1(l.Leader__TipXMm), r1(l.Leader__TipYMm)],
                         anchor : [r1(l.Leader__AnchorXMm), r1(l.Leader__AnchorYMm)], textSizeMm : l.Leader__TextSizeMm, box };
            });
            const texts = (sheet.Sheet__Annotations || []).map((a) => ({
                id : a.Annotation__Id, text : a.Annotation__Text, at : [r1(a.Annotation__PosXMm), r1(a.Annotation__PosYMm)], sizeMm : a.Annotation__SizeMm, align : a.Annotation__Align || 'left' }));
            const dimensions = (sheet.Sheet__Dimensions || []).map((d) => ({
                id : d.Dimension__Id, viewportId : d.Dimension__ViewportId || null, start : [r1(d.Dimension__StartXMm), r1(d.Dimension__StartYMm)],
                end : [r1(d.Dimension__EndXMm), r1(d.Dimension__EndYMm)], offsetMm : r1(d.Dimension__OffsetMm), orientation : d.Dimension__Orientation,
                unitsSuffix : d.Dimension__UnitsSuffix, overrideText : d.Dimension__OverrideText }));
            const shapes = (sheet.Sheet__Shapes || []).map((s) => ({
                id : s.Shape__Id, box : boxOfPoints(s.Shape__Points || []), points : (s.Shape__Points || []).length, closed : s.Shape__Closed === true,
                fillColour : s.Shape__FillColour || null, stroked : s.Shape__Stroked !== false, strokePt : s.Shape__StrokePt, holes : (s.Shape__Holes || []).length,
                gradient : !!s.Shape__Gradient, curve : s.Shape__Curve ? s.Shape__Curve.Curve__Kind || null : null }));
            return { sheet : sheet.Sheet__Id, name : sheet.Sheet__Name, paperSize : sheet.Sheet__PaperSize, leaders, texts, dimensions, shapes };
        },

        // THE GARDEN'S LINES ON A PLAN | the lines of every category that is neither new work, the house nor a linetype (the landscape, the
        // site's boundaries: the garden), cut into the runs a plan shows clear of everything else it draws. Adam, 15-Dec-2026, on a plan's
        // terrace lines stopped hard by its frame: "The garden lines, for unslightly things like that that arent relevent to presenting the
        // scene just use whiteout hatches (white fill)". A run over the house, the new building or a door's swing is left out: the plan draws
        // those, and a whiteout there would bite into them. What covers is measured on a grid of cellMm over the window the plan shows: every
        // triangle of the house and of the new work that reaches below topMm (what a floor plan's cut leaves), and every linetype line, the
        // whole grown one cell all round. A run's ends say whether it stopped against that cover or is the line's own end.
        async gardenRuns(spec) {
            spec = spec || {};
            const along = spec.alongMm, towards = spec.towardsMm;
            if (!Array.isArray(along) || !Array.isArray(towards) || ![along[0], along[1], towards[0], towards[1]].every(finite)) {
                throw new Error('gardenRuns needs alongMm [min, max] and towardsMm [min, max]: the window the plan shows');
            }
            const M = await mods(['loader', 'dd']);
            await editorReady(M);
            Object.assign(M, await mods(['snap']));                              // <-- Editor modules only once the loader has brought the editor in
            const root = M.snap.Na__LeSnap__GetModelRoot(null);
            if (!root) throw new Error('the live model root is not there');
            const THREE = await import('three');
            const started = performance.now();
            root.updateMatrixWorld(true);

            const F = frameOf(finite(spec.frontAzimuthDeg) ? spec.frontAzimuthDeg : 180);
            const cell = finite(spec.cellMm) && spec.cellMm >= 5 ? spec.cellMm : 20;
            const topMm = finite(spec.topMm) ? spec.topMm : 1500;
            const U0 = along[0] - cell, W0 = towards[0] - cell;                  // <-- A cell of margin all round, so cover just outside the window still counts
            const nu = Math.ceil((along[1] - along[0]) / cell) + 3, nw = Math.ceil((towards[1] - towards[0]) / cell) + 3;
            const covered = new Uint8Array(nu * nw);
            const toUW = (v) => [((v.x * F.rightX) + (v.z * F.rightZ)) * 1000, ((v.x * F.towardX) + (v.z * F.towardZ)) * 1000];
            const mark = (u, w) => {
                const i = Math.floor((u - U0) / cell), j = Math.floor((w - W0) / cell);
                if (i >= 0 && j >= 0 && i < nu && j < nw) covered[(j * nu) + i] = 1;
            };
            const markLine = (a, b) => {
                const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cell / 2)));
                for (let s = 0; s <= n; s++) mark(a[0] + (((b[0] - a[0]) * s) / n), a[1] + (((b[1] - a[1]) * s) / n));
            };
            const side = (a, b, u, w) => ((b[0] - a[0]) * (w - a[1])) - ((u - a[0]) * (b[1] - a[1]));
            const markTriangle = (p, q, r) => {
                const loU = Math.min(p[0], q[0], r[0]), hiU = Math.max(p[0], q[0], r[0]), loW = Math.min(p[1], q[1], r[1]), hiW = Math.max(p[1], q[1], r[1]);
                if (hiU < U0 || hiW < W0 || loU > U0 + (nu * cell) || loW > W0 + (nw * cell)) return;
                markLine(p, q); markLine(q, r); markLine(r, p);
                if (Math.abs(side(p, q, r[0], r[1])) < cell * cell) return;          // <-- Seen edge on, as a wall's face is: its edges are all it covers
                const i0 = Math.max(0, Math.floor((loU - U0) / cell)), i1 = Math.min(nu - 1, Math.floor((hiU - U0) / cell));
                const j0 = Math.max(0, Math.floor((loW - W0) / cell)), j1 = Math.min(nw - 1, Math.floor((hiW - W0) / cell));
                for (let j = j0; j <= j1; j++) {
                    const w = W0 + ((j + 0.5) * cell);
                    for (let i = i0; i <= i1; i++) {
                        const u = U0 + ((i + 0.5) * cell);
                        const s1 = side(p, q, u, w), s2 = side(q, r, u, w), s3 = side(r, p, u, w);
                        if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) covered[(j * nu) + i] = 1;
                    }
                }
            };
            // EVERY LINE OF A CATEGORY | the app's fat lines keep each segment's ends in instanceStart and instanceEnd; plain lines in position
            const eachSegment = (part, visit) => {
                const a = new THREE.Vector3(), b = new THREE.Vector3();
                part.traverse((node) => {
                    const g = node.geometry;
                    if (!g || !g.attributes) return;
                    const matrix = node.matrixWorld;
                    if (node.isLineSegments2 === true || node.isLine2 === true) {
                        const s = g.attributes.instanceStart, e = g.attributes.instanceEnd;
                        if (!s || !e) return;
                        for (let i = 0; i < s.count; i++) {
                            a.set(s.getX(i), s.getY(i), s.getZ(i)).applyMatrix4(matrix);
                            b.set(e.getX(i), e.getY(i), e.getZ(i)).applyMatrix4(matrix);
                            visit(a, b);
                        }
                    } else if (node.isLine === true && g.attributes.position) {
                        const position = g.attributes.position, index = g.index;
                        const count = index ? index.count : position.count;
                        for (let i = 0; i + 1 < count; i += (node.isLineSegments === true ? 2 : 1)) {
                            a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
                            b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(matrix);
                            visit(a, b);
                        }
                    }
                });
            };

            // WHAT COVERS | the house and the new work below the cut, and every linetype line (a door's swing)
            const LINETYPE = /Linetype/i;
            const garden = [];
            let triangles = 0;
            root.children.forEach((part) => {
                if (part.visible === false) return;
                const kind = PROPOSED.test(part.name) ? 'proposal' : (EXISTING.test(part.name) ? 'existing' : 'context');
                if (kind === 'context') {
                    if (LINETYPE.test(part.name)) eachSegment(part, (a, b) => markLine(toUW(a), toUW(b)));
                    else garden.push(part);
                    return;
                }
                eachTriangle(THREE, part, (a, b, c) => {
                    if (Math.min(a.y, b.y, c.y) * 1000 > topMm) return;
                    triangles++;
                    markTriangle(toUW(a), toUW(b), toUW(c));
                });
            });
            const grown = new Uint8Array(nu * nw);
            for (let j = 0; j < nw; j++) {
                for (let i = 0; i < nu; i++) {
                    if (!covered[(j * nu) + i]) continue;
                    for (let dj = -1; dj <= 1; dj++) {
                        for (let di = -1; di <= 1; di++) {
                            const ii = i + di, jj = j + dj;
                            if (ii >= 0 && jj >= 0 && ii < nu && jj < nw) grown[(jj * nu) + ii] = 1;
                        }
                    }
                }
            }
            const isCovered = (u, w) => {
                const i = Math.floor((u - U0) / cell), j = Math.floor((w - W0) / cell);
                return i >= 0 && j >= 0 && i < nu && j < nw && grown[(j * nu) + i] === 1;
            };

            // THE GARDEN'S RUNS | each line inside the window, cut where it passes under cover; an upright line is a point on a plan and is left
            const runs = [];
            let segments = 0;
            const keep = (start, end, coverA, coverB) => runs.push({ a : [Math.round(start[0]), Math.round(start[1])], b : [Math.round(end[0]), Math.round(end[1])], coverA, coverB });
            garden.forEach((part) => eachSegment(part, (a3, b3) => {
                const a = toUW(a3), b = toUW(b3);
                const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
                if (length < 1) return;
                if (Math.max(a[0], b[0]) < along[0] || Math.min(a[0], b[0]) > along[1] || Math.max(a[1], b[1]) < towards[0] || Math.min(a[1], b[1]) > towards[1]) return;
                segments++;
                const n = Math.max(1, Math.ceil(length / (cell / 2)));
                let start = null, startCover = false, last = null;
                for (let s = 0; s <= n; s++) {
                    const u = a[0] + (((b[0] - a[0]) * s) / n), w = a[1] + (((b[1] - a[1]) * s) / n);
                    if (isCovered(u, w)) {
                        if (start) keep(start, last, startCover, true);
                        start = null;
                        continue;
                    }
                    if (!start) { start = [u, w]; startCover = s > 0; }
                    last = [u, w];
                }
                if (start) keep(start, last, startCover, false);
            }));
            let coveredCells = 0;
            for (let i = 0; i < grown.length; i++) coveredCells += grown[i];
            return { runs, garden : garden.map((part) => part.name), segments, triangles, cellMm : cell, coveredCells,
                     tookMs : Math.round(performance.now() - started) };
        },

        // WHERE THE INK IS IN A VIEWPORT'S PICTURE | the frame's own picture read once it has stopped changing: the box its dark pixels cover, as fractions of the
        // frame, and which edges it runs off. What centres a 3D visual on its page
        async inkBox(spec) {
            const M = await mods(['loader', 'dd']);
            await editorReady(M);
            const selector = '.na-le-frame[data-na-viewport-id="' + spec.viewport + '"] img';
            const waitMs   = (Number.isFinite(spec.waitS) ? spec.waitS : 120) * 1000;
            const stableMs = Number.isFinite(spec.stableMs) ? spec.stableMs : 3000;
            const t0 = Date.now();
            let img = null, last = '', since = 0;
            while (Date.now() - t0 < waitMs) {
                const el  = document.querySelector(selector);
                const src = el ? (el.getAttribute('src') || '') : '';
                const sig = src.length + ':' + src.slice(-48);
                if (el && el.complete && el.naturalWidth > 0 && src.length > 1000) {
                    if (sig !== last) { last = sig; since = Date.now(); }          // <-- A picture still being redrawn changes its source: wait for it to rest
                    else if (Date.now() - since >= stableMs) { img = el; break; }
                } else last = '';
                await new Promise((done) => setTimeout(done, 300));
            }
            if (!img) throw new Error(spec.viewport + "'s picture did not draw within " + Math.round(waitMs / 1000) + ' s: is its sheet open (vv3d_sheet_show)?');
            const W = 640, H = Math.max(1, Math.round(W * img.naturalHeight / img.naturalWidth));
            const canvas = document.createElement('canvas');
            canvas.width = W; canvas.height = H;
            const ctx = canvas.getContext('2d', { willReadFrequently : true });
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0, W, H);
            const data = ctx.getImageData(0, 0, W, H).data;
            const dark = Number.isFinite(spec.darkBelow) ? spec.darkBelow : 200;  // <-- Linework and glass, never the soft shading of a whitecard
            let x0 = W, y0 = H, x1 = -1, y1 = -1, count = 0;
            for (let y = 0; y < H; y++) {
                for (let x = 0; x < W; x++) {
                    const i = ((y * W) + x) * 4;
                    if (Math.min(data[i], data[i + 1], data[i + 2]) >= dark) continue;
                    count++;
                    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
                }
            }
            if (count < 30) return { empty : true, pixels : [img.naturalWidth, img.naturalHeight], waitedMs : Date.now() - t0 };
            const edge = 0.008;
            const box = { x0 : x0 / W, y0 : y0 / H, x1 : (x1 + 1) / W, y1 : (y1 + 1) / H };
            return { empty : false, box, inkPixels : count, pixels : [img.naturalWidth, img.naturalHeight], waitedMs : Date.now() - t0,
                     runsOff : { left : box.x0 <= edge, right : box.x1 >= 1 - edge, top : box.y0 <= edge, bottom : box.y1 >= 1 - edge } };
        },

        // WHERE THE PAPER IS ON SCREEN | the open sheet fitted to the window, then its paper's box in client pixels: what a picture of the sheet is cut to
        async paperBox(spec) {
            const M = await mods(['loader', 'dd']);
            await editorReady(M);
            if (!M.loader.Na__LeLoad__IsActive()) throw new Error('no sheet is open: vv3d_sheet_show opens one');
            Object.assign(M, await mods(['nav']));
            if (!spec || spec.fit !== false) {
                window.dispatchEvent(new Event('resize'));                      // <-- The stage re-measures itself before the fit reads its size
                await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
                M.nav.Na__LeNav__Fit();
                await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            }
            const paper = document.querySelector('.na-le-paper');
            if (!paper) throw new Error('the open sheet has no paper on screen');
            const r = paper.getBoundingClientRect();
            return { x : r.x, y : r.y, width : r.width, height : r.height, window : [window.innerWidth, window.innerHeight] };
        }
    };
    return true;
})();
