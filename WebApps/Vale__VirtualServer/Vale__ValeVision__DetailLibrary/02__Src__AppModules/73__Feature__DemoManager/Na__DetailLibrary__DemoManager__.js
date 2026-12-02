// =============================================================================
// VALEVISION DETAIL LIBRARY - CLIENT DEMONSTRATIONS MANAGEMENT SYSTEM
// =============================================================================
//
// FILE       : Na__DetailLibrary__DemoManager__.js
// NAMESPACE  : Na__DlDemoMgr
// MODULE     : Feature - DemoManager
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Dedicated management hub for project-specific Custom
//              Configuration Demonstrations: KPI summary, quick launch into
//              Custom Configurator Mode, filtering by project/client/status,
//              opening in 3D, managing revocable Client Share Links,
//              duplicating for new schemes, archiving, and deleting
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Detail Library v0.5.1 (the UI upgrade)
// - Each card's Configure, Share (with its count), Duplicate, Archive or
//   Restore and Delete are icon buttons with tips (their words are their
//   aria-labels); Open 3D and Confirm Delete keep their words with their
//   icons; the status chips, the views line and the start buttons have their
//   icons in front; the empty state has its picture. Adam, 02-Dec-2026:
//   "this app is visually absoltely poor, let create a bunch of good
//   graphical icons and ui elements for this app and upgrade it".
//
// =============================================================================

