// =============================================================================
// VALEVISION DETAIL LIBRARY - ASSEMBLY OUTLINER - THE TREE
// =============================================================================
//
// FILE       : Na__DetailLibrary__AssemblyOutliner__Tree__.js
// NAMESPACE  : Na__DlAotTree
// MODULE     : AssemblyOutliner - Rows, Folding, Eyes and Search Marks
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Turn the outliner's model and view state into the rows on
//              screen: the assembly tree or a group-by list, each row with
//              its fold, tier glyph, name, Vale ID, quantity, joint, audit
//              flag, count and eye
// CREATED    : 08-Dec-2026
//
// DESCRIPTION:
// - The look is the Scene Inspector's (ValeVision 3D 72__System__SceneInspector,
//   Adam, 08-Dec-2026: "reference the TrueVision 3d scene inspector window"):
//   26 px rows at 12.5 px, the fold and eye 20 px, the selected row a blue
//   wash with a 3 px blue bar, a hidden part's eye struck through and one a
//   parent hides faint.
// - SEARCH keeps each match's parents, opens every path to a match, and
//   marks the matched words.
// - GROUP BY lists the parts under their Vale ID, face material or tier,
//   so "every part in MAT310" is one row to select.
// - Rows are rebuilt when the shape of the list changes (folding, search,
//   grouping, eyes); a new selection only moves the highlight.
//
// INTEGRATION:
// - Used by Na__DetailLibrary__AssemblyOutliner__.js. Looks in
//   Na__DetailLibrary__Styles__AssemblyOutliner__.css.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Version 0.0.1 (Detail Library v0.7.12)
// - First version: ComputeRows, Render, MarkSelected, RowElement.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    import { Na__DlIcon__Make } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
    import { Na__DlTip__Attach } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';
    import { Na__DlPopOutHost__Icon } from '../10__System__EngineHost/Na__DetailLibrary__EngineHost__PopOutWindow__.js';
    import { Na__DlAotModel__Ancestors, Na__DlAotModel__Groups } from './Na__DetailLibrary__AssemblyOutliner__Model__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    const Na__DlAotTree__INDENT_PX = 16;                                         // <-- Each level in
    const Na__DlAotTree__START_PX  = 6;
    const Na__DlAotTree__ROW_ID    = 'naDlAotRow__';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Rows
