// =============================================================================
// VALEVISION DETAIL LIBRARY - UI PRIMITIVES (PANELS, ACCORDIONS, TIPS, SLIDERS)
// =============================================================================
//
// FILE       : Na__DetailLibrary__UiPrimitives__.js
// NAMESPACE  : Na__DlUi
// MODULE     : UiComponents - Full-Height Side Panels, Accordions, Info Tips & Sliders
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Provide (1) ValeVision 3D Layout-Editor-style full-height
//              drag-resizable Left & Right side panels, (2) strict single-open
//              nested accordion sections that always start folded on init,
//              (3) Lantern-Designer-style (i) info bubbles & floating tooltip
//              cards replacing long prose descriptions, and (4) synchronised
//              slider + editable numeric input boxes for exact value entry
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - NEST COMPLEXITY UNTIL NEEDED (Adam, 02-Dec-2026):
//   Every menu and tab organises its controls into nested accordion sections
//   that ALWAYS start folded upon initialisation and detail load. When a user
//   unfolds a section in a menu or tab, any previously open section in that
//   same menu or tab automatically folds shut so the interface stays clean,
//   graphical, and focused.
// - ONLY PANEL WIDTHS ARE REMEMBERED:
//   Column widths (Left and Right) persist in localStorage; fold states are
//   never persisted across sessions.
// - LANTERN DESIGNER (i) TOOLTIP PATTERN:
//   Long descriptions are banned from menu bodies. Standing explanations live
//   inside subtle (i) bubbles opening a white Vale-branded info card on hover,
//   keyboard focus, or click-to-pin, appended to document.body so scrolling
//   panels never clip them.
//
// =============================================================================

import { Na__DlIcon__Make } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';


