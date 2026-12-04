// =============================================================================
// VALEVISION DETAIL LIBRARY - LEFT-TO-RIGHT NESTED ASSEMBLY TREE OUTLINER
// =============================================================================
//
// FILE       : Na__DetailLibrary__AssemblyOutliner__.js
// NAMESPACE  : Na__DlOutliner
// MODULE     : AssemblyOutliner - Left-to-Right Branching Hierarchy & SSOT Audit
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Render an interactive Left-to-Right multi-column outliner
//              (Assembly -> Sub-Assemblies -> Components & Products -> Shared
//              Resources) synced two-way with the 3D scene for fast auditing,
//              testing, and component inspection (Decision D10)
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Detail Library v0.5.1 (the UI upgrade)
// - The outliner bar has its icon in front of its title and the SSOT audit
//   chip its seal; Show All and Hide are icon buttons with tips (their words
//   are their aria-labels); each row's tier badge shows its Object Library
//   glyph (Assembly, Component, Product, Resource) in its colour, its code
//   in its tip; the Envelope line has its icon. Adam, 02-Dec-2026: "this app
//   is visually absoltely poor, let create a bunch of good graphical icons
//   and ui elements for this app and upgrade it".
//
// =============================================================================


import { Na__DlIcon__Put, Na__DlIcon__Lead, Na__DlIcon__Make } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';


