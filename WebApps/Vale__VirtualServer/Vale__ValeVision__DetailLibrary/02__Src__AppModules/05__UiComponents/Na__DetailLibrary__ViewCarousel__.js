// =============================================================================
// VALEVISION DETAIL LIBRARY - VIEW THUMBNAIL CAROUSEL (VALEVISION 3D PORT)
// =============================================================================
//
// FILE       : Na__DetailLibrary__ViewCarousel__.js
// NAMESPACE  : Na__DlCarousel
// MODULE     : UiComponents - Presentation View Thumbnail Carousel
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Render the bottom-centred ValeVision 3D Presentation View
//              Carousel inside #naDlStageCentre with generated 16:10 WebP
//              thumbnails, Prev/Next wrap cycling, PageUp/PageDown keyboard
//              stepping, active blue ring + card-pop scale animation, and
//              ValeVision 3D 50% idle opacity fade
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - Ported faithfully from ValeVision 3D's
//   21__System__PresentationMode/Na__PresentationMode__UI__SceneCarousel.js.
// - Replaces the old "Saved Views" accordion section inside the Right Actions
//   menu so every view has a visual 3D thumbnail and one-click smooth camera +
//   casement pose transition.
// - Rests at 50% opacity when idle, waking to 100% immediately on pointer
//   hover, keyboard focus-visible, initial reveal (3600 ms), or camera flight
//   wake hold (2600 ms).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants & State
// -----------------------------------------------------------------------------

    const Na__DlCarousel__INITIAL_HOLD_MS = 3600;
    const Na__DlCarousel__WAKE_HOLD_MS    = 2600;
    const Na__DlCarousel__WAKE_CLASS      = 'na-dl-carousel--wake';
    const Na__DlCarousel__ACTIVE_CLASS    = 'na-dl-carousel__card--active';
    const Na__DlCarousel__POP_CLASS       = 'na-dl-carousel__card--pop';

    const Na__DlCarousel__State = {
        rootEl        : null,
        stripEl       : null,
        scenes        : [],
        activeIndex   : -1,
        wakeTimerId   : 0,
        keyBound      : false,
        onSelectScene : null
    };

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Wake Hold & Thumbnail URL Helpers
// -----------------------------------------------------------------------------

    function Na__DlCarousel__ClearWakeTimer() {
        if (Na__DlCarousel__State.wakeTimerId) {
            window.clearTimeout(Na__DlCarousel__State.wakeTimerId);
            Na__DlCarousel__State.wakeTimerId = 0;
        }
    }

    function Na__DlCarousel__Wake(holdMs) {
        const root = Na__DlCarousel__State.rootEl;
        if (!root || root.hidden) return;
        const ms = Number.isFinite(holdMs) ? Math.max(300, holdMs) : Na__DlCarousel__WAKE_HOLD_MS;
        Na__DlCarousel__ClearWakeTimer();
        root.classList.add(Na__DlCarousel__WAKE_CLASS);
        Na__DlCarousel__State.wakeTimerId = window.setTimeout(() => {
            Na__DlCarousel__State.wakeTimerId = 0;
            root.classList.remove(Na__DlCarousel__WAKE_CLASS);
        }, ms);
    }

    function Na__DlCarousel__ResolveThumbSrc(sceneRec) {
        const raw = (sceneRec && sceneRec.Scene__ThumbnailUrl) ? String(sceneRec.Scene__ThumbnailUrl) : '';
        if (!raw) return '';
        if (raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')) {
            return raw;
        }
        if (raw.startsWith('10__ObjectLibrary__ValeStandards/')) {
            return raw;
        }
        return '10__ObjectLibrary__ValeStandards/' + raw;
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Active Highlight, Card-Pop Animation & Wrap Stepping
// -----------------------------------------------------------------------------

    function Na__DlCarousel__HighlightCard(index, animatePop) {
        const st = Na__DlCarousel__State;
        st.activeIndex = index;
        if (!st.stripEl) return;

        const cards = st.stripEl.querySelectorAll('.na-dl-carousel__card');
        cards.forEach((card, idx) => {
            const isTarget = idx === index;
            card.classList.toggle(Na__DlCarousel__ACTIVE_CLASS, isTarget);
            card.setAttribute('aria-pressed', String(isTarget));
            if (isTarget) {
                if (animatePop) {
                    card.classList.remove(Na__DlCarousel__POP_CLASS);
                    void card.offsetWidth;
                    card.classList.add(Na__DlCarousel__POP_CLASS);
                }
                if (typeof card.scrollIntoView === 'function') {
                    try {
                        card.scrollIntoView({ behavior : 'smooth', inline : 'center', block : 'nearest' });
                    } catch (e) { /* ignore */ }
                }
            } else {
                card.classList.remove(Na__DlCarousel__POP_CLASS);
            }
        });
    }

    function Na__DlCarousel__TriggerIndex(index, animateFlight) {
        const st = Na__DlCarousel__State;
        if (!st.scenes.length || index < 0 || index >= st.scenes.length) return null;
        const sc = st.scenes[index];
        Na__DlCarousel__HighlightCard(index, true);
        Na__DlCarousel__Wake(Na__DlCarousel__WAKE_HOLD_MS);
        if (typeof st.onSelectScene === 'function') {
            st.onSelectScene(sc, index, animateFlight !== false);
        }
        return sc;
    }

    function Na__DlCarousel__Step(offset) {
        const st  = Na__DlCarousel__State;
        const len = st.scenes.length;
        if (len === 0) return null;
        const cur  = st.activeIndex >= 0 ? st.activeIndex : 0;
        const next = (cur + offset + len) % len;
        return Na__DlCarousel__TriggerIndex(next, true);
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization, DOM Rendering & Live Thumbnail Updates
// -----------------------------------------------------------------------------

    function Na__DlCarousel__Initialize(rootEl, callbacks) {
        const cb = callbacks || {};
        Na__DlCarousel__State.rootEl        = rootEl || null;
        Na__DlCarousel__State.onSelectScene = cb.onSelectScene || null;

        if (!Na__DlCarousel__State.keyBound) {
            Na__DlCarousel__State.keyBound = true;
            window.addEventListener('keydown', (ev) => {
                const root = Na__DlCarousel__State.rootEl;
                if (!root || root.hidden || Na__DlCarousel__State.scenes.length < 2) return;
                const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : '';
                if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

                if (ev.key === 'PageUp') {
                    ev.preventDefault();
                    Na__DlCarousel__Step(-1);
                } else if (ev.key === 'PageDown') {
                    ev.preventDefault();
                    Na__DlCarousel__Step(1);
                }
            });
        }
    }

    function Na__DlCarousel__BindScenes(scenes, activeSceneId, options) {
        const st   = Na__DlCarousel__State;
        const root = st.rootEl;
        const opts = options || {};
        if (!root) return;

        const list = Array.isArray(scenes) ? scenes : [];
        st.scenes  = list.slice();
        root.innerHTML = '';

        if (st.scenes.length === 0) {
            st.stripEl     = null;
            st.activeIndex = -1;
            root.hidden    = true;
            Na__DlCarousel__ClearWakeTimer();
            root.classList.remove(Na__DlCarousel__WAKE_CLASS);
            return;
        }

        const prevBtn = document.createElement('button');
        prevBtn.type      = 'button';
        prevBtn.className = 'na-dl-carousel__nav na-dl-carousel__nav--prev';
        prevBtn.innerHTML = '&#8249;';
        prevBtn.title     = 'Previous view (PageUp)';
        prevBtn.setAttribute('aria-label', 'Previous view');
        prevBtn.addEventListener('click', () => Na__DlCarousel__Step(-1));

        const strip = document.createElement('div');
        strip.className = 'na-dl-carousel__strip';
        st.stripEl      = strip;

        let matchedIdx = 0;
        st.scenes.forEach((sc, idx) => {
            if (activeSceneId && sc.Scene__Id === activeSceneId) matchedIdx = idx;

            const card = document.createElement('button');
            card.type            = 'button';
            card.className       = 'na-dl-carousel__card';
            card.dataset.sceneId = sc.Scene__Id || ('SCN-' + idx);
            card.title           = sc.Scene__Label || sc.Scene__Id || ('View ' + (idx + 1));

            const img = document.createElement('img');
            img.className = 'na-dl-carousel__thumb';
            img.alt       = sc.Scene__Label || ('View ' + (idx + 1));
            img.draggable = false;
            const src     = Na__DlCarousel__ResolveThumbSrc(sc);
            if (src) img.src = src;

            const lbl = document.createElement('span');
            lbl.className   = 'na-dl-carousel__label';
            lbl.textContent = sc.Scene__Label || ('View ' + (idx + 1));

            card.append(img, lbl);
            card.addEventListener('click', () => Na__DlCarousel__TriggerIndex(idx, true));
            strip.appendChild(card);
        });

        const nextBtn = document.createElement('button');
        nextBtn.type      = 'button';
        nextBtn.className = 'na-dl-carousel__nav na-dl-carousel__nav--next';
        nextBtn.innerHTML = '&#8250;';
        nextBtn.title     = 'Next view (PageDown)';
        nextBtn.setAttribute('aria-label', 'Next view');
        nextBtn.addEventListener('click', () => Na__DlCarousel__Step(1));

        root.append(prevBtn, strip, nextBtn);
        root.hidden = false;

        Na__DlCarousel__HighlightCard(matchedIdx, false);
        if (opts.wake !== false) {
            Na__DlCarousel__Wake(opts.initialReveal ? Na__DlCarousel__INITIAL_HOLD_MS : Na__DlCarousel__WAKE_HOLD_MS);
        }
    }

    function Na__DlCarousel__SetActiveSceneId(sceneId, animatePop) {
        const st  = Na__DlCarousel__State;
        const idx = st.scenes.findIndex((s) => s && s.Scene__Id === sceneId);
        if (idx >= 0) Na__DlCarousel__HighlightCard(idx, Boolean(animatePop));
    }

    function Na__DlCarousel__UpdateThumbnails(thumbBySceneId) {
        const st = Na__DlCarousel__State;
        if (!st.stripEl || !thumbBySceneId) return;

        st.scenes.forEach((sc) => {
            if (!sc || !sc.Scene__Id) return;
            const nextUrl = thumbBySceneId[sc.Scene__Id];
            if (!nextUrl) return;
            sc.Scene__ThumbnailUrl = nextUrl;
            const card = st.stripEl.querySelector('.na-dl-carousel__card[data-scene-id="' + sc.Scene__Id + '"]');
            const img  = card ? card.querySelector('.na-dl-carousel__thumb') : null;
            if (img) img.src = Na__DlCarousel__ResolveThumbSrc(sc);
        });
    }

    function Na__DlCarousel__Hide() {
        const root = Na__DlCarousel__State.rootEl;
        Na__DlCarousel__ClearWakeTimer();
        if (root) {
            root.classList.remove(Na__DlCarousel__WAKE_CLASS);
            root.hidden = true;
        }
    }

    function Na__DlCarousel__GetSnapshot() {
        const st = Na__DlCarousel__State;
        return {
            visible       : Boolean(st.rootEl && !st.rootEl.hidden),
            sceneCount    : st.scenes.length,
            activeIndex   : st.activeIndex,
            activeSceneId : (st.activeIndex >= 0 && st.scenes[st.activeIndex]) ? st.scenes[st.activeIndex].Scene__Id : null,
            scenes        : st.scenes.map((s) => ({
                id           : s.Scene__Id,
                label        : s.Scene__Label,
                hasThumbnail : Boolean(s.Scene__ThumbnailUrl)
            }))
        };
    }

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlCarousel__State,
        Na__DlCarousel__Initialize,
        Na__DlCarousel__BindScenes,
        Na__DlCarousel__SetActiveSceneId,
        Na__DlCarousel__UpdateThumbnails,
        Na__DlCarousel__Step,
        Na__DlCarousel__Wake,
        Na__DlCarousel__Hide,
        Na__DlCarousel__GetSnapshot
    };

// endregion -------------------------------------------------------------------
