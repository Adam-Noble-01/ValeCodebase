/* =============================================================================
   VGHLANTERN - APPLICATION INITIALIZER
   =============================================================================

   FILE       : VghLantern__AppCore__Init__.js
   NAMESPACE  : VghLantern
   MODULE     : AppCore - Init
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Boot sequence for the VghLantern application
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - Executes the application startup sequence.
   - Loads app configuration and both data library indexes.
   - Initialises navigation bar event listeners and global hotkeys.
   - Subscribes to mode changes to trigger each system's render lifecycle.
   - Owns the ONE place the geometry solve is triggered: whenever the active
     lantern is selected or edited, the SkeletonSolver runs and the result is
     published to StateManager for both environments to consume.
   - Switches to Projects as the default mode.
   - Signs the user in (the shared Vale sign-in) before any project is read: on
     app.valegardenhouses.com every design comes from the Projects Master Library
     through the Lantern Designer API, which answers only signed-in people.
   - This file must be loaded LAST in the classic script order.

   -----------------------------------------------------------------------------

   DEVELOPMENT LOG:
   04-Dec-2026 - Version 0.10.8 - The Alt+Shift+R hotkey and the gate before
                 Preview and Send pass their reason to ForceRender ('Hotkey',
                 'Preview'), so the working event says who asked for the render.
   04-Dec-2026 - Version 0.10.10 - Rendered linework is stored on leaving the
                 Lantern Editor and on Ctrl+S (ProjectedEdges FlushStore), no
                 longer after every automatic render.

   ============================================================================= */

// =============================================================================
// REGION | Application Boot Sequence
// =============================================================================

