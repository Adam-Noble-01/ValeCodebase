// =============================================================================
// VALEVISION DETAIL LIBRARY - ASSEMBLY OUTLINER - THE SELECTION PANE
// =============================================================================
//
// FILE       : Na__DetailLibrary__AssemblyOutliner__Details__.js
// NAMESPACE  : Na__DlAotDetails
// MODULE     : AssemblyOutliner - Selection Pane (a Part, a Group, the Detail)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Show everything known about the selected part under the tree:
//              its name, Vale ID and UID, its path as steps to click, where it
//              sits, its materials, resources, joint, mechanism and audit,
//              its 2D views small, and the buttons that act on it; a group's
//              members; or, with nothing selected, the detail's totals
// CREATED    : 08-Dec-2026
//
// DESCRIPTION:
// - The Scene Inspector's details pane is the reference (Adam, 08-Dec-2026:
//   "reference the TrueVision 3d scene inspector window"): sections of
//   label and value, values in a mono face where they are codes, a copy
//   button on each value when the pointer is over it.
// - Icons with tips, never words on buttons (the Detail Library's rule).
// - Everything is made in the document the pane is in, so it works the same
//   docked and in the pop-out window.
//
// INTEGRATION:
// - Used by Na__DetailLibrary__AssemblyOutliner__.js. Looks in
//   Na__DetailLibrary__Styles__AssemblyOutliner__.css.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Version 0.0.1 (Detail Library v0.7.12)
// - First version: RenderPart, RenderGroup, RenderOverview.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    import { Na__DlIcon__Make } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
    import { Na__DlTip__Attach } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';
    import { Na__DlPopOutHost__Icon } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__PopOutWindow__.js';
    import { Na__DlInspector__BuildOrthoSvg } from '../30__System__ViewerTools/Na__DetailLibrary__InspectorAndViews2d__.js';
    import { Na__DlAotModel__Ancestors } from './Na__DetailLibrary__AssemblyOutliner__Model__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | An Icon Button With Its Tip (an SVG Icon or a Library Icon)
    // ------------------------------------------------------------
    // spec : { svg | dlIcon, title, key, help, on, onClick }
    // ------------------------------------------------------------
    function Na__DlAotDetails__IconButton(doc, spec) {
        const b = doc.createElement('button');
        b.type      = 'button';
        b.className = 'na-dl-aot-btn' + (spec.on ? ' is-on' : '');
        if (spec.svg) b.innerHTML = Na__DlPopOutHost__Icon(spec.svg, 16);
        else if (spec.dlIcon) b.appendChild(Na__DlIcon__Make(spec.dlIcon, spec.title));
        b.setAttribute('aria-label', spec.title);
        if (typeof spec.on === 'boolean') b.setAttribute('aria-pressed', String(spec.on));
        if (spec.disabled) b.disabled = true;
        Na__DlTip__Attach(b, { Title : spec.title, Key : spec.key || '', Help : spec.help || '' });
        b.addEventListener('click', (event) => { event.stopPropagation(); if (typeof spec.onClick === 'function') spec.onClick(event); });
        return b;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Section Heading
    // ------------------------------------------------------------
    function Na__DlAotDetails__Heading(doc, text) {
        const h = doc.createElement('h5');
        h.className   = 'na-dl-aot-det__heading';
        h.textContent = text;
        return h;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Label and Value Rows, Each Value With Its Copy Button
    // ------------------------------------------------------------
    function Na__DlAotDetails__KvList(doc, rows, onCopy) {
        const dl = doc.createElement('dl');
        dl.className = 'na-dl-aot-kv';
        rows.forEach((r) => {
            const dt = doc.createElement('dt');
            dt.textContent = r.label;
            const dd = doc.createElement('dd');
            if (r.mono) dd.classList.add('is-mono');
            const words = doc.createElement('span');
            words.className   = 'na-dl-aot-kv__value';
            words.textContent = r.value;
            dd.appendChild(words);
            if (typeof onCopy === 'function') {
                const copy = doc.createElement('button');
                copy.type      = 'button';
                copy.className = 'na-dl-aot-kv__copy';
                copy.innerHTML = Na__DlPopOutHost__Icon('CopyPath', 13);
                copy.setAttribute('aria-label', 'Copy ' + r.label);
                Na__DlTip__Attach(copy, { Title : 'Copy ' + r.label });
                copy.addEventListener('click', (event) => { event.stopPropagation(); onCopy(r.value, r.label, event); });
                dd.appendChild(copy);
            }
            dl.append(dt, dd);
        });
        return dl;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Tier Glyph in Its Colour
    // ------------------------------------------------------------
    function Na__DlAotDetails__Glyph(doc, tier) {
        const g = doc.createElement('span');
        g.className = 'na-dl-aot-det__glyph na-dl-aot-tier--' + tier.key;
        g.appendChild(Na__DlIcon__Make(tier.icon, tier.code));
        Na__DlTip__Attach(g, { Title : tier.name, Key : tier.code });
        return g;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Empty the Pane
    // ------------------------------------------------------------
    function Na__DlAotDetails__Clear(host) {
        while (host.firstChild) host.removeChild(host.firstChild);
        host.scrollTop = 0;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | One Part
// -----------------------------------------------------------------------------

    // FUNCTION | The Selected Part
    // ------------------------------------------------------------
    // input : { model, desc (Model Describe), focusMode, hiddenState,
    //           actions : { frame, isolate, ghost, toggleHide, copyDetails,
    //                       views2d, select(uid), copyValue(value, label, event) } }
    // ------------------------------------------------------------
    function Na__DlAotDetails__RenderPart(host, input) {
        if (!host) return;
        const doc  = host.ownerDocument || document;
        const desc = input.desc;
        const node = desc.node;
        const act  = input.actions || {};
        Na__DlAotDetails__Clear(host);

        // HEAD | Glyph, name, Vale ID, tier and UID
        const head = doc.createElement('div');
        head.className = 'na-dl-aot-det__head';
        head.appendChild(Na__DlAotDetails__Glyph(doc, node.tier));
        const titles = doc.createElement('div');
        titles.className = 'na-dl-aot-det__titles';
        const name = doc.createElement('div');
        name.className   = 'na-dl-aot-det__name';
        name.textContent = node.name;
        const sub = doc.createElement('div');
        sub.className   = 'na-dl-aot-det__sub';
        sub.textContent = [node.code, node.tier.name, node.uid].filter(Boolean).join('  |  ');
        titles.append(name, sub);
        head.appendChild(titles);
        host.appendChild(head);

        // ACTIONS | Icons with tips
        const hidden  = input.hiddenState ? input.hiddenState(node.uid) : '';
        const actions = doc.createElement('div');
        actions.className = 'na-dl-aot-det__actions';
        actions.append(
            Na__DlAotDetails__IconButton(doc, { svg : 'Frame', title : 'Frame in 3D', key : 'F', help : 'Fly the camera to this part.', onClick : act.frame }),
            Na__DlAotDetails__IconButton(doc, { dlIcon : 'FocusIsolate', title : 'Isolate', key : 'I', help : 'Show this part alone. Again to bring the rest back.', on : input.focusMode === 'isolate', onClick : act.isolate }),
            Na__DlAotDetails__IconButton(doc, { dlIcon : 'FocusGhost', title : 'Ghost Others', key : 'G', help : 'Fade the other parts so this one reads clearly.', on : input.focusMode === 'ghost', onClick : act.ghost }),
            Na__DlAotDetails__IconButton(doc, { svg : hidden ? 'Hidden' : 'Visible', title : hidden ? 'Show' : 'Hide', key : 'H', help : hidden === 'inherited' ? 'A parent hides it: show the parent.' : '', on : Boolean(hidden), onClick : act.toggleHide }),
            Na__DlAotDetails__IconButton(doc, { svg : 'CopyPath', title : 'Copy Details', key : 'Ctrl+C', help : 'Everything here, ready to paste into a bug report.', onClick : act.copyDetails })
        );
        if (node.hasViews2d && typeof act.views2d === 'function') {
            actions.appendChild(Na__DlAotDetails__IconButton(doc, { dlIcon : 'Views2d', title : '2D Views', help : 'Front, Right and Top, large, in the main window.', onClick : act.views2d }));
        }
        host.appendChild(actions);

        // PATH | Each step a button to select it
        const crumbs = doc.createElement('div');
        crumbs.className = 'na-dl-aot-det__crumbs';
        const chain = Na__DlAotModel__Ancestors(input.model, node.uid);
        chain.forEach((uid) => {
            const n    = input.model.nodes.get(uid);
            const step = doc.createElement('button');
            step.type        = 'button';
            step.className   = 'na-dl-aot-det__crumb';
            step.textContent = n ? n.name : uid;
            Na__DlTip__Attach(step, { Title : n ? n.name : uid, Key : uid, Help : 'Select it.' });
            step.addEventListener('click', () => { if (typeof act.select === 'function') act.select(uid); });
            const sep = doc.createElement('span');
            sep.className   = 'na-dl-aot-det__crumb-sep';
            sep.textContent = '>';
            crumbs.append(step, sep);
        });
        const here = doc.createElement('span');
        here.className   = 'na-dl-aot-det__crumb is-here';
        here.textContent = node.name;
        crumbs.appendChild(here);
        host.appendChild(crumbs);

        // SECTIONS | Label and value, each value copied on its own
        desc.sections.forEach((s) => {
            const rows = s.rows.filter((r) => r.label !== 'Path');          // <-- The path is the steps above
            if (rows.length === 0) return;
            const box = doc.createElement('section');
            box.className = 'na-dl-aot-det__section';
            box.append(Na__DlAotDetails__Heading(doc, s.title), Na__DlAotDetails__KvList(doc, rows, act.copyValue));
            host.appendChild(box);
        });

        // 2D VIEWS | Small, beside each other
        const asset = node.entry.assetDoc;
        const views = asset && asset.DetailAsset__Record__Views2d;
        if (views) {
            const box = doc.createElement('section');
            box.className = 'na-dl-aot-det__section';
            box.appendChild(Na__DlAotDetails__Heading(doc, '2D views'));
            const grid = doc.createElement('div');
            grid.className = 'na-dl-aot-det__views';
            [['Views2d__FrontElevation', 'Front'], ['Views2d__RightElevation', 'Right'], ['Views2d__TopPlan', 'Top']].forEach(([key, word]) => {
                const blk = views[key];
                if (!blk || !Array.isArray(blk.View__SegmentsMm) || blk.View__SegmentsMm.length === 0) return;
                const cell = doc.createElement('figure');
                cell.className = 'na-dl-aot-det__view';
                cell.appendChild(Na__DlInspector__BuildOrthoSvg(blk, doc));
                const cap = doc.createElement('figcaption');
                cap.textContent = blk.View__Label || word;
                cell.appendChild(cap);
                grid.appendChild(cell);
            });
            if (grid.childNodes.length > 0) {
                box.appendChild(grid);
                host.appendChild(box);
            }
        }

        // SUMMARY | The asset's own words, last
        if (desc.summary) {
            const box = doc.createElement('section');
            box.className = 'na-dl-aot-det__section';
            box.appendChild(Na__DlAotDetails__Heading(doc, 'Summary'));
            const p = doc.createElement('p');
            p.className   = 'na-dl-aot-det__summary';
            p.textContent = desc.summary;
            box.appendChild(p);
            host.appendChild(box);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | A Group, and the Whole Detail
// -----------------------------------------------------------------------------

    // FUNCTION | A Group-By Row: Its Members to Click
    // ------------------------------------------------------------
    // input : { model, group, allHidden, actions : { frame, toggleHide, copyList, select(uid) } }
    // ------------------------------------------------------------
    function Na__DlAotDetails__RenderGroup(host, input) {
        if (!host) return;
        const doc = host.ownerDocument || document;
        const g   = input.group;
        const act = input.actions || {};
        Na__DlAotDetails__Clear(host);

        const head = doc.createElement('div');
        head.className = 'na-dl-aot-det__head';
        const titles = doc.createElement('div');
        titles.className = 'na-dl-aot-det__titles';
        const name = doc.createElement('div');
        name.className   = 'na-dl-aot-det__name';
        name.textContent = g.label;
        const sub = doc.createElement('div');
        sub.className   = 'na-dl-aot-det__sub';
        sub.textContent = [g.sub, g.members.length + (g.members.length === 1 ? ' part' : ' parts')].filter(Boolean).join('  |  ');
        titles.append(name, sub);
        head.appendChild(titles);
        host.appendChild(head);

        const actions = doc.createElement('div');
        actions.className = 'na-dl-aot-det__actions';
        actions.append(
            Na__DlAotDetails__IconButton(doc, { svg : 'Frame', title : 'Frame All', key : 'F', help : 'Fly the camera to every part in this group.', onClick : act.frame }),
            Na__DlAotDetails__IconButton(doc, { svg : input.allHidden ? 'Hidden' : 'Visible', title : input.allHidden ? 'Show All in Group' : 'Hide All in Group', key : 'H', on : input.allHidden, onClick : act.toggleHide }),
            Na__DlAotDetails__IconButton(doc, { svg : 'CopyPath', title : 'Copy List', key : 'Ctrl+C', help : 'Every part in this group, one a line.', onClick : act.copyList })
        );
        host.appendChild(actions);

        const box = doc.createElement('section');
        box.className = 'na-dl-aot-det__section';
        box.appendChild(Na__DlAotDetails__Heading(doc, 'Parts'));
        const list = doc.createElement('div');
        list.className = 'na-dl-aot-det__members';
        g.members.forEach((uid) => {
            const n = input.model.nodes.get(uid);
            if (!n) return;
            const item = doc.createElement('button');
            item.type      = 'button';
            item.className = 'na-dl-aot-det__member';
            const words = doc.createElement('span');
            words.className   = 'na-dl-aot-det__member-name';
            words.textContent = n.name;
            const id = doc.createElement('span');
            id.className   = 'na-dl-aot-det__member-id';
            id.textContent = n.uid;
            item.append(words, id);
            item.addEventListener('click', () => { if (typeof act.select === 'function') act.select(uid); });
            list.appendChild(item);
        });
        box.appendChild(list);
        host.appendChild(box);
    }
    // ------------------------------------------------------------


    // FUNCTION | Nothing Selected: the Detail's Totals and Its Audit
    // ------------------------------------------------------------
    // input : { model, hiddenCount, actions : { select(uid) } }
    // ------------------------------------------------------------
    function Na__DlAotDetails__RenderOverview(host, input) {
        if (!host) return;
        const doc   = host.ownerDocument || document;
        const model = input.model;
        const act   = input.actions || {};
        Na__DlAotDetails__Clear(host);

        if (!model || model.nodes.size === 0) {
            const p = doc.createElement('p');
            p.className   = 'na-dl-aot-det__hint';
            p.textContent = 'Open a detail to see its parts.';
            host.appendChild(p);
            return;
        }

        const head = doc.createElement('div');
        head.className = 'na-dl-aot-det__head';
        const glyph = doc.createElement('span');
        glyph.className = 'na-dl-aot-det__glyph na-dl-aot-tier--asm';
        glyph.appendChild(Na__DlIcon__Make('TierDetails', 'ASM'));
        const titles = doc.createElement('div');
        titles.className = 'na-dl-aot-det__titles';
        const name = doc.createElement('div');
        name.className   = 'na-dl-aot-det__name';
        name.textContent = model.detailName || model.detailId;
        const sub = doc.createElement('div');
        sub.className   = 'na-dl-aot-det__sub';
        sub.textContent = [model.detailId, model.tierName].filter(Boolean).join('  |  ');
        titles.append(name, sub);
        head.append(glyph, titles);
        host.appendChild(head);

        const hint = doc.createElement('p');
        hint.className   = 'na-dl-aot-det__hint';
        hint.textContent = 'Select a part: click it here or in 3D, or use the arrow keys.';
        host.appendChild(hint);

        const c    = model.counts;
        const rows = [
            { label : 'Nodes', value : String(c.nodes) },
            { label : 'Parts', value : String(c.parts) }
        ];
        [['grp', 'Sub-assemblies'], ['anim', 'Moving sub-assemblies'], ['cmp', 'Components'], ['prd', 'Products'], ['prf', 'Profile sweeps']].forEach(([key, word]) => {
            if (c.byTier[key]) rows.push({ label : word, value : String(c.byTier[key]) });
        });
        if (model.joints.length > 0) rows.push({ label : 'Joints', value : model.joints.map((j) => j.Joint__Id).join(', '), mono : true });
        if (model.mechanisms.length > 0) rows.push({ label : 'Mechanisms', value : model.mechanisms.map((m) => m.Mech__Id).join(', '), mono : true });
        if (input.hiddenCount > 0) rows.push({ label : 'Hidden', value : String(input.hiddenCount) });
        rows.push({ label : 'SSOT audit', value : model.issues.length === 0 ? 'Clean' : (model.issues.length + (model.issues.length === 1 ? ' issue' : ' issues')) });

        const box = doc.createElement('section');
        box.className = 'na-dl-aot-det__section';
        box.append(Na__DlAotDetails__Heading(doc, 'This detail'), Na__DlAotDetails__KvList(doc, rows, null));
        host.appendChild(box);

        if (model.issues.length > 0) {
            const issues = doc.createElement('section');
            issues.className = 'na-dl-aot-det__section';
            issues.appendChild(Na__DlAotDetails__Heading(doc, 'Audit issues'));
            const list = doc.createElement('div');
            list.className = 'na-dl-aot-det__members';
            model.issues.forEach((issue) => {
                const item = doc.createElement('button');
                item.type      = 'button';
                item.className = 'na-dl-aot-det__member is-warn';
                const words = doc.createElement('span');
                words.className   = 'na-dl-aot-det__member-name';
                words.textContent = issue.text;
                const id = doc.createElement('span');
                id.className   = 'na-dl-aot-det__member-id';
                id.textContent = issue.uid;
                item.append(words, id);
                item.addEventListener('click', () => { if (typeof act.select === 'function') act.select(issue.uid); });
                list.appendChild(item);
            });
            issues.appendChild(list);
            host.appendChild(issues);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Selection Pane
    // ------------------------------------------------------------
    export {
        Na__DlAotDetails__RenderPart,
        Na__DlAotDetails__RenderGroup,
        Na__DlAotDetails__RenderOverview,
        Na__DlAotDetails__IconButton
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
