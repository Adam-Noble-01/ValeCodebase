// =============================================================================
// VALEVISION DETAIL LIBRARY - ASSEMBLY OUTLINER (THE TREE, IN ITS OWN WINDOW)
// =============================================================================
//
// FILE       : Na__DetailLibrary__AssemblyOutliner__.js
// NAMESPACE  : Na__DlOutliner
// MODULE     : AssemblyOutliner - Shell: Window and Dock, Keys, Selection,
//              Hide and Frame, Copy Details and the Right-Click Menu
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Every part of the open detail as a tree, synced two-way with
//              the 3D scene, in a window of its own on another screen (or
//              docked on the stage), to find, select, hide, frame, audit and
//              copy any part (Decision D10)
// CREATED    : 01-Dec-2026
//
// DESCRIPTION:
// - Adam, 08-Dec-2026: "In Vale Detail viewer the tree view is too small /
//   Instead make it a pop out window like Vale Vision has with its dev menu /
//   then work on creating a better tree menu and features , reference the
//   TrueVision 3d scene inspector window".
// - THE WINDOW is ValeVision 3D's own pop-out (its dev menu's), loaded over
//   the engine seam (10__System__EngineHost/..._PopOutWindow__.js): the
//   outliner's one element is MOVED into it, so every listener stays here.
//   Pop Out and Dock swap its home; the last choice is kept (the window by
//   default); the window opens where it was left.
// - "when menu is open animations stop otherwise yiy cant selkect items":
//   while the outliner is open, a click on a part in 3D selects it and never
//   opens or shuts it, and anything moving stops (Kinematics pick only).
// - "arrows up/down select through the menu and left/right arrows move
//   through the nesting": Up and Down select the row above or below; Right
//   unfolds a branch and steps into its first part; Left steps out to the
//   parent and folds it. The same arrows work on the 3D stage while the
//   outliner is open.
// - "a copy feature ... create a custom right click menu": right-click a row,
//   or a part in 3D, for Copy Details (ready for a bug report), Copy as
//   JSON, the Vale ID, UID, name, path or branch, and the part's actions.
// - Nothing here writes the Object Library: hiding and selecting live in
//   this browser only.
//
// INTEGRATION:
// - Main (Na__DetailLibrary__Main__.js) initialises it with the outliner's
//   element (#naDlOutlinerDrawer) and the hooks below, binds each scene and
//   forwards the stage's arrow keys. The MCP bridge reads GetSnapshot and
//   drives Command.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.12 (the Assembly Outliner window)
// - Rebuilt from the left-to-right columns into a tree after the Scene
//   Inspector: a pop-out window or a tall docked panel, search, group by
//   Vale ID, material or tier, eyes, Isolate, Ghost, Frame, a Selection pane
//   with every detail of the part, the arrow keys, pick only in 3D, and the
//   right-click menu with Copy Details. Split into Model, Tree, Details and
//   ContextMenu files beside this one.
//
// 02-Dec-2026 - Detail Library v0.5.1 (the UI upgrade)
// - The outliner bar has its icon in front of its title and the SSOT audit
//   chip its seal; Show All and Hide are icon buttons with tips; each row's
//   tier badge shows its Object Library glyph in its colour.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    import * as THREE from 'three';
    import { Na__DlIcon__Make } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
    import { Na__DlTip__Attach, Na__DlTip__Set, Na__DlTip__Hide, Na__DlTip__Info } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';
    import { Na__DlCoords__MetresToThreeMm } from '../04__MathUtils/Na__DetailLibrary__Coords__.js';
    import {
        Na__DlEngine__State,
        Na__DlEngine__RequestRender,
        Na__DlEngine__ZoomExtents,
        Na__DlEngine__AnimateCameraToScene
    } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__.js';
    import {
        Na__DlPopOutHost__Open,
        Na__DlPopOutHost__Close,
        Na__DlPopOutHost__IsOpen,
        Na__DlPopOutHost__GetWindow,
        Na__DlPopOutHost__Icon
    } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__PopOutWindow__.js';
    import {
        Na__DlKinematics__SetPickOnly,
        Na__DlKinematics__IsPickOnly,
        Na__DlKinematics__PickNodeAtClient,
        Na__DlKinematics__HidePrompt,
        Na__DlKinematics__GetSnapshot
    } from '../25__System__DetailKinematics/Na__DetailLibrary__Kinematics__.js';
    import { Na__DlInspector__OpenViews2dModal } from '../30__System__ViewerTools/Na__DetailLibrary__InspectorAndViews2d__.js';
    import {
        Na__DlAotModel__GROUP_MODES,
        Na__DlAotModel__Build,
        Na__DlAotModel__Ancestors,
        Na__DlAotModel__Descendants,
        Na__DlAotModel__PathText,
        Na__DlAotModel__Describe,
        Na__DlAotModel__DetailsText,
        Na__DlAotModel__DetailsJson,
        Na__DlAotModel__BranchText,
        Na__DlAotModel__ListText
    } from './Na__DetailLibrary__AssemblyOutliner__Model__.js';
    import {
        Na__DlAotTree__ComputeRows,
        Na__DlAotTree__Render,
        Na__DlAotTree__MarkSelected,
        Na__DlAotTree__RowDomId
    } from './Na__DetailLibrary__AssemblyOutliner__Tree__.js';
    import {
        Na__DlAotDetails__RenderPart,
        Na__DlAotDetails__RenderGroup,
        Na__DlAotDetails__RenderOverview
    } from './Na__DetailLibrary__AssemblyOutliner__Details__.js';
    import {
        Na__DlAotMenu__Open,
        Na__DlAotMenu__Close,
        Na__DlAotMenu__IsOpen,
        Na__DlAotMenu__CopyText,
        Na__DlAotMenu__Toast
    } from './Na__DetailLibrary__AssemblyOutliner__ContextMenu__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | The Window, the Stored Choices and the Sizes
    // ------------------------------------------------------------
    const Na__DlOutliner__WINDOW_KEY      = 'DetailLibrary__AssemblyOutliner';  // <-- ValeVision's pop-out keeps its bounds under this key
    const Na__DlOutliner__STORE_PREFIX    = 'DetailLibrary__AssemblyOutliner__';
    const Na__DlOutliner__WINDOW_W_PX     = 520;
    const Na__DlOutliner__DOCK_W_PX       = 420;
    const Na__DlOutliner__DOCK_W_MIN_PX   = 320;
    const Na__DlOutliner__DOCK_W_MAX_PX   = 760;
    const Na__DlOutliner__DETAILS_H_PX    = 280;
    const Na__DlOutliner__DETAILS_MIN_PX  = 96;
    const Na__DlOutliner__TREE_MIN_PX     = 120;
    const Na__DlOutliner__CLICK_SLOP_PX   = 6;                                  // <-- A right press that moved further was a pan, not a click
    const Na__DlOutliner__INFO_TEXT       = 'Every part of this detail as a tree. Click a part, or use Up and Down to step through and Right and Left to go into and out of each assembly; the part lights up in 3D. While this is open, a click on a part in 3D selects it instead of opening it, and anything moving stops. Right-click a part, here or in 3D, to copy its details for a bug report. Keys: F frame, H hide (Shift+H show all), I isolate, G ghost, Ctrl+C copy details, Ctrl+F find, * unfold a branch.';
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Two Small Icons the Icon Sets Do Not Draw (24 unit, the Scene Inspector's line)
    // ------------------------------------------------------------
    const Na__DlOutliner__LOCAL_ICONS = {
        UnfoldAll : '<path d="M7 6l5 5 5-5"/><path d="M7 13l5 5 5-5"/>',
        FoldAll   : '<path d="M7 18l5-5 5 5"/><path d="M7 11l5-5 5 5"/>'
    };
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Outliner
    // ------------------------------------------------------------
    const Na__DlOutliner__State = {
        rootEl        : null,                                                   // <-- The one element, moved between the stage and the window
        dockParent    : null,
        dockNext      : null,
        parts         : {},                                                     // <-- The built elements by name
        onSelectNode  : null,
        options       : {},
        sceneCtx      : null,
        model         : null,
        detailId      : '',
        open          : false,
        home          : 'docked',                                               // <-- Where it is now: 'docked' | 'window'
        dockAfterClose: false,
        dirty         : true,                                                   // <-- Changed while closed: render on opening
        rows          : [],
        selectedId    : null,
        expanded      : new Set(),
        hidden        : new Set(),
        query         : '',
        groupBy       : 'tree',
        detailsPx     : Na__DlOutliner__DETAILS_H_PX,
        dockWidthPx   : Na__DlOutliner__DOCK_W_PX,
        stageWired    : false,
        rightDown     : null
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Stored Choices (This Browser Only)
    // ------------------------------------------------------------
    function Na__DlOutliner__Read(name, fallback) {
        try {
            const raw = window.localStorage.getItem(Na__DlOutliner__STORE_PREFIX + name);
            return raw === null ? fallback : raw;
        } catch (error) {
            return fallback;
        }
    }

    function Na__DlOutliner__Write(name, value) {
        try { window.localStorage.setItem(Na__DlOutliner__STORE_PREFIX + name, String(value)); } catch (error) { /* forgets, still works */ }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Element in the Outliner's Own Document
    // ------------------------------------------------------------
    function Na__DlOutliner__El(tag, className) {
        const doc = (Na__DlOutliner__State.rootEl && Na__DlOutliner__State.rootEl.ownerDocument) || document;
        const el  = doc.createElement(tag);
        if (className) el.className = className;
        return el;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Local Icon as an SVG String
    // ------------------------------------------------------------
    function Na__DlOutliner__LocalIcon(name, size) {
        const s = Number(size) || 16;
        return '<svg class="na-si-icon" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"'
            + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (Na__DlOutliner__LOCAL_ICONS[name] || '') + '</svg>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Head or Toolbar Icon Button With Its Tip
    // ------------------------------------------------------------
    function Na__DlOutliner__ToolButton(svgHtml, title, key, help, onClick) {
        const b = Na__DlOutliner__El('button', 'na-dl-aot-btn');
        b.type = 'button';
        b.innerHTML = svgHtml;
        b.setAttribute('aria-label', title);
        Na__DlTip__Attach(b, { Title : title, Key : key || '', Help : help || '' });
        b.addEventListener('click', (event) => { event.stopPropagation(); onClick(event); });
        return b;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Window an Element Is In
    // ------------------------------------------------------------
    function Na__DlOutliner__ViewOf(el) {
        const doc = el && el.ownerDocument;
        return (doc && doc.defaultView) || window;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Page in a Client's Link? (Staff Tools Stay Hidden)
    // ------------------------------------------------------------
    function Na__DlOutliner__IsClientMode() {
        return document.documentElement.classList.contains('na-client-mode');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Row by Its Id, and Its Index
    // ------------------------------------------------------------
    function Na__DlOutliner__RowIndex(id) {
        const rows = Na__DlOutliner__State.rows;
        for (let i = 0; i < rows.length; i++) if (rows[i].id === id) return i;
        return -1;
    }

    function Na__DlOutliner__Row(id) {
        const i = Na__DlOutliner__RowIndex(id);
        return i >= 0 ? Na__DlOutliner__State.rows[i] : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is an Id a Group-By Row?
    // ------------------------------------------------------------
    function Na__DlOutliner__IsGroupId(id) {
        return typeof id === 'string' && id.indexOf('grp:') === 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Members of a Group Row (Every One, Not Only Those a Search Shows)
    // ------------------------------------------------------------
    function Na__DlOutliner__GroupMembers(id) {
        const row = Na__DlOutliner__Row(id);
        return row && row.group ? row.group.all.slice() : [];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Hiding Parts (This Browser Only)
// -----------------------------------------------------------------------------

    // FUNCTION | Is a Part Hidden: 'own', 'inherited' (a Parent Is) or ''
    // ------------------------------------------------------------
    function Na__DlOutliner__HiddenState(uid) {
        const st = Na__DlOutliner__State;
        if (!uid || !st.model) return '';
        if (st.hidden.has(uid)) return 'own';
        const chain = Na__DlAotModel__Ancestors(st.model, uid);
        for (let i = 0; i < chain.length; i++) if (st.hidden.has(chain[i])) return 'inherited';
        return '';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show or Hide Each Part's Own Meshes and Lines in 3D
    // ------------------------------------------------------------
    // Only a part's unit group is touched (its object3d's own flag belongs to
    // the kinematics, which hide the ETR chain links they do not need).
    // ------------------------------------------------------------
    function Na__DlOutliner__ApplyHidden() {
        const st = Na__DlOutliner__State;
        if (!st.model) return;
        for (const node of st.model.nodes.values()) {
            const unit = node.entry && node.entry.unitGroup;
            if (unit) unit.visible = Na__DlOutliner__HiddenState(node.uid) === '';
        }
        const pipe = Na__DlEngine__State.pipeline;
        if (pipe && typeof pipe.invalidateProfileLinesCache === 'function') pipe.invalidateProfileLinesCache();
        Na__DlEngine__RequestRender();
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide or Show Parts
    // ------------------------------------------------------------
    function Na__DlOutliner__SetHidden(uids, hide) {
        const st = Na__DlOutliner__State;
        (uids || []).forEach((uid) => {
            if (!uid) return;
            if (hide) st.hidden.add(uid);
            else st.hidden.delete(uid);
        });
        Na__DlOutliner__ApplyHidden();
        Na__DlOutliner__RefreshAll();
    }
    // ------------------------------------------------------------


    // FUNCTION | Hide or Show the Selected Row (a Part, a Branch or a Whole Group)
    // ------------------------------------------------------------
    // Showing a part a parent hides shows the parents too, so the part comes
    // back (its brothers and sisters with it).
    // ------------------------------------------------------------
    function Na__DlOutliner__ToggleHidden(id) {
        const st     = Na__DlOutliner__State;
        const target = id || st.selectedId;
        if (!target || !st.model) return;
        if (Na__DlOutliner__IsGroupId(target)) {
            const members   = Na__DlOutliner__GroupMembers(target);
            const allHidden = members.length > 0 && members.every((uid) => Na__DlOutliner__HiddenState(uid) !== '');
            Na__DlOutliner__SetHidden(members, !allHidden);
            return;
        }
        const state = Na__DlOutliner__HiddenState(target);
        if (state === 'inherited') {
            Na__DlOutliner__SetHidden([target].concat(Na__DlAotModel__Ancestors(st.model, target)), false);
            return;
        }
        Na__DlOutliner__SetHidden([target], state !== 'own');
    }
    // ------------------------------------------------------------


    // FUNCTION | Show Everything (and End Isolate or Ghost)
    // ------------------------------------------------------------
    function Na__DlOutliner__ShowAll() {
        const st = Na__DlOutliner__State;
        st.hidden.clear();
        Na__DlOutliner__ApplyHidden();
        const mode = Na__DlOutliner__FocusMode();
        if (mode === 'isolate' || mode === 'ghost') Na__DlOutliner__SetFocusMode('highlight');
        Na__DlOutliner__RefreshAll();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Focus Modes and Framing
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Main's Focus Mode ('highlight', 'isolate' or 'ghost')
    // ------------------------------------------------------------
    function Na__DlOutliner__FocusMode() {
        const get = Na__DlOutliner__State.options.getFocusMode;
        return typeof get === 'function' ? (get() || 'highlight') : 'highlight';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Set Main's Focus Mode, Then Light the Selection Again
    // ------------------------------------------------------------
    function Na__DlOutliner__SetFocusMode(mode) {
        const st  = Na__DlOutliner__State;
        const set = st.options.setFocusMode;
        if (typeof set === 'function') set(mode);
        if (Na__DlOutliner__IsGroupId(st.selectedId) && typeof st.options.onSelectGroup === 'function') {
            st.options.onSelectGroup(Na__DlOutliner__GroupMembers(st.selectedId));
        }
        Na__DlOutliner__RenderDetails();
    }
    // ------------------------------------------------------------


    // FUNCTION | Isolate or Ghost On, or Back to Normal When It Already Is
    // ------------------------------------------------------------
    function Na__DlOutliner__ToggleFocusMode(mode) {
        if (!Na__DlOutliner__State.selectedId) return;
        Na__DlOutliner__SetFocusMode(Na__DlOutliner__FocusMode() === mode ? 'highlight' : mode);
    }
    // ------------------------------------------------------------


    // FUNCTION | Fly the Camera to the Selected Part (or a Group's Parts)
    // ------------------------------------------------------------
    // The view keeps its direction; the distance fits the part with room
    // round it. Nothing selected: the whole detail (Fit View).
    // ------------------------------------------------------------
    function Na__DlOutliner__Frame(id) {
        const st     = Na__DlOutliner__State;
        const target = id || st.selectedId;
        const eng    = Na__DlEngine__State;
        if (!st.model || !eng.camera || !eng.controls) return;
        if (!target) { Na__DlEngine__ZoomExtents(); return; }

        const uids = Na__DlOutliner__IsGroupId(target) ? Na__DlOutliner__GroupMembers(target) : [target];
        const box  = new THREE.Box3();
        uids.forEach((uid) => {
            const node = st.model.nodes.get(uid);
            if (!node || !node.entry.object3d) return;
            node.entry.object3d.updateWorldMatrix(true, true);
            box.expandByObject(node.entry.object3d);
        });
        if (box.isEmpty()) { Na__DlEngine__ZoomExtents(); return; }

        const centre = box.getCenter(new THREE.Vector3());
        const size   = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.04);
        const fovRad = THREE.MathUtils.degToRad(eng.camera.fov || 40);
        const dist   = (maxDim / (2 * Math.tan(fovRad / 2))) * 1.9;
        const dir    = eng.camera.position.clone().sub(eng.controls.target);
        if (dir.lengthSq() < 1e-9) dir.set(-0.6, 0.45, 0.95);
        dir.normalize();
        const pos = centre.clone().addScaledVector(dir, dist);
        Na__DlEngine__AnimateCameraToScene({
            Scene__PositionMm : Na__DlCoords__MetresToThreeMm(pos),
            Scene__TargetMm   : Na__DlCoords__MetresToThreeMm(centre)
        }, 650);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Copying
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Scene's State for the Copy (Joints, Explode, Focus, Hidden, Page)
    // ------------------------------------------------------------
    function Na__DlOutliner__CopyContext(uid) {
        const st = Na__DlOutliner__State;
        let snap = null;
        try { snap = Na__DlKinematics__GetSnapshot(); } catch (error) { snap = null; }
        const joints = snap ? snap.joints.map((j) => ({ id : j.id, value : j.currentValue })) : [];
        const extra  = typeof st.options.getContext === 'function' ? (st.options.getContext() || {}) : {};
        return Object.assign({
            url           : window.location.href,
            focusMode     : Na__DlOutliner__FocusMode(),
            explodeFactor : snap ? snap.explodeFactor : undefined,
            joints        : joints,
            jointValues   : new Map(joints.map((j) => [j.id, j.value])),
            hiddenCount   : st.hidden.size,
            hidden        : uid ? Na__DlOutliner__HiddenState(uid) !== '' : false
        }, extra);
    }
    // ------------------------------------------------------------


    // FUNCTION | Put Text on the Clipboard From a Window, Then Say So There
    // ------------------------------------------------------------
    function Na__DlOutliner__CopyToClipboard(text, what, view) {
        const win = view || Na__DlOutliner__ViewOf(Na__DlOutliner__State.rootEl);
        return Na__DlAotMenu__CopyText(text, win).then((ok) => {
            Na__DlAotMenu__Toast(win.document, ok ? 'Copied: ' + what : 'The browser refused the copy: try again from a click', !ok);
            return ok;
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | The Text Each Copy Puts on the Clipboard (Also Read by the MCP Bridge)
    // ------------------------------------------------------------
    // format : 'details' | 'json' | 'branch' | 'list' | 'valeId' | 'uid' | 'name' | 'path'
    // ------------------------------------------------------------
    function Na__DlOutliner__CopyTextFor(id, format) {
        const st = Na__DlOutliner__State;
        if (!st.model || !id) return '';
        if (Na__DlOutliner__IsGroupId(id)) {
            const row = Na__DlOutliner__Row(id);
            return Na__DlAotModel__ListText(st.model, row ? row.group.label : id, Na__DlOutliner__GroupMembers(id));
        }
        const node = st.model.nodes.get(id);
        if (!node) return '';
        if (format === 'json')   return Na__DlAotModel__DetailsJson(st.model, id, Na__DlOutliner__CopyContext(id));
        if (format === 'branch') return Na__DlAotModel__BranchText(st.model, id);
        if (format === 'valeId') return node.code;
        if (format === 'uid')    return node.uid;
        if (format === 'name')   return node.name;
        if (format === 'path')   return Na__DlAotModel__PathText(st.model, id);
        return Na__DlAotModel__DetailsText(st.model, id, Na__DlOutliner__CopyContext(id));
    }
    // ------------------------------------------------------------


    // FUNCTION | Copy Details of a Row (the Main Copy)
    // ------------------------------------------------------------
    function Na__DlOutliner__CopyDetails(id, view) {
        const st     = Na__DlOutliner__State;
        const target = id || st.selectedId;
        if (!target) return Promise.resolve(false);
        const text = Na__DlOutliner__CopyTextFor(target, 'details');
        const what = Na__DlOutliner__IsGroupId(target) ? 'the list of parts' : 'details of ' + target;
        return Na__DlOutliner__CopyToClipboard(text, what, view);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Right-Click Menu
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Menu's Items for a Row
    // ------------------------------------------------------------
    // from : 'tree' (a row) or 'stage' (a part in 3D). view : the window clicked in.
    // ------------------------------------------------------------
    function Na__DlOutliner__MenuItems(id, from, view) {
        const st    = Na__DlOutliner__State;
        const icon  = (name) => Na__DlPopOutHost__Icon(name, 16);
        const copy  = (format, what) => () => Na__DlOutliner__CopyToClipboard(Na__DlOutliner__CopyTextFor(id, format), what, view);
        const mode  = Na__DlOutliner__FocusMode();
        const items = [];

        if (Na__DlOutliner__IsGroupId(id)) {
            const members   = Na__DlOutliner__GroupMembers(id);
            const allHidden = members.length > 0 && members.every((uid) => Na__DlOutliner__HiddenState(uid) !== '');
            const row       = Na__DlOutliner__Row(id);
            items.push(
                { label : 'Copy List', icon : icon('CopyPath'), key : 'Ctrl+C', bold : true, run : copy('list', 'the list of parts') },
                { separator : true },
                { label : 'Frame All', icon : icon('Frame'), key : 'F', run : () => Na__DlOutliner__Frame(id) },
                { label : allHidden ? 'Show All in Group' : 'Hide All in Group', icon : icon(allHidden ? 'Visible' : 'Hidden'), key : 'H', run : () => Na__DlOutliner__ToggleHidden(id) },
                { separator : true },
                { label : row && row.expanded ? 'Fold' : 'Unfold', icon : icon('Chevron'), run : () => Na__DlOutliner__SetExpanded(id, !(row && row.expanded)) }
            );
            return items;
        }

        const node = st.model && st.model.nodes.get(id);
        if (!node) return items;
        const hidden = Na__DlOutliner__HiddenState(id);
        items.push(
            { label : 'Copy Details', icon : icon('CopyPath'), key : 'Ctrl+C', bold : true, run : copy('details', 'details of ' + id) },
            { label : 'Copy as JSON', icon : icon('Export'), run : copy('json', 'JSON of ' + id) }
        );
        if (node.code) items.push({ label : 'Copy Vale ID', icon : icon('TypeOther'), key : node.code, run : copy('valeId', 'Vale ID ' + node.code) });
        items.push(
            { label : 'Copy UID', icon : icon('TypeOther'), run : copy('uid', 'UID ' + id) },
            { label : 'Copy Name', icon : icon('TypeOther'), run : copy('name', 'the name') },
            { label : 'Copy Path', icon : icon('TypeOther'), run : copy('path', 'the path') }
        );
        if (node.children.length > 0) items.push({ label : 'Copy Branch', icon : icon('TypeGroup'), run : copy('branch', 'the branch (' + (node.below + 1) + ' rows)') });

        items.push(
            { separator : true },
            { label : 'Frame in 3D', icon : icon('Frame'), key : 'F', run : () => Na__DlOutliner__Frame(id) },
            { label : mode === 'isolate' ? 'End Isolate' : 'Isolate', icon : Na__DlIcon__Make('FocusIsolate', 'Iso'), key : 'I', run : () => { Na__DlOutliner__SelectId(id); Na__DlOutliner__ToggleFocusMode('isolate'); } },
            { label : mode === 'ghost' ? 'End Ghost' : 'Ghost Others', icon : Na__DlIcon__Make('FocusGhost', 'Gh'), key : 'G', run : () => { Na__DlOutliner__SelectId(id); Na__DlOutliner__ToggleFocusMode('ghost'); } },
            { label : hidden ? 'Show' : 'Hide', icon : icon(hidden ? 'Visible' : 'Hidden'), key : 'H', run : () => Na__DlOutliner__ToggleHidden(id) },
            { label : 'Show All', icon : icon('ShowAll'), key : 'Shift+H', disabled : st.hidden.size === 0 && mode === 'highlight', run : () => Na__DlOutliner__ShowAll() }
        );

        items.push({ separator : true });
        if (node.parentUid && st.model.nodes.has(node.parentUid)) {
            items.push({ label : 'Select Parent', icon : icon('SelectParent'), key : 'Left', run : () => Na__DlOutliner__RevealAndSelect(node.parentUid) });
        }
        if (node.children.length > 0) {
            const open = st.expanded.has(id);
            items.push({ label : open ? 'Fold Branch' : 'Unfold Branch', icon : icon('Chevron'), key : open ? '' : '*', run : () => (open ? Na__DlOutliner__SetExpanded(id, false) : Na__DlOutliner__UnfoldBranch(id)) });
        }
        if (node.hasViews2d) {
            items.push({ label : '2D Views', icon : Na__DlIcon__Make('Views2d', '2D'), run : () => Na__DlInspector__OpenViews2dModal(node.entry.assetDoc) });
        }
        if (from === 'stage' && !st.open) {
            items.push({ label : 'Show in Outliner', icon : Na__DlIcon__Make('Outliner', 'Out'), key : 'O', run : () => { Na__DlOutliner__Open(); Na__DlOutliner__RevealNode(id); } });
        }
        if (items.length > 0 && items[items.length - 1].separator) items.pop();
        return items;
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Menu for a Row at a Point of a Window
    // ------------------------------------------------------------
    function Na__DlOutliner__OpenMenu(id, doc, x, y, from) {
        const st = Na__DlOutliner__State;
        if (!id || !st.model) return null;
        const view = (doc && doc.defaultView) || window;
        Na__DlTip__Hide();
        const isGroup = Na__DlOutliner__IsGroupId(id);
        const node    = isGroup ? null : st.model.nodes.get(id);
        const row     = isGroup ? Na__DlOutliner__Row(id) : null;
        const title   = isGroup ? (row ? row.group.label : id) : (node ? node.name + (node.code ? '  |  ' + node.code : '') : id);
        return Na__DlAotMenu__Open({
            doc   : doc || document,
            x     : x,
            y     : y,
            title : title,
            items : Na__DlOutliner__MenuItems(id, from || 'tree', view)
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Menu for the Selected Row, at the Row (the Menu Key, Shift+F10)
    // ------------------------------------------------------------
    function Na__DlOutliner__OpenMenuAtSelection() {
        const st = Na__DlOutliner__State;
        if (!st.selectedId || !st.parts.list) return null;
        const rowEl = st.parts.list.querySelector('#' + Na__DlAotTree__RowDomId(st.selectedId));
        const doc   = st.rootEl.ownerDocument;
        if (!rowEl) return Na__DlOutliner__OpenMenu(st.selectedId, doc, 40, 80, 'tree');
        const box = rowEl.getBoundingClientRect();
        return Na__DlOutliner__OpenMenu(st.selectedId, doc, box.left + 48, box.bottom, 'tree');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Selection, Folding and the Arrow Keys
// -----------------------------------------------------------------------------

    // FUNCTION | Select a Row (Tell Main, Unless It Told Us)
    // ------------------------------------------------------------
    // opts.silent : Main already knows (RevealNode); the 3D is not touched.
    // ------------------------------------------------------------
    function Na__DlOutliner__SelectId(id, opts) {
        const st = Na__DlOutliner__State;
        const o  = opts || {};
        st.selectedId = id || null;
        if (!o.silent) {
            if (!id) {
                if (typeof st.onSelectNode === 'function') st.onSelectNode(null);
            } else if (Na__DlOutliner__IsGroupId(id)) {
                if (typeof st.options.onSelectGroup === 'function') st.options.onSelectGroup(Na__DlOutliner__GroupMembers(id));
            } else {
                const node = st.model && st.model.nodes.get(id);
                if (node && typeof st.onSelectNode === 'function') st.onSelectNode(node.entry);
            }
        }
        if (!st.open) { st.dirty = true; return; }
        Na__DlAotTree__MarkSelected(st.parts.list, st.selectedId, true);
        Na__DlOutliner__SyncActiveDescendant();
        Na__DlOutliner__RenderDetails();
        Na__DlOutliner__RenderStatus();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Keep the Tree's aria-activedescendant on the Selected Row
    // ------------------------------------------------------------
    function Na__DlOutliner__SyncActiveDescendant() {
        const tree = Na__DlOutliner__State.parts.tree;
        if (!tree) return;
        const id = Na__DlOutliner__State.selectedId;
        if (id && Na__DlOutliner__RowIndex(id) >= 0) tree.setAttribute('aria-activedescendant', Na__DlAotTree__RowDomId(id));
        else tree.removeAttribute('aria-activedescendant');
    }
    // ------------------------------------------------------------


    // FUNCTION | Fold or Unfold a Row
    // ------------------------------------------------------------
    function Na__DlOutliner__SetExpanded(id, open) {
        const st = Na__DlOutliner__State;
        if (!id) return;
        if (open) st.expanded.add(id);
        else st.expanded.delete(id);
        Na__DlOutliner__RebuildRows();
    }
    // ------------------------------------------------------------


    // FUNCTION | Unfold a Branch and Everything In It (the * Key)
    // ------------------------------------------------------------
    function Na__DlOutliner__UnfoldBranch(id) {
        const st = Na__DlOutliner__State;
        if (!st.model || !id) return;
        if (Na__DlOutliner__IsGroupId(id)) { Na__DlOutliner__SetExpanded(id, true); return; }
        [id].concat(Na__DlAotModel__Descendants(st.model, id)).forEach((uid) => {
            const n = st.model.nodes.get(uid);
            if (n && n.children.length > 0) st.expanded.add(uid);
        });
        Na__DlOutliner__RebuildRows();
    }
    // ------------------------------------------------------------


    // FUNCTION | Unfold or Fold Every Row
    // ------------------------------------------------------------
    function Na__DlOutliner__SetAllExpanded(open) {
        const st = Na__DlOutliner__State;
        if (!st.model) return;
        if (!open) {
            st.expanded.clear();
        } else if (st.groupBy === 'tree') {
            for (const n of st.model.nodes.values()) if (n.children.length > 0) st.expanded.add(n.uid);
        } else {
            Na__DlAotTree__ComputeRows(st.model, { groupBy : st.groupBy, expanded : new Set(), query : '' })
                .forEach((row) => { if (row.type === 'group') st.expanded.add(row.id); });
        }
        Na__DlOutliner__RebuildRows();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open the Way to a Part (Its Parents, or Its Group) and Clear a Search That Hides It
    // ------------------------------------------------------------
    function Na__DlOutliner__EnsureVisible(uid) {
        const st = Na__DlOutliner__State;
        if (!st.model || !st.model.nodes.has(uid)) return;
        if (st.query && st.model.nodes.get(uid).search.indexOf(st.query.trim().toLowerCase()) < 0) {
            Na__DlOutliner__SetQuery('', true);
        }
        if (st.groupBy === 'tree') {
            Na__DlAotModel__Ancestors(st.model, uid).forEach((a) => st.expanded.add(a));
        } else {
            Na__DlAotTree__ComputeRows(st.model, { groupBy : st.groupBy, expanded : new Set(), query : '' }).forEach((row) => {
                if (row.type === 'group' && row.group.all.indexOf(uid) >= 0) st.expanded.add(row.id);
            });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Show a Part's Row and Select It (Telling Main)
    // ------------------------------------------------------------
    function Na__DlOutliner__RevealAndSelect(uid) {
        Na__DlOutliner__EnsureVisible(uid);
        Na__DlOutliner__RebuildRows();
        Na__DlOutliner__SelectId(uid);
    }
    // ------------------------------------------------------------


    // FUNCTION | Up and Down: Select the Row Above or Below
    // ------------------------------------------------------------
    function Na__DlOutliner__Step(delta) {
        const st = Na__DlOutliner__State;
        if (st.rows.length === 0) return;
        const i    = Na__DlOutliner__RowIndex(st.selectedId);
        const next = i < 0 ? (delta > 0 ? 0 : st.rows.length - 1) : Math.max(0, Math.min(st.rows.length - 1, i + delta));
        if (next !== i) Na__DlOutliner__SelectId(st.rows[next].id);
    }
    // ------------------------------------------------------------


    // FUNCTION | Right: Unfold the Branch and Step Into Its First Part
    // ------------------------------------------------------------
    function Na__DlOutliner__Into() {
        const st  = Na__DlOutliner__State;
        const row = Na__DlOutliner__Row(st.selectedId);
        if (!row) { Na__DlOutliner__Step(1); return; }
        if (!row.hasKids) return;
        if (!row.expanded) { st.expanded.add(row.id); Na__DlOutliner__RebuildRows(); }
        const i     = Na__DlOutliner__RowIndex(row.id);
        const child = st.rows[i + 1];
        if (child && child.parentId === row.id) Na__DlOutliner__SelectId(child.id);
    }
    // ------------------------------------------------------------


    // FUNCTION | Left: Step Out to the Parent and Fold It (a Top Row Just Folds)
    // ------------------------------------------------------------
    function Na__DlOutliner__Out() {
        const st  = Na__DlOutliner__State;
        const row = Na__DlOutliner__Row(st.selectedId);
        if (!row) return;
        if (row.parentId) {
            st.expanded.delete(row.parentId);
            Na__DlOutliner__RebuildRows();
            Na__DlOutliner__SelectId(row.parentId);
            return;
        }
        if (row.expanded) Na__DlOutliner__SetExpanded(row.id, false);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | How Many Rows Fit the Tree (Page Up and Page Down)
    // ------------------------------------------------------------
    function Na__DlOutliner__PageRows() {
        const tree = Na__DlOutliner__State.parts.tree;
        return tree ? Math.max(1, Math.floor(tree.clientHeight / 26) - 1) : 10;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Keys of the Tree (and of the Outliner's Window)
    // ------------------------------------------------------------
    function Na__DlOutliner__OnTreeKey(event) {
        const st  = Na__DlOutliner__State;
        const k   = event.key;
        const mod = event.ctrlKey || event.metaKey;
        if (event.altKey) return;
        if (mod && (k === 'c' || k === 'C')) {
            const view = Na__DlOutliner__ViewOf(event.currentTarget);
            const sel  = view.getSelection ? String(view.getSelection()) : '';
            if (sel) return;                                                    // <-- Words picked out by hand copy as words
            if (st.selectedId) Na__DlOutliner__CopyDetails(st.selectedId, view);
        } else if (mod && (k === 'f' || k === 'F')) {
            Na__DlOutliner__FocusSearch();
        } else if (mod) {
            return;
        } else if (k === 'ArrowDown') {
            Na__DlOutliner__Step(1);
        } else if (k === 'ArrowUp') {
            Na__DlOutliner__Step(-1);
        } else if (k === 'ArrowRight') {
            Na__DlOutliner__Into();
        } else if (k === 'ArrowLeft') {
            Na__DlOutliner__Out();
        } else if (k === 'Home') {
            if (st.rows.length > 0) Na__DlOutliner__SelectId(st.rows[0].id);
        } else if (k === 'End') {
            if (st.rows.length > 0) Na__DlOutliner__SelectId(st.rows[st.rows.length - 1].id);
        } else if (k === 'PageDown') {
            Na__DlOutliner__Step(Na__DlOutliner__PageRows());
        } else if (k === 'PageUp') {
            Na__DlOutliner__Step(-Na__DlOutliner__PageRows());
        } else if (k === 'Enter' || k === 'f' || k === 'F') {
            Na__DlOutliner__Frame();
        } else if (k === 'h' || k === 'H') {
            if (event.shiftKey) Na__DlOutliner__ShowAll();
            else Na__DlOutliner__ToggleHidden();
        } else if (k === 'i' || k === 'I') {
            Na__DlOutliner__ToggleFocusMode('isolate');
        } else if (k === 'g' || k === 'G') {
            Na__DlOutliner__ToggleFocusMode('ghost');
        } else if (k === '*') {
            if (st.selectedId) Na__DlOutliner__UnfoldBranch(st.selectedId);
        } else if (k === '/') {
            Na__DlOutliner__FocusSearch();
        } else if (k === 'ContextMenu' || (k === 'F10' && event.shiftKey)) {
            Na__DlOutliner__OpenMenuAtSelection();
        } else if (k === 'Escape') {
            if (st.query) Na__DlOutliner__SetQuery('');
            else if (st.selectedId) Na__DlOutliner__SelectId(null);
            else return;
        } else {
            return;                                                             // <-- Every other key goes on to the page (O closes, X cuts...)
        }
        event.preventDefault();
        event.stopPropagation();
    }
    // ------------------------------------------------------------


    // FUNCTION | The Stage's Arrow Keys While the Outliner Is Open (Main Calls This First)
    // ------------------------------------------------------------
    // Returns true when it used the key.
    // ------------------------------------------------------------
    function Na__DlOutliner__HandleStageKey(event) {
        const st = Na__DlOutliner__State;
        if (!st.open || !st.model || st.model.nodes.size === 0) return false;
        if (event.ctrlKey || event.metaKey || event.altKey) return false;
        const k = event.key;
        if (k === 'ArrowDown') Na__DlOutliner__Step(1);
        else if (k === 'ArrowUp') Na__DlOutliner__Step(-1);
        else if (k === 'ArrowRight') Na__DlOutliner__Into();
        else if (k === 'ArrowLeft') Na__DlOutliner__Out();
        else return false;
        event.preventDefault();
        return true;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Search and Group By
// -----------------------------------------------------------------------------

    // FUNCTION | Find: Keep Matching Parts and Their Parents
    // ------------------------------------------------------------
    function Na__DlOutliner__SetQuery(text, quiet) {
        const st = Na__DlOutliner__State;
        st.query = String(text || '');
        if (st.parts.search && st.parts.search.value !== st.query) st.parts.search.value = st.query;
        if (st.parts.searchClear) st.parts.searchClear.hidden = !st.query;
        if (!quiet) Na__DlOutliner__RebuildRows();
    }
    // ------------------------------------------------------------


    // FUNCTION | Group By: 'tree', 'code', 'material' or 'tier'
    // ------------------------------------------------------------
    function Na__DlOutliner__SetGroupBy(mode) {
        const st   = Na__DlOutliner__State;
        const next = Na__DlAotModel__GROUP_MODES.some((m) => m.key === mode) ? mode : 'tree';
        if (next === st.groupBy) return;
        st.groupBy = next;
        Na__DlOutliner__Write('GroupBy', next);
        if (st.parts.groupSel && st.parts.groupSel.value !== next) st.parts.groupSel.value = next;
        const keep = st.selectedId && !Na__DlOutliner__IsGroupId(st.selectedId) ? st.selectedId : null;
        st.selectedId = keep;
        if (keep) Na__DlOutliner__EnsureVisible(keep);
        Na__DlOutliner__RefreshAll();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put the Caret in the Find Box
    // ------------------------------------------------------------
    function Na__DlOutliner__FocusSearch() {
        const input = Na__DlOutliner__State.parts.search;
        if (!input) return;
        input.focus();
        input.select();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Rendering
// -----------------------------------------------------------------------------

    // FUNCTION | Rebuild the Rows (the Shape of the List Changed)
    // ------------------------------------------------------------
    function Na__DlOutliner__RebuildRows() {
        const st = Na__DlOutliner__State;
        if (!st.rootEl) return;
        st.rows = Na__DlAotTree__ComputeRows(st.model, { groupBy : st.groupBy, expanded : st.expanded, query : st.query });
        if (!st.open) { st.dirty = true; return; }
        Na__DlAotTree__Render(st.parts.list, st.rows, {
            selectedId  : st.selectedId,
            query       : st.query.trim(),
            groupBy     : st.groupBy,
            hiddenState : Na__DlOutliner__HiddenState
        });
        const empty = st.parts.empty;
        if (empty) {
            while (empty.firstChild) empty.removeChild(empty.firstChild);
            empty.hidden = st.rows.length > 0;
            if (st.rows.length === 0) {
                const words = Na__DlOutliner__El('div');
                words.textContent = !st.model || st.model.nodes.size === 0
                    ? 'Open a detail to see its parts.'
                    : 'No part matches "' + st.query.trim() + '".';
                empty.appendChild(words);
                if (st.query) {
                    const clear = Na__DlOutliner__El('button', 'na-dl-aot__empty-clear');
                    clear.type        = 'button';
                    clear.textContent = 'Clear the search';
                    clear.addEventListener('click', () => { Na__DlOutliner__SetQuery(''); Na__DlOutliner__FocusSearch(); });
                    empty.appendChild(clear);
                }
            }
        }
        Na__DlAotTree__MarkSelected(st.parts.list, st.selectedId, true);
        Na__DlOutliner__SyncActiveDescendant();
        Na__DlOutliner__RenderStatus();
    }
    // ------------------------------------------------------------


    // FUNCTION | The Selection Pane (a Part, a Group or the Detail's Totals)
    // ------------------------------------------------------------
    function Na__DlOutliner__RenderDetails() {
        const st   = Na__DlOutliner__State;
        const host = st.parts.details;
        if (!host || !st.open) { st.dirty = true; return; }
        const id = st.selectedId;
        const selectFromPane = (uid) => Na__DlOutliner__RevealAndSelect(uid);

        if (id && Na__DlOutliner__IsGroupId(id) && Na__DlOutliner__Row(id)) {
            const row       = Na__DlOutliner__Row(id);
            const members   = row.group.all;
            const allHidden = members.length > 0 && members.every((uid) => Na__DlOutliner__HiddenState(uid) !== '');
            Na__DlAotDetails__RenderGroup(host, {
                model     : st.model,
                group     : Object.assign({}, row.group, { members : members }),
                allHidden : allHidden,
                actions   : {
                    frame      : () => Na__DlOutliner__Frame(id),
                    toggleHide : () => Na__DlOutliner__ToggleHidden(id),
                    copyList   : (event) => Na__DlOutliner__CopyDetails(id, Na__DlOutliner__ViewOf(event && event.currentTarget)),
                    select     : selectFromPane
                }
            });
            return;
        }

        const desc = (id && st.model) ? Na__DlAotModel__Describe(st.model, id, Na__DlOutliner__CopyContext(id)) : null;
        if (!desc) {
            Na__DlAotDetails__RenderOverview(host, { model : st.model, hiddenCount : st.hidden.size, actions : { select : selectFromPane } });
            return;
        }
        Na__DlAotDetails__RenderPart(host, {
            model       : st.model,
            desc        : desc,
            focusMode   : Na__DlOutliner__FocusMode(),
            hiddenState : Na__DlOutliner__HiddenState,
            actions     : {
                frame       : () => Na__DlOutliner__Frame(id),
                isolate     : () => Na__DlOutliner__ToggleFocusMode('isolate'),
                ghost       : () => Na__DlOutliner__ToggleFocusMode('ghost'),
                toggleHide  : () => Na__DlOutliner__ToggleHidden(id),
                copyDetails : (event) => Na__DlOutliner__CopyDetails(id, Na__DlOutliner__ViewOf(event && event.currentTarget)),
                views2d     : () => Na__DlInspector__OpenViews2dModal(desc.node.entry.assetDoc),
                select      : selectFromPane,
                copyValue   : (value, label, event) => Na__DlOutliner__CopyToClipboard(value, label, Na__DlOutliner__ViewOf(event && event.currentTarget))
            }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | The Head: the Detail's Code, the Audit Chip and the Home Button
    // ------------------------------------------------------------
    function Na__DlOutliner__RenderHead() {
        const st = Na__DlOutliner__State;
        const p  = st.parts;
        if (!p.code) return;
        const model = st.model;
        p.code.textContent = model && model.detailId ? model.detailId : '';
        p.code.hidden      = !(model && model.detailId);
        if (model && model.detailId) Na__DlTip__Set(p.code, { Title : model.detailName || model.detailId, Key : model.detailId });

        const issues = model ? model.issues.length : 0;
        p.audit.hidden      = !model || model.nodes.size === 0;
        p.audit.className   = 'na-dl-aot__audit' + (issues > 0 ? ' is-warn' : ' is-clean');
        p.audit.textContent = issues > 0 ? issues + (issues === 1 ? ' issue' : ' issues') : 'SSOT clean';
        Na__DlTip__Set(p.audit, issues > 0
            ? { Title : 'SSOT audit: ' + issues + (issues === 1 ? ' issue' : ' issues'), Help : model.issues.slice(0, 6).map((i) => i.uid + ': ' + i.text).join('. ') + (issues > 6 ? '. And ' + (issues - 6) + ' more.' : '.') + ' Click to select the first.' }
            : { Title : 'SSOT audit: clean', Help : 'Every part has its Vale ID, its record, an indexed face material and its resources.' });

        const inWindow = st.home === 'window' && st.open;
        p.homeBtn.innerHTML = Na__DlPopOutHost__Icon(inWindow ? 'Dock' : 'PopOut', 16);
        Na__DlTip__Set(p.homeBtn, inWindow
            ? { Title : 'Dock', Help : 'Bring the outliner back onto the stage.' }
            : { Title : 'Pop Out', Help : 'Open the outliner in its own window, on another screen. It opens where you last left it.' });
        p.homeBtn.setAttribute('aria-label', inWindow ? 'Dock' : 'Pop Out');
        st.rootEl.classList.toggle('na-dl-aot--window', inWindow);
        st.rootEl.classList.toggle('na-dl-aot--docked', !inWindow);
    }
    // ------------------------------------------------------------


    // FUNCTION | The Status Line: Counts, and the Pick-Only Note
    // ------------------------------------------------------------
    function Na__DlOutliner__RenderStatus() {
        const st = Na__DlOutliner__State;
        const p  = st.parts;
        if (!p.counts) return;
        const model = st.model;
        if (!model || model.nodes.size === 0) {
            p.counts.textContent = 'No detail open';
            p.pick.hidden = true;
            return;
        }
        const bits = [model.counts.nodes + ' nodes', model.counts.parts + ' parts'];
        if (st.hidden.size > 0) bits.push(st.hidden.size + ' hidden');
        if (st.query.trim()) bits.push(st.rows.filter((r) => r.type === 'node' && r.matched).length + ' found');
        p.counts.textContent = bits.join('  ·  ');
        p.pick.hidden = !st.open;
    }
    // ------------------------------------------------------------


    // FUNCTION | Everything
    // ------------------------------------------------------------
    function Na__DlOutliner__RefreshAll() {
        const st = Na__DlOutliner__State;
        if (!st.rootEl) return;
        if (!st.open) { st.rows = Na__DlAotTree__ComputeRows(st.model, { groupBy : st.groupBy, expanded : st.expanded, query : st.query }); st.dirty = true; return; }
        st.dirty = false;
        Na__DlOutliner__RenderHead();
        Na__DlOutliner__RebuildRows();
        Na__DlOutliner__RenderDetails();
        Na__DlOutliner__RenderStatus();
    }
    // ------------------------------------------------------------


    // FUNCTION | Render (the Old Name, Kept for Callers)
    // ------------------------------------------------------------
    function Na__DlOutliner__Render() {
        Na__DlOutliner__RefreshAll();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Shell (Built Once)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Drag a Divider With Pointer Capture (No Window Listeners, So It Works in Either Window)
    // ------------------------------------------------------------
    function Na__DlOutliner__DragWith(handle, onMove, onDone) {
        handle.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            handle.setPointerCapture(event.pointerId);
            handle.classList.add('is-dragging');
            const move = (ev) => onMove(ev);
            const up   = (ev) => {
                handle.releasePointerCapture(ev.pointerId);
                handle.classList.remove('is-dragging');
                handle.removeEventListener('pointermove', move);
                handle.removeEventListener('pointerup', up);
                handle.removeEventListener('pointercancel', up);
                onDone();
            };
            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', up);
            handle.addEventListener('pointercancel', up);
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Apply the Selection Pane's Height and the Docked Width
    // ------------------------------------------------------------
    function Na__DlOutliner__ApplySizes() {
        const st = Na__DlOutliner__State;
        if (!st.rootEl) return;
        st.rootEl.style.setProperty('--na-dl-aot-details-h', Math.round(st.detailsPx) + 'px');
        st.rootEl.style.setProperty('--na-dl-aot-dock-w', Math.round(st.dockWidthPx) + 'px');
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Outliner's Element: Head, Toolbar, Tree, Divider, Selection Pane, Status
    // ------------------------------------------------------------
    function Na__DlOutliner__BuildShell() {
        const st   = Na__DlOutliner__State;
        const root = st.rootEl;
        const El   = Na__DlOutliner__El;
        while (root.firstChild) root.removeChild(root.firstChild);
        root.classList.remove('na-dl-outliner');                               // <-- The old drawer's look no longer applies
        root.classList.add('na-dl-aot', 'na-dl-aot--docked');
        root.setAttribute('aria-label', 'Assembly Outliner');

        // HEAD
        const head  = El('div', 'na-dl-aot__head');
        const icon  = Na__DlIcon__Make('Outliner', '');
        icon.classList.add('na-dl-aot__head-icon');
        const title = El('span', 'na-dl-aot__title');
        title.textContent = 'Assembly Outliner';
        const code  = El('span', 'na-dl-aot__code');
        Na__DlTip__Attach(code, { Title : 'Detail' });
        const audit = El('button', 'na-dl-aot__audit');
        audit.type = 'button';
        Na__DlTip__Attach(audit, { Title : 'SSOT audit' });
        audit.addEventListener('click', () => {
            const first = st.model && st.model.issues[0];
            if (first) Na__DlOutliner__RevealAndSelect(first.uid);
        });
        const info   = Na__DlTip__Info(Na__DlOutliner__INFO_TEXT, 'Assembly Outliner');
        const spacer = El('span', 'na-dl-aot__spacer');
        const frameBtn   = Na__DlOutliner__ToolButton(Na__DlPopOutHost__Icon('Frame', 16), 'Frame Selection', 'F', 'Fly the camera to the selected part; with nothing selected, the whole detail.', () => Na__DlOutliner__Frame());
        const showAllBtn = Na__DlOutliner__ToolButton(Na__DlPopOutHost__Icon('ShowAll', 16), 'Show All', 'Shift+H', 'Show every hidden part and end Isolate or Ghost.', () => Na__DlOutliner__ShowAll());
        const homeBtn    = Na__DlOutliner__ToolButton(Na__DlPopOutHost__Icon('PopOut', 16), 'Pop Out', '', '', () => Na__DlOutliner__ToggleHome());
        const closeBtn   = Na__DlOutliner__ToolButton(Na__DlPopOutHost__Icon('Close', 16), 'Close', 'O', 'Close the outliner. O opens it again.', () => Na__DlOutliner__Close());
        head.append(icon, title, code, audit, info, spacer, frameBtn, showAllBtn, homeBtn, closeBtn);

        // TOOLBAR | Find, group by, unfold and fold all
        const bar    = El('div', 'na-dl-aot__toolbar');
        const search = El('label', 'na-dl-aot__search');
        const glass  = El('span', 'na-dl-aot__search-icon');
        glass.innerHTML = Na__DlPopOutHost__Icon('Search', 14);
        const input  = El('input', 'na-dl-aot__search-input');
        input.type         = 'search';
        input.placeholder  = 'Find a part, Vale ID, UID or material';
        input.autocomplete = 'off';
        input.spellcheck   = false;
        input.setAttribute('aria-label', 'Find a part');
        const clear = El('button', 'na-dl-aot__search-clear');
        clear.type      = 'button';
        clear.hidden    = true;
        clear.innerHTML = Na__DlPopOutHost__Icon('Close', 12);
        clear.setAttribute('aria-label', 'Clear the search');
        search.append(glass, input, clear);

        const groupSel = El('select', 'na-dl-aot__group');
        Na__DlAotModel__GROUP_MODES.forEach((m) => {
            const opt = El('option');
            opt.value       = m.key;
            opt.textContent = m.label;
            groupSel.appendChild(opt);
        });
        groupSel.value = st.groupBy;
        groupSel.setAttribute('aria-label', 'Group by');
        Na__DlTip__Attach(groupSel, { Title : 'Group by', Help : 'The assembly tree, or the parts listed under their Vale ID, face material or tier.' });

        const unfoldBtn = Na__DlOutliner__ToolButton(Na__DlOutliner__LocalIcon('UnfoldAll', 16), 'Unfold All', '', 'Open every branch.', () => Na__DlOutliner__SetAllExpanded(true));
        const foldBtn   = Na__DlOutliner__ToolButton(Na__DlOutliner__LocalIcon('FoldAll', 16), 'Fold All', '', 'Close every branch.', () => Na__DlOutliner__SetAllExpanded(false));
        bar.append(search, groupSel, unfoldBtn, foldBtn);

        // BODY | The tree, the divider, the Selection pane
        const body  = El('div', 'na-dl-aot__body');
        const tree  = El('div', 'na-dl-aot__tree');
        tree.setAttribute('role', 'tree');
        tree.setAttribute('aria-label', 'Parts of the detail');
        tree.tabIndex = 0;
        const list  = El('div', 'na-dl-aot__list');
        list.setAttribute('role', 'presentation');
        const empty = El('div', 'na-dl-aot__empty');
        empty.hidden = true;
        tree.append(list, empty);

        const divider = El('div', 'na-dl-aot__divider');
        divider.setAttribute('role', 'separator');
        divider.setAttribute('aria-orientation', 'horizontal');
        divider.setAttribute('aria-label', 'Resize the Selection pane');
        divider.tabIndex = 0;

        const details = El('div', 'na-dl-aot__details');
        details.setAttribute('aria-label', 'Selection');
        body.append(tree, divider, details);

        // STATUS
        const status = El('div', 'na-dl-aot__status');
        const counts = El('span', 'na-dl-aot__counts');
        const gap    = El('span', 'na-dl-aot__spacer');
        const pick   = El('span', 'na-dl-aot__pick');
        pick.innerHTML = Na__DlPopOutHost__Icon('PickIn3d', 13);
        const pickWords = El('span');
        pickWords.textContent = '3D clicks select';
        pick.appendChild(pickWords);
        Na__DlTip__Attach(pick, { Title : 'Pick only', Help : 'While the outliner is open, a click on a part in 3D selects it instead of opening or shutting it, and anything moving stops. Close the outliner to operate the parts again.' });
        status.append(counts, gap, pick);

        // GRIP | The docked panel's width
        const grip = El('div', 'na-dl-aot__grip');
        grip.setAttribute('role', 'separator');
        grip.setAttribute('aria-orientation', 'vertical');
        grip.setAttribute('aria-label', 'Resize the outliner');

        root.append(head, bar, body, status, grip);
        st.parts = { head, code, audit, homeBtn, input, search : input, searchClear : clear, groupSel, tree, list, empty, divider, details, status, counts, pick, grip };

        // WIRING | Find
        input.addEventListener('input', () => Na__DlOutliner__SetQuery(input.value));
        input.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowDown' || event.key === 'Enter') {
                event.preventDefault();
                tree.focus({ preventScroll : true });
                const first = st.rows.find((r) => r.type === 'node' && r.matched) || st.rows[0];
                if (first) Na__DlOutliner__SelectId(first.id);
            } else if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                if (input.value) Na__DlOutliner__SetQuery('');
                else tree.focus({ preventScroll : true });
            }
        });
        clear.addEventListener('click', (event) => { event.preventDefault(); Na__DlOutliner__SetQuery(''); input.focus(); });
        groupSel.addEventListener('change', () => Na__DlOutliner__SetGroupBy(groupSel.value));

        // WIRING | The tree: click selects, the fold folds, the eye hides, a double click frames, a right click opens the menu
        tree.addEventListener('click', (event) => {
            const rowEl = event.target.closest('.na-dl-aot-row');
            if (!rowEl) return;
            const id  = rowEl.getAttribute('data-id');
            const act = event.target.closest('[data-act]');
            if (act && act.getAttribute('data-act') === 'fold') {
                const row = Na__DlOutliner__Row(id);
                Na__DlOutliner__SetExpanded(id, !(row && row.expanded));
            } else if (act && act.getAttribute('data-act') === 'eye') {
                Na__DlOutliner__ToggleHidden(id);
            } else if (id !== st.selectedId) {
                Na__DlOutliner__SelectId(id);
            }
            tree.focus({ preventScroll : true });
        });
        tree.addEventListener('dblclick', (event) => {
            const rowEl = event.target.closest('.na-dl-aot-row');
            if (!rowEl || event.target.closest('[data-act]')) return;
            Na__DlOutliner__Frame(rowEl.getAttribute('data-id'));
        });
        tree.addEventListener('contextmenu', (event) => {
            const rowEl = event.target.closest('.na-dl-aot-row');
            if (!rowEl) return;
            event.preventDefault();
            const id = rowEl.getAttribute('data-id');
            if (id !== st.selectedId) Na__DlOutliner__SelectId(id);
            Na__DlOutliner__OpenMenu(id, tree.ownerDocument, event.clientX, event.clientY, 'tree');
        });
        tree.addEventListener('keydown', Na__DlOutliner__OnTreeKey);

        // WIRING | Ctrl+F anywhere in the outliner finds; the Selection pane's Ctrl+C copies the details too
        root.addEventListener('keydown', (event) => {
            const mod = event.ctrlKey || event.metaKey;
            if (mod && (event.key === 'f' || event.key === 'F')) {
                event.preventDefault();
                event.stopPropagation();
                Na__DlOutliner__FocusSearch();
            }
        });
        details.tabIndex = -1;
        details.addEventListener('keydown', (event) => {
            const mod = event.ctrlKey || event.metaKey;
            if (!mod || (event.key !== 'c' && event.key !== 'C')) return;
            const view = Na__DlOutliner__ViewOf(details);
            if (view.getSelection && String(view.getSelection())) return;
            if (!st.selectedId) return;
            event.preventDefault();
            Na__DlOutliner__CopyDetails(st.selectedId, view);
        });

        // WIRING | The divider: the Selection pane's height
        Na__DlOutliner__DragWith(divider, (event) => {
            const bodyBox = body.getBoundingClientRect();
            const maxH    = Math.max(Na__DlOutliner__DETAILS_MIN_PX, bodyBox.height - Na__DlOutliner__TREE_MIN_PX);
            st.detailsPx  = Math.max(Na__DlOutliner__DETAILS_MIN_PX, Math.min(maxH, bodyBox.bottom - event.clientY));
            Na__DlOutliner__ApplySizes();
        }, () => Na__DlOutliner__Write('DetailsPx', Math.round(st.detailsPx)));
        divider.addEventListener('keydown', (event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            event.stopPropagation();
            st.detailsPx = Math.max(Na__DlOutliner__DETAILS_MIN_PX, st.detailsPx + (event.key === 'ArrowUp' ? 24 : -24));
            Na__DlOutliner__ApplySizes();
            Na__DlOutliner__Write('DetailsPx', Math.round(st.detailsPx));
        });

        // WIRING | The grip: the docked panel's width
        Na__DlOutliner__DragWith(grip, (event) => {
            const box = root.getBoundingClientRect();
            st.dockWidthPx = Math.max(Na__DlOutliner__DOCK_W_MIN_PX, Math.min(Na__DlOutliner__DOCK_W_MAX_PX, event.clientX - box.left));
            Na__DlOutliner__ApplySizes();
        }, () => Na__DlOutliner__Write('DockWidthPx', Math.round(st.dockWidthPx)));

        Na__DlOutliner__ApplySizes();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Opening, Closing and the Two Homes (the Stage and Its Own Window)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | After Opening or Closing: Pick Only, the Head, and Tell Main
    // ------------------------------------------------------------
    function Na__DlOutliner__AfterOpenChange() {
        const st = Na__DlOutliner__State;
        Na__DlKinematics__SetPickOnly(st.open && Boolean(st.sceneCtx));        // <-- Open: 3D clicks select and anything moving stops
        if (st.open) {
            if (st.dirty) Na__DlOutliner__RefreshAll();
            else Na__DlOutliner__RenderHead();
        }
        if (typeof st.options.onOpenChange === 'function') st.options.onOpenChange(st.open, st.home);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Key the Outliner's Window Did Not Use Goes On to the App
    // ------------------------------------------------------------
    // Keys pressed in the pop-out never reach the page, so: O closes the
    // window (as it closes the outliner on the page), the arrows step the
    // parts from anywhere but the Selection pane (which scrolls), and the
    // viewer's other plain keys (X, M, C, Escape...) are passed to the page.
    // ------------------------------------------------------------
    function Na__DlOutliner__ForwardWindowKey(event) {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
        const t   = event.target;
        const tag = t && t.tagName ? t.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        const k = event.key || '';
        if (k === 'o' || k === 'O') {
            event.preventDefault();
            Na__DlOutliner__Close();
            return;
        }
        if (k.indexOf('Arrow') === 0) {
            const details = Na__DlOutliner__State.parts.details;
            if (details && t && t.nodeType === 1 && details.contains(t)) return;
            Na__DlOutliner__HandleStageKey(event);
            return;
        }
        if (k.length !== 1 && k !== 'Escape') return;
        window.dispatchEvent(new KeyboardEvent('keydown', { key : k, code : event.code, shiftKey : event.shiftKey, bubbles : true, cancelable : true }));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Window's Title
    // ------------------------------------------------------------
    function Na__DlOutliner__WindowTitle() {
        const model = Na__DlOutliner__State.model;
        return 'Assembly Outliner' + (model && model.detailId ? ' | ' + model.detailId + (model.detailName ? ' ' + model.detailName : '') : ' | Detail Library');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Put the Element Back on the Stage, Where It Was
    // ------------------------------------------------------------
    function Na__DlOutliner__ReturnToStage() {
        const st = Na__DlOutliner__State;
        if (!st.rootEl || !st.dockParent) return;
        const next = (st.dockNext && st.dockNext.parentNode === st.dockParent) ? st.dockNext : null;
        st.dockParent.insertBefore(st.rootEl, next);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Open the Outliner in Its Own Window (From a Click; False When the Browser Refused)
    // ------------------------------------------------------------
    function Na__DlOutliner__OpenWindow() {
        const st = Na__DlOutliner__State;
        if (Na__DlPopOutHost__IsOpen(Na__DlOutliner__WINDOW_KEY)) {
            const existing = Na__DlPopOutHost__GetWindow(Na__DlOutliner__WINDOW_KEY);
            if (existing) existing.focus();
            return true;
        }
        Na__DlAotMenu__Close(false);
        Na__DlTip__Hide();
        const win = Na__DlPopOutHost__Open({
            key     : Na__DlOutliner__WINDOW_KEY,
            title   : Na__DlOutliner__WindowTitle(),
            width   : Na__DlOutliner__WINDOW_W_PX,
            onReady : (w, doc) => {
                doc.body.classList.add('na-dl-aot-window');
                st.rootEl.hidden = false;
                doc.body.appendChild(st.rootEl);                               // <-- Moved, not copied: every listener stays in this page
                st.home = 'window';
                st.open = true;
                doc.addEventListener('keydown', (event) => {                   // <-- The window's own keys: Ctrl+F finds wherever the focus is; the rest go on to the app
                    const mod = event.ctrlKey || event.metaKey;
                    if (mod && (event.key === 'f' || event.key === 'F')) { event.preventDefault(); Na__DlOutliner__FocusSearch(); return; }
                    Na__DlOutliner__ForwardWindowKey(event);
                });
            },
            onClosed : () => {
                Na__DlAotMenu__Close(false);
                Na__DlTip__Hide();
                Na__DlOutliner__ReturnToStage();
                if (st.dockAfterClose) {
                    st.dockAfterClose = false;
                    st.home = 'docked';
                    st.open = true;
                    st.rootEl.hidden = false;
                } else {
                    st.home = 'docked';
                    st.open = false;
                    st.rootEl.hidden = true;
                }
                Na__DlOutliner__AfterOpenChange();
            }
        });
        if (!win) return false;
        st.dirty = true;
        Na__DlOutliner__AfterOpenChange();
        if (st.parts.tree) st.parts.tree.focus({ preventScroll : true });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Open the Outliner (in the Window by Default, or Where It Was Last Left)
    // ------------------------------------------------------------
    // opts.home : 'window' or 'docked' to choose. Call from a click or a key:
    // a browser opens a window only for the person's own press.
    // ------------------------------------------------------------
    function Na__DlOutliner__Open(opts) {
        const st = Na__DlOutliner__State;
        if (!st.rootEl || Na__DlOutliner__IsClientMode()) return false;
        const o      = opts || {};
        const wanted = o.home || Na__DlOutliner__Read('Home', 'window');
        if (st.open) {
            if (st.home === 'window') { const w = Na__DlPopOutHost__GetWindow(Na__DlOutliner__WINDOW_KEY); if (w) w.focus(); }
            return true;
        }
        if (wanted === 'window') {
            if (Na__DlOutliner__OpenWindow()) return true;
            Na__DlAotMenu__Toast(document, 'The browser blocked the window: the outliner is docked here. Allow pop-ups for this site to use the window.', true);
        }
        st.home = 'docked';
        st.open = true;
        st.rootEl.hidden = false;
        st.dirty = true;
        Na__DlOutliner__AfterOpenChange();
        if (st.parts.tree) st.parts.tree.focus({ preventScroll : true });
        return true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Outliner (Its Window Too)
    // ------------------------------------------------------------
    function Na__DlOutliner__Close() {
        const st = Na__DlOutliner__State;
        if (!st.rootEl) return;
        Na__DlAotMenu__Close(false);
        Na__DlTip__Hide();
        if (st.home === 'window' && Na__DlPopOutHost__IsOpen(Na__DlOutliner__WINDOW_KEY)) {
            st.dockAfterClose = false;
            Na__DlPopOutHost__Close(Na__DlOutliner__WINDOW_KEY);                  // <-- Its onClosed brings the element home and hides it
            return;
        }
        st.open = false;
        st.rootEl.hidden = true;
        Na__DlOutliner__AfterOpenChange();
    }
    // ------------------------------------------------------------


    // FUNCTION | Open or Close (the O Key and the Header Button)
    // ------------------------------------------------------------
    function Na__DlOutliner__Toggle() {
        if (Na__DlOutliner__State.open) Na__DlOutliner__Close();
        else Na__DlOutliner__Open();
        return Na__DlOutliner__State.open;
    }
    // ------------------------------------------------------------


    // FUNCTION | Pop Out or Dock (the Head's Button), Remembered for Next Time
    // ------------------------------------------------------------
    function Na__DlOutliner__ToggleHome() {
        const st = Na__DlOutliner__State;
        if (st.home === 'window' && st.open) {
            Na__DlOutliner__Write('Home', 'docked');
            st.dockAfterClose = true;
            Na__DlPopOutHost__Close(Na__DlOutliner__WINDOW_KEY);
            return;
        }
        Na__DlOutliner__Write('Home', 'window');
        if (!Na__DlOutliner__OpenWindow()) {
            Na__DlAotMenu__Toast(st.rootEl.ownerDocument, 'The browser blocked the window. Allow pop-ups for this site, then press Pop Out again.', true);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Is the Outliner Open (Docked or in Its Window)?
    // ------------------------------------------------------------
    function Na__DlOutliner__IsOpen() {
        return Na__DlOutliner__State.open;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The 3D Stage: Right-Click a Part
// -----------------------------------------------------------------------------

    // FUNCTION | Right-Click a Part in 3D: Select It and Open Its Menu (Staff Only)
    // ------------------------------------------------------------
    // A right press that moved was the camera's pan, so it opens nothing.
    // ------------------------------------------------------------
    function Na__DlOutliner__AttachStage(canvasEl) {
        const st = Na__DlOutliner__State;
        if (!canvasEl || st.stageWired) return;
        st.stageWired = true;
        canvasEl.addEventListener('pointerdown', (event) => {
            if (event.button === 2) st.rightDown = { x : event.clientX, y : event.clientY };
        }, true);
        canvasEl.addEventListener('contextmenu', (event) => {
            const down = st.rightDown;
            st.rightDown = null;
            if (!st.model || st.model.nodes.size === 0 || Na__DlOutliner__IsClientMode()) return;
            if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > Na__DlOutliner__CLICK_SLOP_PX) return;
            const entry = Na__DlKinematics__PickNodeAtClient(event.clientX, event.clientY);
            if (!entry || !st.model.nodes.has(entry.uid)) return;
            event.preventDefault();
            Na__DlKinematics__HidePrompt();                                      // <-- The hover chip would sit behind the menu's title
            Na__DlOutliner__EnsureVisible(entry.uid);
            Na__DlOutliner__RebuildRows();
            Na__DlOutliner__SelectId(entry.uid);
            Na__DlOutliner__OpenMenu(entry.uid, document, event.clientX, event.clientY, 'stage');
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API: Initialise, Bind, Reveal
// -----------------------------------------------------------------------------

    // FUNCTION | Mount the Outliner Into Its Element
    // ------------------------------------------------------------
    // options : { onSelectGroup(uids), getFocusMode(), setFocusMode(mode),
    //             onOpenChange(open, home), getContext() -> { demoId,
    //             sectionEnabled }, canvasEl }
    // ------------------------------------------------------------
    function Na__DlOutliner__Initialize(containerEl, onSelectNode, options) {
        const st = Na__DlOutliner__State;
        if (!containerEl) return;
        st.rootEl       = containerEl;
        st.dockParent   = containerEl.parentNode;
        st.dockNext     = containerEl.nextSibling;
        st.onSelectNode = onSelectNode || null;
        st.options      = options || {};
        st.groupBy      = Na__DlOutliner__Read('GroupBy', 'tree');
        if (!Na__DlAotModel__GROUP_MODES.some((m) => m.key === st.groupBy)) st.groupBy = 'tree';
        st.detailsPx    = Number(Na__DlOutliner__Read('DetailsPx', Na__DlOutliner__DETAILS_H_PX)) || Na__DlOutliner__DETAILS_H_PX;
        st.dockWidthPx  = Number(Na__DlOutliner__Read('DockWidthPx', Na__DlOutliner__DOCK_W_PX)) || Na__DlOutliner__DOCK_W_PX;
        Na__DlOutliner__BuildShell();
        containerEl.hidden = true;
        st.open = false;
        if (st.options.canvasEl) Na__DlOutliner__AttachStage(st.options.canvasEl);
    }
    // ------------------------------------------------------------


    // FUNCTION | Bind a Detail's Scene (a New Detail Starts Fresh; a Rebuild of the Same Keeps the Folds and Eyes)
    // ------------------------------------------------------------
    function Na__DlOutliner__BindScene(sceneCtx) {
        const st    = Na__DlOutliner__State;
        const model = Na__DlAotModel__Build(sceneCtx);
        const same  = Boolean(model.detailId) && model.detailId === st.detailId;
        st.sceneCtx   = sceneCtx || null;
        st.model      = model;
        st.detailId   = model.detailId;
        st.selectedId = null;                                                  // <-- Main clears its selection on every bind
        if (same) {
            st.expanded = new Set(Array.from(st.expanded).filter((id) => model.nodes.has(id) || Na__DlOutliner__IsGroupId(id)));
            st.hidden   = new Set(Array.from(st.hidden).filter((uid) => model.nodes.has(uid)));
        } else {
            st.expanded = new Set(model.roots);                                // <-- A new detail opens its first level
            st.hidden   = new Set();
            Na__DlOutliner__SetQuery('', true);
        }
        Na__DlAotMenu__Close(false);
        Na__DlOutliner__ApplyHidden();
        const win = Na__DlPopOutHost__GetWindow(Na__DlOutliner__WINDOW_KEY);
        if (win && win.document) win.document.title = Na__DlOutliner__WindowTitle();
        Na__DlKinematics__SetPickOnly(st.open && Boolean(st.sceneCtx));
        st.dirty = true;
        Na__DlOutliner__RefreshAll();
    }
    // ------------------------------------------------------------


    // FUNCTION | No Detail Open (the Gallery): Empty the Tree, Keep the Window
    // ------------------------------------------------------------
    function Na__DlOutliner__ClearScene() {
        const st = Na__DlOutliner__State;
        st.sceneCtx   = null;
        st.model      = Na__DlAotModel__Build(null);
        st.detailId   = '';
        st.selectedId = null;
        st.hidden     = new Set();
        Na__DlAotMenu__Close(false);
        Na__DlKinematics__SetPickOnly(false);
        const win = Na__DlPopOutHost__GetWindow(Na__DlOutliner__WINDOW_KEY);
        if (win && win.document) win.document.title = Na__DlOutliner__WindowTitle();
        st.dirty = true;
        Na__DlOutliner__RefreshAll();
    }
    // ------------------------------------------------------------


    // FUNCTION | Show and Highlight a Part Main Has Selected (a 3D Click, Escape, the MCP)
    // ------------------------------------------------------------
    // Main already knows, so nothing is sent back to it.
    // ------------------------------------------------------------
    function Na__DlOutliner__RevealNode(uid) {
        const st = Na__DlOutliner__State;
        const id = (uid && st.model && st.model.nodes.has(uid)) ? uid : null;
        if (id) Na__DlOutliner__EnsureVisible(id);
        st.selectedId = id;
        if (!st.open) { st.dirty = true; return; }
        Na__DlOutliner__RebuildRows();
        Na__DlOutliner__RenderDetails();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The MCP Bridge: Read and Drive
// -----------------------------------------------------------------------------

    // FUNCTION | What the Outliner Shows Now
    // ------------------------------------------------------------
    // withRows : true adds the folds and the rows (the first 300); the page's
    //            getState() leaves them out to stay small.
    // ------------------------------------------------------------
    function Na__DlOutliner__GetSnapshot(withRows) {
        const st    = Na__DlOutliner__State;
        const model = st.model;
        const snap  = {
            open         : st.open,
            home         : st.home,
            windowOpen   : Na__DlPopOutHost__IsOpen(Na__DlOutliner__WINDOW_KEY),
            inWindow     : Boolean(st.rootEl && st.rootEl.ownerDocument !== document),
            windowTitle  : (() => { const w = Na__DlPopOutHost__GetWindow(Na__DlOutliner__WINDOW_KEY); return w && w.document ? w.document.title : ''; })(),
            domRows      : st.parts.list ? st.parts.list.querySelectorAll('.na-dl-aot-row').length : 0,
            detailId     : st.detailId,
            nodeCount    : model ? model.nodes.size : 0,
            partCount    : model ? model.counts.parts : 0,
            groupBy      : st.groupBy,
            query        : st.query,
            selectedId   : st.selectedId,
            hidden       : Array.from(st.hidden),
            pickOnly     : Na__DlKinematics__IsPickOnly(),
            focusMode    : Na__DlOutliner__FocusMode(),
            auditIssues  : model ? model.issues.length : 0,
            menuOpen     : Na__DlAotMenu__IsOpen(),
            rowCount     : st.rows.length
        };
        if (!withRows) return snap;
        snap.expanded = Array.from(st.expanded);
        snap.rows     = st.rows.slice(0, 300).map((r) => ({
            id       : r.id,
            type     : r.type,
            depth    : r.depth,
            label    : r.type === 'group' ? r.group.label : r.node.name,
            code     : r.node ? r.node.code : '',
            expanded : r.expanded,
            hidden   : r.uid ? Na__DlOutliner__HiddenState(r.uid) : ''
        }));
        return snap;
    }
    // ------------------------------------------------------------


    // FUNCTION | Drive the Outliner as a Person Would (Returns the Snapshot After)
    // ------------------------------------------------------------
    // cmd : open { home }, close, toggle, popOut, dock, select (uid or Vale ID),
    //       step (n), into, out, key (a key name, as pressed in the tree),
    //       search (text), groupBy (mode), unfoldAll, foldAll, hide (uid),
    //       show (uid), showAll, frame, menu (opens it at the selection),
    //       closeMenu, copyText ({ id, format }) -> { text }.
    // ------------------------------------------------------------
    function Na__DlOutliner__Command(cmd, arg) {
        const st = Na__DlOutliner__State;
        const a  = arg;
        if (cmd === 'open') Na__DlOutliner__Open(a && typeof a === 'object' ? a : { home : a || undefined });
        else if (cmd === 'close') Na__DlOutliner__Close();
        else if (cmd === 'toggle') Na__DlOutliner__Toggle();
        else if (cmd === 'popOut') { if (!(st.home === 'window' && st.open)) Na__DlOutliner__ToggleHome(); }
        else if (cmd === 'dock') { if (st.home === 'window' && st.open) Na__DlOutliner__ToggleHome(); }
        else if (cmd === 'select') {
            let uid = a && st.model && st.model.nodes.has(a) ? a : null;
            if (!uid && a && st.model) { for (const n of st.model.nodes.values()) { if (n.code === a) { uid = n.uid; break; } } }
            if (Na__DlOutliner__IsGroupId(a)) Na__DlOutliner__SelectId(a);
            else if (uid) Na__DlOutliner__RevealAndSelect(uid);
            else Na__DlOutliner__SelectId(null);
        }
        else if (cmd === 'step') Na__DlOutliner__Step(Number(a) || 1);
        else if (cmd === 'into') Na__DlOutliner__Into();
        else if (cmd === 'out') Na__DlOutliner__Out();
        else if (cmd === 'key') {
            const tree = st.parts.tree;
            if (tree) {
                const spec = typeof a === 'object' && a ? a : { key : String(a || '') };
                tree.dispatchEvent(new (Na__DlOutliner__ViewOf(tree).KeyboardEvent)('keydown', { key : spec.key, shiftKey : Boolean(spec.shift), ctrlKey : Boolean(spec.ctrl), bubbles : true, cancelable : true }));
            }
        }
        else if (cmd === 'search') Na__DlOutliner__SetQuery(a || '');
        else if (cmd === 'groupBy') Na__DlOutliner__SetGroupBy(a || 'tree');
        else if (cmd === 'unfoldAll') Na__DlOutliner__SetAllExpanded(true);
        else if (cmd === 'foldAll') Na__DlOutliner__SetAllExpanded(false);
        else if (cmd === 'hide' || cmd === 'show') {
            const target = a || st.selectedId;
            Na__DlOutliner__SetHidden(Na__DlOutliner__IsGroupId(target) ? Na__DlOutliner__GroupMembers(target) : [target], cmd === 'hide');
        }
        else if (cmd === 'showAll') Na__DlOutliner__ShowAll();
        else if (cmd === 'frame') Na__DlOutliner__Frame(a || null);
        else if (cmd === 'menu') Na__DlOutliner__OpenMenuAtSelection();
        else if (cmd === 'closeMenu') Na__DlAotMenu__Close(false);
        else if (cmd === 'copyText') {
            const spec = a && typeof a === 'object' ? a : { id : a };
            return { text : Na__DlOutliner__CopyTextFor(spec.id || st.selectedId, spec.format || 'details') };
        }
        return Na__DlOutliner__GetSnapshot(true);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlOutliner__Initialize,
        Na__DlOutliner__BindScene,
        Na__DlOutliner__ClearScene,
        Na__DlOutliner__RevealNode,
        Na__DlOutliner__Render,
        Na__DlOutliner__Open,
        Na__DlOutliner__Close,
        Na__DlOutliner__Toggle,
        Na__DlOutliner__IsOpen,
        Na__DlOutliner__HandleStageKey,
        Na__DlOutliner__GetSnapshot,
        Na__DlOutliner__Command
    };

// endregion -------------------------------------------------------------------
