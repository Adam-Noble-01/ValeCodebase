// =============================================================================
// VALEVISION DETAIL LIBRARY - APP UTILS - ACTIVITY LOG (WHAT PEOPLE DO IN THE APP)
// =============================================================================
//
// FILE       : Na__DetailLibrary__ActivityLog__.js
// NAMESPACE  : Na__DlActivity
// MODULE     : AppUtils - Activity Log
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Report the Detail Library's key actions to the server's activity
//              ledger through the shared ValeShared__ActivityLog__.js
//              (window.ValeActivity), so the Vale Virtual Server Manager's tabs
//              05 (User activity) and 06 (User analytics) show who opened which
//              detail, which tools they used and how long they spent
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - LISTENS, NEVER CHANGES: the app's own code is untouched. Clicks and changes
//   are heard in the capture phase and read a moment later (so a toggle's new
//   state shows); the open detail is read from the app's state through the one
//   getter Main.js passes to Na__DlActivity__Initialize.
// - ONLY THE SERVER'S ACTIONS (NA__ACTIVITY__CLIENT_ACTIONS in
//   Server__Api/Api__Shared/ValeShared__Activity__.py), so no API restart:
//       model.open        a detail on screen (Project its ValeId, Target its name;
//                         Detail LoadSeconds, Demo, ClientLink)
//       view.open         a gallery tab or shelf, the Custom Configurator, the
//                         Assembly Outliner, the Share Link box, Client Demos,
//                         the Configure tab, the 2D views
//       search.use        the gallery search, once typing stops (Target the words;
//                         Detail Results)
//       scene.view        a saved view picked on the carousel (Target its name)
//       tool.use          Section Cut, 3D Measure, Flip Cut, Open / Shut, Stays,
//                         Fastener and Night-Vent, the casement and exploded sliders
//                         once let go (Target the tool; Detail On, Percent, Value)
//       settings.change   render mode, Ground Grid, Callouts; the configurator's
//                         changes, summed up 2.5 s after the last one (Detail Changes)
//       view.reset        Fit View
//       visit.summary     when the page is hidden or closed after a detail showed:
//                         time on screen, time active, turns, zooms and slides on
//                         the model (Target "4 min 20 s"); under 10 s not reported
//   The shared script already reports app.open, project.open (the address's
//   detail changed), link.copy and file.download; the API reports demo.save,
//   detail.save, detail.thumbnail, source.download and the client links.
// - WHO, WHERE FROM, THE DETAIL (Project) AND A CLIENT LINK are added by the
//   shared script and the server; the link only as its token's first 8
//   characters (index.html's data-link-prefix="8"), never the whole key. Nothing here can fail the app: every
//   call is wrapped, and with no window.ValeActivity nothing happens.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 0.0.2 (the finishing pass)
// - No code changed: 2D Views proved on a sandbox. With a part that has
//   DetailAsset__Record__Views2d selected (20_1001 in 21_1001), a real press
//   on the Element Inspector's 2D Views reports view.open "the 2D views".
//
// 02-Dec-2026 - Version 0.0.1 (Detail Library v0.7.3)
// - Initial build: the Detail Library's key actions in the activity ledger.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Timing
    // ------------------------------------------------------------
    const Na__DlActivity__PollMs        = 250;                                  // <-- How often the open detail is read
    const Na__DlActivity__SearchMs      = 1500;                                 // <-- A search is reported once typing stops
    const Na__DlActivity__ConfigMs      = 2500;                                 // <-- Configurator changes summed up after the last
    const Na__DlActivity__SliderMs      = 1200;                                 // <-- A slider reported once it settles
    const Na__DlActivity__MaxLoadS      = 180;                                  // <-- A longer "load" is a tab left open, not a load
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Viewer's Key Buttons (their aria-label, as Main.js words them)
    // ------------------------------------------------------------
    // Each is [test, action, what to report]. The words are the app's own: a
    // renamed button is simply not reported, never a wrong report.
    // ------------------------------------------------------------
    const Na__DlActivity__Buttons = [
        [/^Section Cut$/,          'tool.use',        'Section Cut',   true ],
        [/^3D Measure$/,           'tool.use',        '3D Measure',    true ],
        [/^Flip Cut$/,             'tool.use',        'Flip Cut',      false],
        [/^Open \/ Shut$/,         'tool.use',        'Open / Shut',   false],
        [/^Stays: /,               'tool.use',        'Stays',         true ],
        [/^Fastener: /,            'tool.use',        'Fastener',      true ],
        [/fastener|latch/i,        'tool.use',        null,            false],
        [/night.?vent/i,           'tool.use',        null,            false],
        [/^2D Views$/,             'view.open',       'the 2D views',  false],
        [/^Mode: /,                'settings.change', null,            false],
        [/^Ground Grid$/,          'settings.change', 'Ground Grid',   true ],
        [/^Callouts$/,             'settings.change', 'Callouts',      true ],
        [/^Fit View$/,             'view.reset',      '',              false]
    ];
    // ------------------------------------------------------------


    // MODULE CONSTANTS | The Header's Buttons
    // ------------------------------------------------------------
    const Na__DlActivity__Header = {
        naDlConfiguratorToggle : 'the Custom Configurator',
        naDlOutlinerToggle     : 'the Assembly Outliner',
        naDlShareBtn           : 'the Share Link box',
        naDlDemosBtn           : 'Client Demonstrations',
        naDlTabConfigure       : 'the Configuration section'
    };
    // ------------------------------------------------------------


    // MODULE VARIABLES | What Was Last Reported
    // ------------------------------------------------------------
    const Na__DlActivity__State = {
        started      : false,
        getState     : null,                                                    // <-- () => Na__DlMain__State
        openKey      : '',                                                      // <-- "<valeId>|<demoId>" now on screen
        pendingSince : 0,                                                       // <-- When the person asked for a detail
        searchTimer  : null,
        lastSearch   : '',
        configTimer  : null,
        configLabels : [],
        configCount  : 0,
        sliderTimers : {}
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Report One Thing (never throws)
    // ------------------------------------------------------------
    function Na__DlActivity__Send(action, target, detail, project) {
        try {
            if (!window.ValeActivity || typeof window.ValeActivity.Log !== 'function') return;
            const fields = { target : target || '', detail : detail };
            if (project !== undefined) fields.project = project;
            window.ValeActivity.Log(action, fields);
        } catch (e) { /* never in the way */ }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Element's Words, Tidied
    // ------------------------------------------------------------
    function Na__DlActivity__Words(el) {
        if (!el) return '';
        return String(el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100);
    }

    function Na__DlActivity__Pressed(el) {                                      // <-- A toggle's state, read after its handler ran
        if (!el) return null;
        const p = el.getAttribute('aria-pressed');
        if (p === 'true')  return true;
        if (p === 'false') return false;
        return el.classList.contains('na-dl-btn--active') || el.classList.contains('is-active');
    }

    function Na__DlActivity__Live(btn, test) {                                 // <-- The button now on screen (its panel may be redrawn)
        if (btn && btn.isConnected) return btn;
        const all = document.querySelectorAll('#naDlViewerRoot button, #naDlViewerRoot a.na-dl-btn');
        for (let i = 0; i < all.length; i++) {
            if (test.test(Na__DlActivity__Words(all[i]))) return all[i];
        }
        return btn;
    }

    function Na__DlActivity__AppState() {
        try { return (Na__DlActivity__State.getState && Na__DlActivity__State.getState()) || {}; }
        catch (e) { return {}; }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | A Detail Opened (read from the app's state, with its load time)
// -----------------------------------------------------------------------------

    // SUB FUNCTION | The Open Detail's Name (never a client's name)
    // ------------------------------------------------------------
    function Na__DlActivity__DetailName(st) {
        try {
            const doc   = st.sceneCtx && st.sceneCtx.assemblyDoc;
            const ident = (doc && doc.DetailAssembly__Record__Identity) || {};
            return String(ident.Identity__Name || '').slice(0, 100);
        } catch (e) { return ''; }
    }
    // ------------------------------------------------------------


    // FUNCTION | Read the App's State; Report Each Detail Once It Is on Screen
    // ------------------------------------------------------------
    function Na__DlActivity__Poll() {
        const st  = Na__DlActivity__AppState();
        const id  = st.activeValeId || '';
        const key = id ? (id + '|' + (st.activeDemoId || '')) : '';
        if (key === Na__DlActivity__State.openKey) return;
        Na__DlActivity__State.openKey = key;
        if (!key || !st.sceneCtx) return;

        const now     = window.performance ? window.performance.now() : 0;
        const since   = Na__DlActivity__State.pendingSince;
        const seconds = since ? Math.round((now - since) / 100) / 10 : 0;       // <-- Not asked for by a click or a page load: no time
        const detail  = { ClientLink : !!st.isClientLink };
        if (seconds > 0 && seconds < Na__DlActivity__MaxLoadS) detail.LoadSeconds = seconds;
        if (st.activeDemoId) detail.Demo = String(st.activeDemoId).slice(0, 60);
        Na__DlActivity__Send('model.open', Na__DlActivity__DetailName(st), detail, id);
        Na__DlActivity__State.pendingSince = 0;
        Na__Visit__Start();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Viewer Shown: the Load Is Timed From Here
    // ------------------------------------------------------------
    function Na__DlActivity__WatchViewer() {
        const root = document.getElementById('naDlViewerRoot');
        if (!root || typeof MutationObserver !== 'function') return;
        new MutationObserver(function() {
            if (!root.hidden && !Na__DlActivity__State.pendingSince) {
                Na__DlActivity__State.pendingSince = window.performance ? window.performance.now() : 0;
            }
        }).observe(root, { attributes : true, attributeFilter : ['hidden'] });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Clicks: the Gallery, the Header, the Viewer's Tools, the Carousel
// -----------------------------------------------------------------------------

    // FUNCTION | One Click, Heard Before Any Handler Can Stop It
    // ------------------------------------------------------------
    function Na__DlActivity__OnClick(e) {
        const t = e.target;
        if (!t || !t.closest) return;
        try {
            // A NEW DETAIL ASKED FOR (a card, a demo): the load is timed from the click
            if (t.closest('.na-dl-card, [data-vale-id], .na-dl-card__open')) {
                Na__DlActivity__State.pendingSince = window.performance ? window.performance.now() : 0;
            }

            // GALLERY | A tier tab or a shelf
            const tab = t.closest('button.na-dl-tab[data-gallery-tab]');
            if (tab) {
                const words = Na__DlActivity__Words(tab.querySelector('.na-dl-tab__label')) || tab.dataset.galleryTab;
                Na__DlActivity__Send('view.open', 'the ' + words + ' tab', { Tab : tab.dataset.galleryTab || '' });
                return;
            }
            const shelf = t.closest('button.na-dl-shelf-pill');
            if (shelf) {
                Na__DlActivity__Send('view.open', 'the ' + Na__DlActivity__Words(shelf).replace(/\s*\d+$/, '') + ' shelf');
                return;
            }

            // HEADER AND RIGHT TAB | Configurator, Outliner, Share, Client Demos, Configure
            for (const id in Na__DlActivity__Header) {
                const btn = t.closest('#' + id);
                if (!btn) continue;
                window.setTimeout(function() {
                    const shown = Na__DlActivity__Pressed(btn);
                    if (shown !== false || id === 'naDlShareBtn' || id === 'naDlDemosBtn') Na__DlActivity__Send('view.open', Na__DlActivity__Header[id]);
                }, 0);
                return;
            }

            // CAROUSEL | A saved view
            const card = t.closest('.na-dl-carousel__card');
            if (card) {
                Na__DlActivity__Send('scene.view', String(card.title || card.dataset.sceneId || '').slice(0, 100));
                return;
            }

            // VIEWER | The key tools (by the button's own words)
            const btn = t.closest('#naDlViewerRoot button, #naDlViewerRoot a.na-dl-btn');
            if (!btn || btn.closest('#naDlConfiguratorDrawer')) return;
            const before = Na__DlActivity__Words(btn);
            const rule   = Na__DlActivity__Buttons.find(function(r) { return r[0].test(before); });
            if (!rule) return;
            window.setTimeout(function() {
                const now    = Na__DlActivity__Live(btn, rule[0]);                  // <-- The panel may have been drawn again
                const after  = Na__DlActivity__Words(now) || before;                // <-- "Stays: On" once its handler ran
                const what   = rule[2] !== null ? rule[2] : (rule[1] === 'tool.use' ? before : after);   // <-- A fastener: what was pressed
                const on     = rule[3] ? Na__DlActivity__Pressed(now) : null;
                const stated = /: (On|Off)$/i.exec(after);
                const isOn   = stated ? stated[1].toLowerCase() === 'on' : on;
                const detail = isOn === null ? undefined : { On : isOn };
                if (rule[1] === 'settings.change') {
                    Na__DlActivity__Send(rule[1], rule[2] === null ? after : (what + ': ' + (isOn ? 'on' : 'off')));
                } else {
                    Na__DlActivity__Send(rule[1], what, detail);
                }
            }, 0);
        } catch (err) { /* never in the way */ }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Typing and Sliders: the Search, the Configurator, the Viewer's Sliders
// -----------------------------------------------------------------------------

    // SUB FUNCTION | The Search, Once Typing Stops
    // ------------------------------------------------------------
    function Na__DlActivity__OnSearch(input) {
        window.clearTimeout(Na__DlActivity__State.searchTimer);
        Na__DlActivity__State.searchTimer = window.setTimeout(function() {
            const words = String(input.value || '').replace(/\s+/g, ' ').trim().slice(0, 100);
            if (words.length < 2 || words === Na__DlActivity__State.lastSearch) return;
            Na__DlActivity__State.lastSearch = words;
            const count = document.querySelector('.na-dl-results__count');
            const n     = count ? parseInt(String(count.textContent || '').replace(/[^\d]/g, ''), 10) : NaN;
            Na__DlActivity__Send('search.use', words, isNaN(n) ? undefined : { Results : n });
        }, Na__DlActivity__SearchMs);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | The Configurator's Changes, Summed Up After the Last One
    // ------------------------------------------------------------
    function Na__DlActivity__OnConfigure(el) {
        const field = el.closest('.na-dl-slider-field, label, .na-dl-icon-field, fieldset, div');
        const label = field ? Na__DlActivity__Words(field.querySelector('.na-dl-slider-field__label, legend, .na-dl-field__label') || el) : '';
        const words = (label || el.getAttribute('aria-label') || el.name || '').slice(0, 40);
        if (words && Na__DlActivity__State.configLabels.indexOf(words) < 0) Na__DlActivity__State.configLabels.push(words);
        Na__DlActivity__State.configCount += 1;
        window.clearTimeout(Na__DlActivity__State.configTimer);
        Na__DlActivity__State.configTimer = window.setTimeout(function() {
            const labels = Na__DlActivity__State.configLabels.slice(0, 6).join(', ');
            Na__DlActivity__Send('settings.change', ('Configurator: ' + (labels || 'changed')).slice(0, 120),
                                 { Changes : Na__DlActivity__State.configCount });
            Na__DlActivity__State.configLabels = [];
            Na__DlActivity__State.configCount  = 0;
        }, Na__DlActivity__ConfigMs);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | A Viewer Slider Let Go (the casement, the exploded view, the latch)
    // ------------------------------------------------------------
    function Na__DlActivity__OnSlider(el) {
        const field = el.closest('.na-dl-slider-field');
        const label = field ? Na__DlActivity__Words(field.querySelector('.na-dl-slider-field__label')) : '';
        if (!label || /^Cut Position$/i.test(label)) return;                    // <-- The cut is reported by Section Cut
        window.clearTimeout(Na__DlActivity__State.sliderTimers[label]);
        Na__DlActivity__State.sliderTimers[label] = window.setTimeout(function() {
            const value = Number(el.value);
            if (/explode/i.test(label)) {
                Na__DlActivity__Send('tool.use', 'Exploded View', { Percent : isFinite(value) ? Math.round(value) : 0 });
            } else {
                Na__DlActivity__Send('tool.use', label, isFinite(value) ? { Value : Math.round(value * 10) / 10 } : undefined);
            }
        }, Na__DlActivity__SliderMs);
    }
    // ------------------------------------------------------------


    // FUNCTION | Every Input and Change, Sorted to Its Report
    // ------------------------------------------------------------
    function Na__DlActivity__OnInput(e) {
        const el = e.target;
        if (!el || !el.closest || !e.isTrusted) return;                         // <-- The app setting a value is not a person
        try {
            if (el.id === 'naDlSearchInput' || el.closest('.na-dl-search')) {
                if (e.type === 'input') Na__DlActivity__OnSearch(el);
                return;
            }
            if (e.type !== 'change') return;
            if (el.closest('#naDlConfiguratorDrawer')) { Na__DlActivity__OnConfigure(el); return; }
            if (el.closest('#naDlViewerRoot') && el.closest('.na-dl-slider-field')) Na__DlActivity__OnSlider(el);
        } catch (err) { /* never in the way */ }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Visit Summary: Time on Screen, Time Active, Moves on the Model
// -----------------------------------------------------------------------------
// As ValeVision 3D's Na__AppUtils__ActivityLog__.js 1.2.0: from the first detail
// shown; reported when the page is hidden or closed.

    // MODULE VARIABLES | This Visit So Far (reset at each report)
    // ------------------------------------------------------------
    const Na__Visit = { ready : false, since : 0, shownMs : 0, active : 0, turns : 0, zooms : 0, slides : 0,
                        lastInput : 0, lastWheel : 0 };
    const Na__Visit__MinSeconds = 10;                                           // <-- Shorter visits are not reported
    const Na__Visit__TickMs     = 5000;                                         // <-- Active: an input within each 5 seconds
    const Na__Visit__Pointers   = {};
    let   Na__Visit__Gesture    = null;
    // ------------------------------------------------------------


    // HELPER FUNCTION | "4 min 20 s"
    // ------------------------------------------------------------
    function Na__Visit__Words(seconds) {
        const m = Math.floor(seconds / 60), s = seconds % 60;
        return m ? m + ' min' + (s ? ' ' + s + ' s' : '') : s + ' s';
    }
    // ------------------------------------------------------------


    // FUNCTION | Start Counting (the first detail on screen)
    // ------------------------------------------------------------
    function Na__Visit__Start() {
        if (Na__Visit.ready) return;
        Na__Visit.ready     = true;
        Na__Visit.since     = document.visibilityState === 'visible' ? Date.now() : 0;
        Na__Visit.lastInput = Date.now();
        window.setInterval(function() {
            if (Na__Visit.since && Date.now() - Na__Visit.lastInput <= Na__Visit__TickMs) Na__Visit.active += Na__Visit__TickMs / 1000;
        }, Na__Visit__TickMs);
    }
    // ------------------------------------------------------------


    // FUNCTION | Report This Stretch of the Visit, Then Start Counting Again
    // ------------------------------------------------------------
    function Na__Visit__Report() {
        if (!Na__Visit.ready) return;
        const now     = Date.now();
        const shown   = Na__Visit.shownMs + (Na__Visit.since ? now - Na__Visit.since : 0);
        const seconds = Math.round(shown / 1000);
        if (seconds >= Na__Visit__MinSeconds) {
            Na__DlActivity__Send('visit.summary', Na__Visit__Words(seconds), {
                Seconds : seconds, ActiveSeconds : Math.min(seconds, Na__Visit.active),
                Turns : Na__Visit.turns, Zooms : Na__Visit.zooms, Slides : Na__Visit.slides
            });
        }
        Na__Visit.shownMs = 0;
        Na__Visit.since   = document.visibilityState === 'visible' ? now : 0;
        Na__Visit.active  = Na__Visit.turns = Na__Visit.zooms = Na__Visit.slides = 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Distance and Middle of Two Pointers
    // ------------------------------------------------------------
    function Na__Visit__Pair() {
        const ids = Object.keys(Na__Visit__Pointers);
        if (ids.length < 2) return null;
        const a = Na__Visit__Pointers[ids[0]], b = Na__Visit__Pointers[ids[1]];
        return { d : Math.hypot(a.x - b.x, a.y - b.y), mx : (a.x + b.x) / 2, my : (a.y + b.y) / 2 };
    }
    // ------------------------------------------------------------


    // FUNCTION | Gestures on the Model (one finger or the left button: a turn; right, middle or a modifier: a slide)
    // ------------------------------------------------------------
    function Na__Visit__Listen() {
        ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(function(name) {
            window.addEventListener(name, function() { Na__Visit.lastInput = Date.now(); }, { capture : true, passive : true });
        });

        window.addEventListener('pointerdown', function(e) {
            if (!Na__Visit.ready || !e.target || e.target.id !== 'renderCanvas') return;
            Na__Visit__Pointers[e.pointerId] = { x0 : e.clientX, y0 : e.clientY, x : e.clientX, y : e.clientY };
            if (!Na__Visit__Gesture) {
                Na__Visit__Gesture = { max : 0, moved : false, pinch0 : null, pinch1 : null,
                                       slide : e.pointerType === 'mouse' && (e.button === 1 || e.button === 2 || (e.button === 0 && (e.ctrlKey || e.metaKey || e.shiftKey))) };
            }
            const n = Object.keys(Na__Visit__Pointers).length;
            Na__Visit__Gesture.max = Math.max(Na__Visit__Gesture.max, n);
            if (n === 2) Na__Visit__Gesture.pinch0 = Na__Visit__Gesture.pinch1 = Na__Visit__Pair();
        }, { capture : true, passive : true });

        window.addEventListener('pointermove', function(e) {
            const p = Na__Visit__Pointers[e.pointerId];
            if (!p || !Na__Visit__Gesture) return;
            p.x = e.clientX;
            p.y = e.clientY;
            if (Math.hypot(p.x - p.x0, p.y - p.y0) > 6) Na__Visit__Gesture.moved = true;
            if (Object.keys(Na__Visit__Pointers).length === 2) Na__Visit__Gesture.pinch1 = Na__Visit__Pair();
        }, { capture : true, passive : true });

        ['pointerup', 'pointercancel'].forEach(function(name) {
            window.addEventListener(name, function(e) {
                if (!Na__Visit__Pointers[e.pointerId]) return;
                delete Na__Visit__Pointers[e.pointerId];
                if (Object.keys(Na__Visit__Pointers).length) return;            // <-- The gesture ends with its last finger
                const g = Na__Visit__Gesture;
                Na__Visit__Gesture = null;
                if (!g) return;
                if (g.max >= 2 && g.pinch0 && g.pinch1) {
                    const spread = g.pinch0.d ? g.pinch1.d / g.pinch0.d : 1;
                    if (Math.abs(spread - 1) > 0.125) Na__Visit.zooms += 1;
                    else if (Math.hypot(g.pinch1.mx - g.pinch0.mx, g.pinch1.my - g.pinch0.my) > 10) Na__Visit.slides += 1;
                } else if (g.moved) {
                    if (g.slide) Na__Visit.slides += 1;
                    else Na__Visit.turns += 1;
                }
            }, { capture : true, passive : true });
        });

        window.addEventListener('wheel', function(e) {
            if (!Na__Visit.ready || !e.target || e.target.id !== 'renderCanvas') return;
            const now = Date.now();
            if (now - Na__Visit.lastWheel > 700) Na__Visit.zooms += 1;
            Na__Visit.lastWheel = now;
        }, { capture : true, passive : true });

        document.addEventListener('visibilitychange', function() {
            if (!Na__Visit.ready) return;
            if (document.visibilityState === 'hidden') {
                if (Na__Visit.since) { Na__Visit.shownMs += Date.now() - Na__Visit.since; Na__Visit.since = 0; }
                Na__Visit__Report();                                            // <-- A hidden tab may never come back
            } else if (!Na__Visit.since) {
                Na__Visit.since = Date.now();
            }
        });

        window.addEventListener('pagehide', Na__Visit__Report);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // FUNCTION | Start Listening (once; Main.js passes a getter for its state)
    // ------------------------------------------------------------
    export function Na__DlActivity__Initialize(options) {
        if (Na__DlActivity__State.started) return;
        Na__DlActivity__State.started  = true;
        Na__DlActivity__State.getState = (options && typeof options.getState === 'function') ? options.getState : null;
        try {
            Na__DlActivity__State.pendingSince = 0.001;                         // <-- The first detail is timed from the page's start
            document.addEventListener('click', Na__DlActivity__OnClick, true);
            document.addEventListener('input', Na__DlActivity__OnInput, true);
            document.addEventListener('change', Na__DlActivity__OnInput, true);
            Na__DlActivity__WatchViewer();
            Na__Visit__Listen();
            if (Na__DlActivity__State.getState) window.setInterval(Na__DlActivity__Poll, Na__DlActivity__PollMs);
        } catch (e) { /* never in the way */ }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
