// =============================================================================
// VALEVISION DETAIL LIBRARY - PART INSPECTOR, 2D VIEWS & SOURCE DOWNLOADS
// =============================================================================
//
// FILE       : Na__DetailLibrary__InspectorAndViews2d__.js
// NAMESPACE  : Na__DlInspector
// MODULE     : ViewerTools - Part Inspector, 2D Orthographic Projections & CAD
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Display live Component / Product metadata in the Right Dock,
//              isolate or ghost parts, render scaled 2D Front/Right/Top SVG
//              drawings from Component Editor JSON, and trigger gated Employee+
//              downloads of .skp and .dxf files
// CREATED    : 01-Dec-2026
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Detail Library v0.7.12 (the Assembly Outliner window)
// - Na__DlInspector__BuildOrthoSvg is exported, so the outliner's Selection
//   pane draws a part's Front, Right and Top views small, in its own window.
//   It makes its SVG in the document it is given (a pop-out's or this one).
//
// 02-Dec-2026 - Detail Library v0.5.1 (the UI upgrade)
// - The inspector heading has its icon and an (i); with nothing selected it
//   shows one line, the rest of the instructions in the (i); Ghost Others,
//   Isolate Part and 2D Views are icon buttons with tips (their words are
//   their aria-labels). Adam, 02-Dec-2026: "this app is visually absoltely
//   poor, let create a bunch of good graphical icons and ui elements for
//   this app and upgrade it".
//
// =============================================================================


import { Na__DlIcon__Put, Na__DlIcon__Lead } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
import { Na__DlTip__Attach, Na__DlTip__Info } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';


