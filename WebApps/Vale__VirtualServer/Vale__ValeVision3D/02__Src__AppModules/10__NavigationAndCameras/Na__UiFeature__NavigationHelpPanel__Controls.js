// =============================================================================
// VALEVISION3D - NAVIGATION HELP PANEL CONTROLS
// =============================================================================
//
// FILE       : Na__UiFeature__NavigationHelpPanel__Controls.js
// NAMESPACE  : Na__UiFeature
// MODULE     : Navigation Help Panel Controls
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Floating help panel explaining how to navigate the 3D model
// CREATED    : 10-Jun-2026
//
// DESCRIPTION:
// - Manages the navigation help pop-up panel triggered by the Help button
//   on the floating navigation toolbar.
// - The panel markup lives in index.html (#naNavHelpPanel) following the
//   established stable-element-ID pattern; this module owns its behaviour.
// - Closes via the close button, clicking the backdrop, or pressing Escape.
// - Walk and Fly instruction sections show only when those modes are
//   enabled for the current model (project.json Navmode__EnabledModes),
//   keeping the instructions relevant to what the user can actually do.
// - Keyboard Shortcuts section is populated dynamically from
//   Na__Hotkeys__3dModelTab__.json so the panel stays in sync
//   with the dictionary without any manual HTML edits.
// - Entries with Na__Hotkey__Advanced: true go into a collapsed
//   "Advanced Hotkeys" sub-dropdown under Keyboard Shortcuts.
// - Each mode section contains PC / Touchscreen sub-dropdowns
//   (data-nav-help-device="pc"|"touch"); the one matching the active device
//   unfolds by default and the other folds shut, both stay clickable.
// - The Interactive Features section shows only when the model has doors or
//   openable cupboards and drawers (the door system's 'na-door-registry-changed',
//   or <html data-na-door-count> when the panel opens); its Walk and Fly rows only
//   when one of those modes is on, its door rows only with doors, and its
//   Cupboards and Drawers row only with fixtures (<html data-na-fixture-count>).
//
// INTEGRATION:
// - Call Na__UiFeature__InitializeNavigationHelpPanel({ isTouchDevice,
//   walkEnabled, flyEnabled }) from index.html, passing the
//   Na__Device__UseTouchControls flag and the current navigation mode flags.
//   Walk / Fly default to shown when the flags are omitted; the
//   'na-navigation-modes-loaded' event hides them again if the project
//   explicitly disables a mode.
// - Pass Na__UiFeature__OpenNavigationHelpPanel as the toolbar's openHelp
//   callback.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 1.4.4 (v2.99.24)
// - A help row that names Na__Hotkey__ToolKey (the drawing markup and
//   vegetation rows) shows that tool key's keys from the 3D Model tab file's
//   ToolKeysDictionary (Na__ModelKeys__LabelsOf), so a key edited there shows
//   here too: the rows carry no key of their own any more. The file is handed
//   to Na__AppUtils__ModelTabKeys__ as it is read.
//
// 01-Dec-2026 - Version 1.4.3 (v2.99.23, from TrueVision3D 1.2.0, v2.190.11)
// - Interactive Features shows for openable cupboards and drawers too
//   (fixtures: the door system's count includes them). Its door rows
//   ([data-na-nav-help-doors]) show only when the model has doors, and the
//   Cupboards and Drawers row ([data-na-nav-help-fixtures]) only when it has
//   fixtures (<html data-na-fixture-count>, the event's detail.fixtures). One
//   function decides every marked row from the three facts, so the Walk and
//   Fly rule and the door rule never undo each other.
//
// 30-Nov-2026 - Version 1.4.2 (v2.99.19, from TrueVision3D 1.1.0, v2.190.6)
// - Interactive Features: a section on opening and closing doors (hover or tap,
//   click in Orbit, double-click or double-tap, walking past), PC and touch rows
//   like the mode sections, shown when the model has doors. Its Walk and Fly
//   rows ([data-na-nav-help-freemode]) follow the model's enabled modes. No
//   right-click row: ValeVision has no menu on the model (TrueVision's has).
//
// 01-Oct-2026 - Version 1.4.1 (hotkey file names, v2.71.1)
// - Reads the Keyboard Shortcuts rows from the 3D tab's hotkey file under
//   TrueVision's per-tab name, 02__AppData/Na__Hotkeys__3dModelTab__.json.
//   The dictionary's content, root key and rows are unchanged.
//
// 30-Jul-2026 - Version 1.4.0
// - Advanced Hotkeys collapsible sub-section under Keyboard Shortcuts;
//   dictionary entries flagged Na__Hotkey__Advanced: true render there.
//
// 28-Jul-2026 - Version 1.3.0
// - PC / Touchscreen device sub-dropdowns: instructions per mode are now
//   split per input device, auto-unfolded to match the detected device.
//
// 25-Jun-2026 - Version 1.2.0
// - Keyboard Shortcuts section added; rows populated from the hotkey
//   dictionary JSON so the panel stays in sync automatically.
//
// 10-Jun-2026 - Version 1.1.0
// - Collapsible sections: each mode section now has a fold/unfold toggle.
// - Section headers display matching toolbar icons (Orbit/Walk/Fly/ResetView).
// - Modal scaled 25% larger for improved readability.
//
// 10-Jun-2026 - Version 1.0.0
// - Initial implementation as part of the floating navigation toolbar.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Tool Keys, for the Help Rows That Name One
    // ------------------------------------------------------------
    // @delegate: ../03__AppUtils/Na__AppUtils__ModelTabKeys__.js
    // ------------------------------------------------------------
    import { Na__ModelKeys__ApplyConfig, Na__ModelKeys__LabelsOf } from '../03__AppUtils/Na__AppUtils__ModelTabKeys__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Element IDs
    // ------------------------------------------------------------
    const Na__NavHelp__PanelId               = 'naNavHelpPanel';                  // <-- Modal overlay container
    const Na__NavHelp__BackdropId            = 'naNavHelpBackdrop';               // <-- Click-outside-to-close backdrop
    const Na__NavHelp__CloseBtnId            = 'naNavHelpCloseBtn';               // <-- Close (X) button
    const Na__NavHelp__WalkSectionId         = 'naNavHelpWalkSection';            // <-- Walk instructions section
    const Na__NavHelp__FlySectionId          = 'naNavHelpFlySection';             // <-- Fly instructions section
    const Na__NavHelp__HotkeyListId          = 'naNavHelpHotkeysList';            // <-- Standard keyboard shortcut rows
    const Na__NavHelp__AdvancedSectionId     = 'naNavHelpAdvancedHotkeysSection'; // <-- Advanced hotkeys fold-out
    const Na__NavHelp__AdvancedHotkeyListId  = 'naNavHelpAdvancedHotkeysList';    // <-- Advanced keyboard shortcut rows
    const Na__NavHelp__InteractiveSectionId  = 'naNavHelpInteractiveSection';     // <-- Interactive Features (doors) section
    const Na__NavHelp__FreeModeRowSelector   = '[data-na-nav-help-freemode]';     // <-- Rows about Walk and Fly only
    const Na__NavHelp__MarkedRowSelector     = '[data-na-nav-help-freemode], [data-na-nav-help-doors], [data-na-nav-help-fixtures]';   // <-- v1.4.3: rows this module shows and hides
    // ------------------------------------------------------------

    // MODULE STATE | What the Marked Rows Depend On (v1.4.3)
    // ------------------------------------------------------------
    const Na__NavHelp__RowFacts = { freeMode : true, doors : 0, fixtures : 0 };   // <-- freeMode true until the project's modes are known, as before
    // ------------------------------------------------------------

    // MODULE CONSTANTS | Hotkey Dictionary Path
    // ------------------------------------------------------------
    const Na__NavHelp__HotkeyDictPath = '02__Src__AppModules/02__AppData/Na__Hotkeys__3dModelTab__.json'; // <-- Source JSON for keyboard shortcut rows
    // ------------------------------------------------------------

    // MODULE CONSTANTS | CSS Classes
    // ------------------------------------------------------------
    const Na__NavHelp__OpenClass         = 'na-nav-help--open';        // <-- Visible state class
    const Na__NavHelp__CollapsedClass    = 'na-nav-help__section--collapsed';     // <-- Folded section state
    const Na__NavHelp__SubCollapsedClass = 'na-nav-help__subsection--collapsed';  // <-- Folded device sub-dropdown state
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Open and Close Behaviour
// -----------------------------------------------------------------------------

    // FUNCTION | Open the Navigation Help Panel
    // ------------------------------------------------------------
    function Na__UiFeature__OpenNavigationHelpPanel() {
        const panel = document.getElementById(Na__NavHelp__PanelId);
        if (!panel) return;
        Na__NavHelp__RevealInteractiveSection(Number(document.documentElement.dataset.naDoorCount || 0));  // <-- Doors counted before this panel was ready
        panel.classList.add(Na__NavHelp__OpenClass);                         // <-- Reveal modal overlay
        panel.setAttribute('aria-hidden', 'false');
    }
    // ------------------------------------------------------------


    // FUNCTION | Close the Navigation Help Panel
    // ------------------------------------------------------------
    function Na__UiFeature__CloseNavigationHelpPanel() {
        const panel = document.getElementById(Na__NavHelp__PanelId);
        if (!panel) return;
        panel.classList.remove(Na__NavHelp__OpenClass);                      // <-- Hide modal overlay
        panel.setAttribute('aria-hidden', 'true');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Is the Help Panel Currently Open?
    // ------------------------------------------------------------
    function Na__NavHelp__IsOpen() {
        const panel = document.getElementById(Na__NavHelp__PanelId);
        return Boolean(panel && panel.classList.contains(Na__NavHelp__OpenClass));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Section Fold / Unfold
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Toggle One Section Between Open and Collapsed
    // ------------------------------------------------------------
    function Na__NavHelp__ToggleSection(sectionEl) {
        const isCollapsed = sectionEl.classList.contains(Na__NavHelp__CollapsedClass);
        const headerBtn   = sectionEl.querySelector('[data-nav-help-section]');

        sectionEl.classList.toggle(Na__NavHelp__CollapsedClass, !isCollapsed);         // <-- Flip collapsed state
        if (headerBtn) headerBtn.setAttribute('aria-expanded', isCollapsed ? 'true' : 'false');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Toggle One Device Sub-Dropdown Between Open and Collapsed
    // ------------------------------------------------------------
    function Na__NavHelp__ToggleSubsection(subsectionEl) {
        const isCollapsed = subsectionEl.classList.contains(Na__NavHelp__SubCollapsedClass);
        const headerBtn   = subsectionEl.querySelector('[data-nav-help-subsection]');

        subsectionEl.classList.toggle(Na__NavHelp__SubCollapsedClass, !isCollapsed);   // <-- Flip collapsed state
        if (headerBtn) headerBtn.setAttribute('aria-expanded', isCollapsed ? 'true' : 'false');
    }
    // ------------------------------------------------------------


    // FUNCTION | Wire Click Handlers onto All Collapsible Section Headers
    // ------------------------------------------------------------
    function Na__NavHelp__InitializeSectionToggles() {
        const content = document.getElementById(Na__NavHelp__PanelId);
        if (!content) return;

        const headers = content.querySelectorAll('[data-nav-help-section]');
        headers.forEach((header) => {
            header.addEventListener('click', () => {
                const section = header.closest('.na-nav-help__section');    // <-- Get parent section element
                if (section) Na__NavHelp__ToggleSection(section);
            });
        });

        const subHeaders = content.querySelectorAll('[data-nav-help-subsection]');
        subHeaders.forEach((header) => {
            header.addEventListener('click', (event) => {
                event.stopPropagation();                                    // <-- Keep parent section header untouched
                const subsection = header.closest('.na-nav-help__subsection'); // <-- Get parent sub-dropdown element
                if (subsection) Na__NavHelp__ToggleSubsection(subsection);
            });
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Fold Device Sub-Dropdowns to Match the Active Device
    // ------------------------------------------------------------
    // PC users see the mouse/keyboard instructions unfolded and the touch
    // instructions folded away; touch users get the reverse. Both remain
    // clickable so either set can still be read on any device.
    function Na__NavHelp__ApplyDeviceDefaults(isTouchDevice) {
        const content = document.getElementById(Na__NavHelp__PanelId);
        if (!content) return;

        const activeDevice = isTouchDevice ? 'touch' : 'pc';
        const subsections  = content.querySelectorAll('[data-nav-help-device]');

        subsections.forEach((subsection) => {
            const matchesDevice = subsection.getAttribute('data-nav-help-device') === activeDevice;
            const headerBtn     = subsection.querySelector('[data-nav-help-subsection]');

            subsection.classList.toggle(Na__NavHelp__SubCollapsedClass, !matchesDevice);   // <-- Fold the other device's list
            if (headerBtn) headerBtn.setAttribute('aria-expanded', matchesDevice ? 'true' : 'false');
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Mode Section Visibility
// -----------------------------------------------------------------------------

    // FUNCTION | Show or Hide Walk and Fly Instruction Sections
    // ------------------------------------------------------------
    function Na__NavHelp__RevealModeSections(walkEnabled, flyEnabled) {
        const walkSection = document.getElementById(Na__NavHelp__WalkSectionId);
        const flySection  = document.getElementById(Na__NavHelp__FlySectionId);

        if (walkSection) walkSection.style.display = walkEnabled ? '' : 'none';   // <-- Walk instructions only when relevant
        if (flySection)  flySection.style.display  = flyEnabled  ? '' : 'none';   // <-- Fly instructions only when relevant

        Na__NavHelp__RowFacts.freeMode = Boolean(walkEnabled || flyEnabled);        // <-- Double-click doors and walking past: Walk and Fly only
        Na__NavHelp__ApplyRowVisibility();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Show Each Marked Row by the Facts It Depends On (v1.4.3)
    // ------------------------------------------------------------
    // A row may carry several marks (a Walk and Fly row about doors): it shows
    // only when every one of them holds. Unmarked rows are never touched.
    // ------------------------------------------------------------
    function Na__NavHelp__ApplyRowVisibility() {
        const facts = Na__NavHelp__RowFacts;
        const rows  = document.querySelectorAll(Na__NavHelp__MarkedRowSelector.split(',').map((part) => `#${Na__NavHelp__PanelId} ${part.trim()}`).join(', '));
        rows.forEach((row) => {
            let shown = true;
            if (row.hasAttribute('data-na-nav-help-freemode') && !facts.freeMode)    shown = false;
            if (row.hasAttribute('data-na-nav-help-doors')    && !(facts.doors > 0))    shown = false;
            if (row.hasAttribute('data-na-nav-help-fixtures') && !(facts.fixtures > 0)) shown = false;
            row.style.display = shown ? '' : 'none';
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Show the Interactive Features Section When the Model Has Doors or Fixtures
    // ------------------------------------------------------------
    // doorCount is every registered door AND fixture (the registry's count);
    // fixtureCount (v1.4.3) the fixtures among them, read from <html
    // data-na-fixture-count> when not given.
    // ------------------------------------------------------------
    function Na__NavHelp__RevealInteractiveSection(doorCount, fixtureCount) {
        const total    = Number.isFinite(doorCount) && doorCount > 0 ? doorCount : 0;
        const fixtures = Number.isFinite(fixtureCount) ? fixtureCount : Number(document.documentElement.dataset.naFixtureCount || 0);
        Na__NavHelp__RowFacts.fixtures = Number.isFinite(fixtures) && fixtures > 0 ? fixtures : 0;
        Na__NavHelp__RowFacts.doors    = Math.max(0, total - Na__NavHelp__RowFacts.fixtures);

        const section = document.getElementById(Na__NavHelp__InteractiveSectionId);
        if (section) section.style.display = total > 0 ? '' : 'none';
        Na__NavHelp__ApplyRowVisibility();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Keyboard Shortcuts Section - Dynamic Population
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Format a Key Binding Object Into a Display Label
    // ------------------------------------------------------------
    function Na__NavHelp__PrettyKey(name) {
        return String(name || '')
            .replace('PageUp',   'Page Up')                      // <-- Pretty-print browser key names
            .replace('PageDown', 'Page Down')
            .replace('ArrowUp',    '↑')
            .replace('ArrowDown',  '↓')
            .replace('ArrowLeft',  '←')
            .replace('ArrowRight', '→');
    }

    function Na__NavHelp__FormatKeyLabel(binding) {
        if (binding.Na__Hotkey__ToolKey) {                                // <-- A help row: its keys are the tool key's
            return String(binding.Na__Hotkey__ToolKey).split(',')
                .map((name) => name.trim()).filter(Boolean)
                .reduce((all, name) => all.concat(Na__ModelKeys__LabelsOf(name)), [])
                .map(Na__NavHelp__PrettyKey)
                .join(' / ');
        }
        const parts = [];
        if (binding.Na__Hotkey__CtrlKey)  parts.push('Ctrl');    // <-- Ctrl modifier
        if (binding.Na__Hotkey__AltKey)   parts.push('Alt');     // <-- Alt modifier
        if (binding.Na__Hotkey__ShiftKey) parts.push('Shift');   // <-- Shift modifier

        const keyName = binding.Na__Hotkey__Key
            .replace('PageUp',   'Page Up')                      // <-- Pretty-print browser key names
            .replace('PageDown', 'Page Down')
            .replace('ArrowUp',    '↑')
            .replace('ArrowDown',  '↓')
            .replace('ArrowLeft',  '←')
            .replace('ArrowRight', '→');

        parts.push(keyName);
        return parts.join(' + ');                                 // <-- e.g. "Alt + Shift + W" or "Page Up"
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build a Single Row Element for a Hotkey Binding
    // ------------------------------------------------------------
    function Na__NavHelp__BuildHotkeyRow(binding) {
        const row   = document.createElement('div');
        const key   = document.createElement('span');
        const desc  = document.createElement('span');

        row.className  = 'na-nav-help__row';
        key.className  = 'na-nav-help__key';
        desc.className = 'na-nav-help__desc';

        key.textContent  = Na__NavHelp__FormatKeyLabel(binding);          // <-- Formatted key combo
        desc.textContent = binding.Na__Hotkey__Description;               // <-- Description from dictionary

        row.appendChild(key);
        row.appendChild(desc);
        return row;
    }
    // ------------------------------------------------------------


    // FUNCTION | Fetch Dictionary and Inject Keyboard Shortcut Rows
    // ------------------------------------------------------------
    function Na__NavHelp__PopulateHotkeySection() {
        const standardContainer = document.getElementById(Na__NavHelp__HotkeyListId);
        const advancedContainer = document.getElementById(Na__NavHelp__AdvancedHotkeyListId);
        const advancedSection   = document.getElementById(Na__NavHelp__AdvancedSectionId);
        if (!standardContainer) return;                                          // <-- Guard: section not in DOM

        fetch(Na__NavHelp__HotkeyDictPath)
            .then(response => {
                if (!response.ok) throw new Error(`NavHelp: Failed to load hotkey dictionary (${response.status})`); // <-- HTTP guard
                return response.json();
            })
            .then(data => {
                Na__ModelKeys__ApplyConfig(data);                                 // <-- The held and tool keys, for the help rows that name one
                const bindings         = data.Na__ValeVision__HotkeysDictionary || [];
                const standardBindings = bindings.filter(binding => binding.Na__Hotkey__Advanced !== true); // <-- Everyday shortcuts
                const advancedBindings = bindings.filter(binding => binding.Na__Hotkey__Advanced === true);  // <-- Advanced fold-out

                standardBindings.forEach(binding => {
                    standardContainer.appendChild(Na__NavHelp__BuildHotkeyRow(binding)); // <-- Standard list
                });

                if (advancedContainer && advancedSection && advancedBindings.length > 0) {
                    advancedBindings.forEach(binding => {
                        advancedContainer.appendChild(Na__NavHelp__BuildHotkeyRow(binding)); // <-- Advanced list
                    });
                    advancedSection.style.display = '';                          // <-- Reveal fold-out when entries exist
                }
            })
            .catch(err => {
                console.warn('[ValeVision3D] NavHelpPanel: Could not load hotkey dictionary -', err); // <-- Graceful failure
            });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize Navigation Help Panel
    // ------------------------------------------------------------
    function Na__UiFeature__InitializeNavigationHelpPanel(options) {
        const closeBtn      = document.getElementById(Na__NavHelp__CloseBtnId);
        const backdrop      = document.getElementById(Na__NavHelp__BackdropId);
        const isTouchDevice = Boolean(options && options.isTouchDevice);             // <-- Device flag from index.html detection
        const walkEnabled   = !options || options.walkEnabled !== false;             // <-- Walk instructions shown unless explicitly off
        const flyEnabled    = !options || options.flyEnabled  !== false;             // <-- Fly instructions shown unless explicitly off

        if (closeBtn) closeBtn.addEventListener('click', Na__UiFeature__CloseNavigationHelpPanel);   // <-- Close (X) button
        if (backdrop) backdrop.addEventListener('click', Na__UiFeature__CloseNavigationHelpPanel);   // <-- Click outside to close

        Na__NavHelp__InitializeSectionToggles();                                     // <-- Wire fold/unfold on all section + subsection headers
        Na__NavHelp__ApplyDeviceDefaults(isTouchDevice);                             // <-- Unfold the sub-dropdowns matching this device
        Na__NavHelp__PopulateHotkeySection();                                        // <-- Inject keyboard shortcut rows from dictionary JSON
        Na__NavHelp__RevealModeSections(walkEnabled, flyEnabled);                    // <-- Initial visibility (refined by the load event below)

        // CLOSE ON ESCAPE KEY (only while open — leaves other Escape handlers untouched)
        window.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && Na__NavHelp__IsOpen()) {
                Na__UiFeature__CloseNavigationHelpPanel();
            }
        });

        // SHOW WALK/FLY SECTIONS ONCE PROJECT MODES ARE KNOWN (async load)
        window.addEventListener('na-navigation-modes-loaded', (event) => {
            const modes = event.detail && event.detail.enabledModes;
            if (!modes) return;
            Na__NavHelp__RevealModeSections(
                modes.Navmode__EnabledModes__Walk !== false,                 // <-- Walk enabled unless project.json says false
                modes.Navmode__EnabledModes__Fly  !== false                  // <-- Fly enabled unless project.json says false
            );
        }, { once: true });

        // SHOW INTERACTIVE FEATURES WHEN THE MODEL HAS DOORS OR FIXTURES (every scan: a design phase may have none)
        window.addEventListener('na-door-registry-changed', (event) => {
            const count    = event.detail && Number(event.detail.count);
            const fixtures = event.detail && Number(event.detail.fixtures);
            Na__NavHelp__RevealInteractiveSection(Number.isFinite(count) ? count : 0, Number.isFinite(fixtures) ? fixtures : undefined);
        });
        Na__NavHelp__RevealInteractiveSection(Number(document.documentElement.dataset.naDoorCount || 0));
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Navigation Help Panel API
    // ------------------------------------------------------------
    export {
        Na__UiFeature__InitializeNavigationHelpPanel,
        Na__UiFeature__OpenNavigationHelpPanel,
        Na__UiFeature__CloseNavigationHelpPanel
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
