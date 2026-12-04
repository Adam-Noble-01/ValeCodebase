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
// DESCRIPTION:
// - ICONS AND CRAFT (02-Dec-2026). Adam: "this app is visually absoltely poor, let create a bunch
//   of good graphical icons and ui elements for this app and upgrade it". The tier tabs and the
//   shelf chips carry the Vale Object Library glyphs in front of their words, with each count as a
//   small chip; a results line names what is shown; a card reads code, tier, title, one-line
//   summary, its counts as icon chips, and its tools as icon buttons with tips, Open 3D keeping its
//   words as the main action. The icons are Na__DetailLibrary__UiIcons__.js's, the tips
//   Na__DetailLibrary__UiTip__.js's; a missing icon file shows nothing (or its short word, on an
//   icon-only button), so no control is ever blank.
// - HOOKS KEPT: #naDlSearchInput, button.na-dl-tab[data-gallery-tab], button.na-dl-shelf-pill,
//   article.na-dl-card[data-vale-id] (the MCP counts .na-dl-card), every callback and filter.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 1.0.1 (ValeVision Detail Library v0.5.1)
// - Icons and tips throughout (above). The demo tab's count is a chip now, written by
//   onCountChanged, so the tab keeps its icon. The empty state has its glyph and two lines in
//   place of an inline-styled paragraph. The header's buttons get their icons through
//   Na__DlShell__DecorateHeader, called once from Na__DlGallery__Initialize.
//
// 01-Dec-2026 - Version 1.0.0
// - Initial build: search, tier tabs, shelf pills, cards, resources, the Client Demos tab.
//
// =============================================================================