(function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Autosave Debounce State
    // ------------------------------------------------------------
    let VghLantern__AppCore__AutosaveTimerId     =  null;                    // <-- Pending autosave timeout handle
    let VghLantern__AppCore__LastAutosaveSource  =  'autosave:unknown';      // <-- Most recent update source label
    let VghLantern__AppCore__AutosaveDebounceMs  =  0;                       // <-- Set from config in InitApp(), before which no autosave can fire
    // ------------------------------------------------------------


    // MODULE VARIABLES | Mode Transition State
    // ------------------------------------------------------------
    // ModeManager reports the mode being entered, not the one being left, so the
    // outgoing mode is tracked here to give heavyweight systems an exit hook.
    let VghLantern__AppCore__PreviousModeId  =  null;                        // <-- Mode active before the current one
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Boot Sequence
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Start the Optional Support Systems
    // ------------------------------------------------------------
    function VghLantern__AppCore__InitSupportSystems() {
        VghLantern__AppCore__InitAppUpdateHooks();

        var ServerConnectionMonitor  =  window.VghLantern__AppNotifications__ServerConnectionMonitor;
        var ServerStatusBanner       =  window.VghLantern__AppNotifications__ServerConnectionBanner;

        if (ServerConnectionMonitor) ServerConnectionMonitor.VghLantern__ServerConnection__InitializeMonitor();
        if (ServerStatusBanner)      ServerStatusBanner.VghLantern__ServerStatusBanner__Initialize();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Load Every Data Library Index
    // ------------------------------------------------------------
    // The glaze bar and base frame system indexes join the component and
    // profile catalogues here rather than being fetched on first render,
    // because the takeoff reads both synchronously, the skeleton solver reads
    // the base frame datum numbers synchronously, and the editor's trim picker
    // needs its card previews before the first paint. Each index is a few
    // kilobytes; the asset files they point at are the large ones, and those
    // are still fetched on demand.
    //
    // The ridge and hip indexes joined them in v0.9.0: the glazing panel layout
    // reads each core's web width synchronously to stop the glass 3mm short of
    // it, and the drawings, the SketchUp export and the specification can all cut
    // panels before any 3D view has been opened to load those two on demand.
    //
    // The base frame and interior joinery SECTIONS joined them for D44 (DATUM
    // v1.52, 09-Dec-2026): the roof vent placement tests a Manual winder against
    // them inside the solve, which is synchronous, so they are preloaded here
    // (every cornice choice) rather than waiting for the 3D view to fetch them.
    async function VghLantern__AppCore__LoadDataLibraries() {
        var ComponentIndexLoader   =  window.VghLantern__AppData__ComponentIndexLoader;
        var ProfileIndexLoader     =  window.VghLantern__AppData__ProfileIndexLoader;
        var GlazeBarSystemLoader         =  window.VghLantern__AppData__GlazeBarSystemLoader;
        var BaseFrameSystemLoader        =  window.VghLantern__AppData__BaseFrameSystemLoader;
        var InteriorJoinerySystemLoader  =  window.VghLantern__AppData__InteriorJoinerySystemLoader;
        var RidgeSystemLoader            =  window.VghLantern__AppData__RidgeSystemLoader;
        var HipSystemLoader              =  window.VghLantern__AppData__HipSystemLoader;

        var pending  =  [];
        if (ComponentIndexLoader)         pending.push(ComponentIndexLoader.VghLantern__ComponentIndexLoader__LoadIndex());
        if (ProfileIndexLoader)           pending.push(ProfileIndexLoader.VghLantern__ProfileIndexLoader__LoadIndex());
        if (GlazeBarSystemLoader)         pending.push(GlazeBarSystemLoader.VghLantern__GlazeBarSystemLoader__LoadIndex());
        if (BaseFrameSystemLoader)        pending.push(BaseFrameSystemLoader.VghLantern__BaseFrameSystemLoader__LoadIndex());
        if (InteriorJoinerySystemLoader)  pending.push(InteriorJoinerySystemLoader.VghLantern__InteriorJoinerySystemLoader__LoadIndex());
        if (RidgeSystemLoader)            pending.push(RidgeSystemLoader.VghLantern__RidgeSystemLoader__LoadIndex());
        if (HipSystemLoader)              pending.push(HipSystemLoader.VghLantern__HipSystemLoader__LoadIndex());
        if (window.VghLantern__AppData__RoofVentRulesLoader) pending.push(window.VghLantern__AppData__RoofVentRulesLoader.VghLantern__RoofVentRulesLoader__LoadRules());   // <-- Roof vent rules from the Detail Library (44_3001); never rejects, so a failed load only turns vents off
        if (BaseFrameSystemLoader && BaseFrameSystemLoader.VghLantern__BaseFrameSystemLoader__PreloadParts) pending.push(BaseFrameSystemLoader.VghLantern__BaseFrameSystemLoader__PreloadParts());                                 // <-- D44: the base frame sections, for the solve's winder check; never rejects
        if (InteriorJoinerySystemLoader && InteriorJoinerySystemLoader.VghLantern__InteriorJoinerySystemLoader__PreloadParts) pending.push(InteriorJoinerySystemLoader.VghLantern__InteriorJoinerySystemLoader__PreloadParts());   // <-- D44: every cornice choice's sections, the same; never rejects
        await Promise.all(pending);
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Application
    // ------------------------------------------------------------
    async function VghLantern__AppCore__InitApp() {
        console.log('[VghLantern__Init] Starting VghLantern Lantern Designer...');

        VghLantern__AppCore__InitSupportSystems();

        var ConfigLoader        =  window.VghLantern__AppCore__ConfigLoader;
        var ModeManager         =  window.VghLantern__AppCore__ModeManager;
        var ProjectFileManager  =  window.VghLantern__AppData__ProjectFileManager;

        var configData  =  await ConfigLoader.VghLantern__ConfigLoader__LoadConfig();
        if (!configData) {
            console.error('[VghLantern__Init] Fatal: could not load app configuration.');
            return;
        }

        var appSection  =  configData['VghLantern__Application__Config'] || {};
        VghLantern__AppCore__AutosaveDebounceMs  =  ConfigLoader.VghLantern__ConfigLoader__RequireNumber(
            appSection, 'VghLantern__Application__Config__AutosaveDebounceMs',
            'VghLantern__AppConfig__Main__.json -> VghLantern__Application__Config'
        );

        // Signed in before anything reads a design: the shared Vale sign-in card stays
        // up until someone has signed in (and chosen their own password, if theirs was
        // temporary). Config comes first because the card shows the configured logo.
        var UserLoginSession  =  window.VghLantern__UserLogin__SessionManager;
        if (UserLoginSession && UserLoginSession.VghLantern__UserLogin__SessionManager__Start) {
            await UserLoginSession.VghLantern__UserLogin__SessionManager__Start();
        }

        await VghLantern__AppCore__LoadDataLibraries();

        if (ProjectFileManager && ProjectFileManager.VghLantern__ProjectFileManager__SyncFromServer) {
            await ProjectFileManager.VghLantern__ProjectFileManager__SyncFromServer();  // <-- The library's designs, before the first render
        }

        VghLantern__AppCore__InitNavigationBar();
        VghLantern__AppCore__InitSystemModules();
        VghLantern__AppCore__InitModeLifecycle();
        VghLantern__AppCore__InitProjectLifecycle();
        VghLantern__AppCore__InitGeometryLifecycle();
        VghLantern__AppCore__InitHotkeys();

        var defaultMode  =  appSection['VghLantern__Application__Config__DefaultMode'] || ModeManager.MODE_DOC_MANAGEMENT;
        ModeManager.VghLantern__ModeManager__SwitchToMode(defaultMode, false);

        // A scanned drawing QR code lands here. Checked after the default mode is set
        // so it overrides it, and after the server sync above so the project the link
        // names is actually in the cache to be found.
        var TermsQrLink  =  window.VghLantern__Terms__QrLink;
        if (TermsQrLink && TermsQrLink.VghLantern__Terms__QrLink__HandleInboundLink) {
            TermsQrLink.VghLantern__Terms__QrLink__HandleInboundLink();
        }

        console.log('[VghLantern__Init] Application ready.');
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Navigation and Hotkeys
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Navigation Bar Event Listeners
    // ------------------------------------------------------------
    function VghLantern__AppCore__InitNavigationBar() {
        var ModeManager  =  window.VghLantern__AppCore__ModeManager;

        var tabs  =  document.querySelectorAll('.VghLantern__App__NavTab');
        for (var i = 0; i < tabs.length; i++) {
            tabs[i].addEventListener('click', function(e) {
                var tab  =  e.currentTarget;
                if (tab.classList.contains('VghLantern__App__NavTab--disabled')) return;

                // The landing lock CSS stops pointer clicks, but a focused tab
                // still fires click on Enter - the lock must hold there too.
                var navBar  =  document.getElementById('VghLantern__App__NavigationBar');
                if (navBar && navBar.classList.contains('VghLantern__App__NavigationBar--landingLocked')) return;

                var mode  =  tab.dataset.mode;
                if (mode) ModeManager.VghLantern__ModeManager__SwitchToMode(mode);
            });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Bind One-Time System Module Listeners
    // ------------------------------------------------------------
    // These bindings attach delegated listeners to mode panel containers that
    // survive innerHTML redraws, so they must run exactly once at boot rather
    // than on every mode entry.
    function VghLantern__AppCore__InitSystemModules() {
        var ProjectActions  =  window.VghLantern__DocManagement__ProjectActions;
        if (ProjectActions && ProjectActions.VghLantern__ProjectActions__Init) {
            ProjectActions.VghLantern__ProjectActions__Init();                // <-- Buttons plus delegated table clicks
        }

        var ComponentIndex  =  window.VghLantern__System__ComponentIndex;
        if (ComponentIndex && ComponentIndex.VghLantern__ComponentIndex__Init) {
            ComponentIndex.VghLantern__ComponentIndex__Init();                // <-- Gallery filter and card delegation
        }

        var SheetManager  =  window.VghLantern__DrawingEditor__SheetManager;
        if (SheetManager && SheetManager.VghLantern__DrawingEditor__SheetManager__Init) {
            SheetManager.VghLantern__DrawingEditor__SheetManager__Init();      // <-- Subscribes the sheet to the geometry solve
        }

        var SheetBaker  =  window.VghLantern__DrawingEditor__SheetBaker;
        if (SheetBaker && SheetBaker.VghLantern__DrawingEditor__SheetBaker__Init) {
            SheetBaker.VghLantern__DrawingEditor__SheetBaker__Init();          // <-- Drops every baked drawing when the project changes
        }

        var SpecSectionManager  =  window.VghLantern__Specification__SectionManager;
        if (SpecSectionManager && SpecSectionManager.VghLantern__Specification__SectionManager__Init) {
            SpecSectionManager.VghLantern__Specification__SectionManager__Init(); // <-- Subscribes the schedule to the takeoff
        }

        var PageRenderer  =  window.VghLantern__DocPreview__PageRenderer;
        if (PageRenderer && PageRenderer.VghLantern__DocPreview__PageRenderer__Init) {
            PageRenderer.VghLantern__DocPreview__PageRenderer__Init();         // <-- Delegated preview toolbar and export buttons
        }

        var ClientDocLayout  =  window.VghLantern__ClientDoc__Layout;
        if (ClientDocLayout && ClientDocLayout.VghLantern__ClientDoc__Layout__Init) {
            ClientDocLayout.VghLantern__ClientDoc__Layout__Init();             // <-- Delegated block card, field and section switch listeners
        }

        var LandingScreen  =  window.VghLantern__LandingScreen__Controller;
        if (LandingScreen && LandingScreen.VghLantern__LandingScreen__Init) {
            LandingScreen.VghLantern__LandingScreen__Init();                   // <-- Nav tab lock and greeting re-type subscriptions
        }

        var InfoTooltip  =  window.VghLantern__AppCore__InfoTooltip;
        if (InfoTooltip && InfoTooltip.VghLantern__InfoTooltip__Init) {
            InfoTooltip.VghLantern__InfoTooltip__Init();                       // <-- Document-level listeners for every "i" bubble, in every mode
        }

        // Sign-in started in InitApp, before the first project read; the avatar and
        // its menu (Home Screen, Developer Tools) are drawn by the shared sign-in.
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Hotkey Action Callback Map
    // ------------------------------------------------------------
    function VghLantern__AppCore__BuildHotkeyActions() {
        var ModeManager   =  window.VghLantern__AppCore__ModeManager;
        var StateManager  =  window.VghLantern__AppCore__StateManager;

        return {
            'NAVIGATE_BACK': function() {
                if (ModeManager && ModeManager.VghLantern__ModeManager__CanGoBack()) {
                    ModeManager.VghLantern__ModeManager__NavigateBack();
                }
            },
            'NAVIGATE_FORWARD': function() {
                console.log('[VghLantern__Hotkeys] NAVIGATE_FORWARD triggered');      // <-- Mapped so the action never warns; forward stack not implemented yet
            },
            'VIEW_2D_PLAN': function() {
                if (StateManager) StateManager.VghLantern__StateManager__SetActiveView2d('plan');
            },
            'VIEW_2D_FRONT_ELEVATION': function() {
                if (StateManager) StateManager.VghLantern__StateManager__SetActiveView2d('frontElevation');
            },
            'VIEW_2D_SIDE_ELEVATION': function() {
                if (StateManager) StateManager.VghLantern__StateManager__SetActiveView2d('sideElevation');
            },
            'TOGGLE_3D_VIEWPORT': function() {
                if (!StateManager) return;
                var state  =  StateManager.VghLantern__StateManager__GetState();
                StateManager.VghLantern__StateManager__Set3dViewportVisible(!state.is3dViewportVisible);
            },
            'VIEWPORT_ZOOM_EXTENTS': function() {
                var ViewportControls  =  window.VghLantern__Env2d__ViewportControls;
                if (ViewportControls && ViewportControls.VghLantern__Env2d__ViewportControls__ZoomExtentsActive) {
                    ViewportControls.VghLantern__Env2d__ViewportControls__ZoomExtentsActive();
                }
            },
            'SAVE_PROJECT': function() {
                // The drawings are stored on the lanterns first (v0.10.10), without a
                // second autosave: this save carries them.
                VghLantern__AppCore__FlushProjectedLinework('Save', false);
                VghLantern__AppCore__AutosaveCurrentProject('manual:hotkeySave');
            },
            'FORCE_RENDER_LINEWORK': function() {
                // Alt+Shift+R. Rendering is automatic, so this is a manual nudge for
                // the cases automation cannot cover: a view whose linework was too
                // large to store, a machine with the realtime loop switched off, or
                // simply wanting it now rather than after the debounce.
                //
                // Published by the ProjectedEdges bootstrap. Absent if that module
                // is disabled, which is a reason to say nothing rather than to warn:
                // a shortcut for a feature that is switched off should be quiet.
                var ProjectedEdges  =  window.VghLantern__ProjectedEdges;
                if (!ProjectedEdges || !ProjectedEdges.VghLantern__ProjectedEdges__ForceRender) return;

                Promise.resolve(ProjectedEdges.VghLantern__ProjectedEdges__ForceRender('Hotkey'))
                    .catch(function(renderError) {
                        console.error('[VghLantern__Hotkeys] Forced linework render failed:', renderError);
                    });
            }
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Global Hotkeys
    // ------------------------------------------------------------
    function VghLantern__AppCore__InitHotkeys() {
        var HotkeyHandler  =  window.VghLantern__AppUtils__HotkeyHandler;
        if (!HotkeyHandler) return;
        HotkeyHandler.VghLantern__HotkeyHandler__Init(VghLantern__AppCore__BuildHotkeyActions());
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mode Lifecycle
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Mode Lifecycle Hooks
    // ------------------------------------------------------------
    function VghLantern__AppCore__InitModeLifecycle() {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        if (!StateManager) return;

        StateManager.VghLantern__StateManager__On('modeChanged', function(modeId) {
            void VghLantern__AppCore__OnModeEntered(modeId);
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Handle Mode Exit - Release Heavyweight Resources
    // ------------------------------------------------------------
    // Only systems that hold something expensive get an exit hook; everything else
    // is plain DOM and costs nothing to leave mounted.
    function VghLantern__AppCore__OnModeExited(modeId) {
        if (modeId === 'LanternEditor') {
            VghLantern__AppCore__FlushProjectedLinework('LeaveEditor', true);   // <-- v0.10.10: the one autosave that carries the drawings
        }

        if (modeId === 'Viewport3d') {
            var Viewport3dLayout  =  window.VghLantern__Viewport3d__Layout;
            if (Viewport3dLayout && Viewport3dLayout.VghLantern__Viewport3d__Layout__OnModeExit) {
                Viewport3dLayout.VghLantern__Viewport3d__Layout__OnModeExit();  // <-- Config decides whether the GL context is torn down
            }
        }

        if (modeId === 'DrawingEditor') {
            var SheetManager  =  window.VghLantern__DrawingEditor__SheetManager;
            if (SheetManager && SheetManager.VghLantern__DrawingEditor__SheetManager__OnModeExit) {
                SheetManager.VghLantern__DrawingEditor__SheetManager__OnModeExit(); // <-- Releases four SVG surfaces and the snapshot GL context
            }
        }

        if (modeId === 'Specification') {
            var SpecSections  =  window.VghLantern__Specification__SectionManager;
            if (SpecSections && SpecSections.VghLantern__Specification__SectionManager__OnModeExit) {
                SpecSections.VghLantern__Specification__SectionManager__OnModeExit(); // <-- Flushes a part-typed job note before it is lost
            }
        }

        if (modeId === 'ClientDocument') {
            var ClientDocLayout  =  window.VghLantern__ClientDoc__Layout;
            if (ClientDocLayout && ClientDocLayout.VghLantern__ClientDoc__Layout__OnModeExit) {
                ClientDocLayout.VghLantern__ClientDoc__Layout__OnModeExit();    // <-- Flushes a part-typed letter paragraph or term
            }
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Store the Rendered Linework on the Lanterns Now
    // ------------------------------------------------------------
    // 04-Dec-2026 (v0.10.10, the progressive renderer's Build 5). The 2D drawings
    // are no longer stored after every automatic render, which put up to 900 KB a
    // lantern into each slider autosave; they are stored here, on leaving the
    // Lantern Editor and on Ctrl+S. markDirty false when a save follows at once.
    // The module may be absent or still loading: then there is nothing to store.
    function VghLantern__AppCore__FlushProjectedLinework(reason, markDirty) {
        var ProjectedEdges  =  window.VghLantern__ProjectedEdges;
        if (!ProjectedEdges || typeof ProjectedEdges.VghLantern__ProjectedEdges__FlushStore !== 'function') return;
        ProjectedEdges.VghLantern__ProjectedEdges__FlushStore(reason, { MarkDirty : markDirty });
    }
    // ------------------------------------------------------------


    // FUNCTION | Handle Mode Entry - Trigger System Renders
    // ------------------------------------------------------------
    async function VghLantern__AppCore__OnModeEntered(modeId) {
        if (VghLantern__AppCore__PreviousModeId && VghLantern__AppCore__PreviousModeId !== modeId) {
            VghLantern__AppCore__OnModeExited(VghLantern__AppCore__PreviousModeId);
        }
        VghLantern__AppCore__PreviousModeId  =  modeId;

        if (modeId === 'LandingScreen')   VghLantern__AppCore__RenderLandingScreen();
        if (modeId === 'DocManagement')   await VghLantern__AppCore__RenderDocumentManagement();
        if (modeId === 'LanternEditor')   await VghLantern__AppCore__RenderLanternEditor();
        if (modeId === 'Viewport3d')      await VghLantern__AppCore__RenderViewport3d();
        if (modeId === 'DrawingEditor')   await VghLantern__AppCore__RenderDrawingEditor();
        if (modeId === 'Specification')   VghLantern__AppCore__RenderSpecification();
        if (modeId === 'ClientDocument')  await VghLantern__AppCore__RenderClientDocument();
        if (modeId === 'DocumentPreview') await VghLantern__AppCore__RenderDocumentPreview();
        if (modeId === 'ComponentIndex')  VghLantern__AppCore__RenderComponentIndex();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Landing Screen Mode
    // ------------------------------------------------------------
    function VghLantern__AppCore__RenderLandingScreen() {
        var LandingScreen  =  window.VghLantern__LandingScreen__Controller;
        if (LandingScreen && LandingScreen.VghLantern__LandingScreen__Render) {
            LandingScreen.VghLantern__LandingScreen__Render();                // <-- Rebuild the card and restart the typed greeting
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Document Management Mode
    // ------------------------------------------------------------
    async function VghLantern__AppCore__RenderDocumentManagement() {
        var ProjectActions      =  window.VghLantern__DocManagement__ProjectActions;
        var ProjectList         =  window.VghLantern__DocManagement__ProjectList;
        var ProjectFileManager  =  window.VghLantern__AppData__ProjectFileManager;

        if (ProjectActions && ProjectActions.VghLantern__ProjectActions__Render) {
            ProjectActions.VghLantern__ProjectActions__Render();              // <-- Rebuild action buttons if mode DOM was refreshed
        }

        if (ProjectFileManager && ProjectFileManager.VghLantern__ProjectFileManager__SyncFromServer) {
            await ProjectFileManager.VghLantern__ProjectFileManager__SyncFromServer(); // <-- The library's latest designs before the table renders
        }

        if (ProjectList && ProjectList.VghLantern__ProjectList__Render) {
            ProjectList.VghLantern__ProjectList__Render();
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Lantern Editor Mode
    // ------------------------------------------------------------
    async function VghLantern__AppCore__RenderLanternEditor() {
        var Layout  =  window.VghLantern__LanternEditor__Layout;
        if (!Layout || !Layout.VghLantern__LanternEditor__Layout__Init) return;

        await Layout.VghLantern__LanternEditor__Layout__Init();               // <-- Await panel build on first visit
        if (Layout.VghLantern__LanternEditor__Layout__Refresh) Layout.VghLantern__LanternEditor__Layout__Refresh();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Dedicated 3D Viewport Mode
    // ------------------------------------------------------------
    async function VghLantern__AppCore__RenderViewport3d() {
        var Layout  =  window.VghLantern__Viewport3d__Layout;
        if (!Layout || !Layout.VghLantern__Viewport3d__Layout__Init) return;
        await Layout.VghLantern__Viewport3d__Layout__Init();                  // <-- Lazily boots the Three.js runtime on first entry
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Drawing Editor Mode
    // ------------------------------------------------------------
    async function VghLantern__AppCore__RenderDrawingEditor() {
        var SheetManager  =  window.VghLantern__DrawingEditor__SheetManager;
        if (SheetManager && SheetManager.VghLantern__DrawingEditor__SheetManager__Render) {
            await SheetManager.VghLantern__DrawingEditor__SheetManager__Render(); // <-- Awaited so the 3D snapshot lands before the panel settles
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Specification Mode
    // ------------------------------------------------------------
    function VghLantern__AppCore__RenderSpecification() {
        var SectionManager  =  window.VghLantern__Specification__SectionManager;
        var JobNotes        =  window.VghLantern__Specification__JobNotes;

        if (SectionManager && SectionManager.VghLantern__Specification__SectionManager__Render) SectionManager.VghLantern__Specification__SectionManager__Render();
        if (JobNotes && JobNotes.VghLantern__Specification__JobNotes__Render) JobNotes.VghLantern__Specification__JobNotes__Render();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Client Document Mode
    // ------------------------------------------------------------
    // Awaited because the render fetches the terms markdown library before its first
    // paint, so the section switches report real clause counts on the way in rather
    // than reading zero and correcting themselves a moment later.
    async function VghLantern__AppCore__RenderClientDocument() {
        var Layout  =  window.VghLantern__ClientDoc__Layout;
        if (Layout && Layout.VghLantern__ClientDoc__Layout__Render) {
            await Layout.VghLantern__ClientDoc__Layout__Render();
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Document Preview Mode
    // ------------------------------------------------------------
    // The preview composes drawing views from the Drawing Editor's cache. When the
    // Drawing Editor has not been visited this session, the sheet is composed
    // headlessly first - the sheet's scale maths never read on-screen layout, so
    // building it inside the hidden panel produces identical output.
    async function VghLantern__AppCore__RenderDocumentPreview() {
        var PageRenderer   =  window.VghLantern__DocPreview__PageRenderer;
        var SheetManager   =  window.VghLantern__DrawingEditor__SheetManager;
        var ViewPlacement  =  window.VghLantern__DrawingEditor__ViewPlacement;
        var Overlay        =  window.VghLantern__DocPreview__ProgressOverlay;

        // The overlay goes up FIRST, before a single one of the three waits below, and
        // the mode does not start working until it has actually been painted.
        //
        // That await is not politeness. Everything after it - the linework render, the
        // headless sheet compose, the page build, the drawing bake - runs on the main
        // thread, and a browser cannot paint while the main thread is busy. An overlay
        // raised at the point the work starts therefore reaches the screen only once
        // the work has finished, which is where this originally went wrong: it appeared
        // for a moment at the end of the wait it was supposed to be explaining.
        //
        // Raised on every entry, not only when a drawing has to be composed. Cached
        // sheets shorten the wait but do not remove it: the linework guarantee and the
        // page build still run, and on a modest machine that alone is long enough to
        // read as a stall. Whether this entry happens to be quick is not knowable from
        // here, and guessing wrong costs more than the overlay does.
        var isOverlayUp  =  !!(Overlay && Overlay.VghLantern__DocPreview__ProgressOverlay__Open());
        if (isOverlayUp) await Overlay.VghLantern__DocPreview__ProgressOverlay__WaitUntilVisible();

        var previewFailed  =  false;

        try {
            // Projected linework first, before anything composes a sheet from it. The
            // realtime loop normally has this in hand already, in which case this costs
            // nothing; what it covers is arriving here before that loop has caught up,
            // which is exactly the moment somebody is about to issue a drawing.
            var ProjectedEdges  =  window.VghLantern__ProjectedEdges;
            if (ProjectedEdges && ProjectedEdges.VghLantern__ProjectedEdges__ForceRender) {
                try {
                    await ProjectedEdges.VghLantern__ProjectedEdges__ForceRender('Preview');
                } catch (lineworkError) {
                    console.error('[VghLantern__Init] Projected linework render failed before preview:', lineworkError);
                }
            }

            if (SheetManager && ViewPlacement &&
                !ViewPlacement.VghLantern__DrawingEditor__ViewPlacement__HasComposedOutput()) {
                await SheetManager.VghLantern__DrawingEditor__SheetManager__Render();
                SheetManager.VghLantern__DrawingEditor__SheetManager__OnModeExit();   // <-- Caches are captured; release the hidden surfaces straight away
            }

            if (!PageRenderer || !PageRenderer.VghLantern__DocPreview__PageRenderer__Render) return;

            // The render hands back whether it left a bake running. If it did, that bake
            // owns the rest of the wait and closes the overlay when the finished pack is
            // painted. If it did not, this was the whole wait and it ends here.
            var isBaking  =  PageRenderer.VghLantern__DocPreview__PageRenderer__Render();
            if (isBaking) isOverlayUp  =  false;                               // <-- Handed over; the bake closes it
        } catch (previewError) {
            previewFailed  =  true;
            throw previewError;
        } finally {
            // A curtain left up is worse than any error underneath it: the mode would be
            // unusable rather than merely wrong.
            if (isOverlayUp) Overlay.VghLantern__DocPreview__ProgressOverlay__Close({ IsError : previewFailed });
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Render Component Index Mode
    // ------------------------------------------------------------
    function VghLantern__AppCore__RenderComponentIndex() {
        var ComponentIndex  =  window.VghLantern__System__ComponentIndex;
        if (ComponentIndex && ComponentIndex.VghLantern__ComponentIndex__Render) {
            ComponentIndex.VghLantern__ComponentIndex__Render('VghLantern__ComponentIndex__RootContainer');
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Geometry Lifecycle - The Single Solve Trigger
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Solve the Active Lantern and Publish the Result
    // ------------------------------------------------------------
    // This is the ONLY place the solver is invoked in response to state change.
    // Both environments read the published result, so they can never disagree.
    function VghLantern__AppCore__SolveActiveLantern() {
        var StateManager    =  window.VghLantern__AppCore__StateManager;
        var SkeletonSolver  =  window.VghLantern__Geometry__SkeletonSolver;
        var GlazeBarLayout  =  window.VghLantern__Geometry__GlazeBarLayout;
        if (!StateManager || !SkeletonSolver) return;

        var lantern  =  StateManager.VghLantern__StateManager__GetCurrentLantern();
        if (!lantern) {
            StateManager.VghLantern__StateManager__SetSolvedGeometry(null, null);
            return;
        }

        var skeleton  =  SkeletonSolver.VghLantern__SkeletonSolver__Solve(lantern);
        var barSet    =  (skeleton && GlazeBarLayout)
            ? GlazeBarLayout.VghLantern__GlazeBarLayout__Layout(skeleton, lantern)
            : null;

        StateManager.VghLantern__StateManager__SetSolvedGeometry(skeleton, barSet);
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Geometry Lifecycle Hooks
    // ------------------------------------------------------------
    function VghLantern__AppCore__InitGeometryLifecycle() {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        if (!StateManager) return;

        StateManager.VghLantern__StateManager__On('lanternSelected', function() {
            VghLantern__AppCore__SolveActiveLantern();
        });

        StateManager.VghLantern__StateManager__On('lanternUpdated', function() {
            VghLantern__AppCore__SolveActiveLantern();
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Project Lifecycle and Autosave
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Persist Current Project to Disk
    // ------------------------------------------------------------
    function VghLantern__AppCore__AutosaveCurrentProject(updateSource) {
        var ProjectFileManager  =  window.VghLantern__AppData__ProjectFileManager;
        var StateManager        =  window.VghLantern__AppCore__StateManager;
        if (!ProjectFileManager || !StateManager) return;

        var state  =  StateManager.VghLantern__StateManager__GetState();
        if (state.currentProject) {
            ProjectFileManager.VghLantern__ProjectFileManager__SaveProject(state.currentProject, updateSource || 'autosave:unknown');
        }
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Schedule Debounced Project Autosave
    // ------------------------------------------------------------
    function VghLantern__AppCore__ScheduleAutosaveCurrentProject(updateSource) {
        VghLantern__AppCore__LastAutosaveSource  =  updateSource || 'autosave:unknown';

        if (VghLantern__AppCore__AutosaveTimerId) {
            clearTimeout(VghLantern__AppCore__AutosaveTimerId);
        }

        VghLantern__AppCore__AutosaveTimerId  =  setTimeout(function() {
            var sourceToPersist  =  VghLantern__AppCore__LastAutosaveSource;
            VghLantern__AppCore__AutosaveTimerId  =  null;
            VghLantern__AppCore__AutosaveCurrentProject(sourceToPersist);
        }, VghLantern__AppCore__AutosaveDebounceMs);
    }
    // ------------------------------------------------------------


    // FUNCTION | Wire Shared Live Update Modal Hooks (Never Auto-Reload Unasked)
    // ------------------------------------------------------------
    // Always let the Vale Live Update modal ask before reloading an open design,
    // and flush any pending row notes, job notes, debounced autosaves, and
    // in-flight server writes before window.location.reload() runs.
    function VghLantern__AppCore__InitAppUpdateHooks() {
        window.ValeAppUpdate__CanReload = function() {
            return false;
        };

        window.ValeAppUpdate__GetCurrentVersion = function() {
            var StateManager  =  window.VghLantern__AppCore__StateManager;
            var appConfig     =  StateManager ? StateManager.VghLantern__StateManager__GetAppConfig() : null;
            var appSection    =  (appConfig && appConfig['VghLantern__Application__Config']) || {};
            return String(appSection['VghLantern__Application__Config__AppVersion'] || '').trim();
        };

        window.ValeAppUpdate__BeforeReload = function() {
            var SpecSection  =  window.VghLantern__Specification__SectionManager;
            if (SpecSection && SpecSection.VghLantern__Specification__SectionManager__OnModeExit) {
                try { SpecSection.VghLantern__Specification__SectionManager__OnModeExit(); }
                catch (e) { /* non-fatal */ }
            }

            var JobNotes  =  window.VghLantern__Specification__JobNotes;
            if (JobNotes && JobNotes.VghLantern__Specification__JobNotes__Flush) {
                try { JobNotes.VghLantern__Specification__JobNotes__Flush(); }
                catch (e) { /* non-fatal */ }
            }

            if (VghLantern__AppCore__AutosaveTimerId) {
                clearTimeout(VghLantern__AppCore__AutosaveTimerId);
                VghLantern__AppCore__AutosaveTimerId  =  null;
                VghLantern__AppCore__AutosaveCurrentProject('autosave:beforeAppUpdateReload');
            }

            var ProjectFileManager  =  window.VghLantern__AppData__ProjectFileManager;
            if (ProjectFileManager && ProjectFileManager.VghLantern__ProjectFileManager__FlushPendingSaves) {
                return ProjectFileManager.VghLantern__ProjectFileManager__FlushPendingSaves();
            }
            return Promise.resolve({ ok: true });
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Initialize Project Lifecycle - Nav Tab Gating and Autosave Hooks
    // ------------------------------------------------------------
    function VghLantern__AppCore__InitProjectLifecycle() {
        VghLantern__AppCore__InitAppUpdateHooks();

        var StateManager  =  window.VghLantern__AppCore__StateManager;
        if (!StateManager) return;

        StateManager.VghLantern__StateManager__On('projectChanged', function(projectData) {
            VghLantern__AppCore__UpdateNavTabStates(projectData);
        });

        StateManager.VghLantern__StateManager__On('lanternUpdated', function() {
            VghLantern__AppCore__ScheduleAutosaveCurrentProject('autosave:lanternUpdated'); // <-- Batch rapid slider edits into a single write
        });

        StateManager.VghLantern__StateManager__On('dirtyStateChanged', function(isDirty) {
            if (isDirty) {
                VghLantern__AppCore__ScheduleAutosaveCurrentProject('autosave:dirtyStateChanged'); // <-- Persist MarkDirty paths (job notes, spec sections)
            }
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Enable or Disable Navigation Tabs Based on Project State
    // ------------------------------------------------------------
    function VghLantern__AppCore__UpdateNavTabStates(projectData) {
        var hasProject  =  !!projectData;
        var tabs        =  document.querySelectorAll('.VghLantern__App__NavTab');

        for (var i = 0; i < tabs.length; i++) {
            var tab   =  tabs[i];
            var mode  =  tab.dataset.mode;

            if (mode === 'DocManagement' || mode === 'ComponentIndex') continue;  // <-- Always reachable, project or not

            if (hasProject) {
                tab.classList.remove('VghLantern__App__NavTab--disabled');
            } else {
                tab.classList.add('VghLantern__App__NavTab--disabled');
            }
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Boot
// -----------------------------------------------------------------------------

    // BOOT | Run Init When DOM is Ready
    // ------------------------------------------------------------
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', VghLantern__AppCore__InitApp);
    } else {
        void VghLantern__AppCore__InitApp();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================
