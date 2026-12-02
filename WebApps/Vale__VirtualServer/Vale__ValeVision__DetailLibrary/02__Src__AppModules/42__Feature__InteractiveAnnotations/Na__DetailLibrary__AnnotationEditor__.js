// =============================================================================
// VALEVISION DETAIL LIBRARY - INTERACTIVE ANNOTATIONS - EDITOR
// =============================================================================
//
// FILE       : Na__DetailLibrary__AnnotationEditor__.js
// NAMESPACE  : Na__DlAnno
// MODULE     : Feature - Interactive Annotations (bubbles, leaders, handles)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Draw an assembly's annotation leaders over the 3D stage and let
//              staff add one by clicking a part, select it, drag its bubble,
//              drag its anchor onto another part, edit its words in place,
//              set client visibility, renumber, delete, undo and redo, with
//              every committed change saved through the app's own save route
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - Adam, 02-Dec-2026: "Improve the annotation system they are unforgving and
//   ytou cant interact with them once created, so make a more interactive
//   annotation adding and editing system".
// - The rules live in Na__DetailLibrary__AnnotationModel__.js (Node-tested);
//   this file is only the person's side of them.
// - Frames: callouts are stored in SketchUp Z-up mm in the assembly's rest
//   pose. An anchor on a part rides that part: at bind it becomes a local
//   point of the part's node (from the record's own node transforms), and
//   each frame the node's current matrix places it, so a leader follows a
//   swinging casement, the exploded view and a configured width.
// - Saving is deliberate, never automatic (MANAGER ruling, 02-Dec-2026 11:13:
//   these records are Approved SSOT standards, changed only by a deliberate
//   save). The bar shows Unsaved changes and a primary Save Annotations
//   action (Ctrl+S); Save Annotations reads the record fresh, replaces only
//   DetailAssembly__Record__Callouts and posts it to api/library/item/<id>
//   (Management and up). The in-memory records are kept equal to the screen,
//   so Save Standard saves them too and tells this module it did.
// - Never lose work: every unsaved change is kept as a local recovery draft
//   (localStorage, per detail), offered back when the detail reopens, and
//   leaving the page with unsaved changes asks first.
// - Who edits: canAuthor staff on an assembly, not on a client link and not
//   inside a saved demo. Everyone else reads; client links get only the
//   annotations the API lets through (Callout__ClientVisible true).
// - MCP: window.__Na__DetailLibrary__AnnotationsBridge reports state and where
//   things are on screen; vvdl_annotation_live presses the real UI with it.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - 0.0.1
// - First version: add by clicking a part (key N), select, bubble drag,
//   anchor drag with re-targeting, in-place words, card (words, client
//   visibility, renumber, delete), undo and redo (Ctrl+Z, Ctrl+Y), Save
//   Annotations (Ctrl+S) with a recovery draft, leaders that end on the
//   bubble's border, anchors that ride their parts, and the MCP bridge.
//
// =============================================================================

import * as THREE from 'three';
import { Na__DlCoords__SuMmToThreeMetres, Na__DlCoords__ThreeMetresToSuMm } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
import { Na__DlEngine__State, Na__DlEngine__RequestRender } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';
import { Na__DlApi__RequestJson, Na__DlApi__ShowToast } from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import { Na__DlIcon__Make, Na__DlIcon__Put } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach, Na__DlTip__Hide } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';
import { Na__DlKinematics__SetSuspended } from '../25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js';
import { Na__DlTools3d__State } from '../41__System__CrossSectionCut/Na__DetailLibrary__SectionMeasureCallouts__.js';
import * as Am from './Na__DetailLibrary__AnnotationModel__.js';