// -----------------------------------------------------------------------------
// REGION | State
// -----------------------------------------------------------------------------

    const Na__DlOutliner__State = {
        containerEl    : null,
        sceneCtx       : null,
        openPathUids   : [],                                                    // <-- Active branch path opened from Left to Right
        selectedUid    : null,
        onSelectNode   : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Audit Check Helper
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Audit Hydrated Assembly Against SSOT Standards
    // ------------------------------------------------------------
    function Na__DlOutliner__RunAudit(sceneCtx) {
        const issues = [];
        if (!sceneCtx || !sceneCtx.nodeMap) return { ok : true, issues : [] };

        const resSet = new Set(((sceneCtx.bundle && sceneCtx.bundle.resources) || []).map((r) => r.Resource__Id));

        for (const entry of sceneCtx.nodeMap.values()) {
            if (entry.kind === 'ComponentInstance' || entry.kind === 'ProductInstance' || entry.kind === 'ProfileSweepInstance') {
                if (!entry.refValeId) {
                    issues.push(entry.label + ': missing Vale__Id reference');
                } else if (!entry.assetDoc) {
                    issues.push(entry.label + ' (' + entry.refValeId + '): missing asset record');
                } else {
                    const spec = entry.assetDoc.DetailAsset__Record__Specification || {};
                    if (!spec.Spec__DefaultFaceMat || !/^MAT\d{3}__/.test(spec.Spec__DefaultFaceMat)) {
                        issues.push(entry.refValeId + ': non-indexed face material');
                    }
                    (spec.Spec__ResourceIds || []).forEach((rid) => {
                        if (!resSet.has(rid)) issues.push(entry.refValeId + ': unresolved resource ' + rid);
                    });
                }
            }
        }
        return { ok : issues.length === 0, issues : issues };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Left-to-Right Column Renderer
// -----------------------------------------------------------------------------

    // FUNCTION | Mount Outliner Into DOM Container
    // ------------------------------------------------------------
    function Na__DlOutliner__Initialize(containerEl, onSelectNode) {
        Na__DlOutliner__State.containerEl  = containerEl;
        Na__DlOutliner__State.onSelectNode = onSelectNode || null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Bind Scene Context and Open First Branch
    // ------------------------------------------------------------
    function Na__DlOutliner__BindScene(sceneCtx) {
        Na__DlOutliner__State.sceneCtx     = sceneCtx;
        Na__DlOutliner__State.selectedUid  = null;
        Na__DlOutliner__State.openPathUids = [];

        if (sceneCtx && sceneCtx.nodeMap) {
            for (const entry of sceneCtx.nodeMap.values()) {
                if (!entry.parentUid) {
                    Na__DlOutliner__State.openPathUids = [entry.uid];
                    break;
                }
            }
        }
        Na__DlOutliner__Render();
    }
    // ------------------------------------------------------------


    // FUNCTION | Programmatically Highlight & Reveal a Node Selected in 3D
    // ------------------------------------------------------------
    function Na__DlOutliner__RevealNode(uid) {
        const ctx = Na__DlOutliner__State.sceneCtx;
        Na__DlOutliner__State.selectedUid = uid || null;

        if (ctx && uid && ctx.nodeMap.has(uid)) {
            const chain = [];
            let cur = ctx.nodeMap.get(uid);
            while (cur) {
                chain.unshift(cur.uid);
                cur = cur.parentUid ? ctx.nodeMap.get(cur.parentUid) : null;
            }
            Na__DlOutliner__State.openPathUids = chain;
        }
        Na__DlOutliner__Render();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Badge Class and Short Tag for Node Kind
    // ------------------------------------------------------------
    function Na__DlOutliner__BadgeMeta(kind) {
        if (kind === 'ComponentInstance')    return { cls : 'na-dl-tree-badge--cmp', text : 'CMP', icon : 'TierComponents', name : 'Component' };
        if (kind === 'ProfileSweepInstance') return { cls : 'na-dl-tree-badge--cmp', text : 'PRF', icon : 'Views2d',        name : 'Profile Sweep' };
        if (kind === 'ProductInstance')      return { cls : 'na-dl-tree-badge--prd', text : 'PRD', icon : 'TierProducts',   name : 'Product' };
        return { cls : 'na-dl-tree-badge--asm', text : 'ASM', icon : 'TierDetails', name : 'Assembly' };
    }


    // HELPER FUNCTION | A Tier Badge: Its Glyph in Its Colour, Its Code in Its Tip
    // ------------------------------------------------------------
    // The code (ASM, CMP, PRD, RES) stays the badge's aria-label and fallback, so
    // a missing glyph still reads, and the badge keeps its colour class.
    // ------------------------------------------------------------
    function Na__DlOutliner__Badge(cls, text, icon, name) {
        const badge = document.createElement('span');
        badge.className = 'na-dl-tree-badge na-dl-tree-badge--icon ' + cls;
        badge.setAttribute('role', 'img');
        badge.setAttribute('aria-label', name + ' (' + text + ')');
        badge.appendChild(Na__DlIcon__Make(icon, text));
        Na__DlTip__Attach(badge, { Title : name, Key : text });
        return badge;
    }
    // ------------------------------------------------------------


    // FUNCTION | Render Multi-Column Left-to-Right Branching Tree
    // ------------------------------------------------------------
    function Na__DlOutliner__Render() {
        const host = Na__DlOutliner__State.containerEl;
        const ctx  = Na__DlOutliner__State.sceneCtx;
        if (!host) return;
        host.innerHTML = '';
        if (!ctx || !ctx.nodeMap) return;

        const audit = Na__DlOutliner__RunAudit(ctx);
        const ident = (ctx.assemblyDoc && ctx.assemblyDoc.DetailAssembly__Record__Identity) || {};

        // Header Bar with Audit Status & Reset Selection
        const bar = document.createElement('div');
        bar.className = 'na-dl-outliner__bar';

        const titleWrap = document.createElement('div');
        titleWrap.style.display = 'flex';
        titleWrap.style.alignItems = 'center';
        titleWrap.style.gap = '10px';

        const title = document.createElement('span');
        title.className   = 'na-dl-outliner__title';
        title.textContent = 'Assembly Tree Outliner (' + (ident.Identity__ValeId || '') + ')';
        Na__DlIcon__Lead(title, 'Outliner');

        const auditChip = document.createElement('span');
        auditChip.className   = 'na-dl-status-chip ' + (audit.ok ? 'na-dl-status-chip--approved' : 'na-dl-status-chip--draft');
        auditChip.textContent = audit.ok ? 'SSOT Audit: Clean' : ('Audit Issues: ' + audit.issues.length);
        if (audit.ok) Na__DlIcon__Lead(auditChip, 'Approved');
        if (!audit.ok) Na__DlTip__Attach(auditChip, { Title : 'Audit Issues', Help : audit.issues.join(' ') });

        titleWrap.append(title, auditChip);

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '6px';

        const clearBtn = document.createElement('button');
        clearBtn.type      = 'button';
        clearBtn.className = 'na-dl-btn';
        Na__DlIcon__Put(clearBtn, 'Show', 'Show All');
        clearBtn.setAttribute('aria-label', 'Show All');
        Na__DlTip__Attach(clearBtn, { Title : 'Show All', Help : 'Clear the selection and show every part again.' });
        clearBtn.addEventListener('click', () => {
            Na__DlOutliner__State.selectedUid = null;
            if (typeof Na__DlOutliner__State.onSelectNode === 'function') {
                Na__DlOutliner__State.onSelectNode(null);
            }
            Na__DlOutliner__Render();
        });

        const closeBtn = document.createElement('button');
        closeBtn.type      = 'button';
        closeBtn.className = 'na-dl-btn';
        Na__DlIcon__Put(closeBtn, 'Hide', 'Hide');
        closeBtn.setAttribute('aria-label', 'Hide');
        Na__DlTip__Attach(closeBtn, { Title : 'Hide', Key : 'O', Help : 'Close the outliner. O brings it back.' });
        closeBtn.addEventListener('click', () => {
            host.hidden = true;
        });

        actions.append(clearBtn, closeBtn);
        bar.append(titleWrap, actions);
        host.appendChild(bar);

        // Columns Container (Left-to-Right Miller Columns)
        const colsWrap = document.createElement('div');
        colsWrap.className = 'na-dl-outliner__columns';

        const childrenOf = (parentUid) => {
            const list = [];
            for (const entry of ctx.nodeMap.values()) {
                if ((entry.parentUid || null) === (parentUid || null)) list.push(entry);
            }
            return list;
        };

        // Column 1: Top-Level Groups / Sub-Assemblies
        const buildColumn = (colTitle, entries, depthIndex) => {
            const col = document.createElement('div');
            col.className = 'na-dl-outliner__col';

            const hdr = document.createElement('div');
            hdr.className   = 'na-dl-outliner__col-hdr';
            hdr.textContent = colTitle;
            col.appendChild(hdr);

            entries.forEach((entry) => {
                const kids      = childrenOf(entry.uid);
                const spec      = (entry.assetDoc && entry.assetDoc.DetailAsset__Record__Specification) || {};
                const resIds    = spec.Spec__ResourceIds || [];
                const hasBranch = kids.length > 0 || resIds.length > 0;
                const isOpen    = Na__DlOutliner__State.openPathUids[depthIndex] === entry.uid;
                const isSel     = Na__DlOutliner__State.selectedUid === entry.uid;
                const badgeMeta = Na__DlOutliner__BadgeMeta(entry.kind);

                const btn = document.createElement('button');
                btn.type      = 'button';
                btn.className = 'na-dl-tree-node' + (isOpen ? ' is-open' : '') + (isSel ? ' is-selected' : '');

                const leftSpan = document.createElement('span');
                leftSpan.style.display = 'flex';
                leftSpan.style.alignItems = 'center';
                leftSpan.style.gap = '6px';

                const badge = Na__DlOutliner__Badge(badgeMeta.cls, badgeMeta.text, badgeMeta.icon, badgeMeta.name);

                const nameSpan = document.createElement('span');
                nameSpan.textContent = entry.label + (entry.refValeId ? ' [' + entry.refValeId + ']' : '');

                leftSpan.append(badge, nameSpan);

                const rightSpan = document.createElement('span');
                rightSpan.style.fontSize = '11px';
                rightSpan.style.color    = '#64748b';
                rightSpan.textContent    = hasBranch ? '>' : (entry.quantity > 1 ? 'x' + entry.quantity : '');

                btn.append(leftSpan, rightSpan);

                btn.addEventListener('click', () => {
                    Na__DlOutliner__State.openPathUids = Na__DlOutliner__State.openPathUids.slice(0, depthIndex);
                    Na__DlOutliner__State.openPathUids.push(entry.uid);
                    Na__DlOutliner__State.selectedUid = entry.uid;
                    if (typeof Na__DlOutliner__State.onSelectNode === 'function') {
                        Na__DlOutliner__State.onSelectNode(entry);
                    }
                    Na__DlOutliner__Render();
                });

                col.appendChild(btn);
            });

            return col;
        };

        const rootEntries = childrenOf(null);
        colsWrap.appendChild(buildColumn('1. Sub-Assemblies', rootEntries, 0));

        // Subsequent Columns Along the Active Open Branch
        for (let d = 0; d < Na__DlOutliner__State.openPathUids.length; d++) {
            const activeUid   = Na__DlOutliner__State.openPathUids[d];
            const activeEntry = ctx.nodeMap.get(activeUid);
            if (!activeEntry) break;

            const childEntries = childrenOf(activeUid);
            if (childEntries.length > 0) {
                colsWrap.appendChild(buildColumn((d + 2) + '. Parts in ' + activeEntry.label, childEntries, d + 1));
            } else if (activeEntry.assetDoc) {
                // Leaf Component or Product: Open its Shared Resources column on the right!
                const spec    = activeEntry.assetDoc.DetailAsset__Record__Specification || {};
                const resIds  = spec.Spec__ResourceIds || [];
                const allRes  = (ctx.bundle && ctx.bundle.resources) || [];

                const resCol  = document.createElement('div');
                resCol.className = 'na-dl-outliner__col';

                const hdr = document.createElement('div');
                hdr.className   = 'na-dl-outliner__col-hdr';
                hdr.textContent = (d + 2) + '. Shared Resources (' + (activeEntry.refValeId || '') + ')';
                resCol.appendChild(hdr);

                resIds.forEach((rid) => {
                    const rObj = allRes.find((x) => x.Resource__Id === rid);
                    const row  = document.createElement('div');
                    row.className = 'na-dl-tree-node';
                    row.style.cursor = 'default';

                    const badge = Na__DlOutliner__Badge('na-dl-tree-badge--res', 'RES', 'TierResources', 'Resource');

                    const txt = document.createElement('span');
                    txt.style.flex = '1';
                    txt.textContent = rObj ? (rObj.Resource__Name + ' (' + rObj.Resource__Group + ')') : rid;

                    row.append(badge, txt);
                    resCol.appendChild(row);
                });

                const sizeBox = document.createElement('div');
                sizeBox.className   = 'na-dl-outliner__envelope';
                sizeBox.textContent = 'Envelope: ' + (spec.Spec__WidthMm || 0) + ' x ' + (spec.Spec__DepthMm || 0) + ' x ' + (spec.Spec__HeightMm || 0) + ' mm | Mat: ' + (spec.Spec__DefaultFaceMat || 'Default');
                Na__DlIcon__Lead(sizeBox, 'Envelope');
                resCol.appendChild(sizeBox);

                colsWrap.appendChild(resCol);
            }
        }

        host.appendChild(colsWrap);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlOutliner__Initialize,
        Na__DlOutliner__BindScene,
        Na__DlOutliner__RevealNode,
        Na__DlOutliner__Render
    };

// endregion -------------------------------------------------------------------
