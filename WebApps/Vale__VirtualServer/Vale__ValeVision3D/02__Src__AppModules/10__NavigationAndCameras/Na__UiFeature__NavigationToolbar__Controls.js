// =============================================================================
// VALEVISION3D - FLOATING NAVIGATION TOOLBAR CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__NavigationToolbar__Controls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : Navigation Toolbar Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Bottom-centre floating navigation toolbar (Orbit / Walk / Fly / Reset / Help)
// CREATED    : 10-Jun-2026
//
// DESCRIPTION:
// - Manages the always-visible floating navigation toolbar fixed to the
//   bottom centre of the 3D viewer canvas.
// - Navigation is the PRIMARY way users interact with the model, so these
//   controls live in their own pill toolbar rather than being buried in the
//   right-hand Tools & Settings menu (which stays focused on technical and
//   configuration tools).
// - Button order: Orbit | Walk | Fly | Reset View | Help | [Menu].
// - Orbit is always available; Walk and Fly buttons reveal only when enabled
//   for the current model (project.json Navmode__EnabledModes).
// - Enforces Walk/Fly mutual exclusivity via direct handoff hints so switching
//   between Walk and Fly never routes through an intermediate Orbit snap.
// - Na__NavToolbar__SetActiveMode is the single UI entry point for active
//   mode highlighting and triggers the secondary confirmation pill
//   ("You are now in Walk mode" / Fly / Orbit) whenever the mode changes.
// - Reset View exits Walk/Fly (return-to-orbit) then restores the canonical
//   project.json start state via Na__Camera__ProjectStartState.js.
//
// INTEGRATION:
// - Call Na__UiFeature__InitializeNavigationToolbar(options) from index.html.
// - options: { walkEnabled, flyEnabled, toggleWalk, toggleFly, openHelp }
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 30-Nov-2026 - Version 1.1.1 (v2.99.18)
// - Wired Na__NavModeToast__Show / Hide into SetActiveMode and
//   SetHiddenForDrawing, routed Walk <-> Fly switches through direct 'handoff'
//   hints instead of 'silent-off' Orbit snaps, and added inPlace / preservePose
//   / silent options on Set*Mode for programmatic scene and video transitions.
//   Ported in lockstep from TrueVision3D v2.190.2.
//
// 16-Sep-2026 - Views Button Retired & Mobile Menu Swap
// - Removed the Views button and added mobile-only Menu hamburger swap.
//
// 09-Sep-2026 - Drawing mode visibility (port Phase 2)
// - Hides the pill from the start of a floor plan or elevation transition.
//
// 28-Jul-2026 - Version 1.1.0
// - Idle fade: toolbar idles at 50% opacity with no shadow, plus FlashWake()
//   for hotkey mode changes.
//
// 10-Jun-2026 - Version 1.0.0
// - Initial implementation.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | Camera Project Start State (Reset View)
    // ------------------------------------------------------------
    import { Na__CameraStartState__ResetView } from './Na__Camera__ProjectStartState.js';
    // ------------------------------------------------------------

    // MODULE IMPORTS | Navigation Mode Confirmation Banner
    // ------------------------------------------------------------
    import {
        Na__NavModeToast__Show,
        Na__NavModeToast__Hide
    } from './Na__UiFeature__NavigationModeToast__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Element IDs
    // ------------------------------------------------------------
    const Na__NavToolbar__OrbitBtnId   = 'naNavToolbarOrbitBtn';    // <-- Orbit mode button
    const Na__NavToolbar__WalkBtnId    = 'naNavToolbarWalkBtn';     // <-- Walk mode button
    const Na__NavToolbar__FlyBtnId     = 'naNavToolbarFlyBtn';      // <-- Fly mode button
    const Na__NavToolbar__ResetBtnId   = 'naNavToolbarResetBtn';    // <-- Reset view button
    const Na__NavToolbar__HelpBtnId    = 'naNavToolbarHelpBtn';     // <-- Help panel button
    const Na__NavToolbar__MenuBtnId    = 'naNavToolbarMenuBtn';     // <-- Mobile hamburger (swaps in the Tools & Settings menu)
    const Na__NavToolbar__ToolsMenuId  = 'naToolsMenu';             // <-- Tools & Settings <details> element
    // ------------------------------------------------------------

    // MODULE CONSTANTS | CSS Classes and Events
    // ------------------------------------------------------------
    const Na__NavToolbar__ContainerId          = 'naNavToolbar';                // <-- Toolbar pill container
    const Na__NavToolbar__ActiveClass          = 'na-nav-toolbar__btn--active'; // <-- Pale blue active highlight
    const Na__NavToolbar__WakeClass            = 'na-nav-toolbar--wake';        // <-- Short-lived opaque flash (hotkey mode changes)
    const Na__NavToolbar__MobileToolsOpenClass = 'na-mobile-tools-open';        // <-- Body class: toolbar swapped out for the Tools menu
    const NA__NAV_MODE_CHANGED_EVENT           = 'na-navigation-mode-changed';  // <-- Dispatched on every mode change
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Wake Flash Tuning
    // ------------------------------------------------------------
    const Na__NavToolbar__WakeFlashMs = 1000;                                   // <-- How long a hotkey wake stays opaque before fading back
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    // MODULE VARIABLES | Runtime References
    // ------------------------------------------------------------
    let Na__NavToolbar__ToggleWalkFn    = null;     // <-- Walk mode toggle wrapper (mutual exclusivity hints)
    let Na__NavToolbar__ToggleFlyFn     = null;     // <-- Fly mode toggle wrapper (mutual exclusivity hints)
    let Na__NavToolbar__OpenHelpFn      = null;     // <-- Help panel open callback
    let Na__NavToolbar__ActiveMode      = 'orbit';  // <-- Currently active mode ('orbit' | 'walk' | 'fly')
    let Na__NavToolbar__WakeTimerHandle = null;     // <-- Pending wake-flash timeout (or null)
    let Na__NavToolbar__WakeEnabled     = false;    // <-- False during boot so init does not flash the toolbar
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Hotkey Wake Flash
// -----------------------------------------------------------------------------

    // FUNCTION | Briefly Wake the Toolbar so a Mode Change is Visible
    // ------------------------------------------------------------
    function Na__NavToolbar__FlashWake() {
        if (!Na__NavToolbar__WakeEnabled) return;                            // <-- Stay faded during boot

        const toolbar = document.getElementById(Na__NavToolbar__ContainerId);
        if (!toolbar) return;

        toolbar.classList.add(Na__NavToolbar__WakeClass);                    // <-- Opaque + shadow via CSS

        if (Na__NavToolbar__WakeTimerHandle !== null) {
            clearTimeout(Na__NavToolbar__WakeTimerHandle);                   // <-- Restart any pending flash
        }

        Na__NavToolbar__WakeTimerHandle = setTimeout(() => {
            Na__NavToolbar__WakeTimerHandle = null;
            toolbar.classList.remove(Na__NavToolbar__WakeClass);             // <-- Fade back to idle (0.3s CSS)
        }, Na__NavToolbar__WakeFlashMs);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Active Mode Display
// -----------------------------------------------------------------------------

    // FUNCTION | Update Active Mode Highlight and Confirmation Banner
    // ------------------------------------------------------------
    // options.silent     {boolean} - skip wake flash and mode toast (intermediate programmatic release)
    // options.forceToast {boolean} - show mode toast even when ActiveMode already matches (post-flight Orbit arrival)
    // ------------------------------------------------------------
    function Na__NavToolbar__SetActiveMode(activeMode, options = {}) {
        const prevMode   = Na__NavToolbar__ActiveMode;
        const isSilent   = Boolean(options && options.silent === true);
        const forceToast = Boolean(options && options.forceToast === true);

        Na__NavToolbar__ActiveMode = activeMode;

        const setActive = (btnId, isActive) => {
            const btn = document.getElementById(btnId);
            if (!btn) return;
            btn.classList.toggle(Na__NavToolbar__ActiveClass, isActive);     // <-- Pale blue highlight on active mode
            btn.setAttribute('aria-pressed', String(isActive));
        };

        setActive(Na__NavToolbar__OrbitBtnId, activeMode === 'orbit');
        setActive(Na__NavToolbar__WalkBtnId,  activeMode === 'walk');
        setActive(Na__NavToolbar__FlyBtnId,   activeMode === 'fly');

        if (!isSilent) {
            Na__NavToolbar__FlashWake();                                     // <-- Brief wake so hotkey mode changes are visible
            if (Na__NavToolbar__WakeEnabled && (activeMode !== prevMode || forceToast)) {
                Na__NavModeToast__Show(activeMode);                          // <-- Secondary visual confirmation pill
            }
        }

        window.dispatchEvent(new CustomEvent(NA__NAV_MODE_CHANGED_EVENT, {
            detail: { mode: activeMode }                                     // <-- Notify other modules of the mode change
        }));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Get Currently Active Navigation Mode
    // ------------------------------------------------------------
    function Na__NavToolbar__GetActiveMode() {
        return Na__NavToolbar__ActiveMode;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Walk and Fly Button Visibility
// -----------------------------------------------------------------------------

    // FUNCTION | Reveal or Hide Walk and Fly Buttons Based on Enabled Flags
    // ------------------------------------------------------------
    function Na__UiFeature__RevealNavigationToolbarModes(walkEnabled, flyEnabled) {
        const walkBtn = document.getElementById(Na__NavToolbar__WalkBtnId);
        const flyBtn  = document.getElementById(Na__NavToolbar__FlyBtnId);

        if (walkBtn) walkBtn.style.display = walkEnabled ? '' : 'none';      // <-- Show Walk button only if enabled
        if (flyBtn)  flyBtn.style.display  = flyEnabled  ? '' : 'none';      // <-- Show Fly button only if enabled
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Button Click Handlers
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Return to Orbit Mode from Any Active Mode
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleOrbitClick() {
        if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn('return-to-orbit');  // <-- Exit walk if active
        if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn('return-to-orbit');   // <-- Exit fly if active
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Toggle Walk Mode (Direct Handoff From Fly When Active)
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleWalkClick() {
        if (Na__NavToolbar__ActiveMode === 'fly') {
            if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn('handoff');       // <-- Release Fly in place, keeping saved Orbit lens
            if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn('from-fly');     // <-- Enter Walk directly from Fly pose
            return;
        }
        if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn('silent-off');        // <-- Defensive guard
        if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn();                   // <-- Standard toggle with UI callbacks
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Toggle Fly Mode (Direct Handoff From Walk When Active)
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleFlyClick() {
        if (Na__NavToolbar__ActiveMode === 'walk') {
            if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn('handoff');      // <-- Release Walk in place, keeping saved Orbit lens
            if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn('from-walk');     // <-- Enter Fly directly from Walk pose
            return;
        }
        if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn('silent-off');       // <-- Defensive guard
        if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn();                    // <-- Standard toggle with UI callbacks
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Reset View to the Project Start State
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleResetClick() {
        Na__NavToolbar__HandleOrbitClick();                                  // <-- Safely return to orbit before restoring state
        Na__CameraStartState__ResetView();                                   // <-- Restore project.json start position/target/FOV
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Open the Navigation Help Panel
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleHelpClick() {
        if (Na__NavToolbar__OpenHelpFn) Na__NavToolbar__OpenHelpFn();        // <-- Delegate to the help panel module
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Swap the Toolbar Out for the Tools & Settings Menu (Mobile)
    // ------------------------------------------------------------
    function Na__NavToolbar__HandleMenuClick() {
        const toolsMenu = document.getElementById(Na__NavToolbar__ToolsMenuId);
        if (!toolsMenu) return;

        document.body.classList.add(Na__NavToolbar__MobileToolsOpenClass);   // <-- Toolbar out, dropdown in (CSS swap)

        const menuBtn = document.getElementById(Na__NavToolbar__MenuBtnId);
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');

        void toolsMenu.offsetWidth;                                          // <-- Commit display change so the open animation runs
        toolsMenu.setAttribute('open', 'open');                              // <-- Drop the regular menu down
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Drawing Mode Visibility (port Phase 2)
// -----------------------------------------------------------------------------

    // FUNCTION | Hide the Pill While a 2D Drawing Owns the Viewport
    // ------------------------------------------------------------
    function Na__NavToolbar__SetHiddenForDrawing(hidden) {
        if (hidden === true) {
            Na__NavModeToast__Hide();
        }
        const container = document.getElementById(Na__NavToolbar__ContainerId);
        if (!container) return;
        container.classList.toggle('na-nav-toolbar--drawing-hidden', hidden === true);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Floating Navigation Toolbar
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeNavigationToolbar({ walkEnabled, flyEnabled, toggleWalk, toggleFly, openHelp } = {}) {
        Na__NavToolbar__ToggleWalkFn = toggleWalk;
        Na__NavToolbar__ToggleFlyFn  = toggleFly;
        Na__NavToolbar__OpenHelpFn   = openHelp;

        // REVEAL/HIDE WALK AND FLY BUTTONS
        Na__UiFeature__RevealNavigationToolbarModes(walkEnabled, flyEnabled);

        // WIRE TOOLBAR BUTTONS
        const wireButton = (btnId, handler) => {
            const btn = document.getElementById(btnId);
            if (btn) btn.addEventListener('click', handler);
        };

        wireButton(Na__NavToolbar__OrbitBtnId, Na__NavToolbar__HandleOrbitClick);
        wireButton(Na__NavToolbar__WalkBtnId,  Na__NavToolbar__HandleWalkClick);
        wireButton(Na__NavToolbar__FlyBtnId,   Na__NavToolbar__HandleFlyClick);
        wireButton(Na__NavToolbar__ResetBtnId, Na__NavToolbar__HandleResetClick);
        wireButton(Na__NavToolbar__HelpBtnId,  Na__NavToolbar__HandleHelpClick);
        wireButton(Na__NavToolbar__MenuBtnId,  Na__NavToolbar__HandleMenuClick);

        // MOBILE MENU SWAP | Folding the Tools menu back up restores the toolbar
        const toolsMenu = document.getElementById(Na__NavToolbar__ToolsMenuId);
        if (toolsMenu) {
            toolsMenu.addEventListener('toggle', () => {
                if (toolsMenu.open) return;                                  // <-- Only act when the menu folds up
                document.body.classList.remove(Na__NavToolbar__MobileToolsOpenClass);
                const menuBtn = document.getElementById(Na__NavToolbar__MenuBtnId);
                if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
            });
        }

        // SET INITIAL ACTIVE STATE (Orbit is the default mode on load; boot never flashes)
        Na__NavToolbar__SetActiveMode('orbit');
        Na__NavToolbar__WakeEnabled = true;                                  // <-- Wake flashes and mode toasts allowed from here on

        // LISTEN FOR PROJECT DATA LOAD EVENT (async - reveals Walk/Fly once modes are known)
        window.addEventListener('na-navigation-modes-loaded', (event) => {
            const modes = event.detail && event.detail.enabledModes;
            if (!modes) return;
            Na__UiFeature__RevealNavigationToolbarModes(
                modes.Navmode__EnabledModes__Walk !== false,
                modes.Navmode__EnabledModes__Fly  !== false
            );
        }, { once: true });

        // HIDE WHILE A 2D DRAWING IS ON SCREEN (or flying to one)
        const Na__NavToolbar__OnDrawingMode = (event) => {
            const detail = event.detail || {};
            Na__NavToolbar__SetHiddenForDrawing(Boolean(detail.state) && detail.state !== 'idle');
        };
        window.addEventListener('na-floorplan-mode-changed', Na__NavToolbar__OnDrawingMode);
        window.addEventListener('na-elevation-mode-changed', Na__NavToolbar__OnDrawingMode);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Hotkey & Programmatic Switch API
// -----------------------------------------------------------------------------

    // FUNCTION | Set Orbit Mode (Public - for hotkey and programmatic dispatch)
    // ------------------------------------------------------------
    function Na__NavToolbar__SetOrbitMode(options) {
        if (options && options.inPlace === true) {
            const hint = (options.silent === true) ? 'in-place-orbit-silent' : 'in-place-orbit';
            if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn(hint);
            if (Na__NavToolbar__ToggleFlyFn)  Na__NavToolbar__ToggleFlyFn(hint);
            return;
        }
        Na__NavToolbar__HandleOrbitClick();
    }
    // ------------------------------------------------------------

    // FUNCTION | Set Walk Mode (Public - for hotkey and programmatic dispatch)
    // ------------------------------------------------------------
    function Na__NavToolbar__SetWalkMode(options) {
        if (options && options.preservePose === true) {
            const hint = (options.silent === true) ? 'preserve-pose-silent' : 'preserve-pose';
            if (Na__NavToolbar__ToggleWalkFn) Na__NavToolbar__ToggleWalkFn(hint);
            return;
        }
        Na__NavToolbar__HandleWalkClick();
    }
    // ------------------------------------------------------------

    // FUNCTION | Set Fly Mode (Public - for hotkey and programmatic dispatch)
    // ------------------------------------------------------------
    function Na__NavToolbar__SetFlyMode(options) {
        if (options && options.preservePose === true) {
            const hint = (options.silent === true) ? 'preserve-pose-silent' : 'preserve-pose';
            if (Na__NavToolbar__ToggleFlyFn) Na__NavToolbar__ToggleFlyFn(hint);
            return;
        }
        Na__NavToolbar__HandleFlyClick();
    }
    // ------------------------------------------------------------

    // FUNCTION | Reset View (Public - for hotkey dispatch)
    // ------------------------------------------------------------
    function Na__NavToolbar__ResetView()    { Na__NavToolbar__HandleResetClick(); }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Navigation Toolbar API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeNavigationToolbar,
        Na__UiFeature__RevealNavigationToolbarModes,
        Na__NavToolbar__SetActiveMode,
        Na__NavToolbar__GetActiveMode,
        Na__NavToolbar__SetOrbitMode,
        Na__NavToolbar__SetWalkMode,
        Na__NavToolbar__SetFlyMode,
        Na__NavToolbar__ResetView,
        NA__NAV_MODE_CHANGED_EVENT
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