// -----------------------------------------------------------------------------
// REGION | Constants and State
// -----------------------------------------------------------------------------

    const Na__DlAnno__VERSION       = '0.0.1';
    const Na__DlAnno__DRAFT_PREFIX  = 'NaDetailLibrary__AnnotationDraft__';     // <-- + Vale__Id: { Draft__SavedAt, Draft__Callouts }
    const Na__DlAnno__CLICK_PX      = 5;
    const Na__DlAnno__CLICK_MS      = 650;
    const Na__DlAnno__DRAG_PX       = 3;
    const Na__DlAnno__STYLES_URL    = new URL('../../03__Style__AppStylesheets/Na__DetailLibrary__Styles__Annotations__.css', import.meta.url);
    const Na__DlAnno__SVG_NS        = 'http://www.w3.org/2000/svg';
    const Na__DlAnno__COMMIT_KINDS  = new Set(['add', 'update', 'reorder', 'remove', 'undo', 'redo', 'discard', 'replace']);

    const Na__DlAnno__Raycaster = new THREE.Raycaster();
    const Na__DlAnno__Ndc       = new THREE.Vector2();

    const Na__DlAnno__State = {
        initialised   : false,
        stageEl       : null,
        canvasEl      : null,
        layerEl       : null,
        svgEl         : null,
        cardEl        : null,
        barEl         : null,
        panelEl       : null,                                                   // <-- Top-right of the stage: the bar over the card
        hintEl        : null,
        ghostEl       : null,
        getContext    : null,
        onToolChanged : null,
        sceneCtx      : null,
        session       : null,                                                   // <-- { valeId, model, rawRecord, savedJson, saving, lastSavedAt, error, offerDraft, unsub }
        baseRest      : new Map(),                                              // <-- uid -> rest-pose world Matrix4 from the record's own node transforms
        baseRestInv   : new Map(),
        dom           : new Map(),                                              // <-- id -> { bubble, num, title, flag, anchor }
        lines         : new Map(),                                              // <-- id -> { halo, line }
        screen        : new Map(),                                              // <-- id -> { bubble:{x,y,w,h}, anchor:{x,y}, visible }  (client px)
        selectedId    : null,
        editingId     : null,
        pendingAddId  : null,
        armed         : false,
        drag          : null,
        downPt        : null,
        lastDown      : null,
        modelCentreW  : new THREE.Vector3(),
        readOnlyNote  : ''
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    function Na__DlAnno__El(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined && text !== null) el.textContent = text;
        return el;
    }

    function Na__DlAnno__Model() {
        return Na__DlAnno__State.session ? Na__DlAnno__State.session.model : null;
    }

    function Na__DlAnno__Ctx() {
        const fn = Na__DlAnno__State.getContext;
        return (typeof fn === 'function' ? fn() : null) || {};
    }

    function Na__DlAnno__InViewer() {
        const root = document.getElementById('naDlViewerRoot');
        return Boolean(root && !root.hidden);
    }

    function Na__DlAnno__IsClient() {
        return Boolean(Na__DlAnno__Ctx().isClientLink) || document.documentElement.classList.contains('na-client-mode');
    }

    function Na__DlAnno__NodeLabel(uid) {
        const ctx = Na__DlAnno__State.sceneCtx;
        const e   = (ctx && ctx.nodeMap && uid) ? ctx.nodeMap.get(uid) : null;
        return e ? (e.label || e.uid) : '';
    }

    function Na__DlAnno__NodeEntryOf(object3d) {
        let o = object3d;
        while (o) {
            if (o.userData && o.userData.na_detailNode) return o.userData.na_detailNode;
            o = o.parent;
        }
        return null;
    }

    function Na__DlAnno__IsShown(object3d) {
        let o = object3d;
        while (o) {
            if (o.visible === false) return false;
            o = o.parent;
        }
        return true;
    }

    function Na__DlAnno__Changed() {
        if (typeof Na__DlAnno__State.onToolChanged === 'function') {
            try { Na__DlAnno__State.onToolChanged(); } catch (err) { /* the host's own fault */ }
        }
    }

    function Na__DlAnno__TimeWords(d) {
        return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Who May Edit
// -----------------------------------------------------------------------------

    // FUNCTION | Editable Now? (Sets the One-Line Reason When Not)
    // ------------------------------------------------------------
    function Na__DlAnno__IsEditable() {
        const st  = Na__DlAnno__State;
        const ctx = Na__DlAnno__Ctx();
        let why = '';
        if (!st.sceneCtx || !st.session) why = 'Open an assembly to annotate it.';
        else if (Na__DlAnno__IsClient()) why = 'Client links show annotations read-only.';
        else if (!ctx.canAuthor) why = 'Annotations are edited by Management and AppAdmin.';
        else if (st.sceneCtx.bundle && st.sceneCtx.bundle.tier !== 'assembly') why = 'Annotations belong to assemblies.';
        else if (ctx.activeDemoId) why = 'Annotations are edited on the standard, not inside a saved demo.';
        st.readOnlyNote = why;
        return why === '';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Frames: Rest Pose, Anchors That Ride Their Parts
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Node's Local Matrix, Exactly as the Scene Builder Places It
    // ------------------------------------------------------------
    function Na__DlAnno__NodeLocalMatrix(nRec) {
        const p = Na__DlCoords__SuMmToThreeMetres(nRec.Node__PositionSuMm || [0, 0, 0]);
        const r = nRec.Node__RotationSuDeg || [0, 0, 0];
        const s = nRec.Node__Scale || [1, 1, 1];
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(
            THREE.MathUtils.degToRad(r[0] || 0),
            THREE.MathUtils.degToRad(r[2] || 0),
            THREE.MathUtils.degToRad(-(r[1] || 0))
        ));
        return new THREE.Matrix4().compose(p, q, new THREE.Vector3(s[0] || 1, s[2] || 1, s[1] || 1));
    }
    // ------------------------------------------------------------


    // FUNCTION | Rest-Pose World Matrices of Every Node in the Base Record
    // ------------------------------------------------------------
    function Na__DlAnno__BuildBaseRest(recordDoc) {
        const st = Na__DlAnno__State;
        st.baseRest.clear();
        st.baseRestInv.clear();
        const nodes = (recordDoc && recordDoc.DetailAssembly__Record__Nodes) || [];
        const byUid = new Map();
        nodes.forEach((n) => { if (n && n.Node__Uid) byUid.set(n.Node__Uid, n); });
        const root = Na__DlEngine__State.modelRoot ? Na__DlEngine__State.modelRoot.matrixWorld.clone() : new THREE.Matrix4();

        const world = (uid, depth) => {
            if (st.baseRest.has(uid)) return st.baseRest.get(uid);
            const n = byUid.get(uid);
            if (!n || depth > 64) return root;
            const parent = (n.Node__ParentUid && byUid.has(n.Node__ParentUid)) ? world(n.Node__ParentUid, depth + 1) : root;
            const m = parent.clone().multiply(Na__DlAnno__NodeLocalMatrix(n));
            st.baseRest.set(uid, m);
            return m;
        };
        byUid.forEach((_n, uid) => world(uid, 0));
        st.baseRest.forEach((m, uid) => st.baseRestInv.set(uid, m.clone().invert()));
    }
    // ------------------------------------------------------------


    // FUNCTION | Where an Annotation's Anchor Is Now (three.js World Metres)
    // ------------------------------------------------------------
    function Na__DlAnno__AnchorWorld(c) {
        const st   = Na__DlAnno__State;
        const rest = Na__DlCoords__SuMmToThreeMetres(c.Callout__AnchorSuMm);
        const uid  = c.Callout__TargetNodeUid;
        const ctx  = st.sceneCtx;
        if (uid && ctx && ctx.nodeMap && ctx.nodeMap.has(uid) && st.baseRestInv.has(uid)) {
            const entry = ctx.nodeMap.get(uid);
            return rest.applyMatrix4(st.baseRestInv.get(uid)).applyMatrix4(entry.object3d.matrixWorld);
        }
        return rest;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Picked Surface Point as a Stored Rest-Pose Anchor (SketchUp mm)
    // ------------------------------------------------------------
    function Na__DlAnno__RestSuOfHit(hit) {
        const st  = Na__DlAnno__State;
        const uid = hit.entry ? hit.entry.uid : null;
        if (uid && st.baseRest.has(uid) && hit.entry.object3d) {
            const local = hit.entry.object3d.worldToLocal(hit.point.clone());
            return Na__DlCoords__ThreeMetresToSuMm(local.applyMatrix4(st.baseRest.get(uid)));
        }
        return Na__DlCoords__ThreeMetresToSuMm(hit.point);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A World Vector (Offset) as SketchUp mm
    // ------------------------------------------------------------
    function Na__DlAnno__VecToSu(v) {
        return Na__DlCoords__ThreeMetresToSuMm(v);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Screen and Picking
// -----------------------------------------------------------------------------

    function Na__DlAnno__CanvasRect() {
        const c = Na__DlAnno__State.canvasEl;
        return c ? c.getBoundingClientRect() : { left : 0, top : 0, width : 1, height : 1 };
    }

    // HELPER FUNCTION | World Point to Canvas Pixels (null When Behind the Camera)
    // ------------------------------------------------------------
    function Na__DlAnno__Project(worldVec) {
        const cam = Na__DlEngine__State.camera;
        const cv  = Na__DlAnno__State.canvasEl;
        if (!cam || !cv) return null;
        const p = worldVec.clone().project(cam);
        if (p.z < -1 || p.z > 1) return null;
        return { x : (p.x * 0.5 + 0.5) * cv.clientWidth, y : (-p.y * 0.5 + 0.5) * cv.clientHeight, z : p.z };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Aim the Raycaster Through a Client Pixel
    // ------------------------------------------------------------
    function Na__DlAnno__AimAt(clientX, clientY) {
        const r = Na__DlAnno__CanvasRect();
        Na__DlAnno__Ndc.x = ((clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
        Na__DlAnno__Ndc.y = -((clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
        Na__DlAnno__Raycaster.setFromCamera(Na__DlAnno__Ndc, Na__DlEngine__State.camera);
        Na__DlAnno__Raycaster.layers.enable(0);
        Na__DlAnno__Raycaster.layers.enable(1);
        return Na__DlAnno__Raycaster;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Part Surface Under a Client Pixel (Visible, Not Cut Away)
    // ------------------------------------------------------------
    function Na__DlAnno__Pick(clientX, clientY) {
        const ctx = Na__DlAnno__State.sceneCtx;
        if (!ctx || !ctx.meshNodes || !ctx.meshNodes.length || !Na__DlEngine__State.camera) return null;
        const rc    = Na__DlAnno__AimAt(clientX, clientY);
        const hits  = rc.intersectObjects(ctx.meshNodes, false);
        const clips = Na__DlEngine__State.renderer ? (Na__DlEngine__State.renderer.clippingPlanes || []) : [];
        for (let i = 0; i < hits.length; i++) {
            const h = hits[i];
            if (!Na__DlAnno__IsShown(h.object)) continue;
            if (clips.length && clips.some((pl) => pl.distanceToPoint(h.point) < -1e-4)) continue;
            const mats = Array.isArray(h.object.material) ? h.object.material : [h.object.material];
            if (mats.length && mats.every((m) => m && m.transparent && m.opacity < 0.3)) continue;   // <-- Ghosted parts let the pointer through
            const entry = Na__DlAnno__NodeEntryOf(h.object);
            if (!entry) continue;
            return { point : h.point.clone(), entry : entry, object : h.object };
        }
        return null;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Bind a Scene and Its Annotations
// -----------------------------------------------------------------------------

    // FUNCTION | Bind the Mounted Scene (Called by the Section Tools' Callout Hand-Over)
    // ------------------------------------------------------------
    function Na__DlAnno__BindScene(sceneCtx) {
        const st = Na__DlAnno__State;
        if (!st.initialised) return;
        Na__DlAnno__CancelDrag();
        st.sceneCtx = sceneCtx || null;

        const bundle    = sceneCtx ? sceneCtx.bundle : null;
        const rawBundle = sceneCtx ? (sceneCtx.rawBundle || bundle) : null;
        const valeId    = bundle ? bundle.detailId : null;
        const baseDoc   = (rawBundle && rawBundle.tier === 'assembly') ? rawBundle.record : (sceneCtx ? sceneCtx.assemblyDoc : null);
        const rawList   = (baseDoc && Array.isArray(baseDoc.DetailAssembly__Record__Callouts)) ? baseDoc.DetailAssembly__Record__Callouts : [];

        const prev = st.session;
        if (!valeId || !baseDoc) {
            if (prev) Na__DlAnno__LeaveSession(prev);
            st.session = null;
        } else if (!prev || prev.valeId !== valeId) {
            if (prev) Na__DlAnno__LeaveSession(prev);
            st.session = Na__DlAnno__NewSession(valeId, rawList);
            st.selectedId = null;
        } else if (prev.rawRecord !== baseDoc && !Na__DlAnno__IsUnsaved(prev) && !prev.saving) {
            Am.Na__DlAnnoModel__Reset(prev.model, rawList);                    // <-- A fresh open: take what is on disk
            prev.savedJson = Na__DlAnno__ListJson(prev.model);
        }
        if (st.session) st.session.rawRecord = baseDoc;

        Na__DlAnno__BuildBaseRest(baseDoc);
        if (Na__DlEngine__State.modelRoot) {
            const box = new THREE.Box3().setFromObject(Na__DlEngine__State.modelRoot);
            if (!box.isEmpty()) box.getCenter(st.modelCentreW);
        }

        if (st.selectedId && !(st.session && Am.Na__DlAnnoModel__Get(st.session.model, st.selectedId))) st.selectedId = null;
        st.editingId    = null;
        st.pendingAddId = null;
        if (st.armed && !Na__DlAnno__IsEditable()) Na__DlAnno__Disarm();
        Na__DlAnno__IsEditable();
        Na__DlAnno__SyncRecords();
        Na__DlAnno__RebuildDom();
        Na__DlAnno__RenderCard();
        Na__DlAnno__RenderBar();
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A New Editing Session for One Detail
    // ------------------------------------------------------------
    function Na__DlAnno__NewSession(valeId, rawList) {
        const session = {
            valeId      : valeId,
            model       : Am.Na__DlAnnoModel__Create(rawList),
            rawRecord   : null,
            savedJson   : '',                                                   // <-- The annotations as they are on disk
            saving      : false,
            lastSavedAt : null,
            error       : '',
            offerDraft  : null,                                                 // <-- A recovery draft waiting for Restore or Discard
            unsub       : null
        };
        session.savedJson = Na__DlAnno__ListJson(session.model);
        const draft = Na__DlAnno__ReadDraft(valeId);
        if (draft && JSON.stringify(Am.Na__DlAnnoModel__ToRecord(Am.Na__DlAnnoModel__Create(draft.Draft__Callouts))) !== session.savedJson) {
            session.offerDraft = draft;
        } else if (draft) {
            Na__DlAnno__ClearDraft(valeId);                                     // <-- Already on disk: nothing to offer
        }
        session.unsub = Am.Na__DlAnnoModel__Subscribe(session.model, (ev) => Na__DlAnno__OnModelEvent(session, ev));
        return session;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Callouts as Stored, as One String (to Compare With Disk)
    // ------------------------------------------------------------
    function Na__DlAnno__ListJson(model) {
        return JSON.stringify(Am.Na__DlAnnoModel__ToRecord(model));
    }
    // ------------------------------------------------------------


    // FUNCTION | Unsaved? (What Is on Screen Differs From What Is on Disk)
    // ------------------------------------------------------------
    function Na__DlAnno__IsUnsaved(session) {
        return Boolean(session && Na__DlAnno__ListJson(session.model) !== session.savedJson);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Leaving a Detail: Its Unsaved Edits Stay in the Draft
    // ------------------------------------------------------------
    function Na__DlAnno__LeaveSession(session) {
        if (!session) return;
        if (Na__DlAnno__IsUnsaved(session)) {
            Na__DlAnno__WriteDraft(session);
            Na__DlApi__ShowToast('Unsaved annotations on ' + session.valeId + ' kept as a draft: reopen it to restore and save them.');
        }
        if (session.unsub) session.unsub();
    }
    // ------------------------------------------------------------


    // FUNCTION | Keep the In-Memory Records Equal to the Model
    // ------------------------------------------------------------
    // So 70's Save Standard, which posts sceneCtx.bundle.record, never writes
    // back annotations older than the ones on screen.
    function Na__DlAnno__SyncRecords() {
        const st = Na__DlAnno__State;
        if (!st.session || !st.sceneCtx) return;
        const list = Am.Na__DlAnnoModel__ToRecord(st.session.model);
        const docs = new Set([st.session.rawRecord, st.sceneCtx.assemblyDoc, st.sceneCtx.bundle && st.sceneCtx.bundle.record]);
        docs.forEach((doc) => {
            if (doc && typeof doc === 'object' && (Array.isArray(doc.DetailAssembly__Record__Callouts) || doc === st.session.rawRecord)) {
                doc.DetailAssembly__Record__Callouts = JSON.parse(JSON.stringify(list));
            }
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | React to Every Model Change
    // ------------------------------------------------------------
    function Na__DlAnno__OnModelEvent(session, ev) {
        const st = Na__DlAnno__State;
        if (session !== st.session) return;
        if (Na__DlAnno__COMMIT_KINDS.has(ev.kind) || ev.kind === 'reset') {
            if (st.selectedId && !Am.Na__DlAnnoModel__Get(session.model, st.selectedId)) st.selectedId = null;
            Na__DlAnno__SyncRecords();
            if (Na__DlAnno__COMMIT_KINDS.has(ev.kind)) Na__DlAnno__WriteDraft(session);
            if (session.error && !Na__DlAnno__IsUnsaved(session)) session.error = '';
            Na__DlAnno__RebuildDom();
            Na__DlAnno__RenderCard();
            Na__DlAnno__RenderBar();
        } else if (ev.kind === 'preview' || ev.kind === 'cancel') {
            Na__DlAnno__RebuildDom();
            Na__DlAnno__RenderCard(true);
        } else if (ev.kind === 'saved') {
            Na__DlAnno__RenderBar();
            Na__DlAnno__RenderCard(true);
        }
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Bubbles, Anchors and Leaders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Items Drawn Now (Client Links Draw Only Client-Visible Ones)
    // ------------------------------------------------------------
    function Na__DlAnno__DrawnItems() {
        const model = Na__DlAnno__Model();
        if (!model) return [];
        const items = model.items;
        return Na__DlAnno__IsClient() ? items.filter((c) => c.Callout__ClientVisible !== false) : items;
    }
    // ------------------------------------------------------------


    // FUNCTION | Create, Update or Remove the DOM of Every Annotation
    // ------------------------------------------------------------
    function Na__DlAnno__RebuildDom() {
        const st = Na__DlAnno__State;
        if (!st.layerEl) return;
        const items    = Na__DlAnno__DrawnItems();
        const keep     = new Set(items.map((c) => c.Callout__Id));
        const editable = Na__DlAnno__IsEditable();
        const client   = Na__DlAnno__IsClient();

        st.dom.forEach((d, id) => {
            if (keep.has(id)) return;
            d.bubble.remove();
            d.anchor.remove();
            st.dom.delete(id);
            const ln = st.lines.get(id);
            if (ln) { ln.halo.remove(); ln.line.remove(); st.lines.delete(id); }
        });

        items.forEach((c) => {
            let d = st.dom.get(c.Callout__Id);
            if (!d) d = Na__DlAnno__MakeDom(c.Callout__Id);
            const sel = st.selectedId === c.Callout__Id;
            d.bubble.classList.toggle('is-selected', sel);
            d.bubble.classList.toggle('is-editable', editable);
            d.bubble.classList.toggle('is-internal', !client && c.Callout__ClientVisible === false);
            d.anchor.classList.toggle('is-selected', sel);
            d.anchor.classList.toggle('is-editable', editable && sel);
            d.num.textContent = String(c.Callout__Number);
            if (st.editingId !== c.Callout__Id) d.title.textContent = c.Callout__Title;
            d.flag.hidden = client || c.Callout__ClientVisible !== false;
            d.bubble.setAttribute('aria-label', 'Annotation ' + c.Callout__Number + ': ' + c.Callout__Title);
            d.bubble.setAttribute('aria-pressed', sel ? 'true' : 'false');
        });
        Na__DlAnno__Render();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Annotation's Bubble and Anchor Elements
    // ------------------------------------------------------------
    function Na__DlAnno__MakeDom(id) {
        const st = Na__DlAnno__State;
        const bubble = Na__DlAnno__El('div', 'na-dl-anno-bubble');
        bubble.dataset.annoId = id;
        bubble.tabIndex = 0;
        bubble.setAttribute('role', 'button');
        const num   = Na__DlAnno__El('span', 'na-dl-anno-bubble__num');
        const title = Na__DlAnno__El('span', 'na-dl-anno-bubble__title');
        const flag  = Na__DlAnno__El('span', 'na-dl-anno-bubble__flag');
        flag.appendChild(Na__DlIcon__Make('Hide', ''));
        flag.hidden = true;
        bubble.append(num, title, flag);

        const anchor = Na__DlAnno__El('div', 'na-dl-anno-anchor');
        anchor.dataset.annoAnchorId = id;

        Na__DlTip__Attach(bubble, () => {
            const c = Am.Na__DlAnnoModel__Get(Na__DlAnno__Model(), id);
            const n = c ? c.Callout__Number : '';
            if (!Na__DlAnno__IsEditable()) return { Title : 'Annotation ' + n, Help : 'Click to read its note.' };
            return {
                Title : 'Annotation ' + n + (c && c.Callout__ClientVisible === false ? ' (staff only)' : ''),
                Help  : 'Drag to move the bubble. Double-click to edit the words. Delete removes it.'
            };
        });
        Na__DlTip__Attach(anchor, () => (Na__DlAnno__IsEditable() && st.selectedId === id
            ? { Title : 'Anchor', Help : 'Drag onto another part to re-point the leader.' }
            : { Title : 'Anchor', Help : 'Click to select this annotation.' }));

        bubble.addEventListener('pointerdown', (ev) => Na__DlAnno__OnHandleDown(ev, id, 'bubble'));
        anchor.addEventListener('pointerdown', (ev) => Na__DlAnno__OnHandleDown(ev, id, 'anchor'));
        [bubble, anchor].forEach((el) => {
            el.addEventListener('pointermove', (ev) => Na__DlAnno__OnHandleMove(ev));
            el.addEventListener('pointerup', (ev) => Na__DlAnno__OnHandleUp(ev));
            el.addEventListener('pointercancel', () => Na__DlAnno__CancelDrag());
        });
        bubble.addEventListener('dblclick', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (Na__DlAnno__IsEditable()) Na__DlAnno__StartInlineEdit(id, false);
        });

        st.layerEl.append(bubble, anchor);
        const d = { bubble, num, title, flag, anchor };
        st.dom.set(id, d);
        return d;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Leader's SVG Lines (a White Halo Under the Navy Line)
    // ------------------------------------------------------------
    function Na__DlAnno__LinesFor(id) {
        const st = Na__DlAnno__State;
        let ln = st.lines.get(id);
        if (!ln) {
            const halo = document.createElementNS(Na__DlAnno__SVG_NS, 'line');
            halo.setAttribute('class', 'na-dl-anno-leader__halo');
            const line = document.createElementNS(Na__DlAnno__SVG_NS, 'line');
            line.setAttribute('class', 'na-dl-anno-leader');
            st.svgEl.append(halo, line);
            ln = { halo, line };
            st.lines.set(id, ln);
        }
        return ln;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Part of the Canvas Not Under the Side Panels (Canvas Pixels)
    // ------------------------------------------------------------
    // The canvas runs full width under the Left and Right panels, so bubbles,
    // the panel and new placements keep to the gap between them.
    function Na__DlAnno__FreeArea(cRect) {
        const lc = document.getElementById('naDlLeftColumn');
        const rc = document.getElementById('naDlRightColumn');
        let x0 = 0;
        let x1 = cRect.width;
        if (lc && lc.offsetParent) x0 = Math.max(0, Math.min(cRect.width * 0.5, lc.getBoundingClientRect().right - cRect.left));
        if (rc && rc.offsetParent) x1 = Math.min(cRect.width, Math.max(cRect.width * 0.5, rc.getBoundingClientRect().left - cRect.left));
        return { x0, x1 };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Screen Areas Bubbles Must Not Sit Under (Canvas Pixels)
    // ------------------------------------------------------------
    // The view carousel and the annotation panel sit above the stage: a
    // bubble under them could not be clicked, and a click would press them.
    function Na__DlAnno__KeepOutRects(cRect) {
        const out = [];
        const add = (el) => {
            if (!el || el.hidden || !el.offsetParent) return;
            const r = el.getBoundingClientRect();
            if (r.width < 2 || r.height < 2) return;
            out.push({ x0 : r.left - cRect.left - 8, y0 : r.top - cRect.top - 8, x1 : r.right - cRect.left + 8, y1 : r.bottom - cRect.top + 8 });
        };
        add(document.getElementById('naDlViewCarousel'));
        add(Na__DlAnno__State.panelEl);
        return out;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Slide a Bubble the Least Way Out of Every Keep-Out Area
    // ------------------------------------------------------------
    function Na__DlAnno__ClearOf(cx, cy, w, h, cw, ch, rects) {
        let x = cx;
        let y = cy;
        for (let pass = 0; pass < 2; pass++) {
            rects.forEach((k) => {
                const l = x - w * 0.5, r = x + w * 0.5, t = y - h * 0.5, b = y + h * 0.5;
                if (r <= k.x0 || l >= k.x1 || b <= k.y0 || t >= k.y1) return;
                const moves = [
                    { x : x, y : k.y0 - h * 0.5 },
                    { x : x, y : k.y1 + h * 0.5 },
                    { x : k.x0 - w * 0.5, y : y },
                    { x : k.x1 + w * 0.5, y : y }
                ].filter((m) => m.x - w * 0.5 >= 4 && m.x + w * 0.5 <= cw - 4 && m.y - h * 0.5 >= 4 && m.y + h * 0.5 <= ch - 4);
                if (!moves.length) return;
                moves.sort((a, b2) => (Math.abs(a.x - x) + Math.abs(a.y - y)) - (Math.abs(b2.x - x) + Math.abs(b2.y - y)));
                x = moves[0].x;
                y = moves[0].y;
            });
        }
        return { x, y };
    }
    // ------------------------------------------------------------


    // FUNCTION | Place Every Bubble, Anchor and Leader for the Current Frame
    // ------------------------------------------------------------
    function Na__DlAnno__Render() {
        const st = Na__DlAnno__State;
        if (!st.layerEl || !st.canvasEl) return;
        const showAll = Na__DlTools3d__State.calloutsVisible !== false && Na__DlAnno__InViewer();
        const cv      = st.canvasEl;
        const cw      = cv.clientWidth || 1;
        const ch      = cv.clientHeight || 1;
        const cRect   = cv.getBoundingClientRect();
        const sRect   = st.stageEl.getBoundingClientRect();
        const ox      = cRect.left - sRect.left;
        const oy      = cRect.top - sRect.top;
        st.svgEl.setAttribute('width', String(sRect.width));
        st.svgEl.setAttribute('height', String(sRect.height));
        st.screen.clear();

        const free    = Na__DlAnno__FreeArea(cRect);
        if (st.panelEl) st.panelEl.style.right = Math.max(14, (sRect.right - (cRect.left + free.x1)) + 14).toFixed(0) + 'px';
        const keepOut = Na__DlAnno__KeepOutRects(cRect);
        const items = Na__DlAnno__DrawnItems();
        items.forEach((c) => {
            const d  = st.dom.get(c.Callout__Id);
            const ln = Na__DlAnno__LinesFor(c.Callout__Id);
            if (!d) return;
            const hide = () => {
                d.bubble.hidden = true;
                d.anchor.hidden = true;
                ln.halo.style.display = 'none';
                ln.line.style.display = 'none';
                st.screen.set(c.Callout__Id, { visible : false, bubble : null, anchor : null });
            };
            if (!showAll || !Na__DlEngine__State.camera) { hide(); return; }

            const anchorW = Na__DlAnno__AnchorWorld(c);
            const bubbleW = anchorW.clone().add(Na__DlCoords__SuMmToThreeMetres(c.Callout__OffsetSuMm));
            let pa = Na__DlAnno__Project(anchorW);
            const pb = Na__DlAnno__Project(bubbleW);
            const dr = st.drag;
            if (dr && dr.started && dr.kind === 'anchor' && dr.id === c.Callout__Id && dr.floatPx) pa = dr.floatPx;   // <-- Floating over nothing: under the pointer
            if (!pa || !pb) { hide(); return; }

            d.bubble.hidden = false;
            d.anchor.hidden = false;
            const bw = d.bubble.offsetWidth || 120;
            const bh = d.bubble.offsetHeight || 28;
            const fx0 = free.x0 + bw * 0.5 + 6;
            const fx1 = Math.max(fx0, free.x1 - bw * 0.5 - 6);
            let bx = Math.max(fx0, Math.min(fx1, pb.x));
            let by = Math.max(bh * 0.5 + 6, Math.min(ch - bh * 0.5 - 6, pb.y));
            const clear = Na__DlAnno__ClearOf(bx, by, bw, bh, cw, ch, keepOut);
            bx = clear.x;
            by = clear.y;
            // Never cover its own anchor: a bubble pushed onto it moves clear, so the leader shows.
            // Above first, then above-left, above-right, and below only when nothing above is free.
            if (Math.abs(pa.x - bx) < bw * 0.5 + 14 && Math.abs(pa.y - by) < bh * 0.5 + 14) {
                const up   = pa.y - bh * 0.5 - 30;
                const down = pa.y + bh * 0.5 + 30;
                const side = bw * 0.5 + 24;
                const fits = (x, y) => x - bw * 0.5 >= free.x0 + 4 && x + bw * 0.5 <= free.x1 - 4 && y - bh * 0.5 >= 4 && y + bh * 0.5 <= ch - 4
                    && !keepOut.some((k) => x + bw * 0.5 > k.x0 && x - bw * 0.5 < k.x1 && y + bh * 0.5 > k.y0 && y - bh * 0.5 < k.y1);
                const spot = [[bx, up], [pa.x - side, up], [pa.x + side, up], [bx, down], [pa.x - side, down], [pa.x + side, down]]
                    .find(([x, y]) => fits(x, y));
                if (spot) { bx = spot[0]; by = spot[1]; }
                else by = Math.min(ch - bh * 0.5 - 6, down);
            }
            d.bubble.style.transform = 'translate(' + (ox + bx - bw * 0.5).toFixed(1) + 'px,' + (oy + by - bh * 0.5).toFixed(1) + 'px)';
            d.anchor.style.transform = 'translate(' + (ox + pa.x).toFixed(1) + 'px,' + (oy + pa.y).toFixed(1) + 'px)';

            const end = Am.Na__DlAnnoModel__LeaderEnd({ x : pa.x, y : pa.y }, { x : bx - bw * 0.5, y : by - bh * 0.5, w : bw, h : bh, r : bh * 0.5 });
            [ln.halo, ln.line].forEach((el) => {
                if (!end) { el.style.display = 'none'; return; }
                el.style.display = '';
                el.setAttribute('x1', (ox + pa.x).toFixed(1));
                el.setAttribute('y1', (oy + pa.y).toFixed(1));
                el.setAttribute('x2', (ox + end.x).toFixed(1));
                el.setAttribute('y2', (oy + end.y).toFixed(1));
            });
            ln.line.classList.toggle('is-selected', st.selectedId === c.Callout__Id);

            st.screen.set(c.Callout__Id, {
                visible : true,
                bubble  : { x : cRect.left + bx - bw * 0.5, y : cRect.top + by - bh * 0.5, w : bw, h : bh },
                anchor  : { x : cRect.left + pa.x, y : cRect.top + pa.y }
            });
        });

        // Leaders whose annotation is no longer drawn (client filter)
        st.lines.forEach((ln, id) => {
            if (!st.screen.has(id)) { ln.halo.style.display = 'none'; ln.line.style.display = 'none'; }
        });

        if (!showAll && st.cardEl && !st.cardEl.hidden) { st.cardEl.hidden = true; Na__DlAnno__SyncPanel(); }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Select, Drag Bubble, Drag Anchor
// -----------------------------------------------------------------------------

    // FUNCTION | Select One Annotation (null Deselects)
    // ------------------------------------------------------------
    function Na__DlAnno__Select(id) {
        const st = Na__DlAnno__State;
        if (st.selectedId === id) return;
        if (st.editingId && st.editingId !== id) Na__DlAnno__CommitActiveField();
        st.selectedId = id || null;
        Na__DlAnno__RebuildDom();
        Na__DlAnno__RenderCard();
        Na__DlAnno__RenderBar();
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Commit Whatever Field Holds the Caret (Before Any Other Gesture)
    // ------------------------------------------------------------
    function Na__DlAnno__CommitActiveField() {
        const a = document.activeElement;
        if (a && a.dataset && a.dataset.annoField && typeof a.blur === 'function') a.blur();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Hold the Casement Click While a Tool or a Drag Is Live
    // ------------------------------------------------------------
    function Na__DlAnno__SyncSuspend() {
        const st = Na__DlAnno__State;
        Na__DlKinematics__SetSuspended(Boolean(st.armed || (st.drag && st.drag.started) || Na__DlTools3d__State.measureActive));
    }
    // ------------------------------------------------------------


    // FUNCTION | Press on a Bubble or an Anchor
    // ------------------------------------------------------------
    function Na__DlAnno__OnHandleDown(ev, id, kind) {
        const st = Na__DlAnno__State;
        if (ev.button !== 0) return;
        if (kind === 'bubble' && st.editingId === id && ev.target && ev.target.dataset && ev.target.dataset.annoField) return;   // <-- Caret moves inside the words
        ev.preventDefault();
        ev.stopPropagation();
        Na__DlAnno__CommitActiveField();
        if (st.armed) Na__DlAnno__Disarm();
        Na__DlAnno__Select(id);
        if (!Na__DlAnno__IsEditable()) return;


        const c = Am.Na__DlAnnoModel__Get(Na__DlAnno__Model(), id);
        if (!c) return;
        const scr = st.screen.get(id);
        const anchorW = Na__DlAnno__AnchorWorld(c);
        st.drag = {
            kind      : kind,
            id        : id,
            pointerId : ev.pointerId,
            startX    : ev.clientX,
            startY    : ev.clientY,
            started   : false,
            el        : ev.currentTarget,
            grabDx    : (scr && scr.bubble) ? ev.clientX - (scr.bubble.x + scr.bubble.w * 0.5) : 0,
            grabDy    : (scr && scr.bubble) ? ev.clientY - (scr.bubble.y + scr.bubble.h * 0.5) : 0,
            bubbleW0  : anchorW.clone().add(Na__DlCoords__SuMmToThreeMetres(c.Callout__OffsetSuMm)),
            overEntry : null,
            floatPx   : null,
            number    : c.Callout__Number
        };
        try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch (err) { /* old browsers */ }
    }
    // ------------------------------------------------------------


    // FUNCTION | Move While Pressed: Drag the Bubble or the Anchor
    // ------------------------------------------------------------
    function Na__DlAnno__OnHandleMove(ev) {
        const st = Na__DlAnno__State;
        const dr = st.drag;
        if (!dr || ev.pointerId !== dr.pointerId) return;
        const model = Na__DlAnno__Model();
        if (!model) return;

        if (!dr.started) {
            if (Math.hypot(ev.clientX - dr.startX, ev.clientY - dr.startY) < Na__DlAnno__DRAG_PX) return;
            dr.started = true;
            Na__DlTip__Hide();
            Am.Na__DlAnnoModel__BeginPreview(model, (dr.kind === 'bubble' ? 'Move annotation ' : 'Move anchor ') + dr.number);
            st.layerEl.classList.add('is-dragging', dr.kind === 'bubble' ? 'is-dragging-bubble' : 'is-dragging-anchor');
            Na__DlAnno__SyncSuspend();
        }

        const c = model.items.find((x) => x.Callout__Id === dr.id);
        if (!c) return;

        if (dr.kind === 'bubble') {
            const cam   = Na__DlEngine__State.camera;
            const anchW = Na__DlAnno__AnchorWorld(c);
            const curB  = anchW.clone().add(Na__DlCoords__SuMmToThreeMetres(c.Callout__OffsetSuMm));
            const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()), curB);
            const rc    = Na__DlAnno__AimAt(ev.clientX - dr.grabDx, ev.clientY - dr.grabDy);
            const hitP  = rc.ray.intersectPlane(plane, new THREE.Vector3());
            if (hitP) Am.Na__DlAnnoModel__Preview(model, dr.id, { offsetSuMm : Na__DlAnno__VecToSu(hitP.sub(anchW)) });
            Na__DlAnno__Hint('', 0, 0);
        } else {
            const hit = Na__DlAnno__Pick(ev.clientX, ev.clientY);
            const cr  = Na__DlAnno__CanvasRect();
            if (hit) {
                dr.overEntry = hit.entry;
                dr.floatPx   = null;
                Am.Na__DlAnnoModel__Preview(model, dr.id, {
                    anchorSuMm    : Na__DlAnno__RestSuOfHit(hit),
                    targetNodeUid : hit.entry.uid,
                    offsetSuMm    : Na__DlAnno__VecToSu(dr.bubbleW0.clone().sub(hit.point))
                });
                Na__DlAnno__Hint('Anchor on ' + (hit.entry.label || hit.entry.uid), ev.clientX, ev.clientY);
            } else {
                dr.overEntry = null;
                dr.floatPx   = { x : ev.clientX - cr.left, y : ev.clientY - cr.top };
                Na__DlAnno__Hint('Drop on a part (Esc cancels)', ev.clientX, ev.clientY);
            }
            const d = st.dom.get(dr.id);
            if (d) {
                d.anchor.classList.toggle('is-snapping', Boolean(hit));
                d.anchor.classList.toggle('is-floating', !hit);
            }
        }
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Release: Commit the Drag as One Undo Step (or Put It Back)
    // ------------------------------------------------------------
    function Na__DlAnno__OnHandleUp(ev) {
        const st = Na__DlAnno__State;
        const dr = st.drag;
        if (!dr || ev.pointerId !== dr.pointerId) return;
        const model = Na__DlAnno__Model();
        st.drag = null;
        try { dr.el.releasePointerCapture(dr.pointerId); } catch (err) { /* already released */ }
        st.layerEl.classList.remove('is-dragging', 'is-dragging-bubble', 'is-dragging-anchor');
        const d = st.dom.get(dr.id);
        if (d) d.anchor.classList.remove('is-snapping', 'is-floating');
        Na__DlAnno__Hint('', 0, 0);

        if (!dr.started && dr.kind === 'bubble') {
            // A second click on the same bubble soon after the first is a double-click: edit the words
            const now  = performance.now();
            const last = st.lastDown;
            st.lastDown = { id : dr.id, t : now, x : ev.clientX, y : ev.clientY };
            if (last && last.id === dr.id && (now - last.t) < 450 && Math.hypot(ev.clientX - last.x, ev.clientY - last.y) < 6) {
                st.lastDown = null;
                Na__DlAnno__StartInlineEdit(dr.id, false);
            }
        }
        if (dr.started && model) {
            if (dr.kind === 'anchor' && !dr.overEntry) {
                Am.Na__DlAnnoModel__EndPreview(model, false);
                Na__DlApi__ShowToast('Anchor not moved: drop it on a part.');
            } else {
                const label = dr.kind === 'anchor'
                    ? ('Move anchor ' + dr.number + ' to ' + (dr.overEntry.label || dr.overEntry.uid))
                    : ('Move annotation ' + dr.number);
                Am.Na__DlAnnoModel__EndPreview(model, true, label);
            }
        }
        Na__DlAnno__SyncSuspend();
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Cancel a Live Drag (Esc, Pointer Lost, Scene Change)
    // ------------------------------------------------------------
    function Na__DlAnno__CancelDrag() {
        const st = Na__DlAnno__State;
        const dr = st.drag;
        if (!dr) return false;
        st.drag = null;
        try { dr.el.releasePointerCapture(dr.pointerId); } catch (err) { /* already released */ }
        if (st.layerEl) st.layerEl.classList.remove('is-dragging', 'is-dragging-bubble', 'is-dragging-anchor');
        const d = st.dom.get(dr.id);
        if (d) d.anchor.classList.remove('is-snapping', 'is-floating');
        const model = Na__DlAnno__Model();
        if (model && dr.started) Am.Na__DlAnnoModel__EndPreview(model, false);
        Na__DlAnno__Hint('', 0, 0);
        Na__DlAnno__SyncSuspend();
        Na__DlEngine__RequestRender();
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Add Tool: Arm, Hover, Place
// -----------------------------------------------------------------------------

    // FUNCTION | Arm "Add Annotation" (Key N, or the Place Callout Button)
    // ------------------------------------------------------------
    function Na__DlAnno__ArmAdd() {
        const st = Na__DlAnno__State;
        if (!Na__DlAnno__IsEditable()) {
            Na__DlApi__ShowToast(st.readOnlyNote || 'Annotations cannot be edited here.', true);
            return false;
        }
        if (Na__DlTools3d__State.calloutsVisible === false) {
            Na__DlTools3d__State.calloutsVisible = true;                        // <-- Adding while hidden would hide the new one
        }
        if (Na__DlTools3d__State.measureActive) {
            Na__DlTools3d__State.measureActive    = false;
            Na__DlTools3d__State.measurePendingPt = null;
        }
        Na__DlAnno__CommitActiveField();
        st.armed = true;
        Na__DlAnno__Select(null);
        st.layerEl.classList.add('is-armed');
        st.canvasEl.classList.add('na-dl-anno-canvas--armed');
        Na__DlAnno__SyncSuspend();
        Na__DlAnno__RenderBar();
        Na__DlAnno__Changed();
        Na__DlEngine__RequestRender();
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Disarm the Add Tool
    // ------------------------------------------------------------
    function Na__DlAnno__Disarm() {
        const st = Na__DlAnno__State;
        if (!st.armed) return;
        st.armed = false;
        if (st.layerEl) st.layerEl.classList.remove('is-armed');
        if (st.canvasEl) st.canvasEl.classList.remove('na-dl-anno-canvas--armed');
        if (st.ghostEl) st.ghostEl.hidden = true;
        Na__DlAnno__Hint('', 0, 0);
        Na__DlAnno__SyncSuspend();
        Na__DlAnno__RenderBar();
        Na__DlAnno__Changed();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Small Chip Beside the Pointer
    // ------------------------------------------------------------
    function Na__DlAnno__Hint(text, clientX, clientY) {
        const st = Na__DlAnno__State;
        if (!st.hintEl) return;
        if (!text) { st.hintEl.hidden = true; return; }
        const sRect = st.stageEl.getBoundingClientRect();
        st.hintEl.textContent = text;
        st.hintEl.hidden = false;
        st.hintEl.style.transform = 'translate(' + (clientX - sRect.left + 16).toFixed(0) + 'px,' + (clientY - sRect.top + 14).toFixed(0) + 'px)';
    }
    // ------------------------------------------------------------


    // FUNCTION | Hover While Armed: Ghost Dot on the Surface and the Part's Name
    // ------------------------------------------------------------
    function Na__DlAnno__OnCanvasMove(ev) {
        const st = Na__DlAnno__State;
        if (!st.armed) return;
        if (Na__DlTools3d__State.measureActive) { Na__DlAnno__Disarm(); return; }
        const hit = Na__DlAnno__Pick(ev.clientX, ev.clientY);
        const sRect = st.stageEl.getBoundingClientRect();
        if (hit) {
            st.ghostEl.hidden = false;
            st.ghostEl.style.transform = 'translate(' + (ev.clientX - sRect.left).toFixed(1) + 'px,' + (ev.clientY - sRect.top).toFixed(1) + 'px)';
            Na__DlAnno__Hint('Add a note on ' + (hit.entry.label || hit.entry.uid), ev.clientX, ev.clientY);
        } else {
            st.ghostEl.hidden = true;
            Na__DlAnno__Hint('Click a part to place the leader', ev.clientX, ev.clientY);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Place a New Annotation Where the Person Clicked
    // ------------------------------------------------------------
    function Na__DlAnno__PlaceAt(clientX, clientY) {
        const st    = Na__DlAnno__State;
        const model = Na__DlAnno__Model();
        const cam   = Na__DlEngine__State.camera;
        if (!model || !cam) return null;
        const hit = Na__DlAnno__Pick(clientX, clientY);
        if (!hit) {
            Na__DlAnno__Hint('Click on a part, not the background', clientX, clientY);
            return null;
        }

        const cv = st.canvasEl;
        const cw = cv.clientWidth || 1;
        const ch = cv.clientHeight || 1;
        const pa = Na__DlAnno__Project(hit.point) || { x : cw * 0.5, y : ch * 0.5, z : 0.5 };
        const pc = Na__DlAnno__Project(st.modelCentreW) || { x : cw * 0.5, y : ch * 0.5 };
        // The first spot around the anchor that fits the free stage, clear of the panels and the anchor
        const cRectNow = st.canvasEl.getBoundingClientRect();
        const freeNow  = Na__DlAnno__FreeArea(cRectNow);
        const keepNow  = Na__DlAnno__KeepOutRects(cRectNow);
        const BW = 200, BH = 30;
        const fits = (q) => q.x - BW * 0.5 >= freeNow.x0 + 6 && q.x + BW * 0.5 <= freeNow.x1 - 6 && q.y - BH * 0.5 >= 6 && q.y + BH * 0.5 <= ch - 6
            && !keepNow.some((k) => q.x + BW * 0.5 > k.x0 && q.x - BW * 0.5 < k.x1 && q.y + BH * 0.5 > k.y0 && q.y - BH * 0.5 < k.y1)
            && !(Math.abs(q.x - pa.x) < BW * 0.5 + 14 && Math.abs(q.y - pa.y) < BH * 0.5 + 14);
        let sp = Am.Na__DlAnnoModel__BubbleCandidates(pa, pc, [130, 200, 90]).find(fits);
        if (!sp) {
            const sp0 = Am.Na__DlAnnoModel__DefaultBubbleScreen(pa, pc, cw, ch, 130, 80);
            sp0.x = Math.max(freeNow.x0 + 110, Math.min(freeNow.x1 - 110, sp0.x));
            sp = Na__DlAnno__ClearOf(sp0.x, sp0.y, BW, BH, cw, ch, keepNow);
        }
        const bubbleW = new THREE.Vector3((sp.x / cw) * 2 - 1, -(sp.y / ch) * 2 + 1, pa.z).unproject(cam);

        const id = Am.Na__DlAnnoModel__Add(model, {
            title         : hit.entry.label || 'Detail Note',
            anchorSuMm    : Na__DlAnno__RestSuOfHit(hit),
            offsetSuMm    : Na__DlAnno__VecToSu(bubbleW.sub(hit.point)),
            targetNodeUid : hit.entry.uid,
            clientVisible : true
        });
        Na__DlAnno__Disarm();
        st.pendingAddId = id;
        Na__DlAnno__Select(id);
        Na__DlAnno__StartInlineEdit(id, true);
        return id;
    }
    // ------------------------------------------------------------


    // FUNCTION | Canvas Press and Release: Place (Armed) or Deselect (a Plain Click)
    // ------------------------------------------------------------
    function Na__DlAnno__OnCanvasDown(ev) {
        if (ev.button !== 0) return;
        Na__DlAnno__CommitActiveField();
        Na__DlAnno__State.downPt = { x : ev.clientX, y : ev.clientY, t : performance.now() };
    }

    function Na__DlAnno__OnCanvasUp(ev) {
        const st   = Na__DlAnno__State;
        const down = st.downPt;
        st.downPt = null;
        if (ev.button !== 0 || !down) return;
        if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > Na__DlAnno__CLICK_PX) return;   // <-- An orbit drag, not a click
        if (performance.now() - down.t > Na__DlAnno__CLICK_MS) return;
        if (st.armed) {
            if (Na__DlTools3d__State.measureActive) { Na__DlAnno__Disarm(); return; }
            Na__DlAnno__PlaceAt(ev.clientX, ev.clientY);
        } else if (st.selectedId) {
            Na__DlAnno__Select(null);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Words in Place
// -----------------------------------------------------------------------------

    // FUNCTION | Turn a Bubble's Title Into a Field (Enter Commits, Esc Cancels)
    // ------------------------------------------------------------
    function Na__DlAnno__StartInlineEdit(id, isNew) {
        const st    = Na__DlAnno__State;
        const model = Na__DlAnno__Model();
        const d     = st.dom.get(id);
        const c     = model ? Am.Na__DlAnnoModel__Get(model, id) : null;
        if (!d || !c || st.editingId === id) return;
        if (st.editingId) Na__DlAnno__CommitActiveField();
        st.editingId = id;

        const input = Na__DlAnno__El('input', 'na-dl-anno-bubble__input');
        input.type      = 'text';
        input.value     = c.Callout__Title;
        input.maxLength = Am.Na__DlAnnoModel__TITLE_MAX;
        input.size      = Math.max(10, Math.min(40, input.value.length + 2));
        input.dataset.annoField = 'inline';
        input.setAttribute('aria-label', 'Annotation ' + c.Callout__Number + ' title');
        d.title.hidden = true;
        d.bubble.insertBefore(input, d.flag);
        d.bubble.classList.add('is-editing');

        let finished = false;
        const finish = (commit) => {
            if (finished) return;
            finished = true;
            const value = input.value;
            input.remove();
            d.title.hidden = false;
            d.bubble.classList.remove('is-editing');
            st.editingId = null;
            const wasNew = st.pendingAddId === id;
            st.pendingAddId = null;
            const m = Na__DlAnno__Model();
            if (!m) return;
            if (wasNew) {
                if (commit) Am.Na__DlAnnoModel__AmendLast(m, id, { title : value });
                else { Am.Na__DlAnnoModel__DiscardLast(m); Na__DlAnno__Select(null); }
            } else if (commit) {
                const cur = Am.Na__DlAnnoModel__Get(m, id);
                Am.Na__DlAnnoModel__Update(m, id, { title : value }, 'Edit words ' + (cur ? cur.Callout__Number : ''));
            }
            Na__DlAnno__RebuildDom();
            Na__DlAnno__RenderCard();
        };

        input.addEventListener('input', () => {
            input.size = Math.max(10, Math.min(40, input.value.length + 2));
            Na__DlEngine__RequestRender();
        });
        input.addEventListener('keydown', (ev) => {
            ev.stopPropagation();
            if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
            else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
        });
        input.addEventListener('blur', () => finish(true));                     // <-- Clicking away keeps the words: never lose work
        input.addEventListener('pointerdown', (ev) => ev.stopPropagation());

        input.focus();
        input.select();
        Na__DlEngine__RequestRender();
        requestAnimationFrame(() => {
            if (document.activeElement !== input && input.isConnected) { input.focus(); input.select(); }
        });
        if (isNew) st.pendingAddId = id;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Card: Words, Client Visibility, Number, Delete
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Icon Button With Its Tip
    // ------------------------------------------------------------
    function Na__DlAnno__IconButton(className, icon, word, key, help, onClick) {
        const btn = Na__DlAnno__El('button', 'na-dl-btn na-dl-anno-iconbtn ' + className);
        btn.type = 'button';
        Na__DlIcon__Put(btn, icon, word);
        btn.setAttribute('aria-label', word);
        Na__DlTip__Attach(btn, typeof help === 'function' ? help : { Title : word, Key : key || '', Help : help || '' });
        btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        btn.addEventListener('click', (ev) => { ev.preventDefault(); onClick(ev); });
        return btn;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Wire a Card Field as One Live Preview, Committed on Blur
    // ------------------------------------------------------------
    function Na__DlAnno__WireField(el, id, key, multiLine) {
        el.dataset.annoField = key;
        let begun = false;
        let start = '';
        el.addEventListener('focus', () => {
            const m = Na__DlAnno__Model();
            const c = m ? Am.Na__DlAnnoModel__Get(m, id) : null;
            if (!m || !c) return;
            start = el.value;
            Am.Na__DlAnnoModel__BeginPreview(m, 'Edit words ' + c.Callout__Number);
            begun = true;
        });
        el.addEventListener('input', () => {
            const m = Na__DlAnno__Model();
            if (!m || !begun) return;
            Am.Na__DlAnnoModel__Preview(m, id, key === 'title' ? { title : el.value } : { body : el.value });
        });
        el.addEventListener('blur', () => {
            const m = Na__DlAnno__Model();
            if (!m || !begun) return;
            begun = false;
            Am.Na__DlAnnoModel__EndPreview(m, true);
        });
        el.addEventListener('keydown', (ev) => {
            ev.stopPropagation();
            if (ev.key === 'Escape') {
                ev.preventDefault();
                const m = Na__DlAnno__Model();
                if (m && begun) { begun = false; Am.Na__DlAnnoModel__EndPreview(m, false); }
                el.value = start;
                el.blur();
            } else if (ev.key === 'Enter' && (!multiLine || ev.ctrlKey || ev.metaKey)) {
                ev.preventDefault();
                el.blur();
            }
        });
        el.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Panel Shows While Its Bar or Its Card Does
    // ------------------------------------------------------------
    function Na__DlAnno__SyncPanel() {
        const st = Na__DlAnno__State;
        if (st.panelEl) st.panelEl.hidden = Boolean(st.barEl && st.barEl.hidden) && Boolean(st.cardEl && st.cardEl.hidden);
    }
    // ------------------------------------------------------------


    // FUNCTION | Show the Selected Annotation's Card (Editable or Read-Only)
    // ------------------------------------------------------------
    // softOnly: refresh the header, status and buttons but leave the fields,
    // so typing keeps its caret.
    function Na__DlAnno__RenderCard(softOnly) {
        const st    = Na__DlAnno__State;
        const card  = st.cardEl;
        const model = Na__DlAnno__Model();
        if (!card) return;
        const c = (model && st.selectedId) ? Am.Na__DlAnnoModel__Get(model, st.selectedId) : null;
        if (!c || Na__DlTools3d__State.calloutsVisible === false) {
            card.hidden = true;
            card.dataset.annoCardFor = '';
            Na__DlAnno__SyncPanel();
            return;
        }
        const editable = Na__DlAnno__IsEditable();
        const same     = card.dataset.annoCardFor === c.Callout__Id && card.dataset.annoCardEditable === String(editable);
        if (softOnly && same) {
            Na__DlAnno__RenderCardSoft(c);
            return;
        }
        if (same && card.contains(document.activeElement)) {
            Na__DlAnno__RenderCardSoft(c);
            return;
        }

        card.innerHTML = '';
        card.hidden = false;
        Na__DlAnno__SyncPanel();
        card.dataset.annoCardFor = c.Callout__Id;
        card.dataset.annoCardEditable = String(editable);
        card.classList.toggle('is-editable', editable);

        const head = Na__DlAnno__El('div', 'na-dl-anno-card__head');
        const num  = Na__DlAnno__El('span', 'na-dl-anno-card__num', String(c.Callout__Number));
        const ttl  = Na__DlAnno__El('span', 'na-dl-anno-card__heading', 'Annotation ' + c.Callout__Number + ' of ' + Am.Na__DlAnnoModel__Count(model));
        const close = Na__DlAnno__IconButton('na-dl-anno-card__close', 'Close', 'Close', 'Esc', 'Deselect this annotation.', () => Na__DlAnno__Select(null));
        head.append(num, ttl, close);
        card.appendChild(head);

        if (!editable) {
            card.appendChild(Na__DlAnno__El('strong', 'na-dl-anno-card__title-text', c.Callout__Title));
            if (c.Callout__Body) card.appendChild(Na__DlAnno__El('p', 'na-dl-anno-card__body-text', c.Callout__Body));
            if (!Na__DlAnno__IsClient() && st.readOnlyNote) card.appendChild(Na__DlAnno__El('div', 'na-dl-anno-card__note', st.readOnlyNote));
            return;
        }

        const title = Na__DlAnno__El('input', 'na-dl-anno-card__title');
        title.type = 'text';
        title.value = c.Callout__Title;
        title.maxLength = Am.Na__DlAnnoModel__TITLE_MAX;
        title.placeholder = 'Title';
        title.setAttribute('aria-label', 'Annotation title');
        Na__DlAnno__WireField(title, c.Callout__Id, 'title', false);

        const body = Na__DlAnno__El('textarea', 'na-dl-anno-card__body');
        body.rows = 3;
        body.value = c.Callout__Body;
        body.maxLength = Am.Na__DlAnnoModel__BODY_MAX;
        body.placeholder = 'Specification note (optional)';
        body.setAttribute('aria-label', 'Annotation note');
        Na__DlAnno__WireField(body, c.Callout__Id, 'body', true);

        const part = Na__DlAnno__El('div', 'na-dl-anno-card__part');
        part.appendChild(Na__DlIcon__Make('Parts', ''));
        part.appendChild(Na__DlAnno__El('span', 'na-dl-anno-card__part-words', ''));

        const row = Na__DlAnno__El('div', 'na-dl-anno-card__row');
        const vis = Na__DlAnno__IconButton('na-dl-anno-card__visible', 'Show', 'Client Visibility', '',
            () => {
                const cur = Am.Na__DlAnnoModel__Get(Na__DlAnno__Model(), c.Callout__Id);
                return cur && cur.Callout__ClientVisible
                    ? { Title : 'Shown on client links', Help : 'Click to keep this annotation for staff only.' }
                    : { Title : 'Staff only', Help : 'Click to show this annotation on client links too.' };
            },
            () => {
                const m = Na__DlAnno__Model();
                const cur = Am.Na__DlAnnoModel__Get(m, c.Callout__Id);
                if (!cur) return;
                Am.Na__DlAnnoModel__Update(m, cur.Callout__Id, { clientVisible : !cur.Callout__ClientVisible },
                    (cur.Callout__ClientVisible ? 'Staff only: annotation ' : 'Show on client links: annotation ') + cur.Callout__Number);
            });
        vis.appendChild(Na__DlAnno__El('span', 'na-dl-anno-card__visible-words', ''));
        const spacer = Na__DlAnno__El('span', 'na-dl-anno-card__spacer');
        const earlier = Na__DlAnno__IconButton('na-dl-anno-card__earlier', 'Decrease', 'Number Down', '', 'Give this annotation the number before.', () => Na__DlAnno__Nudge(c.Callout__Id, -1));
        const later   = Na__DlAnno__IconButton('na-dl-anno-card__later', 'Increase', 'Number Up', '', 'Give this annotation the number after.', () => Na__DlAnno__Nudge(c.Callout__Id, 1));
        const del     = Na__DlAnno__IconButton('na-dl-anno-card__delete', 'Delete', 'Delete Annotation', 'Delete', 'Remove this annotation; the rest renumber. Ctrl+Z brings it back.', () => Na__DlAnno__DeleteSelected());
        row.append(vis, spacer, earlier, later, del);

        const status = Na__DlAnno__El('div', 'na-dl-anno-card__status');
        card.append(title, body, part, row, status);
        Na__DlAnno__RenderCardSoft(c);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Refresh the Parts of the Card That Change Without Typing
    // ------------------------------------------------------------
    function Na__DlAnno__RenderCardSoft(c) {
        const st    = Na__DlAnno__State;
        const card  = st.cardEl;
        const model = Na__DlAnno__Model();
        const q = (sel) => card.querySelector(sel);
        const num = q('.na-dl-anno-card__num');
        if (num) num.textContent = String(c.Callout__Number);
        const heading = q('.na-dl-anno-card__heading');
        if (heading) heading.textContent = 'Annotation ' + c.Callout__Number + ' of ' + Am.Na__DlAnnoModel__Count(model);
        const partWords = q('.na-dl-anno-card__part-words');
        if (partWords) {
            const lbl = Na__DlAnno__NodeLabel(c.Callout__TargetNodeUid);
            partWords.textContent = lbl ? ('On ' + lbl) : 'Not tied to a part';
        }
        const vis = q('.na-dl-anno-card__visible');
        if (vis) {
            vis.classList.toggle('na-dl-btn--active', c.Callout__ClientVisible);
            vis.setAttribute('aria-pressed', c.Callout__ClientVisible ? 'true' : 'false');
            const icon = vis.querySelector('.na-dl-icon');
            const want = c.Callout__ClientVisible ? 'Show' : 'Hide';
            if (icon && icon.getAttribute('data-na-dl-icon') !== want) icon.replaceWith(Na__DlIcon__Make(want, ''));
            const words = vis.querySelector('.na-dl-anno-card__visible-words');
            if (words) words.textContent = c.Callout__ClientVisible ? 'Client links' : 'Staff only';
        }
        const earlier = q('.na-dl-anno-card__earlier');
        const later   = q('.na-dl-anno-card__later');
        if (earlier) earlier.disabled = c.Callout__Number <= 1;
        if (later) later.disabled = c.Callout__Number >= Am.Na__DlAnnoModel__Count(model);
        const status = q('.na-dl-anno-card__status');
        if (status) status.textContent = Na__DlAnno__SaveWords();
        const title = q('.na-dl-anno-card__title');
        if (title && document.activeElement !== title && title.value !== c.Callout__Title) title.value = c.Callout__Title;
        const body = q('.na-dl-anno-card__body');
        if (body && document.activeElement !== body && body.value !== c.Callout__Body) body.value = c.Callout__Body;
    }
    // ------------------------------------------------------------


    // FUNCTION | Move the Selected Annotation One Number Earlier or Later
    // ------------------------------------------------------------
    function Na__DlAnno__Nudge(id, step) {
        const m = Na__DlAnno__Model();
        const c = m ? Am.Na__DlAnnoModel__Get(m, id) : null;
        if (!c) return;
        Am.Na__DlAnnoModel__MoveTo(m, id, c.Callout__Number + step);
    }
    // ------------------------------------------------------------


    // FUNCTION | Delete the Selected Annotation
    // ------------------------------------------------------------
    function Na__DlAnno__DeleteSelected() {
        const st = Na__DlAnno__State;
        const m  = Na__DlAnno__Model();
        if (!m || !st.selectedId || !Na__DlAnno__IsEditable()) return false;
        const gone = st.selectedId;
        st.selectedId = null;
        Am.Na__DlAnnoModel__Remove(m, gone);
        Na__DlApi__ShowToast('Annotation deleted. Ctrl+Z brings it back.');
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Annotation Bar: Add, Undo, Redo, Save, Done (and a Draft to Restore)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Bar Once
    // ------------------------------------------------------------
    function Na__DlAnno__BuildBar() {
        const st  = Na__DlAnno__State;
        const bar = st.barEl;
        bar.innerHTML = '';

        const main = Na__DlAnno__El('div', 'na-dl-anno-bar__main');
        const label = Na__DlAnno__El('span', 'na-dl-anno-bar__label', 'Annotations');
        const add  = Na__DlAnno__IconButton('na-dl-anno-bar__add', 'PlaceCallout', 'Add Annotation', 'N', 'Click a part to drop the leader, then type its title.',
            () => { if (st.armed) Na__DlAnno__Disarm(); else Na__DlAnno__ArmAdd(); });
        const undo = Na__DlAnno__IconButton('na-dl-anno-bar__undo', 'Undo', 'Undo', 'Ctrl+Z',
            () => ({ Title : 'Undo', Key : 'Ctrl+Z', Help : Am.Na__DlAnnoModel__UndoLabel(Na__DlAnno__Model() || { undoStack : [] }) || 'Nothing to undo.' }),
            () => Na__DlAnno__Undo());
        const redo = Na__DlAnno__IconButton('na-dl-anno-bar__redo', 'Redo', 'Redo', 'Ctrl+Y',
            () => ({ Title : 'Redo', Key : 'Ctrl+Y', Help : Am.Na__DlAnnoModel__RedoLabel(Na__DlAnno__Model() || { redoStack : [] }) || 'Nothing to redo.' }),
            () => Na__DlAnno__Redo());
        const status = Na__DlAnno__El('span', 'na-dl-anno-bar__status');
        status.setAttribute('aria-live', 'polite');

        const save = Na__DlAnno__El('button', 'na-dl-btn na-dl-anno-bar__save');
        save.type = 'button';
        save.appendChild(Na__DlIcon__Make('SaveStandard', ''));
        save.appendChild(Na__DlAnno__El('span', 'na-dl-anno-bar__save-words', 'Save Annotations'));
        Na__DlTip__Attach(save, { Title : 'Save Annotations', Key : 'Ctrl+S', Help : 'Write these annotations into the standard. Save Standard saves them too.' });
        save.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        save.addEventListener('click', () => { if (st.session) Na__DlAnno__SaveNow(st.session); });

        const done = Na__DlAnno__IconButton('na-dl-anno-bar__done', 'Close', 'Done', 'Esc', 'Finish annotating. Unsaved changes stay until you save or leave.',
            () => { Na__DlAnno__Disarm(); Na__DlAnno__Select(null); });
        const top = Na__DlAnno__El('div', 'na-dl-anno-bar__top');
        top.append(label, status);
        main.append(add, undo, redo, Na__DlAnno__El('span', 'na-dl-anno-bar__spacer'), save, done);

        const draft = Na__DlAnno__El('div', 'na-dl-anno-bar__draft');
        const dWords = Na__DlAnno__El('span', 'na-dl-anno-bar__draft-words', '');
        const restore = Na__DlAnno__El('button', 'na-dl-btn na-dl-btn--primary na-dl-anno-bar__restore');
        restore.type = 'button';
        restore.appendChild(Na__DlIcon__Make('Restore', ''));
        restore.appendChild(Na__DlAnno__El('span', '', 'Restore'));
        Na__DlTip__Attach(restore, { Title : 'Restore Draft', Help : 'Bring back the annotation edits that were not saved. Ctrl+Z undoes it.' });
        restore.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        restore.addEventListener('click', () => Na__DlAnno__RestoreDraft());
        const discard = Na__DlAnno__IconButton('na-dl-anno-bar__discard', 'Delete', 'Discard Draft', '', 'Forget the unsaved edits and keep the saved annotations.',
            () => Na__DlAnno__DiscardDraft());
        draft.append(dWords, restore, discard);
        draft.hidden = true;

        bar.append(top, main, draft);
    }
    // ------------------------------------------------------------


    // FUNCTION | Show the Bar While Annotating, Refresh Its States
    // ------------------------------------------------------------
    function Na__DlAnno__RenderBar() {
        const st  = Na__DlAnno__State;
        const bar = st.barEl;
        if (!bar) return;
        const s = st.session;
        const m = Na__DlAnno__Model();
        const unsaved = Na__DlAnno__IsUnsaved(s);
        const offer   = Boolean(s && s.offerDraft);
        const busy    = Boolean(s && (s.saving || s.error || unsaved));
        const show = Na__DlAnno__IsEditable() && Na__DlAnno__InViewer() && (st.armed || st.selectedId || busy || offer);
        bar.hidden = !show;
        Na__DlAnno__SyncPanel();
        if (!show) return;

        const q = (sel) => bar.querySelector(sel);
        const add = q('.na-dl-anno-bar__add');
        if (add) {
            add.classList.toggle('na-dl-btn--active', st.armed);
            add.setAttribute('aria-pressed', st.armed ? 'true' : 'false');
        }
        const undo = q('.na-dl-anno-bar__undo');
        const redo = q('.na-dl-anno-bar__redo');
        if (undo) undo.disabled = !(m && Am.Na__DlAnnoModel__CanUndo(m));
        if (redo) redo.disabled = !(m && Am.Na__DlAnnoModel__CanRedo(m));
        const status = q('.na-dl-anno-bar__status');
        if (status) {
            status.textContent = Na__DlAnno__SaveWords();
            status.dataset.saveState = Na__DlAnno__SaveState();
        }
        const save = q('.na-dl-anno-bar__save');
        if (save) {
            const can = Boolean(s && !s.saving && (unsaved || s.error));
            save.disabled = !can;
            save.classList.toggle('na-dl-btn--primary', can);
        }
        const draft = q('.na-dl-anno-bar__draft');
        if (draft) {
            draft.hidden = !offer;
            const words = q('.na-dl-anno-bar__draft-words');
            if (words && offer) {
                const when = new Date(s.offerDraft.Draft__SavedAt);
                const n = (s.offerDraft.Draft__Callouts || []).length;
                words.textContent = 'Unsaved draft from ' + (Number.isNaN(when.getTime()) ? 'earlier' : Na__DlAnno__TimeWords(when))
                    + ' (' + n + ' annotation' + (n === 1 ? '' : 's') + ')';
            }
        }
    }
    // ------------------------------------------------------------


    function Na__DlAnno__Undo() {
        const m = Na__DlAnno__Model();
        if (!m || !Na__DlAnno__IsEditable() || !Am.Na__DlAnnoModel__CanUndo(m)) return null;
        const label = Am.Na__DlAnnoModel__Undo(m);
        if (label) Na__DlApi__ShowToast('Undone: ' + label + '.');
        return label;
    }

    function Na__DlAnno__Redo() {
        const m = Na__DlAnno__Model();
        if (!m || !Na__DlAnno__IsEditable() || !Am.Na__DlAnnoModel__CanRedo(m)) return null;
        const label = Am.Na__DlAnnoModel__Redo(m);
        if (label) Na__DlApi__ShowToast('Redone: ' + label + '.');
        return label;
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Deliberate Save Through the App's Own Route, and the Recovery Draft
// -----------------------------------------------------------------------------

    function Na__DlAnno__SaveState() {
        const s = Na__DlAnno__State.session;
        if (!s) return 'idle';
        if (s.saving) return 'saving';
        if (s.error) return 'error';
        if (Na__DlAnno__IsUnsaved(s)) return 'unsaved';
        return s.lastSavedAt ? 'saved' : 'idle';
    }

    function Na__DlAnno__SaveWords() {
        const s = Na__DlAnno__State.session;
        switch (Na__DlAnno__SaveState()) {
            case 'saving'  : return 'Saving';
            case 'error'   : return 'Not saved: try again';
            case 'unsaved' : return 'Unsaved changes';
            case 'saved'   : return 'Saved ' + Na__DlAnno__TimeWords(s.lastSavedAt);
            default        : return 'No changes';
        }
    }

    // FUNCTION | Save Annotations: Fresh Record, Only the Callouts Replaced, Posted
    // ------------------------------------------------------------
    async function Na__DlAnno__SaveNow(session) {
        const st = Na__DlAnno__State;
        if (!session || session.saving) return false;
        if (session === st.session) {
            Na__DlAnno__CommitActiveField();                                    // <-- Words still in a field are part of the save
            if (st.drag) Na__DlAnno__CancelDrag();
        }
        if (!Na__DlAnno__IsUnsaved(session) && !session.error) return true;

        session.saving = true;
        const list = Am.Na__DlAnnoModel__ToRecord(session.model);
        const json = JSON.stringify(list);
        Na__DlAnno__RenderBar();
        Na__DlAnno__RenderCard(true);
        try {
            const fresh  = await Na__DlApi__RequestJson('library/bundle/' + encodeURIComponent(session.valeId));
            const record = fresh && fresh.record;
            if (!record || typeof record !== 'object') throw new Error('The record could not be read back before saving.');
            delete record._HydratedAssemblies;
            record.DetailAssembly__Record__Callouts = list;
            await Na__DlApi__RequestJson('library/item/' + encodeURIComponent(session.valeId), {
                method : 'POST',
                body   : { record : record }
            });
            session.savedJson   = json;
            session.lastSavedAt = new Date();
            session.error       = '';
            Am.Na__DlAnnoModel__MarkSaved(session.model);
            if (!Na__DlAnno__IsUnsaved(session)) Na__DlAnno__ClearDraft(session.valeId);
            Na__DlApi__ShowToast('Saved ' + list.length + ' annotation' + (list.length === 1 ? '' : 's') + ' on ' + session.valeId + '.');
        } catch (err) {
            session.error = (err && err.message) || 'Save failed';
            Na__DlAnno__WriteDraft(session);
            Na__DlApi__ShowToast('Annotations not saved: ' + session.error + '. They are kept as a draft.', true);
        } finally {
            session.saving = false;
            if (session === st.session) {
                Na__DlAnno__RenderBar();
                Na__DlAnno__RenderCard(true);
            }
        }
        return !session.error;
    }
    // ------------------------------------------------------------


    // FUNCTION | Save Standard Posted the Record (With These Callouts): Note It
    // ------------------------------------------------------------
    // Called by 70__Feature__AuthoringStudio after its save succeeds, with the
    // callouts array it posted.
    function Na__DlAnno__NoteRecordSaved(valeId, postedCallouts) {
        const s = Na__DlAnno__State.session;
        if (!s || s.valeId !== valeId || !Array.isArray(postedCallouts)) return;
        s.savedJson   = JSON.stringify(Am.Na__DlAnnoModel__ToRecord(Am.Na__DlAnnoModel__Create(postedCallouts)));
        s.lastSavedAt = new Date();
        s.error       = '';
        if (!Na__DlAnno__IsUnsaved(s)) {
            Am.Na__DlAnnoModel__MarkSaved(s.model);
            Na__DlAnno__ClearDraft(valeId);
        } else {
            Na__DlAnno__WriteDraft(s);
        }
        Na__DlAnno__RenderBar();
        Na__DlAnno__RenderCard(true);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTIONS | The Recovery Draft (localStorage, One per Detail)
    // ------------------------------------------------------------
    function Na__DlAnno__ReadDraft(valeId) {
        try {
            const raw = window.localStorage.getItem(Na__DlAnno__DRAFT_PREFIX + valeId);
            const d = raw ? JSON.parse(raw) : null;
            return (d && Array.isArray(d.Draft__Callouts)) ? d : null;
        } catch (err) {
            return null;
        }
    }

    function Na__DlAnno__WriteDraft(session) {
        if (!session || !session.valeId) return;
        if (!Na__DlAnno__IsUnsaved(session)) { Na__DlAnno__ClearDraft(session.valeId); return; }
        try {
            window.localStorage.setItem(Na__DlAnno__DRAFT_PREFIX + session.valeId, JSON.stringify({
                Draft__SavedAt  : new Date().toISOString(),
                Draft__Callouts : Am.Na__DlAnnoModel__ToRecord(session.model)
            }));
        } catch (err) { /* storage full or blocked: the unload warning still guards */ }
    }

    function Na__DlAnno__ClearDraft(valeId) {
        try { window.localStorage.removeItem(Na__DlAnno__DRAFT_PREFIX + valeId); } catch (err) { /* blocked */ }
    }

    function Na__DlAnno__RestoreDraft() {
        const s = Na__DlAnno__State.session;
        if (!s || !s.offerDraft || !Na__DlAnno__IsEditable()) return false;
        const d = s.offerDraft;
        s.offerDraft = null;
        const when = new Date(d.Draft__SavedAt);
        Am.Na__DlAnnoModel__ReplaceAll(s.model, d.Draft__Callouts,
            'Restore draft' + (Number.isNaN(when.getTime()) ? '' : ' from ' + Na__DlAnno__TimeWords(when)));
        Na__DlAnno__RenderBar();
        Na__DlApi__ShowToast('Draft restored: Save Annotations to keep it.');
        return true;
    }

    function Na__DlAnno__DiscardDraft() {
        const s = Na__DlAnno__State.session;
        if (!s || !s.offerDraft) return false;
        s.offerDraft = null;
        Na__DlAnno__ClearDraft(s.valeId);
        Na__DlAnno__RenderBar();
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Keys
// -----------------------------------------------------------------------------

    // FUNCTION | Annotation Keys: N, Esc, Delete, Enter, Tab, Ctrl+Z, Ctrl+Y, Ctrl+S
    // ------------------------------------------------------------
    function Na__DlAnno__OnKey(ev) {
        const st  = Na__DlAnno__State;
        const tgt = ev.target;
        const tag = (tgt && tgt.tagName) ? tgt.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || (tgt && tgt.isContentEditable)) return;
        if (!Na__DlAnno__InViewer() || !st.session) return;
        const editable = Na__DlAnno__IsEditable();
        const ctrl = ev.ctrlKey || ev.metaKey;
        const k = ev.key;

        if (k === 'Escape') {
            if (Na__DlAnno__CancelDrag()) return;
            if (st.armed) { Na__DlAnno__Disarm(); return; }
            if (st.selectedId) Na__DlAnno__Select(null);
            return;
        }
        if (!ctrl && !ev.altKey && (k === 'n' || k === 'N')) {
            if (!editable) return;
            ev.preventDefault();
            if (st.armed) Na__DlAnno__Disarm(); else Na__DlAnno__ArmAdd();
            return;
        }
        if (ctrl && !ev.altKey && (k === 's' || k === 'S')) {
            if (!editable || !(Na__DlAnno__IsUnsaved(st.session) || st.session.error)) return;
            ev.preventDefault();
            Na__DlAnno__SaveNow(st.session);
            return;
        }
        if (ctrl && !ev.altKey && (k === 'z' || k === 'Z') && !ev.shiftKey) {
            if (!editable) return;
            ev.preventDefault();
            Na__DlAnno__Undo();
            return;
        }
        if (ctrl && !ev.altKey && ((k === 'y' || k === 'Y') || ((k === 'z' || k === 'Z') && ev.shiftKey))) {
            if (!editable) return;
            ev.preventDefault();
            Na__DlAnno__Redo();
            return;
        }
        if (!st.selectedId) return;
        if ((k === 'Delete' || k === 'Backspace') && editable) {
            ev.preventDefault();
            Na__DlAnno__DeleteSelected();
        } else if (k === 'Enter' && editable) {
            ev.preventDefault();
            Na__DlAnno__StartInlineEdit(st.selectedId, false);
        } else if (k === 'Tab') {
            const items = Na__DlAnno__DrawnItems();
            const at = items.findIndex((c) => c.Callout__Id === st.selectedId);
            if (at < 0 || items.length < 2) return;
            ev.preventDefault();
            const next = items[(at + (ev.shiftKey ? -1 : 1) + items.length) % items.length];
            Na__DlAnno__Select(next.Callout__Id);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | MCP Bridge (Where Things Are; Never Does the Action)
// -----------------------------------------------------------------------------

    // FUNCTION | A Visible Pixel on a Part (by Node__Uid, Node__RefValeId or Label)
    // ------------------------------------------------------------
    function Na__DlAnno__PartPixel(key) {
        const ctx = Na__DlAnno__State.sceneCtx;
        if (!ctx || !ctx.nodeMap || !key) return null;
        const want = String(key).trim();
        const low  = want.toLowerCase();
        const entries = [];
        ctx.nodeMap.forEach((e) => { if (e.uid === want) entries.push(e); });
        ctx.nodeMap.forEach((e) => { if (e.uid !== want && e.refValeId === want) entries.push(e); });
        ctx.nodeMap.forEach((e) => { if (e.uid !== want && e.refValeId !== want && String(e.label || '').toLowerCase() === low) entries.push(e); });

        const cr = Na__DlAnno__CanvasRect();
        const inside = (e, obj) => { const n = Na__DlAnno__NodeEntryOf(obj); let o = n; while (o) { if (o.uid === e.uid) return true; o = o.parentUid ? ctx.nodeMap.get(o.parentUid) : null; } return false; };
        for (const e of entries) {
            const box = new THREE.Box3().setFromObject(e.object3d);
            if (box.isEmpty()) continue;
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (let i = 0; i < 8; i++) {
                const p = Na__DlAnno__Project(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
                if (!p) continue;
                minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
                minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
            }
            if (!Number.isFinite(minX)) continue;
            minX = Math.max(4, minX); minY = Math.max(4, minY);
            maxX = Math.min(cr.width - 4, maxX); maxY = Math.min(cr.height - 4, maxY);
            const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5;
            const found = [];
            const N = 9;
            for (let ix = 0; ix < N; ix++) {
                for (let iy = 0; iy < N; iy++) {
                    const x = minX + (maxX - minX) * (ix + 0.5) / N;
                    const y = minY + (maxY - minY) * (iy + 0.5) / N;
                    const hit = Na__DlAnno__Pick(cr.left + x, cr.top + y);
                    if (!hit || !inside(e, hit.object)) continue;
                    const under = document.elementFromPoint(cr.left + x, cr.top + y);
                    if (under !== Na__DlAnno__State.canvasEl) continue;           // <-- Not under a bubble, the card or a panel
                    found.push({ x, y, d : Math.hypot(x - cx, y - cy) });
                }
            }
            if (!found.length) continue;
            found.sort((a, b) => a.d - b.d);
            return { x : cr.left + found[0].x, y : cr.top + found[0].y, uid : e.uid, label : e.label };
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | An Empty Spot on the Stage (No Part, No Bubble)
    // ------------------------------------------------------------
    function Na__DlAnno__EmptyPixel() {
        const cr = Na__DlAnno__CanvasRect();
        for (let iy = 1; iy < 10; iy++) {
            for (let ix = 1; ix < 14; ix++) {
                const x = cr.left + cr.width * ix / 14;
                const y = cr.top + cr.height * iy / 10;
                if (document.elementFromPoint(x, y) !== Na__DlAnno__State.canvasEl) continue;
                if (!Na__DlAnno__Pick(x, y)) return { x, y };
            }
        }
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Everything a Test Needs to Know
    // ------------------------------------------------------------
    function Na__DlAnno__GetState() {
        const st = Na__DlAnno__State;
        const m  = Na__DlAnno__Model();
        const s  = st.session;
        const editable = Na__DlAnno__IsEditable();
        return {
            version        : Na__DlAnno__VERSION,
            valeId         : s ? s.valeId : null,
            editable       : editable,
            readOnlyReason : st.readOnlyNote,
            armed          : st.armed,
            selectedId     : st.selectedId,
            editingId      : st.editingId,
            editingFocused : Boolean(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.annoField === 'inline'),
            pendingAddId   : st.pendingAddId,
            dragging       : st.drag ? st.drag.kind : null,
            calloutsShown  : Na__DlTools3d__State.calloutsVisible !== false,
            count          : m ? Am.Na__DlAnnoModel__Count(m) : 0,
            canUndo        : m ? Am.Na__DlAnnoModel__CanUndo(m) : false,
            canRedo        : m ? Am.Na__DlAnnoModel__CanRedo(m) : false,
            undoLabel      : m ? Am.Na__DlAnnoModel__UndoLabel(m) : '',
            redoLabel      : m ? Am.Na__DlAnnoModel__RedoLabel(m) : '',
            dirty          : Na__DlAnno__IsUnsaved(s),
            draftOffered   : Boolean(s && s.offerDraft),
            save           : {
                state       : Na__DlAnno__SaveState(),
                words       : Na__DlAnno__SaveWords(),
                lastSavedAt : s && s.lastSavedAt ? s.lastSavedAt.toISOString() : null,
                error       : s ? s.error : ''
            },
            barShown       : Boolean(st.barEl && !st.barEl.hidden),
            cardShown      : Boolean(st.cardEl && !st.cardEl.hidden),
            items          : Na__DlAnno__DrawnItems().map((c) => {
                const scr = st.screen.get(c.Callout__Id) || { visible : false, bubble : null, anchor : null };
                return {
                    id            : c.Callout__Id,
                    number        : c.Callout__Number,
                    title         : c.Callout__Title,
                    body          : c.Callout__Body,
                    anchorSuMm    : c.Callout__AnchorSuMm,
                    offsetSuMm    : c.Callout__OffsetSuMm,
                    targetNodeUid : c.Callout__TargetNodeUid,
                    targetLabel   : Na__DlAnno__NodeLabel(c.Callout__TargetNodeUid),
                    clientVisible : c.Callout__ClientVisible,
                    screen        : scr
                };
            })
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialise
// -----------------------------------------------------------------------------

    // FUNCTION | Build the Layers Once and Wire Pointer, Keys, Save and the Bridge
    // ------------------------------------------------------------
    // opts: { stageEl, canvasEl, getContext () -> { canAuthor, isClientLink, activeDemoId }, onToolChanged }
    function Na__DlAnno__Initialize(opts) {
        const st = Na__DlAnno__State;
        if (st.initialised) return;
        const o = opts || {};
        st.canvasEl      = o.canvasEl || document.getElementById('renderCanvas');
        st.stageEl       = o.stageEl || (st.canvasEl ? st.canvasEl.parentElement : null);
        st.getContext    = o.getContext || null;
        st.onToolChanged = o.onToolChanged || null;
        if (!st.canvasEl || !st.stageEl) return;

        if (!document.querySelector('link[data-na-dl-styles="annotations"]')) {
            const link = document.createElement('link');
            link.rel  = 'stylesheet';
            link.href = Na__DlAnno__STYLES_URL.href;
            link.setAttribute('data-na-dl-styles', 'annotations');
            document.head.appendChild(link);
        }

        st.svgEl = document.createElementNS(Na__DlAnno__SVG_NS, 'svg');
        st.svgEl.setAttribute('class', 'na-dl-anno-leaders');
        st.svgEl.setAttribute('aria-hidden', 'true');
        st.layerEl = Na__DlAnno__El('div', 'na-dl-anno-layer');
        st.ghostEl = Na__DlAnno__El('div', 'na-dl-anno-ghost');
        st.ghostEl.hidden = true;
        st.hintEl  = Na__DlAnno__El('div', 'na-dl-anno-hint');
        st.hintEl.hidden = true;
        st.cardEl  = Na__DlAnno__El('div', 'na-dl-anno-card');
        st.cardEl.hidden = true;
        st.cardEl.setAttribute('role', 'dialog');
        st.cardEl.setAttribute('aria-label', 'Annotation');
        st.barEl   = Na__DlAnno__El('div', 'na-dl-anno-bar');
        st.barEl.hidden = true;
        st.barEl.setAttribute('role', 'toolbar');
        st.barEl.setAttribute('aria-label', 'Annotations');
        st.panelEl = Na__DlAnno__El('div', 'na-dl-anno-panel');
        st.panelEl.hidden = true;
        st.panelEl.append(st.barEl, st.cardEl);
        st.stageEl.append(st.svgEl, st.layerEl, st.ghostEl, st.hintEl, st.panelEl);
        Na__DlAnno__BuildBar();
        [st.cardEl, st.barEl].forEach((el) => el.addEventListener('pointerdown', (ev) => ev.stopPropagation()));

        // Hand-over from the section tools: they bind scenes and toggle callouts, we draw them
        Na__DlTools3d__State.calloutRenderer = {
            rebuild : (sceneCtx) => {
                if (sceneCtx !== undefined && sceneCtx !== Na__DlAnno__State.sceneCtx) Na__DlAnno__BindScene(sceneCtx);
                else {
                    if (Na__DlTools3d__State.calloutsVisible === false) { Na__DlAnno__Disarm(); Na__DlAnno__Select(null); }
                    Na__DlAnno__RebuildDom();
                    Na__DlAnno__RenderCard();
                    Na__DlAnno__RenderBar();
                }
            },
            version : Na__DlAnno__VERSION
        };

        Na__DlEngine__State.afterDrawHooks.add(() => Na__DlAnno__Render());

        st.canvasEl.addEventListener('pointermove', Na__DlAnno__OnCanvasMove);
        st.canvasEl.addEventListener('pointerdown', Na__DlAnno__OnCanvasDown);
        st.canvasEl.addEventListener('pointerup', Na__DlAnno__OnCanvasUp);
        st.canvasEl.addEventListener('pointerleave', () => {
            if (st.ghostEl) st.ghostEl.hidden = true;
            if (!st.drag) Na__DlAnno__Hint('', 0, 0);
        });
        window.addEventListener('keydown', Na__DlAnno__OnKey);
        window.addEventListener('beforeunload', (ev) => {
            const s = st.session;
            if (s && (s.saving || s.error || Na__DlAnno__IsUnsaved(s))) {
                Na__DlAnno__WriteDraft(s);                                      // <-- Kept even if the person leaves anyway
                ev.preventDefault();
                ev.returnValue = '';
            }
        });

        window.__Na__DetailLibrary__AnnotationsBridge = {
            version    : Na__DlAnno__VERSION,
            getState   : () => Na__DlAnno__GetState(),
            partPixel  : (key) => Na__DlAnno__PartPixel(key),
            partAt     : (x, y) => { const h = Na__DlAnno__Pick(x, y); return h ? { uid : h.entry.uid, label : h.entry.label } : null; },
            parts      : () => {
                const ctx = Na__DlAnno__State.sceneCtx;
                const out = [];
                if (ctx && ctx.nodeMap) ctx.nodeMap.forEach((e) => { if (e.refValeId) out.push({ uid : e.uid, label : e.label, refValeId : e.refValeId, parentUid : e.parentUid }); });
                return out;
            },
            emptyPixel : () => Na__DlAnno__EmptyPixel()
        };
        st.initialised = true;

        if (Na__DlTools3d__State.sceneCtx) Na__DlAnno__BindScene(Na__DlTools3d__State.sceneCtx);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlAnno__VERSION,
        Na__DlAnno__State,
        Na__DlAnno__Initialize,
        Na__DlAnno__BindScene,
        Na__DlAnno__ArmAdd,
        Na__DlAnno__Disarm,
        Na__DlAnno__Select,
        Na__DlAnno__Undo,
        Na__DlAnno__Redo,
        Na__DlAnno__SaveNow,
        Na__DlAnno__NoteRecordSaved,
        Na__DlAnno__GetState
    };

// endregion -------------------------------------------------------------------
