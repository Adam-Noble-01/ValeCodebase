// =============================================================================
// VALEVISION3D - ANNOTATIONS - EXPORT COMPOSITOR
// =============================================================================
//
// FILE       : Na__Annotations__ExportCompositor__.js
// NAMESPACE  : Na__AnnExport
// MODULE     : System - Annotations
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Composite visible 2D annotation note cards, badges, leaders and
//              anchor dots onto an exported 3D image canvas at any resolution
// CREATED    : 16-Dec-2026
//
// DESCRIPTION:
// - 3D volumes live in the Three.js scene (layer 1), so every 3D image export
//   already renders them. Note cards and leaders are HTML/SVG page elements
//   over the canvas so they stay crisp on screen; this module paints them
//   directly onto the finished 2D export canvas when annotations are visible
//   in the active presentation scene.
// - PROJECTION MATCHES THE EXPORT, NOT THE LIVE VIEWPORT. A custom-aspect
//   export (for example 3:2 or 1:1 from a 16:9 window) renders through a
//   perspective projection with aspect = canvas.width / canvas.height and,
//   when Vertical Perspective Correction is active, the same pitch shear
//   (proj[9] += tan(pitch) * proj[5]). Notes are projected with that exact
//   matrix so every anchor dot lands on the same model pixel as the 3D render.
// - WYSIWYG RESOLUTION SCALING. All CSS measurements from
//   Na__Annotations__Styles__.css are drawn in logical viewport CSS pixels
//   scaled by (canvas.height / viewportHeightPx), so 1K, 2K, 3K and 4K exports
//   keep the exact visual proportion seen on screen with razor-sharp vectors.
// - PURE HELPER EXPORTS (Na__AnnExport__BuildProjection, Na__AnnExport__ProjectPoint,
//   Na__AnnExport__WrapText) allow headless Node verification of projection,
//   vertical correction shear and multi-line wrapping without a browser.
//
// INTEGRATION:
// - Loaded lazily through ../Na__Annotations__.js (the door) when an image
//   export finishes on a 3D view. Never imported directly from outside folder 18.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 16-Dec-2026 - Version 0.0.1 (ValeVision3D v2.99.66)
// - Initial build: 2D Canvas compositor for annotation note cards, leaders and
//   dots on exported 3D images when annotations are visible in the scene.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Three.js
    // ------------------------------------------------------------
    import * as THREE from 'three';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Vertical Perspective Correction State
    // ------------------------------------------------------------
    import { Na__VerticalCorrection__IsEnabled } from '../../11__CameraUtils/Na__UiFeature__Camera__VerticalCorrection__EffectLogic.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Visual Metrics Matching Na__Annotations__Styles__.css
    // ------------------------------------------------------------
    const Na__AnnExport__MM_TO_M            = 0.001;
    const Na__AnnExport__NEAR_M             = 0.05;                            // <-- Nearer the eye than this is behind it (matches NoteLayer)
    const Na__AnnExport__FALLBACK_VIEW_H_PX = 900;
    const Na__AnnExport__DEFAULT_FONT       = '"Open Sans", system-ui, -apple-system, "Segoe UI", sans-serif';

    const Na__AnnExport__STYLE = {
        leaderWidthPx   : 1.5,
        dotRadiusPx     : 5,
        dotStrokePx     : 1.5,
        dotStrokeColour : '#ffffff',
        cardMaxWidthPx  : 260,
        cardRadiusPx    : 6,
        foldedRadiusPx  : 16,
        cardFill        : 'rgba(255, 255, 255, 0.96)',
        cardBorder      : 'rgba(23, 43, 58, 0.16)',
        cardShadow      : 'rgba(0, 0, 0, 0.16)',
        cardShadowBlur  : 12,
        cardShadowOffY  : 3,
        accentWidthPx   : 4,
        badgeMinWidthPx : 22,
        badgeHeightPx   : 22,
        badgeMarginTop  : 5,
        badgeMarginLeft : 5,
        badgeMarginBot  : 5,
        badgePadX       : 5,
        foldedBadgePad  : 3,
        bodyPadTop      : 5,
        bodyPadRight    : 9,
        bodyPadBottom   : 6,
        bodyPadLeft     : 7,
        kindFontPx      : 10,
        kindLineH       : 13.5,
        titleFontPx     : 12,
        titleLineH      : 16.2,
        titleGapTop     : 1,
        textFontPx      : 12,
        textLineH       : 16.2,
        textGapTop      : 2,
        badgeFontPx     : 11,
        textColour      : '#172b3a'
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Pure Projection and Text Layout Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build the Export Camera's Projection Matrix
    // ------------------------------------------------------------
    // Reproduces Na__StaticExport__RenderToCanvas's exact perspective
    // projection for an output of aspect (width / height), including Vertical
    // Perspective Correction shear when active. Never mutates the live camera.
    // ------------------------------------------------------------
    function Na__AnnExport__BuildProjection(camera, outWidth, outHeight, verticalCorrectionOn) {
        const aspect = (outWidth > 0 && outHeight > 0) ? (outWidth / outHeight) : (camera.aspect || 1);
        const clone  = new THREE.PerspectiveCamera(camera.fov, aspect, camera.near, camera.far);
        clone.zoom   = Number.isFinite(camera.zoom) ? camera.zoom : 1;
        clone.updateProjectionMatrix();

        if (verticalCorrectionOn) {
            const dir   = new THREE.Vector3();
            camera.getWorldDirection(dir);
            const dirY  = Math.max(-1, Math.min(1, dir.y));
            const pitch = Math.asin(dirY);
            const proj  = clone.projectionMatrix.elements;
            proj[9] += Math.tan(pitch) * proj[5];                              // <-- Same shift-lens shear as Na__VerticalCorrection__ApplyFrame
        }
        return clone.projectionMatrix;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Project a Point in Integer mm to Logical 2D Pixels
    // ------------------------------------------------------------
    // Returns { x, y } in [0..logicalW, 0..logicalH], or null if behind the eye.
    // ------------------------------------------------------------
    function Na__AnnExport__ProjectPoint(pointMm, matrixWorldInverse, projectionMatrix, logicalW, logicalH) {
        if (!Array.isArray(pointMm) || pointMm.length < 3) return null;
        const vec = new THREE.Vector3(
            pointMm[0] * Na__AnnExport__MM_TO_M,
            pointMm[1] * Na__AnnExport__MM_TO_M,
            pointMm[2] * Na__AnnExport__MM_TO_M
        ).applyMatrix4(matrixWorldInverse);
        if (vec.z > -Na__AnnExport__NEAR_M) return null;
        vec.applyMatrix4(projectionMatrix);
        return {
            x : (vec.x * 0.5 + 0.5) * logicalW,
            y : (-vec.y * 0.5 + 0.5) * logicalH
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | A Note's Badge Number: N0007 Is "7"
    // ------------------------------------------------------------
    function Na__AnnExport__NumberOf(note) {
        const number = parseInt(String((note && note.Annotations__Note__Uid) || '').replace(/^\D+/, ''), 10);
        return Number.isFinite(number) ? String(number) : '?';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Wrap Multi-Line Text to Fit a Maximum Width
    // ------------------------------------------------------------
    // Keeps explicit newlines (white-space: pre-wrap) and breaks long
    // unbroken tokens character by character (overflow-wrap: anywhere).
    // ------------------------------------------------------------
    function Na__AnnExport__WrapText(text, maxWidth, measureWidth) {
        const raw = String(text || '');
        if (!raw) return [];
        const limit = Math.max(16, maxWidth);
        const lines = [];
        const paragraphs = raw.split(/\r?\n/);

        paragraphs.forEach((paragraph) => {
            if (!paragraph) { lines.push(''); return; }
            const words = paragraph.split(/(\s+)/);
            let current = '';

            const pushToken = (token) => {
                if (!token) return;
                if (!current && /^\s+$/.test(token)) return;
                const trial = current + token;
                if (measureWidth(trial) <= limit) {
                    current = trial;
                    return;
                }
                if (current) {
                    lines.push(current.trimEnd());
                    current = '';
                }
                if (/^\s+$/.test(token)) return;
                if (measureWidth(token) <= limit) {
                    current = token;
                    return;
                }
                let chunk = '';
                for (let i = 0; i < token.length; i++) {
                    const next = chunk + token[i];
                    if (chunk && measureWidth(next) > limit) {
                        lines.push(chunk);
                        chunk = token[i];
                    } else {
                        chunk = next;
                    }
                }
                current = chunk;
            };

            words.forEach(pushToken);
            if (current) lines.push(current.trimEnd());
        });

        return lines;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Canvas 2D Drawing Primitives
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Rounded Rectangle Path
    // ------------------------------------------------------------
    function Na__AnnExport__RoundedRectPath(ctx, x, y, w, h, radius) {
        const r = Math.min(radius, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve the Page's Body Font Family
    // ------------------------------------------------------------
    function Na__AnnExport__ResolveFontFamily() {
        try {
            if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.body) {
                const computed = window.getComputedStyle(document.body).fontFamily;
                if (computed) return computed;
            }
        } catch (error) { /* fallback */ }
        return Na__AnnExport__DEFAULT_FONT;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Measure and Lay Out One Note Card
    // ------------------------------------------------------------
    function Na__AnnExport__MeasureCard(ctx, item, fontFamily) {
        const S = Na__AnnExport__STYLE;
        const badgeText = Na__AnnExport__NumberOf(item.note);

        ctx.font = `600 ${S.badgeFontPx}px ${fontFamily}`;
        const badgeTextW = ctx.measureText(badgeText).width;
        const badgeW     = Math.max(S.badgeMinWidthPx, Math.ceil(badgeTextW + S.badgePadX * 2));

        if (item.folded) {
            const pad = S.foldedBadgePad;
            return {
                folded    : true,
                badgeText : badgeText,
                badgeW    : badgeW,
                cardW     : badgeW + pad * 2,
                cardH     : S.badgeHeightPx + pad * 2
            };
        }

        const leftChromeW = S.accentWidthPx + S.badgeMarginLeft + badgeW + S.bodyPadLeft;
        const maxBodyW    = Math.max(60, S.cardMaxWidthPx - leftChromeW - S.bodyPadRight);

        const kindText = String(item.kind.label || '').toUpperCase();
        ctx.font = `600 ${S.kindFontPx}px ${fontFamily}`;
        const kindW = ctx.measureText(kindText).width;

        const titleRaw = String(item.note.Annotations__Note__Title || '').trim();
        ctx.font = `600 ${S.titleFontPx}px ${fontFamily}`;
        const titleLines = titleRaw ? Na__AnnExport__WrapText(titleRaw, maxBodyW, (s) => ctx.measureText(s).width) : [];
        let titleMaxW = 0;
        titleLines.forEach((line) => { titleMaxW = Math.max(titleMaxW, ctx.measureText(line).width); });

        const bodyRaw = String(item.note.Annotations__Note__Text || '');
        ctx.font = `400 ${S.textFontPx}px ${fontFamily}`;
        const textLines = bodyRaw ? Na__AnnExport__WrapText(bodyRaw, maxBodyW, (s) => ctx.measureText(s).width) : [];
        let textMaxW = 0;
        textLines.forEach((line) => { textMaxW = Math.max(textMaxW, ctx.measureText(line).width); });

        const contentW = Math.min(maxBodyW, Math.ceil(Math.max(kindW, titleMaxW, textMaxW)));
        let bodyH = S.bodyPadTop + S.kindLineH;
        if (titleLines.length > 0) bodyH += S.titleGapTop + titleLines.length * S.titleLineH;
        if (textLines.length > 0)  bodyH += S.textGapTop + textLines.length * S.textLineH;
        bodyH += S.bodyPadBottom;

        const badgeBlockH = S.badgeMarginTop + S.badgeHeightPx + S.badgeMarginBot;
        return {
            folded     : false,
            badgeText  : badgeText,
            badgeW     : badgeW,
            kindText   : kindText,
            titleLines : titleLines,
            textLines  : textLines,
            cardW      : Math.min(S.cardMaxWidthPx, leftChromeW + contentW + S.bodyPadRight),
            cardH      : Math.max(badgeBlockH, Math.ceil(bodyH))
        };
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Paint One Note Card at Its Label Anchor (Bottom-Centre)
    // ------------------------------------------------------------
    function Na__AnnExport__DrawCard(ctx, item, layout, fontFamily, scale) {
        const S      = Na__AnnExport__STYLE;
        const colour = item.kind.colour || '#172b3a';
        const cardX  = item.label.x - layout.cardW / 2;                        // <-- Matches CSS translate(-50%, -100%)
        const cardY  = item.label.y - layout.cardH;
        const radius = layout.folded ? S.foldedRadiusPx : S.cardRadiusPx;

        // CARD BACKING + DROP SHADOW
        ctx.save();
        ctx.shadowColor   = S.cardShadow;
        ctx.shadowBlur    = S.cardShadowBlur * scale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = S.cardShadowOffY * scale;
        Na__AnnExport__RoundedRectPath(ctx, cardX, cardY, layout.cardW, layout.cardH, radius);
        ctx.fillStyle = S.cardFill;
        ctx.fill();
        ctx.restore();

        // LEFT KIND ACCENT BAR (unfolded only, clipped cleanly to the card's rounded corners)
        if (!layout.folded) {
            ctx.save();
            Na__AnnExport__RoundedRectPath(ctx, cardX, cardY, layout.cardW, layout.cardH, radius);
            ctx.clip();
            ctx.fillStyle = colour;
            ctx.fillRect(cardX, cardY, S.accentWidthPx, layout.cardH);
            ctx.restore();
        }

        // SUBTLE CARD BORDER
        ctx.save();
        Na__AnnExport__RoundedRectPath(ctx, cardX, cardY, layout.cardW, layout.cardH, radius);
        ctx.strokeStyle = S.cardBorder;
        ctx.lineWidth   = 1;
        ctx.stroke();
        ctx.restore();

        // NUMBER BADGE PILL
        const badgeX = layout.folded ? (cardX + S.foldedBadgePad) : (cardX + S.accentWidthPx + S.badgeMarginLeft);
        const badgeY = layout.folded ? (cardY + S.foldedBadgePad) : (cardY + S.badgeMarginTop);
        ctx.save();
        Na__AnnExport__RoundedRectPath(ctx, badgeX, badgeY, layout.badgeW, S.badgeHeightPx, S.badgeHeightPx / 2);
        ctx.fillStyle = colour;
        ctx.fill();

        ctx.fillStyle    = '#ffffff';
        ctx.font         = `600 ${S.badgeFontPx}px ${fontFamily}`;
        ctx.textAlign    = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(layout.badgeText, badgeX + layout.badgeW / 2, badgeY + S.badgeHeightPx / 2 + 0.5);
        ctx.restore();

        if (layout.folded) return;

        // CARD BODY TEXT
        const textX = badgeX + layout.badgeW + S.bodyPadLeft;
        let cursorY = cardY + S.bodyPadTop;

        ctx.save();
        ctx.textAlign    = 'left';
        ctx.textBaseline = 'top';

        ctx.fillStyle = colour;
        ctx.font      = `600 ${S.kindFontPx}px ${fontFamily}`;
        ctx.fillText(layout.kindText, textX, cursorY + 1);
        cursorY += S.kindLineH;

        if (layout.titleLines.length > 0) {
            cursorY += S.titleGapTop;
            ctx.fillStyle = S.textColour;
            ctx.font      = `600 ${S.titleFontPx}px ${fontFamily}`;
            layout.titleLines.forEach((line) => {
                ctx.fillText(line, textX, cursorY + 1);
                cursorY += S.titleLineH;
            });
        }

        if (layout.textLines.length > 0) {
            cursorY += S.textGapTop;
            ctx.fillStyle = S.textColour;
            ctx.font      = `400 ${S.textFontPx}px ${fontFamily}`;
            layout.textLines.forEach((line) => {
                ctx.fillText(line, textX, cursorY + 1);
                cursorY += S.textLineH;
            });
        }

        ctx.restore();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Export Compositor
// -----------------------------------------------------------------------------

    // FUNCTION | Composite Visible Note Cards, Leaders and Dots Onto an Export Canvas
    // ------------------------------------------------------------
    // options: {
    //   canvas               : HTMLCanvasElement (2D export canvas)
    //   camera               : THREE.PerspectiveCamera (live 3D camera)
    //   notes                : Array of visible note records (already viewer-filtered)
    //   kindOf               : (key) => { label, colour }
    //   foldedUids           : Set<string> | null (optional: cards folded to their badge on screen)
    //   viewportHeightPx     : number (live viewport CSS height for WYSIWYG scaling)
    //   verticalCorrectionOn : boolean (optional override; defaults to live vertical correction state)
    // }
    // Returns the number of notes drawn (0 when none were in front of the camera).
    // Never throws: an export must not fail for want of an overlay.
    // ------------------------------------------------------------
    function Na__AnnExport__CompositeNotes(options) {
        try {
            if (!options || !options.canvas || !options.camera) return 0;
            const canvas = options.canvas;
            const camera = options.camera;
            if (camera.isOrthographicCamera) return 0;

            const notes = Array.isArray(options.notes) ? options.notes : [];
            if (notes.length === 0) return 0;

            const ctx = canvas.getContext('2d');
            if (!ctx || !(canvas.width > 0) || !(canvas.height > 0)) return 0;

            const viewH = (Number.isFinite(options.viewportHeightPx) && options.viewportHeightPx > 0)
                ? options.viewportHeightPx
                : Na__AnnExport__FALLBACK_VIEW_H_PX;
            const scale    = canvas.height / viewH;
            const logicalW = canvas.width / scale;
            const logicalH = viewH;

            camera.updateMatrixWorld();
            const vertOn     = typeof options.verticalCorrectionOn === 'boolean'
                ? options.verticalCorrectionOn
                : Na__VerticalCorrection__IsEnabled();
            const projMatrix = Na__AnnExport__BuildProjection(camera, canvas.width, canvas.height, vertOn);
            const foldedSet  = options.foldedUids instanceof Set ? options.foldedUids : null;
            const kindOf     = typeof options.kindOf === 'function'
                ? options.kindOf
                : () => ({ label : 'Note', colour : '#172b3a' });

            const projected = [];
            notes.forEach((note) => {
                if (!note || !Array.isArray(note.Annotations__Note__AnchorMm) || !Array.isArray(note.Annotations__Note__LabelMm)) return;
                const anchor = Na__AnnExport__ProjectPoint(note.Annotations__Note__AnchorMm, camera.matrixWorldInverse, projMatrix, logicalW, logicalH);
                const label  = Na__AnnExport__ProjectPoint(note.Annotations__Note__LabelMm,  camera.matrixWorldInverse, projMatrix, logicalW, logicalH);
                if (!anchor || !label) return;
                projected.push({
                    note   : note,
                    kind   : kindOf(note.Annotations__Note__Kind),
                    anchor : anchor,
                    label  : label,
                    folded : foldedSet ? foldedSet.has(note.Annotations__Note__Uid) : false
                });
            });

            if (projected.length === 0) return 0;

            const S          = Na__AnnExport__STYLE;
            const fontFamily = Na__AnnExport__ResolveFontFamily();

            ctx.save();
            ctx.scale(scale, scale);

            // PASS 1 | Leaders and Anchor Dots Behind Every Card (matches DOM stacking)
            projected.forEach((item) => {
                const colour = item.kind.colour || '#172b3a';

                ctx.beginPath();
                ctx.moveTo(item.anchor.x, item.anchor.y);
                ctx.lineTo(item.label.x,  item.label.y);
                ctx.strokeStyle = colour;
                ctx.lineWidth   = S.leaderWidthPx;
                ctx.lineCap     = 'round';
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(item.anchor.x, item.anchor.y, S.dotRadiusPx, 0, Math.PI * 2);
                ctx.fillStyle   = colour;
                ctx.fill();
                ctx.strokeStyle = S.dotStrokeColour;
                ctx.lineWidth   = S.dotStrokePx;
                ctx.stroke();
            });

            // PASS 2 | Note Cards on Top
            projected.forEach((item) => {
                const layout = Na__AnnExport__MeasureCard(ctx, item, fontFamily);
                Na__AnnExport__DrawCard(ctx, item, layout, fontFamily, scale);
            });

            ctx.restore();
            return projected.length;
        } catch (compositeError) {
            console.warn('[ValeVision3D Annotations] Export compositing skipped:', compositeError);
            return 0;
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Export Compositor API
    // ------------------------------------------------------------
    export {
        Na__AnnExport__CompositeNotes,
        Na__AnnExport__BuildProjection,
        Na__AnnExport__ProjectPoint,
        Na__AnnExport__WrapText
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