import { Na__DlApi__RequestJson, Na__DlApi__ShowToast } from '../03__AppUtils/Na__DetailLibrary__ApiClient__.js';
import { Na__DlParametric__SummarizeParams } from '../72__Feature__CustomConfigurator/Na__DetailLibrary__ParametricBuilder__.js';
import { Na__DlIcon__Put, Na__DlIcon__Lead, Na__DlIcon__Make } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    const Na__DlDemoMgr__State = {
        demos          : [],
        loading        : false,
        statusFilter   : 'active',                                              // <-- 'active' | 'archived' | 'all'
        baseFilter     : 'ALL',
        confirmDelete  : null,                                                  // <-- demoId awaiting second click confirm
        callbacks      : {
            onOpenDemo3d     : null,                                            // <-- (baseValeId, demoId, openConfigurator) => void
            onStartNewConfig : null,                                            // <-- (baseValeId) => void
            onOpenDemoShare  : null,                                            // <-- (demoSummary, onModalClosed) => void
            onCountChanged   : null                                             // <-- (activeCount) => void
        }
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Data Fetching & Actions
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Card's Icon Button: Its Old Word as aria-label, a Tip, an Optional Count
    // ------------------------------------------------------------
    function Na__DlDemoMgr__IconButton(btn, icon, word, help, count) {
        Na__DlIcon__Put(btn, icon, word);
        btn.setAttribute('aria-label', word);
        Na__DlTip__Attach(btn, { Title : word, Help : help || '' });
        if (Number.isFinite(count) && count > 0) {
            const badge = document.createElement('span');
            badge.className   = 'na-dl-btn__badge';
            badge.textContent = String(count);
            btn.appendChild(badge);
        }
        return btn;
    }
    // ------------------------------------------------------------


    // FUNCTION | Configure Demo Manager Callbacks
    // ------------------------------------------------------------
    function Na__DlDemoMgr__Configure(callbacks) {
        Object.assign(Na__DlDemoMgr__State.callbacks, callbacks || {});
    }
    // ------------------------------------------------------------


    // FUNCTION | Load Demonstrations List From API
    // ------------------------------------------------------------
    async function Na__DlDemoMgr__FetchDemos() {
        Na__DlDemoMgr__State.loading = true;
        try {
            const res = await Na__DlApi__RequestJson('demos?status=all');
            Na__DlDemoMgr__State.demos = res.demos || [];
            const activeCount = Na__DlDemoMgr__State.demos.filter((d) => (d.status || 'Active') === 'Active').length;
            if (typeof Na__DlDemoMgr__State.callbacks.onCountChanged === 'function') {
                Na__DlDemoMgr__State.callbacks.onCountChanged(activeCount);
            }
            return Na__DlDemoMgr__State.demos;
        } catch (err) {
            Na__DlApi__ShowToast(err.message || 'Could not load client demonstrations.', true);
            return [];
        } finally {
            Na__DlDemoMgr__State.loading = false;
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Format ISO Timestamp to Clean UK Date
    // ------------------------------------------------------------
    function Na__DlDemoMgr__FormatUkDate(isoStr) {
        if (!isoStr) return '';
        const d = new Date(isoStr);
        if (Number.isNaN(d.getTime())) return isoStr.slice(0, 10);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return String(d.getUTCDate()).padStart(2, '0') + '-' + months[d.getUTCMonth()] + '-' + d.getUTCFullYear();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Management View Rendering
// -----------------------------------------------------------------------------

    // FUNCTION | Render Complete Demonstrations Manager Into Host Container
    // ------------------------------------------------------------
    async function Na__DlDemoMgr__RenderInto(hostEl, searchQuery, configurableItems) {
        if (!hostEl) return;
        hostEl.innerHTML = '<div style="padding:28px;color:#64748b;font-size:13.5px;">Loading client demonstrations...</div>';

        await Na__DlDemoMgr__FetchDemos();
        Na__DlDemoMgr__Paint(hostEl, searchQuery || '', configurableItems || []);
    }
    // ------------------------------------------------------------


    // FUNCTION | Paint Loaded Demonstrations Without Re-Fetching
    // ------------------------------------------------------------
    function Na__DlDemoMgr__Paint(hostEl, searchQuery, configurableItems) {
        if (!hostEl) return;
        hostEl.innerHTML = '';

        const st       = Na__DlDemoMgr__State;
        const allDemos = st.demos || [];
        const q        = (searchQuery || '').trim().toLowerCase();
        const cfgItems = (configurableItems || []).filter((it) => it.Item__HasConfigurator);

        // 1. Summary KPI & Quick-Create Banner
        const activeDemos = allDemos.filter((d) => (d.status || 'Active') === 'Active');
        const totalLive   = activeDemos.reduce((acc, d) => acc + (Number(d.liveLinks) || 0), 0);
        const totalViews  = allDemos.reduce((acc, d) => acc + (Number(d.clientViews) || 0), 0);

        const banner = document.createElement('div');
        banner.className = 'na-dl-demo-banner';

        const kpiRow = document.createElement('div');
        kpiRow.className = 'na-dl-demo-kpis';

        [
            ['Active Client Demos', String(activeDemos.length)],
            ['Live Client Links',   String(totalLive)],
            ['Client Link Views',   String(totalViews)]
        ].forEach(([lbl, val]) => {
            const box = document.createElement('div');
            box.className = 'na-dl-demo-kpi';
            box.innerHTML = '<span class="na-dl-demo-kpi__val">' + val + '</span>'
                + '<span class="na-dl-demo-kpi__lbl">' + lbl + '</span>';
            kpiRow.appendChild(box);
        });

        const startWrap = document.createElement('div');
        startWrap.className = 'na-dl-demo-start';

        const startLbl = document.createElement('span');
        startLbl.style.fontSize   = '12.5px';
        startLbl.style.fontWeight = '600';
        startLbl.style.color      = '#475569';
        startLbl.textContent      = 'New Custom Arrangement:';
        startWrap.appendChild(startLbl);

        (cfgItems.length ? cfgItems : [
            { Item__ValeId: '21_1001', Item__Name: 'Side-Hung Casement' },
            { Item__ValeId: '21_1002', Item__Name: 'Top-Hung Casement' }
        ]).forEach((it) => {
            const b = document.createElement('button');
            b.type        = 'button';
            b.className   = 'na-dl-btn na-dl-btn--primary';
            b.textContent = 'Configure ' + it.Item__ValeId + ' (' + (it.Item__Name || '').replace(' Window Arrangement', '') + ')';
            Na__DlIcon__Lead(b, 'Configurator');                                 // <-- The icon stands where the "+" was
            b.addEventListener('click', () => {
                if (typeof st.callbacks.onStartNewConfig === 'function') {
                    st.callbacks.onStartNewConfig(it.Item__ValeId);
                }
            });
            startWrap.appendChild(b);
        });

        banner.append(kpiRow, startWrap);
        hostEl.appendChild(banner);

        // 2. Status & Base Standard Filter Strip
        const filterRow = document.createElement('div');
        filterRow.className = 'na-dl-demo-filters';

        const statusPills = document.createElement('div');
        statusPills.className = 'na-dl-shelves';

        const archivedCount = allDemos.length - activeDemos.length;
        [
            ['active',   'Active (' + activeDemos.length + ')'],
            ['archived', 'Archived (' + archivedCount + ')'],
            ['all',      'All (' + allDemos.length + ')']
        ].forEach(([key, label]) => {
            const p = document.createElement('button');
            p.type        = 'button';
            p.className   = 'na-dl-shelf-pill' + (st.statusFilter === key ? ' is-active' : '');
            p.textContent = label;
            p.addEventListener('click', () => {
                st.statusFilter = key;
                Na__DlDemoMgr__Paint(hostEl, searchQuery, configurableItems);
            });
            statusPills.appendChild(p);
        });

        const stdSelect = document.createElement('select');
        stdSelect.className      = 'na-dl-select';
        stdSelect.style.maxWidth = '310px';
        const allOpt = document.createElement('option');
        allOpt.value       = 'ALL';
        allOpt.textContent = 'All Configurable Standards';
        stdSelect.appendChild(allOpt);
        cfgItems.forEach((it) => {
            const o = document.createElement('option');
            o.value       = it.Item__ValeId;
            o.textContent = it.Item__ValeId + ' - ' + it.Item__Name;
            if (st.baseFilter === it.Item__ValeId) o.selected = true;
            stdSelect.appendChild(o);
        });
        stdSelect.addEventListener('change', (ev) => {
            st.baseFilter = ev.target.value;
            Na__DlDemoMgr__Paint(hostEl, searchQuery, configurableItems);
        });

        filterRow.append(statusPills, stdSelect);
        hostEl.appendChild(filterRow);

        // 3. Apply Filters
        const filtered = allDemos.filter((d) => {
            const dStatus = (d.status || 'Active').toLowerCase();
            if (st.statusFilter !== 'all' && dStatus !== st.statusFilter) return false;
            if (st.baseFilter !== 'ALL' && d.baseValeId !== st.baseFilter) return false;

            if (q) {
                const paramText = Na__DlParametric__SummarizeParams(d.parameters);
                const hay = [
                    d.demoId,
                    d.baseValeId,
                    d.baseName,
                    d.projectCode,
                    d.clientName,
                    d.title,
                    d.notes,
                    d.createdByName,
                    paramText
                ].join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (filtered.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'na-dl-demo-empty';
            const emptyIcon = Na__DlIcon__Make('EmptyState', '');
            emptyIcon.classList.add('na-dl-demo-empty__icon');
            empty.innerHTML = '<h3 style="margin:0 0 6px 0;color:#172b3a;font-size:16px;">No Client Demonstrations Match This View</h3>'
                + '<p style="margin:0;color:#64748b;font-size:13.5px;max-width:560px;">Open an Approved Casement Standard in <strong>Custom Configurator Mode</strong> above to add Georgian or Regency glaze bars, adjust window dimensions or Vale paint colours, and generate revocable client demonstration links.</p>';
            empty.insertBefore(emptyIcon, empty.firstChild);
            hostEl.appendChild(empty);
            return;
        }

        // 4. Demonstration Cards Grid
        const grid = document.createElement('div');
        grid.className = 'na-dl-grid';

        filtered.forEach((demo) => {
            const card = document.createElement('article');
            card.className      = 'na-dl-card';
            card.style.cursor   = 'default';
            card.dataset.demoId = demo.demoId;

            const media = document.createElement('div');
            media.className    = 'na-dl-card__media';
            media.style.cursor = 'pointer';
            media.addEventListener('click', () => {
                if (typeof st.callbacks.onOpenDemo3d === 'function') {
                    st.callbacks.onOpenDemo3d(demo.baseValeId, demo.demoId, false);
                }
            });

            if (demo.thumbnailUrl) {
                const img = document.createElement('img');
                img.className = 'na-dl-card__img';
                img.src       = demo.thumbnailUrl;
                img.alt       = demo.title || demo.demoId;
                media.appendChild(img);
            } else {
                const fallback = document.createElement('div');
                fallback.style.fontSize   = '12px';
                fallback.style.fontWeight = '600';
                fallback.style.color      = '#64748b';
                fallback.textContent      = 'Custom 3D Maquette (' + demo.baseValeId + ')';
                media.appendChild(fallback);
            }

            const badgesTop = document.createElement('div');
            badgesTop.className = 'na-dl-card__badges-top';

            const codeChip = document.createElement('span');
            codeChip.className   = 'na-dl-code-chip';
            codeChip.textContent = demo.projectCode ? ('PRJ ' + demo.projectCode + ' · ' + demo.demoId) : demo.demoId;

            const statusChip = document.createElement('span');
            const isArchived = (demo.status || 'Active') === 'Archived';
            if (isArchived) {
                statusChip.className   = 'na-dl-status-chip na-dl-status-chip--draft';
                statusChip.textContent = 'Archived';
                Na__DlIcon__Lead(statusChip, 'Archived');
            } else if (demo.liveLinks > 0) {
                statusChip.className   = 'na-dl-status-chip na-dl-status-chip--live';
                statusChip.textContent = demo.liveLinks + (demo.liveLinks === 1 ? ' Live Link' : ' Live Links');
                Na__DlIcon__Lead(statusChip, 'Share');
            } else {
                statusChip.className   = 'na-dl-status-chip na-dl-status-chip--approved';
                statusChip.textContent = 'Saved Demo';
                Na__DlIcon__Lead(statusChip, 'ClientDemos');
            }

            badgesTop.append(codeChip, statusChip);
            media.appendChild(badgesTop);

            const body = document.createElement('div');
            body.className = 'na-dl-card__body';

            const metaLine = document.createElement('div');
            metaLine.className   = 'na-dl-card__tier-row';
            metaLine.textContent = (demo.clientName ? (demo.clientName + ' | ') : '') + 'Base SSOT ' + demo.baseValeId;

            const title = document.createElement('h3');
            title.className   = 'na-dl-card__title';
            title.textContent = demo.title || demo.demoId;

            const paramChip = document.createElement('div');
            paramChip.className   = 'na-dl-demo-param-pill';
            paramChip.textContent = Na__DlParametric__SummarizeParams(demo.parameters);

            body.append(metaLine, title, paramChip);

            if (demo.notes) {
                const notesEl = document.createElement('p');
                notesEl.className   = 'na-dl-card__desc';
                notesEl.textContent = demo.notes;
                body.appendChild(notesEl);
            }

            const statsRow = document.createElement('div');
            statsRow.className   = 'na-dl-demo-stats';
            statsRow.textContent = 'Client views: ' + (demo.clientViews || 0)
                + ' · Updated ' + Na__DlDemoMgr__FormatUkDate(demo.updatedIso)
                + (demo.createdByName ? (' · ' + demo.createdByName) : '');
            Na__DlIcon__Lead(statsRow, 'Show');
            body.appendChild(statsRow);

            // Card Actions Footer
            const actions = document.createElement('div');
            actions.className = 'na-dl-demo-actions';

            const open3dBtn = document.createElement('button');
            open3dBtn.type        = 'button';
            open3dBtn.className   = 'na-dl-btn na-dl-btn--primary';
            open3dBtn.textContent = 'Open 3D';                                  // <-- The main action keeps its words
            Na__DlIcon__Lead(open3dBtn, 'Open3d');
            open3dBtn.addEventListener('click', () => {
                if (typeof st.callbacks.onOpenDemo3d === 'function') {
                    st.callbacks.onOpenDemo3d(demo.baseValeId, demo.demoId, false);
                }
            });

            const cfgBtn = document.createElement('button');
            cfgBtn.type        = 'button';
            cfgBtn.className   = 'na-dl-btn';
            Na__DlDemoMgr__IconButton(cfgBtn, 'Configurator', 'Configure', 'Open this demonstration in Custom Configurator Mode.');
            cfgBtn.addEventListener('click', () => {
                if (typeof st.callbacks.onOpenDemo3d === 'function') {
                    st.callbacks.onOpenDemo3d(demo.baseValeId, demo.demoId, true);
                }
            });

            const shareBtn = document.createElement('button');
            shareBtn.type        = 'button';
            shareBtn.className   = 'na-dl-btn';
            Na__DlDemoMgr__IconButton(shareBtn, 'Share', 'Share (' + (demo.liveLinks || 0) + ')', 'Create, copy or revoke this demonstration\'s client links.', demo.liveLinks || 0);
            shareBtn.addEventListener('click', () => {
                if (typeof st.callbacks.onOpenDemoShare === 'function') {
                    st.callbacks.onOpenDemoShare(demo, () => {
                        Na__DlDemoMgr__RenderInto(hostEl, searchQuery, configurableItems);
                    });
                }
            });

            const dupBtn = document.createElement('button');
            dupBtn.type        = 'button';
            dupBtn.className   = 'na-dl-btn';
            Na__DlDemoMgr__IconButton(dupBtn, 'Duplicate', 'Duplicate', 'Make a copy of this demonstration to change.');
            dupBtn.addEventListener('click', async () => {
                try {
                    await Na__DlApi__RequestJson('demos/' + encodeURIComponent(demo.demoId) + '/duplicate', { method : 'POST' });
                    Na__DlApi__ShowToast('Duplicated demonstration.');
                    Na__DlDemoMgr__RenderInto(hostEl, searchQuery, configurableItems);
                } catch (err) {
                    Na__DlApi__ShowToast(err.message, true);
                }
            });

            actions.append(open3dBtn, cfgBtn, shareBtn, dupBtn);

            if (demo.canEdit !== false) {
                const archBtn = document.createElement('button');
                archBtn.type        = 'button';
                archBtn.className   = 'na-dl-btn';
                Na__DlDemoMgr__IconButton(archBtn, isArchived ? 'Restore' : 'Archived', isArchived ? 'Restore' : 'Archive',
                    isArchived ? 'Bring this demonstration back to the active list.' : 'Move this demonstration to the archive. Its links keep working.');
                archBtn.addEventListener('click', async () => {
                    try {
                        await Na__DlApi__RequestJson('demos/' + encodeURIComponent(demo.demoId) + '/status', {
                            method : 'POST',
                            body   : { action : isArchived ? 'restore' : 'archive' }
                        });
                        Na__DlApi__ShowToast(isArchived ? 'Restored demonstration.' : 'Archived demonstration.');
                        Na__DlDemoMgr__RenderInto(hostEl, searchQuery, configurableItems);
                    } catch (err) {
                        Na__DlApi__ShowToast(err.message, true);
                    }
                });

                const delBtn = document.createElement('button');
                delBtn.type      = 'button';
                delBtn.className = 'na-dl-btn na-dl-btn--danger';
                const awaiting   = st.confirmDelete === demo.demoId;
                if (awaiting) {                                                    // <-- The confirmation keeps its words: a deletion is never one silent click
                    delBtn.textContent = 'Confirm Delete';
                    Na__DlIcon__Lead(delBtn, 'Delete');
                } else {
                    Na__DlDemoMgr__IconButton(delBtn, 'Delete', 'Delete', 'Delete this demonstration and revoke its client links. Asks to confirm.');
                }
                delBtn.addEventListener('click', async () => {
                    if (st.confirmDelete !== demo.demoId) {
                        st.confirmDelete = demo.demoId;
                        Na__DlDemoMgr__Paint(hostEl, searchQuery, configurableItems);
                        return;
                    }
                    st.confirmDelete = null;
                    try {
                        await Na__DlApi__RequestJson('demos/' + encodeURIComponent(demo.demoId) + '/status', {
                            method : 'POST',
                            body   : { action : 'delete' }
                        });
                        Na__DlApi__ShowToast('Deleted demonstration and revoked any linked client URLs.');
                        Na__DlDemoMgr__RenderInto(hostEl, searchQuery, configurableItems);
                    } catch (err) {
                        Na__DlApi__ShowToast(err.message, true);
                    }
                });

                actions.append(archBtn, delBtn);
            }

            body.appendChild(actions);
            card.append(media, body);
            grid.appendChild(card);
        });

        hostEl.appendChild(grid);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlDemoMgr__State,
        Na__DlDemoMgr__Configure,
        Na__DlDemoMgr__FetchDemos,
        Na__DlDemoMgr__RenderInto,
        Na__DlDemoMgr__Paint
    };

// endregion -------------------------------------------------------------------