// -----------------------------------------------------------------------------
// REGION | Module Constants & State
// -----------------------------------------------------------------------------

    const Na__DlUi__STORE_PREFIX = 'na-detaillibrary-panel:';
    const Na__DlUi__DEFAULTS     = Object.freeze({
        leftWidthPx  : 365,                                                     // <-- +20% wider upon init (was 304px)
        rightWidthPx : 408,                                                     // <-- +20% wider upon init (was 340px)
        minWidthPx   : 280,
        maxWidthPx   : 640
    });

    const Na__DlUi__ICON_INFO_SVG =
        '<svg viewBox="0 0 20 20" focusable="false" aria-hidden="true">'
        + '<circle class="na-dl-infotip-icon__ring" cx="10" cy="10" r="8.75"></circle>'
        + '<circle class="na-dl-infotip-icon__dot" cx="10" cy="6.1" r="1.3"></circle>'
        + '<path class="na-dl-infotip-icon__stem" d="M10 9.2 V14.4"></path>'
        + '</svg>';

    const Na__DlUi__PanelState = {
        shellEl         : null,
        columns         : { left : null, right : null },
        panels          : { left : null, right : null },
        reopenBtns      : { left : null, right : null },
        folded          : { left : false, right : false },
        widths          : { left : Na__DlUi__DEFAULTS.leftWidthPx, right : Na__DlUi__DEFAULTS.rightWidthPx },
        wakeTimers      : { left : 0, right : 0 },
        onColumnChanged : null
    };

    // Single-open accordion memory per menu/tab (always null on init and detail load)
    const Na__DlUi__OpenSectionByGroup = {
        left            : null,
        right_actions   : null,
        right_configure : null
    };

    // Lantern-Designer-style (i) tooltip singleton state
    const Na__DlUi__InfoData = new WeakMap();
    const Na__DlUi__TipState = {
        rootEl    : null,
        anchorEl  : null,
        isPinned  : false,
        showTimer : 0,
        hideTimer : 0,
        bound     : false
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Storage Helpers (Panel Widths Only - Never Section Folds)
// -----------------------------------------------------------------------------

    function Na__DlUi__Remember(key, val) {
        try { window.localStorage.setItem(Na__DlUi__STORE_PREFIX + key, String(val)); } catch (e) { /* ignore */ }
    }

    function Na__DlUi__RecallNumber(key, fallback) {
        try {
            const raw = window.localStorage.getItem(Na__DlUi__STORE_PREFIX + key);
            const num = raw !== null ? parseFloat(raw) : NaN;
            return Number.isFinite(num) ? num : fallback;
        } catch (e) {
            return fallback;
        }
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Lantern-Designer-Style (i) Info Bubble & Tooltip Panel
// -----------------------------------------------------------------------------

    function Na__DlUi__EscapeHtml(str) {
        return String(str === undefined || str === null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function Na__DlUi__ClearTipTimers() {
        if (Na__DlUi__TipState.showTimer) window.clearTimeout(Na__DlUi__TipState.showTimer);
        if (Na__DlUi__TipState.hideTimer) window.clearTimeout(Na__DlUi__TipState.hideTimer);
        Na__DlUi__TipState.showTimer = 0;
        Na__DlUi__TipState.hideTimer = 0;
    }

    function Na__DlUi__EnsureTipRoot() {
        if (Na__DlUi__TipState.rootEl && Na__DlUi__TipState.rootEl.isConnected) {
            return Na__DlUi__TipState.rootEl;
        }
        const root = document.createElement('div');
        root.id        = 'naDlInfoTipRoot';
        root.className = 'na-dl-infotip';
        root.setAttribute('role', 'tooltip');
        root.setAttribute('aria-hidden', 'true');
        document.body.appendChild(root);
        Na__DlUi__TipState.rootEl = root;
        return root;
    }

    function Na__DlUi__PositionInfoTip(root, anchor) {
        const rect    = anchor.getBoundingClientRect();
        const viewW   = window.innerWidth;
        const viewH   = window.innerHeight;
        const margin  = 10;
        const offset  = 11;

        root.style.maxWidth = Math.max(180, Math.min(284, viewW - margin * 2)) + 'px';
        root.style.left     = '0px';
        root.style.top      = '0px';

        const width   = root.offsetWidth;
        const height  = root.offsetHeight;
        const centreX = rect.left + rect.width * 0.5;

        const left    = Math.min(viewW - width - margin, Math.max(margin, centreX - 28));
        const below   = rect.bottom + offset;
        const above   = rect.top - offset - height;
        const isAbove = (below + height > viewH - margin) && (above >= margin);

        root.style.left = Math.round(left) + 'px';
        root.style.top  = Math.round(isAbove ? above : below) + 'px';
        root.style.setProperty('--Na_Dl_InfoTipCaretX', Math.round(Math.min(width - 16, Math.max(16, centreX - left))) + 'px');
        root.classList.toggle('na-dl-infotip--above', isAbove);
    }

    function Na__DlUi__ShowInfoTooltip(anchor) {
        if (!anchor || !anchor.isConnected) return;
        const entry = Na__DlUi__InfoData.get(anchor);
        if (!entry || !entry.paragraphs.length) return;

        const root = Na__DlUi__EnsureTipRoot();
        if (Na__DlUi__TipState.anchorEl && Na__DlUi__TipState.anchorEl !== anchor) {
            Na__DlUi__TipState.anchorEl.classList.remove('na-dl-infotip-icon--active');
            Na__DlUi__TipState.anchorEl.removeAttribute('aria-describedby');
        }

        let html = '<div class="na-dl-infotip__header">'
            + '<span class="na-dl-infotip-icon na-dl-infotip-icon--solid">' + Na__DlUi__ICON_INFO_SVG + '</span>'
            + '<span class="na-dl-infotip__title">' + Na__DlUi__EscapeHtml(entry.title) + '</span>'
            + '</div><div class="na-dl-infotip__body">';
        for (let i = 0; i < entry.paragraphs.length; i++) {
            html += '<p>' + Na__DlUi__EscapeHtml(entry.paragraphs[i]) + '</p>';
        }
        html += '</div>';

        root.innerHTML = html;
        Na__DlUi__PositionInfoTip(root, anchor);
        root.setAttribute('aria-hidden', 'false');
        root.classList.add('na-dl-infotip--visible');
        anchor.classList.add('na-dl-infotip-icon--active');
        anchor.setAttribute('aria-describedby', 'naDlInfoTipRoot');
        Na__DlUi__TipState.anchorEl = anchor;
    }

    function Na__DlUi__HideInfoTooltip() {
        Na__DlUi__ClearTipTimers();
        Na__DlUi__TipState.isPinned = false;
        if (Na__DlUi__TipState.anchorEl) {
            Na__DlUi__TipState.anchorEl.classList.remove('na-dl-infotip-icon--active');
            Na__DlUi__TipState.anchorEl.removeAttribute('aria-describedby');
            Na__DlUi__TipState.anchorEl = null;
        }
        if (Na__DlUi__TipState.rootEl) {
            Na__DlUi__TipState.rootEl.classList.remove('na-dl-infotip--visible');
            Na__DlUi__TipState.rootEl.setAttribute('aria-hidden', 'true');
        }
    }

    function Na__DlUi__InitInfoTooltip() {
        if (Na__DlUi__TipState.bound) return;
        Na__DlUi__TipState.bound = true;

        const findAnchor = (t) => (t && t.closest ? t.closest('[data-na-dl-infotip]') : null);

        document.addEventListener('mouseover', (ev) => {
            const anchor = findAnchor(ev.target);
            if (!anchor) return;
            if (Na__DlUi__TipState.hideTimer) {
                window.clearTimeout(Na__DlUi__TipState.hideTimer);
                Na__DlUi__TipState.hideTimer = 0;
            }
            if (anchor === Na__DlUi__TipState.anchorEl) return;
            if (Na__DlUi__TipState.showTimer) window.clearTimeout(Na__DlUi__TipState.showTimer);
            Na__DlUi__TipState.showTimer = window.setTimeout(() => {
                Na__DlUi__TipState.showTimer = 0;
                Na__DlUi__TipState.isPinned  = false;
                Na__DlUi__ShowInfoTooltip(anchor);
            }, 180);
        });

        document.addEventListener('mouseout', (ev) => {
            const anchor = findAnchor(ev.target);
            if (!anchor) return;
            if (ev.relatedTarget && anchor.contains(ev.relatedTarget)) return;
            if (Na__DlUi__TipState.showTimer) {
                window.clearTimeout(Na__DlUi__TipState.showTimer);
                Na__DlUi__TipState.showTimer = 0;
            }
            if (anchor !== Na__DlUi__TipState.anchorEl || Na__DlUi__TipState.isPinned) return;
            Na__DlUi__TipState.hideTimer = window.setTimeout(Na__DlUi__HideInfoTooltip, 130);
        });

        document.addEventListener('click', (ev) => {
            const anchor = findAnchor(ev.target);
            if (!anchor) {
                if (Na__DlUi__TipState.isPinned) Na__DlUi__HideInfoTooltip();
                return;
            }
            ev.preventDefault();
            ev.stopPropagation();
            if (anchor === Na__DlUi__TipState.anchorEl && Na__DlUi__TipState.isPinned) {
                Na__DlUi__HideInfoTooltip();
                return;
            }
            Na__DlUi__ClearTipTimers();
            Na__DlUi__ShowInfoTooltip(anchor);
            Na__DlUi__TipState.isPinned = (Na__DlUi__TipState.anchorEl === anchor);
        });

        document.addEventListener('focusin', (ev) => {
            const anchor = findAnchor(ev.target);
            if (anchor) Na__DlUi__ShowInfoTooltip(anchor);
        });

        document.addEventListener('focusout', (ev) => {
            const anchor = findAnchor(ev.target);
            if (anchor && anchor === Na__DlUi__TipState.anchorEl && !Na__DlUi__TipState.isPinned) {
                Na__DlUi__HideInfoTooltip();
            }
        });

        document.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape' && Na__DlUi__TipState.anchorEl) {
                Na__DlUi__HideInfoTooltip();
                return;
            }
            const anchor = findAnchor(ev.target);
            if (anchor && anchor === ev.target && (ev.key === 'Enter' || ev.key === ' ')) {
                ev.preventDefault();
                ev.stopPropagation();
                anchor.click();
            }
        });

        window.addEventListener('scroll', () => { if (Na__DlUi__TipState.anchorEl) Na__DlUi__HideInfoTooltip(); }, true);
        window.addEventListener('resize', () => { if (Na__DlUi__TipState.anchorEl) Na__DlUi__HideInfoTooltip(); });
    }

    // FUNCTION | Build Lantern-Designer-Style (i) Info Bubble Element
    // ------------------------------------------------------------
    function Na__DlUi__InfoBubble(title, paragraphs) {
        Na__DlUi__InitInfoTooltip();
        const lines = Array.isArray(paragraphs)
            ? paragraphs.map((p) => String(p || '').trim()).filter(Boolean)
            : [String(paragraphs || '').trim()].filter(Boolean);
        if (!lines.length) return null;

        const span = document.createElement('span');
        span.className = 'na-dl-infotip-icon';
        span.setAttribute('data-na-dl-infotip', '1');
        span.setAttribute('role', 'button');
        span.setAttribute('tabindex', '0');
        span.setAttribute('aria-label', 'About ' + (title || 'this control'));
        span.innerHTML = Na__DlUi__ICON_INFO_SVG;
        span.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); });

        Na__DlUi__InfoData.set(span, {
            title      : String(title || 'Information'),
            paragraphs : lines
        });
        return span;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Full-Height Drag-Resizable Side Panels (Left & Right)
