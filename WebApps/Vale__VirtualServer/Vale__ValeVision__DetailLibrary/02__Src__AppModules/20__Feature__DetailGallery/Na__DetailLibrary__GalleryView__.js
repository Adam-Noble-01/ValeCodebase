// =============================================================================
// VALEVISION DETAIL LIBRARY - GALLERY VIEW (SEARCH, TIERS, SHELVES & DEMOS)
// =============================================================================
//
// FILE       : Na__DetailLibrary__GalleryView__.js
// NAMESPACE  : Na__DlGallery
// MODULE     : Feature - DetailGallery
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Render the ValeVision Gallery-styled indexing and card browser
//              across Approved Detail Maquettes (Assemblies & Families),
//              Client Demonstrations, Components, Products, and Shared Resources
// CREATED    : 01-Dec-2026
//
// =============================================================================

import {
    Na__DlDemoMgr__Configure,
    Na__DlDemoMgr__RenderInto,
    Na__DlDemoMgr__Paint
} from '../73__Feature__DemoManager/Na__DetailLibrary__DemoManager__.js';


// -----------------------------------------------------------------------------
// REGION | State
// -----------------------------------------------------------------------------

    const Na__DlGallery__State = {
        hostEl            : null,
        indexPayload      : null,
        activeTier        : 'details',                                          // <-- 'details' | 'demos' | 'component' | 'product' | 'resource'
        activeShelf       : 'ALL',
        searchQuery       : '',
        demoCount         : 0,
        onOpenDetail      : null,
        onConfigureDetail : null,
        onOpenShare       : null,
        onTabChange       : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Card Graphic Fallback (Architectural Isometric Wireframe Badge)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build Clean Branded Placeholder SVG When No WebP Thumbnail Exists Yet
    // ------------------------------------------------------------
    function Na__DlGallery__MakeFallbackGraphic(item) {
        const wrap = document.createElement('div');
        wrap.style.display        = 'flex';
        wrap.style.flexDirection  = 'column';
        wrap.style.alignItems     = 'center';
        wrap.style.justifyContent = 'center';
        wrap.style.gap            = '8px';
        wrap.style.color          = '#334155';

        const ns  = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 120 90');
        svg.style.width  = '96px';
        svg.style.height = '72px';

        // Crisp isometric architectural frame & casement motif in #172b3a
        const paths = [
            'M22 18 L98 18 L98 74 L22 74 Z',
            'M29 24 L91 24 L91 68 L29 68 Z',
            'M29 24 L74 14 L74 58 L29 68 Z',
            'M16 74 L104 74 L104 79 L16 79 Z'
        ];
        paths.forEach((d, idx) => {
            const p = document.createElementNS(ns, 'path');
            p.setAttribute('d', d);
            p.setAttribute('fill', idx === 2 ? 'rgba(43, 125, 233, 0.10)' : 'none');
            p.setAttribute('stroke', idx === 2 ? '#2b7de9' : '#172b3a');
            p.setAttribute('stroke-width', idx === 0 ? '2.2' : '1.5');
            p.setAttribute('stroke-linejoin', 'round');
            svg.appendChild(p);
        });

        const caption = document.createElement('span');
        caption.style.fontSize   = '11px';
        caption.style.fontWeight = '600';
        caption.style.color      = '#64748b';
        caption.textContent      = item.Item__Tier === 'assembly' ? '3D Interactive Maquette' : ('3D ' + (item.Item__Tier || 'Object'));

        wrap.append(svg, caption);
        return wrap;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Gallery Rendering & Filtering
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Gallery View
    // ------------------------------------------------------------
    function Na__DlGallery__Initialize(hostEl, options) {
        const opts = options || {};
        Na__DlGallery__State.hostEl            = hostEl;
        Na__DlGallery__State.onOpenDetail      = opts.onOpenDetail || null;
        Na__DlGallery__State.onConfigureDetail = opts.onConfigureDetail || null;
        Na__DlGallery__State.onOpenShare       = opts.onOpenShare || null;
        Na__DlGallery__State.onTabChange       = opts.onTabChange || null;

        Na__DlDemoMgr__Configure({
            onOpenDemo3d     : opts.onOpenDemo3d || null,
            onStartNewConfig : opts.onConfigureDetail || null,
            onOpenDemoShare  : opts.onOpenDemoShare || null,
            onCountChanged   : (cnt) => {
                Na__DlGallery__State.demoCount = cnt;
                const demoTabBtn = document.querySelector('[data-gallery-tab="demos"]');
                if (demoTabBtn) {
                    demoTabBtn.textContent = 'Client Demos (' + cnt + ')';
                }
                if (typeof opts.onDemoCountChanged === 'function') {
                    opts.onDemoCountChanged(cnt);
                }
            }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Populate Gallery Data and Render
    // ------------------------------------------------------------
    function Na__DlGallery__SetData(indexPayload) {
        Na__DlGallery__State.indexPayload = indexPayload;
        if (indexPayload && Number.isFinite(indexPayload.demoCount)) {
            Na__DlGallery__State.demoCount = indexPayload.demoCount;
        }
        Na__DlGallery__Render();
    }
    // ------------------------------------------------------------


    // FUNCTION | Switch Active Gallery Tab (e.g. 'details' or 'demos')
    // ------------------------------------------------------------
    function Na__DlGallery__SetActiveTab(tabKey) {
        Na__DlGallery__State.activeTier = tabKey || 'details';
        Na__DlGallery__Render();
    }
    // ------------------------------------------------------------


    // FUNCTION | Focus Search Box (Bound to '/' Hotkey)
    // ------------------------------------------------------------
    function Na__DlGallery__FocusSearch() {
        const inp = document.getElementById('naDlSearchInput');
        if (inp) {
            inp.focus();
            inp.select();
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Render Complete Gallery Toolbar & Filtered Grid
    // ------------------------------------------------------------
    function Na__DlGallery__Render() {
        const host = Na__DlGallery__State.hostEl;
        const data = Na__DlGallery__State.indexPayload;
        if (!host) return;
        host.innerHTML = '';
        if (!data) return;

        const allItems  = data.items || [];
        const resources = data.resources || [];
        const shelves   = data.shelves || [];

        // Toolbar (Search + Tier Tabs + Shelf Filter Pills)
        const toolbar = document.createElement('div');
        toolbar.className = 'na-dl-gallery__toolbar';

        const topRow = document.createElement('div');
        topRow.className = 'na-dl-gallery__top-row';

        // Search Box
        const searchWrap = document.createElement('div');
        searchWrap.className = 'na-dl-search';
        searchWrap.innerHTML = '<svg class="na-dl-search__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.6-3.6"></path></svg>';

        const contentHost = document.createElement('div');

        const searchInput = document.createElement('input');
        searchInput.id          = 'naDlSearchInput';
        searchInput.type        = 'search';
        searchInput.className   = 'na-dl-search__input';
        searchInput.placeholder = Na__DlGallery__State.activeTier === 'demos'
            ? 'Search client demonstrations by project code, client name, glaze bar setup...'
            : 'Search standard details, Vale IDs (e.g. 21_1001), casements, hinges, materials...';
        searchInput.value       = Na__DlGallery__State.searchQuery;
        searchInput.addEventListener('input', (ev) => {
            Na__DlGallery__State.searchQuery = ev.target.value;
            if (Na__DlGallery__State.activeTier === 'demos') {
                Na__DlDemoMgr__Paint(contentHost, Na__DlGallery__State.searchQuery, allItems);
            } else {
                Na__DlGallery__RenderGridOnly(contentHost);
            }
        });

        const kbd = document.createElement('kbd');
        kbd.className   = 'na-dl-search__kbd';
        kbd.textContent = '/';
        searchWrap.append(searchInput, kbd);

        // Tier Tabs
        const tabsWrap = document.createElement('div');
        tabsWrap.className = 'na-dl-tabs';

        const countDetails = allItems.filter((x) => x.Item__Tier === 'assembly' || x.Item__Tier === 'family').length;
        const countCmp     = allItems.filter((x) => x.Item__Tier === 'component').length;
        const countPrd     = allItems.filter((x) => x.Item__Tier === 'product').length;

        const tabDefs = [
            ['details',   'Details (' + countDetails + ')'],
            ['demos',     'Client Demos (' + (Na__DlGallery__State.demoCount || 0) + ')'],
            ['component', 'Components (' + countCmp + ')'],
            ['product',   'Products (' + countPrd + ')'],
            ['resource',  'Resources (' + resources.length + ')']
        ];

        tabDefs.forEach(([key, label]) => {
            const b = document.createElement('button');
            b.type               = 'button';
            b.dataset.galleryTab = key;
            b.className          = 'na-dl-tab' + (Na__DlGallery__State.activeTier === key ? ' is-active' : '');
            b.textContent        = label;
            b.addEventListener('click', () => {
                Na__DlGallery__State.activeTier = key;
                if (typeof Na__DlGallery__State.onTabChange === 'function') {
                    Na__DlGallery__State.onTabChange(key);
                }
                Na__DlGallery__Render();
            });
            tabsWrap.appendChild(b);
        });

        topRow.append(searchWrap, tabsWrap);
        toolbar.appendChild(topRow);

        // Shelf Filter Row (Hidden on Resources & Client Demos tabs)
        if (Na__DlGallery__State.activeTier !== 'resource' && Na__DlGallery__State.activeTier !== 'demos') {
            const shelfRow = document.createElement('div');
            shelfRow.className = 'na-dl-shelves';

            const mkShelfPill = (key, label) => {
                const p = document.createElement('button');
                p.type        = 'button';
                p.className   = 'na-dl-shelf-pill' + (Na__DlGallery__State.activeShelf === key ? ' is-active' : '');
                p.textContent = label;
                p.addEventListener('click', () => {
                    Na__DlGallery__State.activeShelf = key;
                    Na__DlGallery__Render();
                });
                return p;
            };

            shelfRow.appendChild(mkShelfPill('ALL', 'All Shelves'));
            shelves.forEach((s) => {
                shelfRow.appendChild(mkShelfPill(s.Shelf__Key, s.Shelf__Label));
            });
            toolbar.appendChild(shelfRow);
        }

        host.appendChild(toolbar);

        if (Na__DlGallery__State.activeTier === 'demos') {
            host.appendChild(contentHost);
            Na__DlDemoMgr__RenderInto(contentHost, Na__DlGallery__State.searchQuery, allItems);
            return;
        }

        contentHost.className = 'na-dl-grid';
        host.appendChild(contentHost);
        Na__DlGallery__RenderGridOnly(contentHost);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Render Filtered Cards Into Grid Container
    // ------------------------------------------------------------
    function Na__DlGallery__RenderGridOnly(gridHost) {
        if (!gridHost || !Na__DlGallery__State.indexPayload) return;
        gridHost.innerHTML = '';

        const data = Na__DlGallery__State.indexPayload;
        const q    = Na__DlGallery__State.searchQuery.trim().toLowerCase();

        // Resources View
        if (Na__DlGallery__State.activeTier === 'resource') {
            const resList = (data.resources || []).filter((r) => {
                if (!q) return true;
                const hay = (r.Resource__Id + ' ' + r.Resource__Name + ' ' + r.Resource__Group + ' ' + (r.Resource__Summary || '')).toLowerCase();
                return hay.includes(q);
            });

            resList.forEach((r) => {
                const card = document.createElement('article');
                card.className    = 'na-dl-card';
                card.style.cursor = 'default';

                const body = document.createElement('div');
                body.className = 'na-dl-card__body';

                const top = document.createElement('div');
                top.className = 'na-dl-card__tier-row';

                const grp = document.createElement('span');
                grp.textContent = 'Resource | ' + r.Resource__Group;

                const sw = document.createElement('span');
                sw.style.display      = 'inline-block';
                sw.style.width        = '18px';
                sw.style.height       = '18px';
                sw.style.borderRadius = '4px';
                sw.style.border       = '1px solid #cbd5e1';
                sw.style.background   = r.Resource__SwatchHex || '#e2e8f0';

                top.append(grp, sw);

                const h3 = document.createElement('h3');
                h3.className   = 'na-dl-card__title';
                h3.textContent = r.Resource__Name;

                const desc = document.createElement('p');
                desc.className   = 'na-dl-card__desc';
                desc.textContent = r.Resource__Summary || '';

                const foot = document.createElement('div');
                foot.className   = 'na-dl-card__footer';
                foot.textContent = r.Resource__Id + (r.Resource__MatCode ? (' -> ' + r.Resource__MatCode) : '');

                body.append(top, h3, desc, foot);
                card.appendChild(body);
                gridHost.appendChild(card);
            });
            return;
        }

        // Details / Components / Products Cards
        const filtered = (data.items || []).filter((it) => {
            if (Na__DlGallery__State.activeTier === 'details') {
                if (it.Item__Tier !== 'assembly' && it.Item__Tier !== 'family') return false;
            } else if (it.Item__Tier !== Na__DlGallery__State.activeTier) {
                return false;
            }

            if (Na__DlGallery__State.activeShelf !== 'ALL' && it.Item__Shelf !== Na__DlGallery__State.activeShelf) {
                return false;
            }

            if (q) {
                const hay = [
                    it.Item__ValeId,
                    it.Item__Name,
                    it.Item__Subtitle,
                    it.Item__Collection,
                    it.Item__Range,
                    (it.Item__Keywords || []).join(' ')
                ].join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        if (filtered.length === 0) {
            const empty = document.createElement('div');
            empty.style.padding   = '32px';
            empty.style.color     = '#64748b';
            empty.style.fontSize  = '14px';
            empty.textContent     = 'No matching items found in the Vale Object Library for the current search or shelf filter.';
            gridHost.appendChild(empty);
            return;
        }

        filtered.forEach((item) => {
            const card = document.createElement('article');
            card.className = 'na-dl-card';
            card.dataset.valeId = item.Item__ValeId;

            const media = document.createElement('div');
            media.className = 'na-dl-card__media';

            if (item.Item__ThumbnailUrl) {
                const img = document.createElement('img');
                img.className = 'na-dl-card__img';
                img.src       = '10__ObjectLibrary__ValeStandards/' + item.Item__ThumbnailUrl;
                img.alt       = item.Item__Name || '';
                media.appendChild(img);
            } else {
                media.appendChild(Na__DlGallery__MakeFallbackGraphic(item));
            }

            const badgesTop = document.createElement('div');
            badgesTop.className = 'na-dl-card__badges-top';

            const codeChip = document.createElement('span');
            codeChip.className   = 'na-dl-code-chip';
            codeChip.textContent = item.Item__ValeId;

            const rightBadges = document.createElement('div');
            rightBadges.style.display = 'flex';
            rightBadges.style.gap     = '5px';

            if (item.Item__HasConfigurator) {
                const cfgChip = document.createElement('span');
                cfgChip.className   = 'na-dl-status-chip na-dl-status-chip--cfg';
                cfgChip.textContent = 'Configurable';
                rightBadges.appendChild(cfgChip);
            }

            const isApproved = item.Item__Status === 'Approved Standard';
            const statusChip = document.createElement('span');
            statusChip.className   = 'na-dl-status-chip ' + (isApproved ? 'na-dl-status-chip--approved' : 'na-dl-status-chip--draft');
            statusChip.textContent = isApproved ? 'Approved SSOT' : (item.Item__Status || 'Draft');
            rightBadges.appendChild(statusChip);

            badgesTop.append(codeChip, rightBadges);
            media.appendChild(badgesTop);

            const body = document.createElement('div');
            body.className = 'na-dl-card__body';

            const tierRow = document.createElement('div');
            tierRow.className   = 'na-dl-card__tier-row';
            tierRow.textContent = (item.Item__Tier || '').toUpperCase() + ' | ' + (item.Item__Collection || '');

            const title = document.createElement('h3');
            title.className   = 'na-dl-card__title';
            title.textContent = item.Item__Name || item.Item__ValeId;

            const desc = document.createElement('p');
            desc.className   = 'na-dl-card__desc';
            desc.textContent = item.Item__Subtitle || '';

            const footer = document.createElement('div');
            footer.className = 'na-dl-card__footer';

            const metaTxt = document.createElement('span');
            const partsTxt = item.Item__Tier === 'assembly' ? (item.Item__PartCount + ' parts') : (item.Item__SizeMm ? (item.Item__SizeMm.join('x') + ' mm') : '');
            const animTxt  = item.Item__JointCount > 0 ? ' · Animated' : '';
            metaTxt.textContent = partsTxt + animTxt;

            const btnGroup = document.createElement('div');
            btnGroup.style.display = 'flex';
            btnGroup.style.gap     = '6px';

            if (item.Item__HasConfigurator && data.canConfigure !== false && typeof Na__DlGallery__State.onConfigureDetail === 'function') {
                const cfgBtn = document.createElement('button');
                cfgBtn.type           = 'button';
                cfgBtn.className      = 'na-dl-btn';
                cfgBtn.style.height   = '28px';
                cfgBtn.style.fontSize = '11.5px';
                cfgBtn.textContent    = 'Customise';
                cfgBtn.title          = 'Open in Custom Configurator Mode for client glaze bars and dimensions';
                cfgBtn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    Na__DlGallery__State.onConfigureDetail(item.Item__ValeId);
                });
                btnGroup.appendChild(cfgBtn);
            }

            if (isApproved && typeof Na__DlGallery__State.onOpenShare === 'function') {
                const shareBtn = document.createElement('button');
                shareBtn.type           = 'button';
                shareBtn.className      = 'na-dl-btn';
                shareBtn.style.height   = '28px';
                shareBtn.style.fontSize = '11.5px';
                shareBtn.textContent    = 'Share';
                shareBtn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    Na__DlGallery__State.onOpenShare(item.Item__ValeId, item.Item__Name, null);
                });
                btnGroup.appendChild(shareBtn);
            }

            const openBtn = document.createElement('button');
            openBtn.type           = 'button';
            openBtn.className      = 'na-dl-btn na-dl-btn--primary';
            openBtn.style.height   = '28px';
            openBtn.style.fontSize = '11.5px';
            openBtn.textContent    = 'Open 3D';
            btnGroup.appendChild(openBtn);

            footer.append(metaTxt, btnGroup);
            body.append(tierRow, title, desc, footer);
            card.append(media, body);

            card.addEventListener('click', () => {
                if (typeof Na__DlGallery__State.onOpenDetail === 'function') {
                    Na__DlGallery__State.onOpenDetail(item.Item__ValeId);
                }
            });

            gridHost.appendChild(card);
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlGallery__Initialize,
        Na__DlGallery__SetData,
        Na__DlGallery__SetActiveTab,
        Na__DlGallery__FocusSearch,
        Na__DlGallery__Render
    };

// endregion -------------------------------------------------------------------