// -----------------------------------------------------------------------------
// REGION | 2D Orthographic SVG Renderer
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Render One Views2d Block Into Scaled SVG Markup
    // ------------------------------------------------------------
    function Na__DlInspector__BuildOrthoSvg(viewBlock, ownerDoc) {
        const svgNs = 'http://www.w3.org/2000/svg';
        const doc   = ownerDoc || document;                                    // <-- A pop-out window's document, or this page's
        const svg   = doc.createElementNS(svgNs, 'svg');

        const segs  = (viewBlock && viewBlock.View__SegmentsMm) || [];
        const bMin  = (viewBlock && viewBlock.View__BoundsMinMm) || [0, 0];
        const bMax  = (viewBlock && viewBlock.View__BoundsMaxMm) || [100, 100];

        const spanX = Math.max(10, (bMax[0] - bMin[0]));
        const spanY = Math.max(10, (bMax[1] - bMin[1]));
        const pad   = Math.max(spanX, spanY) * 0.14;

        const vbX   = bMin[0] - pad;
        const vbY   = -(bMax[1] + pad);                                        // <-- Invert Y so +Z/+Y points up on paper
        const vbW   = spanX + pad * 2;
        const vbH   = spanY + pad * 2;

        svg.setAttribute('viewBox', vbX + ' ' + vbY + ' ' + vbW + ' ' + vbH);
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

        const strokeW = Math.max(spanX, spanY) * 0.009;

        for (let i = 0; i < segs.length; i++) {
            const s = segs[i];
            if (!s || s.length < 2) continue;
            const line = doc.createElementNS(svgNs, 'line');
            line.setAttribute('x1', String(s[0][0]));
            line.setAttribute('y1', String(-s[0][1]));
            line.setAttribute('x2', String(s[1][0]));
            line.setAttribute('y2', String(-s[1][1]));
            line.setAttribute('stroke', '#172b3a');
            line.setAttribute('stroke-width', String(strokeW));
            line.setAttribute('stroke-linecap', 'round');
            svg.appendChild(line);
        }
        return svg;
    }
    // ------------------------------------------------------------


    // FUNCTION | Open Modal Showing Front Elevation, Right Elevation & Top Plan
    // ------------------------------------------------------------
    function Na__DlInspector__OpenViews2dModal(assetDoc) {
        if (!assetDoc) return;
        const ident   = assetDoc.DetailAsset__Record__Identity || {};
        const views2d = assetDoc.DetailAsset__Record__Views2d || {};

        const backdrop = document.createElement('div');
        backdrop.className = 'na-dl-modal-backdrop';

        const modal = document.createElement('div');
        modal.className = 'na-dl-modal na-dl-modal--wide';

        const hdr = document.createElement('div');
        hdr.className = 'na-dl-modal__hdr';

        const title = document.createElement('h3');
        title.className   = 'na-dl-modal__title';
        title.textContent = '2D Orthographic Component Projections: ' + (ident.Identity__ValeId || '') + ' - ' + (ident.Identity__Name || '');

        const closeBtn = document.createElement('button');
        closeBtn.type        = 'button';
        closeBtn.className   = 'na-dl-btn';
        closeBtn.textContent = 'Close';
        closeBtn.addEventListener('click', () => backdrop.remove());

        hdr.append(title, closeBtn);

        const body = document.createElement('div');
        body.className = 'na-dl-modal__body';

        const grid = document.createElement('div');
        grid.className = 'na-dl-views2d-grid';

        const viewKeys = [
            ['Views2d__FrontElevation', 'Front Elevation'],
            ['Views2d__RightElevation', 'Right Elevation'],
            ['Views2d__TopPlan', 'Top Plan']
        ];

        viewKeys.forEach(([key, fallbackLabel]) => {
            const blk = views2d[key] || {};
            const box = document.createElement('div');
            box.className = 'na-dl-views2d-box';

            const lbl = document.createElement('div');
            lbl.style.fontSize   = '12.5px';
            lbl.style.fontWeight = '700';
            lbl.style.color      = '#172b3a';
            lbl.textContent      = blk.View__Label || fallbackLabel;

            const svg = Na__DlInspector__BuildOrthoSvg(blk);

            const cap = document.createElement('div');
            cap.style.fontSize = '11px';
            cap.style.color    = '#64748b';
            cap.textContent    = ((blk.View__SegmentsMm || []).length) + ' projected edges (mm)';

            box.append(lbl, svg, cap);
            grid.appendChild(box);
        });

        body.appendChild(grid);
        modal.append(hdr, body);
        backdrop.appendChild(modal);
        backdrop.addEventListener('click', (ev) => {
            if (ev.target === backdrop) backdrop.remove();
        });
        document.body.appendChild(backdrop);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Part Inspector Section Builder
// -----------------------------------------------------------------------------

    // FUNCTION | Render Selected Part Inspector Body Into Accordion Body
    // ------------------------------------------------------------
    function Na__DlInspector__RenderPartBody(hostEl, sceneCtx, selectedEntry, focusMode, onChangeFocusMode) {
        if (!hostEl) return;
        hostEl.innerHTML = '';

        if (!selectedEntry) {
            const p = document.createElement('p');
            p.className   = 'na-dl-panel-prompt';
            p.textContent = 'Click a part in 3D or the Outliner.';
            hostEl.appendChild(p);
            return;
        }

        const assetDoc = selectedEntry.assetDoc;
        const ident    = (assetDoc && assetDoc.DetailAsset__Record__Identity) || {};
        const spec     = (assetDoc && assetDoc.DetailAsset__Record__Specification) || {};

        const kv = document.createElement('div');
        kv.className = 'na-dl-kv-list';

        const addRow = (k, v) => {
            if (v === undefined || v === null || v === '') return;
            const kEl = document.createElement('div');
            kEl.className   = 'na-dl-kv-key';
            kEl.textContent = k;
            const vEl = document.createElement('div');
            vEl.className   = 'na-dl-kv-val';
            vEl.textContent = String(v);
            kv.append(kEl, vEl);
        };

        addRow('Label', selectedEntry.label);
        addRow('Vale ID', selectedEntry.refValeId || 'Group Container');
        addRow('Tier', ident.Identity__Tier ? ident.Identity__Tier.toUpperCase() : selectedEntry.kind);
        if (spec.Spec__ProductCode) addRow('Part Code', spec.Spec__ProductCode);
        if (spec.Spec__SectionProfileMm) addRow('Section', spec.Spec__SectionProfileMm + ' mm');
        if (spec.Spec__WidthMm) {
            addRow('Envelope', spec.Spec__WidthMm + ' x ' + spec.Spec__DepthMm + ' x ' + spec.Spec__HeightMm + ' mm');
        }
        if (spec.Spec__DefaultFaceMat) addRow('Material', spec.Spec__DefaultFaceMat);
        addRow('Qty', selectedEntry.quantity || 1);

        hostEl.appendChild(kv);

        const btnRow = document.createElement('div');
        btnRow.className = 'na-dl-icon-row';

        const mkModeBtn = (modeKey, label, icon, help) => {
            const on = focusMode === modeKey;
            const b  = document.createElement('button');
            b.type      = 'button';
            b.className = 'na-dl-btn' + (on ? ' na-dl-btn--active' : '');
            Na__DlIcon__Put(b, icon, label);
            b.setAttribute('aria-label', label);
            b.setAttribute('aria-pressed', String(on));
            Na__DlTip__Attach(b, { Title : label, Help : help });
            b.addEventListener('click', () => {
                onChangeFocusMode(focusMode === modeKey ? 'highlight' : modeKey);
            });
            return b;
        };

        btnRow.append(
            mkModeBtn('ghost', 'Ghost Others', 'FocusGhost', 'Fade other parts so rebates, seals and tenons of this part show clearly.'),
            mkModeBtn('isolate', 'Isolate Part', 'FocusIsolate', 'Show this part alone. Click again to restore the assembly.')
        );

        if (assetDoc && assetDoc.DetailAsset__Record__Views2d) {
            const orthoBtn = document.createElement('button');
            orthoBtn.type      = 'button';
            orthoBtn.className = 'na-dl-btn';
            Na__DlIcon__Put(orthoBtn, 'Views2d', '2D Views');
            orthoBtn.setAttribute('aria-label', '2D Views');
            Na__DlTip__Attach(orthoBtn, { Title : '2D Views', Help : 'Open Front, Right and Top orthographic projections.' });
            orthoBtn.addEventListener('click', () => Na__DlInspector__OpenViews2dModal(assetDoc));
            btnRow.appendChild(orthoBtn);
        }

        hostEl.appendChild(btnRow);
    }

    // FUNCTION | Render Selected Part Inspector Into Host Element (Legacy Wrapper)
    // ------------------------------------------------------------
    function Na__DlInspector__RenderPartSection(hostEl, sceneCtx, selectedEntry, focusMode, onChangeFocusMode) {
        if (!hostEl) return;
        hostEl.innerHTML = '';
        const h = document.createElement('h4');
        h.className = 'na-dl-panel-heading na-dl-panel-heading--icon';
        const hWords = document.createElement('span');
        hWords.className   = 'na-dl-panel-heading__words';
        hWords.textContent = 'Selected Element Inspector';
        h.appendChild(hWords);
        Na__DlIcon__Lead(h, 'Inspector');
        h.appendChild(Na__DlTip__Info('Click any component or product in the 3D view or Left-to-Right Outliner to inspect its Vale ID, profile, material, dimensions, and 2D projections.', 'Selected Element Inspector'));
        hostEl.appendChild(h);
        const body = document.createElement('div');
        Na__DlInspector__RenderPartBody(body, sceneCtx, selectedEntry, focusMode, onChangeFocusMode);
        hostEl.appendChild(body);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlInspector__BuildOrthoSvg,
        Na__DlInspector__OpenViews2dModal,
        Na__DlInspector__RenderPartBody,
        Na__DlInspector__RenderPartSection
    };

// endregion -------------------------------------------------------------------