import {
    Na__DlDemoMgr__Configure,
    Na__DlDemoMgr__RenderInto,
    Na__DlDemoMgr__Paint
} from '../73__Feature__DemoManager/Na__DetailLibrary__DemoManager__.js';
import { Na__DlIcon__Make, Na__DlIcon__Put } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach, Na__DlTip__FromTitle } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';
import { Na__DlShell__DecorateHeader } from './Na__DetailLibrary__ShellHeader__.js';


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
// REGION | Icon Names (Icon__DetailLibrary__Mapping__.md, the designer's)
// -----------------------------------------------------------------------------

    const Na__DlGallery__TAB_ICONS = {
        details   : 'TierDetails',
        demos     : 'ClientDemos',
        component : 'TierComponents',
        profile   : 'Views2d',
        product   : 'TierProducts',
        resource  : 'TierResources'
    };
    const Na__DlGallery__TIER_ICONS = {
        assembly  : 'TierDetails',
        family    : 'TierFamily',
        component : 'TierComponents',
        profile   : 'Views2d',
        product   : 'TierProducts',
        attribute : 'TierAttribute',
        resource  : 'TierResources'
    };
    const Na__DlGallery__SHELF_ICONS = {
        ALL       : 'ShelfAll',
        Columns   : 'ShelfColumns',
        Interior  : 'ShelfFramework',
        Openings  : 'ShelfDoorsWindows',
        Roof      : 'ShelfRoofLanterns'
    };
    const Na__DlGallery__TAB_HEADINGS = {                                       // <-- The results line's words for each tab
        details   : 'Approved Details',
        component : 'Components',
        profile   : '2D Cross-Section Profiles',
        product   : 'Products',
        resource  : 'Shared Resources'
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Decorative Icon With a Class of Its Own
    // ------------------------------------------------------------
    function Na__DlGallery__Icon(name, className) {
        const icon = Na__DlIcon__Make(name, '');                                // <-- No letters while its file is missing: words sit beside it
        icon.classList.add('na-dl-icon--lead');                                 // <-- Decorative, before words: hidden outright while its file is missing
        if (className) icon.classList.add(className);
        return icon;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Count or Badge Chip: Its Icon, Then Its Words
    // ------------------------------------------------------------
    function Na__DlGallery__Chip(iconName, text, className) {
        const chip = document.createElement('span');
        chip.className = className || 'na-dl-meta-chip';
        if (iconName) chip.appendChild(Na__DlGallery__Icon(iconName, 'na-dl-chip__icon'));
        const words = document.createElement('span');
        words.textContent = text;
        chip.appendChild(words);
        return chip;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Card's Icon Tool Button: the Icon, Its Word as aria-label, a Tip
    // ------------------------------------------------------------
    function Na__DlGallery__ToolButton(iconName, word, tip, onClick) {
        const button = document.createElement('button');
        button.type      = 'button';
        button.className = 'na-dl-btn na-dl-card__tool';                        // <-- Na__DlIcon__Put adds na-dl-icon-button, the 32 px square
        button.setAttribute('aria-label', word);
        Na__DlIcon__Put(button, iconName, word);
        Na__DlTip__Attach(button, Na__DlTip__FromTitle(word, tip));
        button.addEventListener('click', (ev) => {
            ev.stopPropagation();                                                // <-- Never also opens the card
            onClick();
        });
        return button;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Count Chip on a Tab or a Button
    // ------------------------------------------------------------
    function Na__DlGallery__CountChip(count) {
        const chip = document.createElement('span');
        chip.className   = 'na-dl-count-chip';
        chip.textContent = String(count);
        return chip;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Card Graphic Fallback (Architectural Isometric Wireframe Badge)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build Clean Branded Placeholder When No WebP Thumbnail Exists Yet
    // ------------------------------------------------------------
    function Na__DlGallery__MakeFallbackGraphic(item) {
        const wrap = document.createElement('div');
        wrap.className = 'na-dl-card__fallback';
        wrap.appendChild(Na__DlGallery__Icon(Na__DlGallery__TIER_ICONS[item.Item__Tier] || 'TierDetails', 'na-dl-card__fallback-icon'));

        const caption = document.createElement('span');
        caption.className   = 'na-dl-card__fallback-caption';
        caption.textContent = item.Item__Tier === 'assembly' ? '3D Interactive Maquette' : ('3D ' + (item.Item__Tier || 'Object'));

        wrap.appendChild(caption);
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

        Na__DlShell__DecorateHeader();                                           // <-- The header's buttons get their icons and tips, once

        Na__DlDemoMgr__Configure({
            onOpenDemo3d     : opts.onOpenDemo3d || null,
            onStartNewConfig : opts.onConfigureDetail || null,
            onOpenDemoShare  : opts.onOpenDemoShare || null,
            onCountChanged   : (cnt) => {
                Na__DlGallery__State.demoCount = cnt;
                const demoTabBtn = document.querySelector('[data-gallery-tab="demos"]');
                if (demoTabBtn) {
                    // THE COUNT IS A CHIP: rewriting the tab's text would wipe its icon.
                    const chip = demoTabBtn.querySelector('.na-dl-count-chip');
                    if (chip) chip.textContent = String(cnt);
                    else demoTabBtn.textContent = 'Client Demos (' + cnt + ')';
                    demoTabBtn.setAttribute('aria-label', 'Client Demos (' + cnt + ')');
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

        // Toolbar (Search + Tier Tabs + Shelf Filter Chips)
        const toolbar = document.createElement('div');
        toolbar.className = 'na-dl-gallery__toolbar';

        const topRow = document.createElement('div');
        topRow.className = 'na-dl-gallery__top-row';

        // Search Box
        const searchWrap = document.createElement('div');
        searchWrap.className = 'na-dl-search';
        searchWrap.appendChild(Na__DlGallery__Icon('Search', 'na-dl-search__icon'));

        const contentHost = document.createElement('div');

        const searchInput = document.createElement('input');
        searchInput.id          = 'naDlSearchInput';
        searchInput.type        = 'search';
        searchInput.className   = 'na-dl-search__input';
        searchInput.setAttribute('aria-label', 'Search the Detail Library');
        searchInput.placeholder = Na__DlGallery__State.activeTier === 'demos'
            ? 'Search demonstrations: project code, client, glaze bars...'
            : 'Search details, Vale IDs (21_1001), hinges, materials...';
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
        kbd.title       = 'Press / to search';
        searchWrap.append(searchInput, kbd);

        // Tier Tabs: the tier's glyph, its words, its count as a chip
        const tabsWrap = document.createElement('div');
        tabsWrap.className = 'na-dl-tabs';
        tabsWrap.setAttribute('role', 'tablist');
        tabsWrap.setAttribute('aria-label', 'Object Library tiers');

        const countDetails = allItems.filter((x) => x.Item__Tier === 'assembly' || x.Item__Tier === 'family').length;
        const countCmp     = allItems.filter((x) => x.Item__Tier === 'component' && !x.Item__IsSubPart).length;
        const countPrf     = allItems.filter((x) => x.Item__Tier === 'profile' && !x.Item__IsSubPart).length;
        const countPrd     = allItems.filter((x) => x.Item__Tier === 'product' && !x.Item__IsSubPart).length;

        const tabDefs = [
            ['details',   'Details',      countDetails],
            ['demos',     'Client Demos', Na__DlGallery__State.demoCount || 0],
            ['component', 'Components',   countCmp],
            ['profile',   'Profiles',     countPrf],
            ['product',   'Products',     countPrd],
            ['resource',  'Resources',    resources.length]
        ];

        tabDefs.forEach(([key, label, count]) => {
            const active = Na__DlGallery__State.activeTier === key;
            const b = document.createElement('button');
            b.type               = 'button';
            b.dataset.galleryTab = key;
            b.className          = 'na-dl-tab' + (active ? ' is-active' : '');
            b.setAttribute('role', 'tab');
            b.setAttribute('aria-selected', String(active));
            b.setAttribute('aria-label', label + ' (' + count + ')');
            const words = document.createElement('span');
            words.className   = 'na-dl-tab__label';
            words.textContent = label;
            b.append(Na__DlGallery__Icon(Na__DlGallery__TAB_ICONS[key], 'na-dl-tab__icon'), words, Na__DlGallery__CountChip(count));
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
            shelfRow.setAttribute('role', 'group');
            shelfRow.setAttribute('aria-label', 'Shelves');

            const mkShelfPill = (key, label) => {
                const active = Na__DlGallery__State.activeShelf === key;
                const p = document.createElement('button');
                p.type      = 'button';
                p.className = 'na-dl-shelf-pill' + (active ? ' is-active' : '');
                p.setAttribute('aria-pressed', String(active));
                const words = document.createElement('span');
                words.textContent = label;
                p.append(Na__DlGallery__Icon(Na__DlGallery__SHELF_ICONS[key] || 'ShelfAll', 'na-dl-shelf-pill__icon'), words);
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

        // RESULTS LINE | What is on show, and how many: the grid's heading
        const results = document.createElement('div');
        results.className = 'na-dl-results';
        const heading = document.createElement('h2');
        heading.className = 'na-dl-results__title';
        const headingWords = document.createElement('span');
        headingWords.textContent = Na__DlGallery__TAB_HEADINGS[Na__DlGallery__State.activeTier] || 'Items';
        heading.append(Na__DlGallery__Icon(Na__DlGallery__TAB_ICONS[Na__DlGallery__State.activeTier], 'na-dl-results__icon'), headingWords);
        const count = document.createElement('span');
        count.id        = 'naDlResultsCount';
        count.className = 'na-dl-results__count';
        count.setAttribute('aria-live', 'polite');
        results.append(heading, count);
        host.appendChild(results);

        contentHost.className = 'na-dl-grid';
        host.appendChild(contentHost);
        Na__DlGallery__RenderGridOnly(contentHost);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Write the Results Line's Count ("3 shown · Doors, Windows & Gear")
    // ------------------------------------------------------------
    function Na__DlGallery__SetResultsCount(shown) {
        const el = document.getElementById('naDlResultsCount');
        if (!el) return;
        const data  = Na__DlGallery__State.indexPayload || {};
        const shelf = (data.shelves || []).find((s) => s.Shelf__Key === Na__DlGallery__State.activeShelf);
        const parts = [shown + ' shown'];
        if (shelf && Na__DlGallery__State.activeTier !== 'resource') parts.push(shelf.Shelf__Label);
        if (Na__DlGallery__State.searchQuery.trim()) parts.push('"' + Na__DlGallery__State.searchQuery.trim() + '"');
        el.textContent = parts.join(' · ');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Empty State: Its Glyph, What Happened, What to Do
    // ------------------------------------------------------------
    function Na__DlGallery__EmptyState(gridHost) {
        const empty = document.createElement('div');
        empty.className = 'na-dl-empty';
        const title = document.createElement('p');
        title.className   = 'na-dl-empty__title';
        title.textContent = 'Nothing matches';
        const line = document.createElement('p');
        line.className   = 'na-dl-empty__line';
        line.textContent = 'No item in the Vale Object Library matches this search or shelf. Clear the search or choose All Shelves.';
        empty.append(Na__DlGallery__Icon('EmptyState', 'na-dl-empty__icon'), title, line);
        gridHost.appendChild(empty);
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
            Na__DlGallery__SetResultsCount(resList.length);
            if (resList.length === 0) { Na__DlGallery__EmptyState(gridHost); return; }

            resList.forEach((r) => {
                const card = document.createElement('article');
                card.className = 'na-dl-card na-dl-card--resource';

                const body = document.createElement('div');
                body.className = 'na-dl-card__body';

                const top = document.createElement('div');
                top.className = 'na-dl-card__tier-row';

                const grp = document.createElement('span');
                grp.className = 'na-dl-card__tier';
                const grpWords = document.createElement('span');
                grpWords.textContent = 'Resource · ' + r.Resource__Group;
                grp.append(Na__DlGallery__Icon('TierResources', 'na-dl-card__tier-icon'), grpWords);

                const sw = document.createElement('span');
                sw.className        = 'na-dl-card__swatch';
                sw.style.background = r.Resource__SwatchHex || '#e2e8f0';
                sw.setAttribute('aria-hidden', 'true');

                top.append(grp, sw);

                const h3 = document.createElement('h3');
                h3.className   = 'na-dl-card__title';
                h3.textContent = r.Resource__Name;

                const desc = document.createElement('p');
                desc.className   = 'na-dl-card__desc';
                desc.textContent = r.Resource__Summary || '';

                const foot = document.createElement('div');
                foot.className = 'na-dl-card__footer';
                const code = document.createElement('span');
                code.className   = 'na-dl-code-chip na-dl-code-chip--quiet';
                code.textContent = r.Resource__Id;
                foot.appendChild(code);
                if (r.Resource__MatCode) {
                    const mat = document.createElement('span');
                    mat.className   = 'na-dl-card__mat';
                    mat.textContent = r.Resource__MatCode;
                    foot.appendChild(mat);
                }

                body.append(top, h3, desc, foot);
                card.appendChild(body);
                gridHost.appendChild(card);
            });
            return;
        }

        // Details / Components / Products Cards (sub-parts hidden from browse tabs unless searched)
        const filtered = (data.items || []).filter((it) => {
            if (!q && it.Item__IsSubPart) return false;
            if (Na__DlGallery__State.activeTier === 'details') {
                if (it.Item__Tier !== 'assembly' && it.Item__Tier !== 'family') return false;
            } else if (it.Item__Tier !== Na__DlGallery__State.activeTier) {
                return false;
            }

            const itemShelf = it.Item__Shelf === 'Roofing & Glazing' ? 'Roof' : it.Item__Shelf;
            if (Na__DlGallery__State.activeShelf !== 'ALL' && itemShelf !== Na__DlGallery__State.activeShelf) {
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

        Na__DlGallery__SetResultsCount(filtered.length);
        if (filtered.length === 0) {
            Na__DlGallery__EmptyState(gridHost);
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
                img.loading   = 'lazy';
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
            rightBadges.className = 'na-dl-card__badges';

            if (item.Item__HasConfigurator) {
                rightBadges.appendChild(Na__DlGallery__Chip('Configurator', 'Configurable', 'na-dl-status-chip na-dl-status-chip--cfg'));
            }

            const isApproved = item.Item__Status === 'Approved Standard';
            rightBadges.appendChild(isApproved
                ? Na__DlGallery__Chip('Approved', 'Approved SSOT', 'na-dl-status-chip na-dl-status-chip--approved')
                : Na__DlGallery__Chip('', item.Item__Status || 'Draft', 'na-dl-status-chip na-dl-status-chip--draft'));

            badgesTop.append(codeChip, rightBadges);
            media.appendChild(badgesTop);

            const body = document.createElement('div');
            body.className = 'na-dl-card__body';

            // TIER ROW | The tier's glyph, the tier, the collection
            const tierRow = document.createElement('div');
            tierRow.className = 'na-dl-card__tier-row';
            const tier = document.createElement('span');
            tier.className = 'na-dl-card__tier';
            const tierWords = document.createElement('span');
            tierWords.textContent = (item.Item__Tier || '') + (item.Item__Collection ? (' · ' + item.Item__Collection) : '');
            tier.append(Na__DlGallery__Icon(Na__DlGallery__TIER_ICONS[item.Item__Tier] || 'TierDetails', 'na-dl-card__tier-icon'), tierWords);
            tierRow.appendChild(tier);

            const title = document.createElement('h3');
            title.className   = 'na-dl-card__title';
            title.textContent = item.Item__Name || item.Item__ValeId;

            const desc = document.createElement('p');
            desc.className   = 'na-dl-card__desc';
            desc.textContent = item.Item__Subtitle || '';
            if (item.Item__Subtitle) desc.title = item.Item__Subtitle;              // <-- The whole summary on hover once it is clamped

            const footer = document.createElement('div');
            footer.className = 'na-dl-card__footer';

            // COUNTS | parts (or the size) and whether it moves, as small icon chips
            const meta = document.createElement('div');
            meta.className = 'na-dl-card__meta';
            if (item.Item__Tier === 'assembly' && Number.isFinite(item.Item__PartCount)) {
                meta.appendChild(Na__DlGallery__Chip('Parts', item.Item__PartCount + ' parts'));
            } else if (item.Item__SizeMm) {
                meta.appendChild(Na__DlGallery__Chip('Envelope', item.Item__SizeMm.join(' x ') + ' mm'));
            }
            if (item.Item__JointCount > 0) {
                meta.appendChild(Na__DlGallery__Chip('Animated', 'Animated'));
            }

            // THE TOOLS ON THE LEFT, THE MAIN ACTION ON THE RIGHT (ValeVision lesson L072)
            const tools = document.createElement('div');
            tools.className = 'na-dl-card__tools';
            const btnGroup = tools;

            if (item.Item__HasConfigurator && data.canConfigure !== false && typeof Na__DlGallery__State.onConfigureDetail === 'function') {
                btnGroup.appendChild(Na__DlGallery__ToolButton('Configurator', 'Customise',
                    'Customise: open in Custom Configurator Mode for client glaze bars and dimensions',
                    () => Na__DlGallery__State.onConfigureDetail(item.Item__ValeId)));
            }

            if (isApproved && typeof Na__DlGallery__State.onOpenShare === 'function') {
                btnGroup.appendChild(Na__DlGallery__ToolButton('Share', 'Share',
                    'Share: create or manage a revocable client link to this detail',
                    () => Na__DlGallery__State.onOpenShare(item.Item__ValeId, item.Item__Name, null)));
            }

            // OPEN 3D | The main action: its icon and its words, on the right
            const openBtn = document.createElement('button');
            openBtn.type      = 'button';
            openBtn.className = 'na-dl-btn na-dl-btn--primary na-dl-card__open';
            const openWords = document.createElement('span');
            openWords.textContent = 'Open 3D';
            openBtn.append(Na__DlGallery__Icon('Open3d', 'na-dl-card__open-icon'), openWords);

            footer.append(tools, openBtn);
            body.append(tierRow, title, desc);
            if (meta.childNodes.length) body.appendChild(meta);                  // <-- The counts get a row of their own, over the actions
            body.appendChild(footer);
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