// -----------------------------------------------------------------------------

    function Na__DlUi__SetColumnWidth(side, widthPx) {
        const clamped = Math.round(Math.min(Na__DlUi__DEFAULTS.maxWidthPx, Math.max(Na__DlUi__DEFAULTS.minWidthPx, widthPx)));
        Na__DlUi__PanelState.widths[side] = clamped;
        const prop = side === 'left' ? '--Na_Dl_LeftPanelWidth' : '--Na_Dl_RightPanelWidth';
        document.documentElement.style.setProperty(prop, clamped + 'px');
        Na__DlUi__Remember('width-v2-' + side, clamped);
        return clamped;
    }

    function Na__DlUi__WakePanel(side, holdMs) {
        const panelEl = Na__DlUi__PanelState.panels[side];
        if (!panelEl) return;
        const ms = Number.isFinite(holdMs) ? Math.max(300, holdMs) : 2200;
        panelEl.classList.add('na-dl-panel--wake');
        if (Na__DlUi__PanelState.wakeTimers[side]) {
            window.clearTimeout(Na__DlUi__PanelState.wakeTimers[side]);
        }
        Na__DlUi__PanelState.wakeTimers[side] = window.setTimeout(() => {
            Na__DlUi__PanelState.wakeTimers[side] = 0;
            panelEl.classList.remove('na-dl-panel--wake');
        }, ms);
    }

    function Na__DlUi__ApplyColumnFoldDom() {
        const st = Na__DlUi__PanelState;
        if (!st.shellEl) return;
        st.shellEl.classList.toggle('na-dl-shell--left-folded', st.folded.left);
        st.shellEl.classList.toggle('na-dl-shell--right-folded', st.folded.right);

        if (st.columns.left) st.columns.left.setAttribute('aria-hidden', String(st.folded.left));
        if (st.columns.right) st.columns.right.setAttribute('aria-hidden', String(st.folded.right));

        if (st.reopenBtns.left) st.reopenBtns.left.hidden = !st.folded.left;
        if (st.reopenBtns.right) st.reopenBtns.right.hidden = !st.folded.right;
    }

    function Na__DlUi__SetColumnFolded(side, folded) {
        if (side !== 'left' && side !== 'right') return false;
        const next = Boolean(folded);
        if (Na__DlUi__PanelState.folded[side] === next) return false;
        Na__DlUi__PanelState.folded[side] = next;
        Na__DlUi__HideInfoTooltip();
        Na__DlUi__ApplyColumnFoldDom();
        window.dispatchEvent(new Event('resize'));
        if (typeof Na__DlUi__PanelState.onColumnChanged === 'function') {
            Na__DlUi__PanelState.onColumnChanged(side, next);
        }
        return true;
    }

    function Na__DlUi__ToggleColumn(side) {
        return Na__DlUi__SetColumnFolded(side, !Na__DlUi__PanelState.folded[side]);
    }

    function Na__DlUi__IsColumnFolded(side) {
        return Boolean(Na__DlUi__PanelState.folded[side]);
    }

    function Na__DlUi__BindResizeGrip(gripEl, side, panelEl) {
        if (!gripEl || !panelEl) return;
        let drag = null;

        gripEl.addEventListener('pointerdown', (ev) => {
            if (ev.button !== 0) return;
            drag = {
                pointerId : ev.pointerId,
                startX    : ev.clientX,
                startW    : panelEl.getBoundingClientRect().width
            };
            gripEl.setPointerCapture(ev.pointerId);
            document.body.classList.add('na-dl-resizing');
            ev.preventDefault();
        });

        gripEl.addEventListener('pointermove', (ev) => {
            if (!drag || ev.pointerId !== drag.pointerId) return;
            const dx   = ev.clientX - drag.startX;
            const next = side === 'left' ? (drag.startW + dx) : (drag.startW - dx);
            Na__DlUi__SetColumnWidth(side, next);
        });

        const endDrag = (ev) => {
            if (!drag || ev.pointerId !== drag.pointerId) return;
            try { gripEl.releasePointerCapture(ev.pointerId); } catch (e) { /* released */ }
            drag = null;
            document.body.classList.remove('na-dl-resizing');
        };

        gripEl.addEventListener('pointerup', endDrag);
        gripEl.addEventListener('pointercancel', endDrag);
        gripEl.addEventListener('dblclick', () => {
            Na__DlUi__SetColumnWidth(side, side === 'left' ? Na__DlUi__DEFAULTS.leftWidthPx : Na__DlUi__DEFAULTS.rightWidthPx);
        });
    }

    function Na__DlUi__InitSidePanels(opts) {
        const o = opts || {};
        Na__DlUi__InitInfoTooltip();
        Na__DlUi__PanelState.shellEl         = o.shellEl || null;
        Na__DlUi__PanelState.columns.left    = o.leftColumnEl || null;
        Na__DlUi__PanelState.columns.right   = o.rightColumnEl || null;
        Na__DlUi__PanelState.panels.left     = o.leftPanelEl || null;
        Na__DlUi__PanelState.panels.right    = o.rightPanelEl || null;
        Na__DlUi__PanelState.reopenBtns.left  = o.leftReopenBtn || null;
        Na__DlUi__PanelState.reopenBtns.right = o.rightReopenBtn || null;
        Na__DlUi__PanelState.onColumnChanged = o.onColumnChanged || null;
        Na__DlUi__PanelState.folded.left     = false;
        Na__DlUi__PanelState.folded.right    = false;

        // Clear v1 panel width keys so 20% wider v2 defaults (365px / 408px) take effect cleanly
        try {
            window.localStorage.removeItem(Na__DlUi__STORE_PREFIX + 'width-left');
            window.localStorage.removeItem(Na__DlUi__STORE_PREFIX + 'width-right');
        } catch (e) { /* ignore */ }

        Na__DlUi__SetColumnWidth('left', Na__DlUi__RecallNumber('width-v2-left', Na__DlUi__DEFAULTS.leftWidthPx));
        Na__DlUi__SetColumnWidth('right', Na__DlUi__RecallNumber('width-v2-right', Na__DlUi__DEFAULTS.rightWidthPx));

        if (o.leftGripEl && o.leftPanelEl) {
            Na__DlUi__BindResizeGrip(o.leftGripEl, 'left', o.leftPanelEl);
        }
        if (o.rightGripEl && o.rightPanelEl) {
            Na__DlUi__BindResizeGrip(o.rightGripEl, 'right', o.rightPanelEl);
        }
        if (o.leftReopenBtn) {
            o.leftReopenBtn.addEventListener('click', () => Na__DlUi__SetColumnFolded('left', false));
        }
        if (o.rightReopenBtn) {
            o.rightReopenBtn.addEventListener('click', () => Na__DlUi__SetColumnFolded('right', false));
        }

        Na__DlUi__ApplyColumnFoldDom();
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Strict Single-Open Nested Accordion Sections
// -----------------------------------------------------------------------------

    // FUNCTION | Fold All Accordion Groups Shut (Called at Init & Every Detail Load)
    // ------------------------------------------------------------
    function Na__DlUi__ResetAllAccordions() {
        Object.keys(Na__DlUi__OpenSectionByGroup).forEach((k) => {
            Na__DlUi__OpenSectionByGroup[k] = null;
        });
    }
    // ------------------------------------------------------------

    function Na__DlUi__GetOpenSection(groupKey) {
        return Na__DlUi__OpenSectionByGroup[groupKey] || null;
    }

    function Na__DlUi__SetOpenSection(groupKey, sectionId, scopeEl) {
        Na__DlUi__OpenSectionByGroup[groupKey] = sectionId || null;
        const root = scopeEl || document;
        root.querySelectorAll('.na-dl-acc-section[data-acc-group="' + groupKey + '"]').forEach((secEl) => {
            const isTarget = Boolean(sectionId) && secEl.getAttribute('data-acc-id') === sectionId;
            secEl.classList.toggle('is-folded', !isTarget);
            const btn = secEl.querySelector(':scope > .na-dl-acc__header-row > .na-dl-acc__toggle');
            if (btn) btn.setAttribute('aria-expanded', String(isTarget));
        });
    }

    // FUNCTION | Build a Strict Single-Open Foldable Accordion Section
    // ------------------------------------------------------------
    // spec: { groupKey, sectionId, icon, title, badgeText, infoText, scopeEl }
    // Starts folded whenever Na__DlUi__OpenSectionByGroup[groupKey] !== sectionId.
    // Unfolding one section automatically folds any other open section in groupKey.
    // ------------------------------------------------------------
    function Na__DlUi__CreateAccordionSection(spec) {
        const s        = spec || {};
        const groupKey = s.groupKey || 'default';
        const secId    = s.sectionId || 'sec';
        const isOpen   = Na__DlUi__GetOpenSection(groupKey) === secId;

        const sectionEl = document.createElement('section');
        sectionEl.className = 'na-dl-acc-section' + (isOpen ? '' : ' is-folded');
        sectionEl.setAttribute('data-acc-group', groupKey);
        sectionEl.setAttribute('data-acc-id', secId);

        const headerRow = document.createElement('div');
        headerRow.className = 'na-dl-acc__header-row';

        const toggleBtn = document.createElement('button');
        toggleBtn.type      = 'button';
        toggleBtn.className = 'na-dl-acc__toggle';
        toggleBtn.setAttribute('aria-expanded', String(isOpen));

        const chev = document.createElement('span');
        chev.className = 'na-dl-acc__chevron';
        chev.setAttribute('aria-hidden', 'true');
        toggleBtn.appendChild(chev);

        if (s.icon) {
            const ico = Na__DlIcon__Make(s.icon, '');
            ico.classList.add('na-dl-icon--lead');
            toggleBtn.appendChild(ico);
        }

        const titleSpan = document.createElement('span');
        titleSpan.className   = 'na-dl-acc__title';
        titleSpan.textContent = s.title || secId;
        toggleBtn.appendChild(titleSpan);

        let badgeEl = null;
        if (s.badgeText !== undefined && s.badgeText !== null && s.badgeText !== '') {
            badgeEl = document.createElement('span');
            badgeEl.className   = 'na-dl-acc__badge';
            badgeEl.textContent = String(s.badgeText);
            toggleBtn.appendChild(badgeEl);
        }

        toggleBtn.addEventListener('click', () => {
            const wasFolded = sectionEl.classList.contains('is-folded');
            const scope     = s.scopeEl || sectionEl.parentElement || document;
            Na__DlUi__HideInfoTooltip();
            Na__DlUi__SetOpenSection(groupKey, wasFolded ? secId : null, scope);
            if (wasFolded && typeof sectionEl.scrollIntoView === 'function') {
                try { sectionEl.scrollIntoView({ block : 'nearest' }); } catch (e) { /* ignore */ }
            }
        });

        headerRow.appendChild(toggleBtn);

        if (s.infoText) {
            const infoBubble = Na__DlUi__InfoBubble(s.title || secId, s.infoText);
            if (infoBubble) {
                const slot = document.createElement('span');
                slot.className = 'na-dl-acc__info-slot';
                slot.appendChild(infoBubble);
                headerRow.appendChild(slot);
            }
        }

        const bodyEl = document.createElement('div');
        bodyEl.className = 'na-dl-acc__body';

        sectionEl.append(headerRow, bodyEl);
        return { sectionEl, bodyEl, badgeEl, toggleBtn };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Precision Slider + Synchronised Editable Number Input
// -----------------------------------------------------------------------------

    // FUNCTION | Build a Slider Row Paired With a Typable Numeric Input Box
    // ------------------------------------------------------------
    // spec: {
    //   label, infoText, min, max, rangeStep, numberStep, value, unit,
    //   wideNumber, rangeId, numberId, dataAttrs, onLiveInput, onCommit, headerRightEl
    // }
    // ------------------------------------------------------------
    function Na__DlUi__CreateSliderRow(spec) {
        const s      = spec || {};
        const min    = Number.isFinite(s.min) ? s.min : 0;
        const max    = Number.isFinite(s.max) ? s.max : 100;
        const rStep  = Number.isFinite(s.rangeStep) ? s.rangeStep : 1;
        const nStep  = Number.isFinite(s.numberStep) ? s.numberStep : rStep;
        const decs   = nStep < 1 ? 1 : 0;
        const fmtNum = (n) => {
            const clamped = Math.max(min, Math.min(max, Number(n) || 0));
            return decs > 0 ? String(Math.round(clamped * 10) / 10) : String(Math.round(clamped));
        };
        const initVal = fmtNum(s.value);

        const wrap = document.createElement('div');
        wrap.className = 'na-dl-slider-field';

        const top = document.createElement('div');
        top.className = 'na-dl-slider-field__top';

        const lblWrap = document.createElement('div');
        lblWrap.className = 'na-dl-slider-field__label-wrap';

        const lbl = document.createElement('span');
        lbl.className   = 'na-dl-slider-field__label';
        lbl.textContent = s.label || '';
        lblWrap.appendChild(lbl);

        if (s.infoText) {
            const ib = Na__DlUi__InfoBubble(s.label || 'Parameter', s.infoText);
            if (ib) lblWrap.appendChild(ib);
        }
        top.appendChild(lblWrap);

        if (s.headerRightEl) {
            top.appendChild(s.headerRightEl);
        }

        const controls = document.createElement('div');
        controls.className = 'na-dl-slider-field__controls';

        const rangeInp = document.createElement('input');
        rangeInp.type      = 'range';
        rangeInp.className = 'na-dl-range';
        rangeInp.min       = String(min);
        rangeInp.max       = String(max);
        rangeInp.step      = String(rStep);
        rangeInp.value     = initVal;
        rangeInp.setAttribute('aria-label', s.label || 'Slider');
        if (s.rangeId) rangeInp.id = s.rangeId;

        const numWrap = document.createElement('div');
        numWrap.className = 'na-dl-num-wrap';

        const numInp = document.createElement('input');
        numInp.type      = 'number';
        numInp.className = 'na-dl-rangebox' + (s.wideNumber ? ' na-dl-rangebox--wide' : '');
        numInp.min       = String(min);
        numInp.max       = String(max);
        numInp.step      = String(nStep);
        numInp.value     = initVal;
        numInp.setAttribute('aria-label', (s.label || 'Value') + (s.unit ? (' (' + s.unit + ')') : ''));
        if (s.numberId) numInp.id = s.numberId;

        if (s.dataAttrs && typeof s.dataAttrs === 'object') {
            Object.keys(s.dataAttrs).forEach((k) => {
                rangeInp.dataset[k] = String(s.dataAttrs[k]);
                numInp.dataset[k + 'Number'] = String(s.dataAttrs[k]);
            });
        }

        numWrap.appendChild(numInp);
        if (s.unit) {
            const unitEl = document.createElement('span');
            unitEl.className   = 'na-dl-range-unit';
            unitEl.textContent = s.unit;
            numWrap.appendChild(unitEl);
        }

        const commitTyped = (rawStr, fireCommit) => {
            const parsed = parseFloat(rawStr);
            if (!Number.isFinite(parsed)) {
                numInp.value = rangeInp.value;
                return;
            }
            const formatted = fmtNum(parsed);
            const numeric   = Number(formatted);
            rangeInp.value  = formatted;
            numInp.value    = formatted;
            if (typeof s.onLiveInput === 'function') s.onLiveInput(numeric);
            if (fireCommit && typeof s.onCommit === 'function') s.onCommit(numeric);
        };

        rangeInp.addEventListener('input', () => {
            const formatted = fmtNum(rangeInp.value);
            if (document.activeElement !== numInp) numInp.value = formatted;
            if (typeof s.onLiveInput === 'function') s.onLiveInput(Number(formatted));
        });

        rangeInp.addEventListener('change', () => {
            const formatted = fmtNum(rangeInp.value);
            numInp.value    = formatted;
            if (typeof s.onCommit === 'function') s.onCommit(Number(formatted));
        });

        numInp.addEventListener('focus', () => {
            numInp.select();
        });

        numInp.addEventListener('input', () => {
            if (!s.liveWhileTyping) return;
            const parsed = parseFloat(numInp.value);
            if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
                const formatted = fmtNum(parsed);
                rangeInp.value  = formatted;
                if (typeof s.onLiveInput === 'function') s.onLiveInput(Number(formatted));
            }
        });

        numInp.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') {
                ev.preventDefault();
                commitTyped(numInp.value, true);
                numInp.blur();
            } else if (ev.key === 'Escape') {
                ev.preventDefault();
                numInp.value = rangeInp.value;
                numInp.blur();
            }
        });

        numInp.addEventListener('change', () => {
            commitTyped(numInp.value, true);
        });

        controls.append(rangeInp, numWrap);
        wrap.append(top, controls);
        return { wrap, rangeInp, numInp };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlUi__InitInfoTooltip,
        Na__DlUi__InfoBubble,
        Na__DlUi__HideInfoTooltip,
        Na__DlUi__InitSidePanels,
        Na__DlUi__SetColumnWidth,
        Na__DlUi__WakePanel,
        Na__DlUi__SetColumnFolded,
        Na__DlUi__ToggleColumn,
        Na__DlUi__IsColumnFolded,
        Na__DlUi__ResetAllAccordions,
        Na__DlUi__GetOpenSection,
        Na__DlUi__SetOpenSection,
        Na__DlUi__CreateAccordionSection,
        Na__DlUi__CreateSliderRow
    };

// endregion -------------------------------------------------------------------