// -----------------------------------------------------------------------------

    // FUNCTION | The Rows to Show: [{ id, type, uid, depth, hasKids, expanded, node, group, parentId, matched }]
    // ------------------------------------------------------------
    // view : { groupBy, expanded : Set, query }
    // ------------------------------------------------------------
    function Na__DlAotTree__ComputeRows(model, view) {
        const rows = [];
        if (!model || model.nodes.size === 0) return rows;
        const q = String(view.query || '').trim().toLowerCase();

        if (!view.groupBy || view.groupBy === 'tree') {
            let keep    = null;
            let matched = null;
            if (q) {
                keep    = new Set();
                matched = new Set();
                for (const node of model.nodes.values()) {
                    if (node.search.indexOf(q) < 0) continue;
                    matched.add(node.uid);
                    keep.add(node.uid);
                    Na__DlAotModel__Ancestors(model, node.uid).forEach((a) => keep.add(a));
                }
            }
            const seen  = new Set();
            const visit = (uid, parentId) => {
                if (seen.has(uid) || (keep && !keep.has(uid))) return;
                seen.add(uid);
                const node     = model.nodes.get(uid);
                const kids     = keep ? node.children.filter((c) => keep.has(c)) : node.children;
                const expanded = kids.length > 0 && (keep ? true : view.expanded.has(uid));   // <-- A search opens every path to a match
                rows.push({
                    id       : uid,
                    type     : 'node',
                    uid      : uid,
                    depth    : node.depth,
                    hasKids  : kids.length > 0,
                    expanded : expanded,
                    node     : node,
                    group    : null,
                    parentId : parentId,
                    matched  : !matched || matched.has(uid)
                });
                if (expanded) kids.forEach((c) => visit(c, uid));
            };
            model.roots.forEach((uid) => visit(uid, null));
            return rows;
        }

        Na__DlAotModel__Groups(model, view.groupBy).forEach((g) => {
            const groupHit = q && (g.key.toLowerCase().indexOf(q) >= 0 || String(g.sub || '').toLowerCase().indexOf(q) >= 0);
            const members  = (!q || groupHit) ? g.members : g.members.filter((uid) => model.nodes.get(uid).search.indexOf(q) >= 0);
            if (members.length === 0) return;
            const expanded = q ? true : view.expanded.has(g.id);
            rows.push({
                id       : g.id,
                type     : 'group',
                uid      : null,
                depth    : 0,
                hasKids  : true,
                expanded : expanded,
                node     : null,
                group    : { id : g.id, key : g.key, label : g.label, sub : g.sub, members : members, all : g.members },
                parentId : null,
                matched  : true
            });
            if (!expanded) return;
            members.forEach((uid) => rows.push({
                id       : uid,
                type     : 'node',
                uid      : uid,
                depth    : 1,
                hasKids  : false,
                expanded : false,
                node     : model.nodes.get(uid),
                group    : null,
                parentId : g.id,
                matched  : true
            }));
        });
        return rows;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Words With the Search Marked in Bold
    // ------------------------------------------------------------
    function Na__DlAotTree__Marked(doc, text, query) {
        const frag  = doc.createDocumentFragment();
        const words = String(text || '');
        const q     = String(query || '').trim();
        const at    = q ? words.toLowerCase().indexOf(q.toLowerCase()) : -1;
        if (at < 0) { frag.appendChild(doc.createTextNode(words)); return frag; }
        frag.appendChild(doc.createTextNode(words.slice(0, at)));
        const mark = doc.createElement('b');
        mark.textContent = words.slice(at, at + q.length);
        frag.appendChild(mark);
        frag.appendChild(doc.createTextNode(words.slice(at + q.length)));
        return frag;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Small Icon Span From an SVG String
    // ------------------------------------------------------------
    function Na__DlAotTree__Svg(doc, name, size, className) {
        const span = doc.createElement('span');
        span.className = className || 'na-dl-aot-svg';
        span.innerHTML = Na__DlPopOutHost__Icon(name, size || 14);
        return span;
    }
    // ------------------------------------------------------------


    // FUNCTION | One Row's Element
    // ------------------------------------------------------------
    // look : { doc, selectedId, query, groupBy, hiddenState(uid) -> 'own' | 'inherited' | '' }
    // ------------------------------------------------------------
    function Na__DlAotTree__RowElement(row, look) {
        const doc  = look.doc;
        const el   = doc.createElement('div');
        const node = row.node;
        const isGroup = row.type === 'group';
        const hidden  = isGroup
            ? (row.group.all.every((uid) => look.hiddenState(uid) !== '') ? 'own' : '')
            : look.hiddenState(row.uid);

        el.className = 'na-dl-aot-row'
            + (isGroup ? ' na-dl-aot-row--group' : '')
            + (row.hasKids && !isGroup ? ' na-dl-aot-row--branch' : '')
            + (row.id === look.selectedId ? ' is-selected' : '')
            + (row.matched ? '' : ' is-dim')
            + (hidden ? ' is-hidden' : '');
        el.id = Na__DlAotTree__ROW_ID + String(row.id).replace(/[^A-Za-z0-9_-]/g, '_');
        el.setAttribute('role', 'treeitem');
        el.setAttribute('aria-level', String(row.depth + 1));
        el.setAttribute('aria-selected', row.id === look.selectedId ? 'true' : 'false');
        if (row.hasKids) el.setAttribute('aria-expanded', row.expanded ? 'true' : 'false');
        el.setAttribute('data-id', row.id);
        el.style.paddingLeft = (Na__DlAotTree__START_PX + row.depth * Na__DlAotTree__INDENT_PX) + 'px';

        // FOLD
        if (row.hasKids) {
            const fold = doc.createElement('button');
            fold.type      = 'button';
            fold.tabIndex  = -1;
            fold.className = 'na-dl-aot-row__fold' + (row.expanded ? ' is-open' : '');
            fold.setAttribute('data-act', 'fold');
            fold.setAttribute('aria-label', row.expanded ? 'Fold' : 'Unfold');
            fold.innerHTML = Na__DlPopOutHost__Icon('Chevron', 14);
            el.appendChild(fold);
        } else {
            const gap = doc.createElement('span');
            gap.className = 'na-dl-aot-row__fold-space';
            el.appendChild(gap);
        }

        // GLYPH | The tier's icon in its colour (a group's: by what it groups)
        const glyph = doc.createElement('span');
        if (isGroup) {
            const groupIcon = look.groupBy === 'material' ? 'TierResources' : (look.groupBy === 'tier' ? 'Parts' : 'TierComponents');
            glyph.className = 'na-dl-aot-row__glyph na-dl-aot-tier--group';
            glyph.appendChild(Na__DlIcon__Make(groupIcon, ''));
        } else {
            glyph.className = 'na-dl-aot-row__glyph na-dl-aot-tier--' + node.tier.key;
            glyph.appendChild(Na__DlIcon__Make(node.tier.icon, node.tier.code));
            Na__DlTip__Attach(glyph, { Title : node.tier.name, Key : node.tier.code });
        }
        el.appendChild(glyph);

        // NAME
        const label = doc.createElement('span');
        label.className = 'na-dl-aot-row__label';
        if (isGroup) {
            label.appendChild(Na__DlAotTree__Marked(doc, row.group.label, look.query));
            if (row.group.sub) {
                const sub = doc.createElement('span');
                sub.className = 'na-dl-aot-row__sub';
                sub.appendChild(Na__DlAotTree__Marked(doc, row.group.sub, look.query));
                label.appendChild(sub);
            }
        } else {
            label.appendChild(Na__DlAotTree__Marked(doc, node.name, look.query));
        }
        el.appendChild(label);

        // CODE | The Vale ID in the tree, the UID in a group (the group already names the ID)
        if (!isGroup) {
            const codeText = (look.groupBy && look.groupBy !== 'tree') ? node.uid : node.code;
            if (codeText) {
                const code = doc.createElement('span');
                code.className = 'na-dl-aot-row__code';
                code.appendChild(Na__DlAotTree__Marked(doc, codeText, look.query));
                el.appendChild(code);
            }
            if (node.qty > 1) {
                const qty = doc.createElement('span');
                qty.className   = 'na-dl-aot-row__qty';
                qty.textContent = 'x' + node.qty;
                el.appendChild(qty);
            }
        }

        const spacer = doc.createElement('span');
        spacer.className = 'na-dl-aot-row__spacer';
        el.appendChild(spacer);

        // FLAGS | A joint it turns on, a mechanism role, an audit issue
        if (!isGroup && node.joint) {
            const flag = doc.createElement('span');
            flag.className = 'na-dl-aot-row__flag na-dl-aot-row__flag--joint';
            flag.appendChild(Na__DlIcon__Make('ViewHinge', 'J'));
            Na__DlTip__Attach(flag, { Title : 'Joint ' + node.joint.Joint__Id, Help : (node.joint.Joint__Label || '') + ' (' + (node.joint.Joint__Type || 'Joint') + ', ' + (node.joint.Joint__MinAngleDeg || 0) + ' to ' + (node.joint.Joint__MaxAngleDeg || 0) + ').' });
            el.appendChild(flag);
        }
        if (!isGroup && node.roles.length > 0) {
            const r    = node.roles[0];
            const flag = doc.createElement('span');
            flag.className = 'na-dl-aot-row__flag na-dl-aot-row__flag--mech';
            flag.appendChild(Na__DlIcon__Make('Animated', 'M'));
            Na__DlTip__Attach(flag, { Title : 'Mechanism ' + (r.mech.Mech__Id || ''), Help : r.role + (r.of > 0 ? ' ' + r.index + ' of ' + r.of : '') + ' (' + (r.mech.Mech__Type || '') + ').' });
            el.appendChild(flag);
        }
        if (!isGroup && node.issues.length > 0) {
            const flag = doc.createElement('span');
            flag.className = 'na-dl-aot-row__flag na-dl-aot-row__flag--warn';
            flag.textContent = '!';
            Na__DlTip__Attach(flag, { Title : 'Audit: ' + node.issues.length + (node.issues.length === 1 ? ' issue' : ' issues'), Help : node.issues.join('. ') + '.' });
            el.appendChild(flag);
        }

        // COUNT | Parts below a branch, members of a group
        const count = isGroup ? row.group.members.length : (node.children.length > 0 ? node.below : 0);
        if (count > 0) {
            const num = doc.createElement('span');
            num.className   = 'na-dl-aot-row__count';
            num.textContent = String(count);
            el.appendChild(num);
        }

        // EYE
        const eye = doc.createElement('button');
        eye.type      = 'button';
        eye.tabIndex  = -1;
        eye.className = 'na-dl-aot-row__eye' + (hidden === 'own' ? ' is-off' : '') + (hidden === 'inherited' ? ' is-inherited' : '');
        eye.setAttribute('data-act', 'eye');
        eye.innerHTML = Na__DlPopOutHost__Icon(hidden ? 'Hidden' : 'Visible', 15);
        Na__DlTip__Attach(eye, hidden === 'inherited'
            ? { Title : 'Hidden by a parent', Help : 'Show the parent to see this part again.' }
            : { Title : hidden ? 'Show' : 'Hide', Key : 'H', Help : isGroup ? 'Every part in this group.' : (row.hasKids ? 'This part and everything in it.' : '') });
        el.appendChild(eye);

        return el;
    }
    // ------------------------------------------------------------


    // FUNCTION | Put the Rows in the List (Replacing What Was There)
    // ------------------------------------------------------------
    function Na__DlAotTree__Render(listEl, rows, look) {
        if (!listEl) return;
        const doc  = listEl.ownerDocument || document;
        const frag = doc.createDocumentFragment();
        const full = Object.assign({ doc : doc }, look);
        rows.forEach((row) => frag.appendChild(Na__DlAotTree__RowElement(row, full)));
        while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
        listEl.appendChild(frag);
    }
    // ------------------------------------------------------------


    // FUNCTION | Move the Highlight to a Row (No Rebuild) and Bring It Into View
    // ------------------------------------------------------------
    function Na__DlAotTree__MarkSelected(listEl, selectedId, scroll) {
        if (!listEl) return null;
        let found = null;
        listEl.querySelectorAll('.na-dl-aot-row').forEach((el) => {
            const on = el.getAttribute('data-id') === selectedId;
            el.classList.toggle('is-selected', on);
            el.setAttribute('aria-selected', on ? 'true' : 'false');
            if (on) found = el;
        });
        if (found && scroll !== false) found.scrollIntoView({ block : 'nearest' });
        return found;
    }
    // ------------------------------------------------------------


    // FUNCTION | A Row's Element Id (for aria-activedescendant)
    // ------------------------------------------------------------
    function Na__DlAotTree__RowDomId(rowId) {
        return Na__DlAotTree__ROW_ID + String(rowId).replace(/[^A-Za-z0-9_-]/g, '_');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | The Tree
    // ------------------------------------------------------------
    export {
        Na__DlAotTree__ComputeRows,
        Na__DlAotTree__Render,
        Na__DlAotTree__MarkSelected,
        Na__DlAotTree__RowDomId,
        Na__DlAotTree__Svg
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
