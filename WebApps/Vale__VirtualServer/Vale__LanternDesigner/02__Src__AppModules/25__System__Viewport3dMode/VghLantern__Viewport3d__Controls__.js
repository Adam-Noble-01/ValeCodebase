/* =============================================================================
   VGHLANTERN - DEDICATED 3D VIEWPORT MODE | CONTROLS MENU
   =============================================================================

   FILE       : VghLantern__Viewport3d__Controls__.js
   NAMESPACE  : VghLantern
   MODULE     : System - Viewport3d - Controls
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Build and bind the floating tools menu for the 3D View mode
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - Builds the tools menu that floats over the full-screen 3D canvas: a titled
     card docked to the right of the viewport, holding five collapsible sections.
   - The Measure section (21-Oct-2026) offers the 3D measure tool's two tools,
     its precision and the dimensions taken. The list is repainted in place from
     the tool's reports (SetMeasurements), never by repainting the card, so a row
     clicked mid-measure is never rebuilt out from under the cursor.
   - The Cross Section section (08-Dec-2026, v0.10.12) adds a Cut Position slider
     under the cuts, with a typed box in mm from the lantern's centre, shown only
     while a cut is on. A drag reports every step (OnSectionPosition); the Layout
     coalesces them to one cut a frame. Moved in place by SetSectionPosition,
     never by repainting the card.
   - The Model Display section (08-Dec-2026, v0.10.17) holds a Roof Vents group:
     one Open All Vents / Shut All Vents button and a notice line, shown only
     while the lantern has vents or there is something to say about them. Kept
     in step by SetRoofVents, in place, never by repainting the card.
   - Under it (09-Dec-2026, v0.10.24, D33) the Opening control, folded until
     asked for: the vent it moves (All Vents, or the one last clicked in the
     model), the angle by a slider paired with a typed box, the Detail
     Library runtime's presets and one Open / Shut button. Its words for the
     vents and presets come from the pipeline; it is kept in step in place.
   - Owns no surface and no renderer. It reports user intent back to the Layout
     module through a callback map, so the menu can be rebuilt at will without
     touching the live GL context.
   - Every visible control is gated by the DedicatedViewportMode block of the Env3d
     config, so the menu contents are configuration, not code.
   - Menu position and which sections are open persist per user through
     Viewport3d__MenuDataHandler.

   -----------------------------------------------------------------------------

   WHY IT IS BUILT THIS WAY

   It was a flat stack of six labelled clusters pinned to the top left, and it grew
   past the point a flat stack works: every control in the mode was on screen at
   once, at equal weight, whether or not the reviewer was using it. The clusters are
   now four collapsible sections in a card, on the ValeSpec document menu pattern -
   same header, same rotating caret, same section panel - so the app reads as one
   product and the menu stays legible as more controls arrive.

   Docked RIGHT rather than left, because the model is framed centre-left by the
   camera presets and the reviewer's cursor lives over the model. The setting-out
   key moved to the left as its counterweight.

   WHY THE CALLBACK MAP:
   The menu is markup plus intent. Layout holds the surface handle and decides what
   a preset click actually means. Keeping that split means this module never needs
   to know the pipeline exists, and Layout never needs to parse the DOM.

   -----------------------------------------------------------------------------

   DEVELOPMENT LOG:
   09-Dec-2026 - v0.10.24 - The vent Opening control under the Roof Vents group (D33).
   08-Dec-2026 - v0.10.17 - The Roof Vents group (Open All Vents and the notice).
   08-Dec-2026 - v0.10.12 - The Cut Position slider and typed box under the cuts.

   ============================================================================= */

// =============================================================================
// REGION | Dedicated 3D Viewport Controls Module
// =============================================================================

const VghLantern__Viewport3d__Controls = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | CSS Class Names
    // ------------------------------------------------------------
    const CSS_COLUMN        =  'VghLantern__Viewport3d__MenuColumn';
    const CSS_CARD          =  'VghLantern__Viewport3d__MenuCard';
    const CSS_HEADER        =  'VghLantern__Viewport3d__MenuHeader';
    const CSS_HEADER_LABEL  =  'VghLantern__Viewport3d__MenuHeaderLabel';
    const CSS_DRAG_HANDLE   =  'VghLantern__Viewport3d__MenuDragHandle';
    const CSS_SECTIONS      =  'VghLantern__Viewport3d__MenuSections';
    const CSS_SECTION       =  'VghLantern__Viewport3d__MenuSection';
    const CSS_SECTION_TGL   =  'VghLantern__Viewport3d__MenuSectionToggle';
    const CSS_SECTION_LABEL =  'VghLantern__Viewport3d__MenuSectionLabel';
    const CSS_SECTION_ARROW =  'VghLantern__Viewport3d__MenuSectionArrow';
    const CSS_SECTION_PANEL =  'VghLantern__Viewport3d__MenuSectionPanel';
    const CSS_ICON          =  'VghLantern__Viewport3d__MenuIcon';
    const CSS_ICON_HEADER   =  'VghLantern__Viewport3d__MenuIcon--header';
    const CSS_GROUP         =  'VghLantern__Viewport3d__MenuGroup';
    const CSS_GROUP_LABEL   =  'VghLantern__Viewport3d__MenuGroupLabel';
    const CSS_BTN           =  'VghLantern__Viewport3d__MenuBtn';
    const CSS_BTN_ACTIVE    =  'VghLantern__Viewport3d__MenuBtn--active';
    const CSS_SELECT        =  'VghLantern__Viewport3d__MenuSelect';
    const CSS_READOUT       =  'VghLantern__Viewport3d__MenuReadout';
    const CSS_OPEN          =  'is-open';

    const CSS_BTN_TOOL      =  'VghLantern__Viewport3d__MenuBtn--tool';     // <-- A button with its icon beside its words
    const CSS_BTN_CONFIRM   =  'VghLantern__Viewport3d__MenuBtn--confirm';  // <-- Clear All armed: the second press clears
    const CSS_TOOL_ICON     =  'VghLantern__Viewport3d__MenuToolIcon';
    const CSS_CHOICE_ROW    =  'VghLantern__Viewport3d__MenuChoiceRow';
    const CSS_GROUP_HEAD    =  'VghLantern__Viewport3d__MenuGroupHead';
    const CSS_MEASURE_LIST  =  'VghLantern__Viewport3d__MeasureList';
    const CSS_MEASURE_EMPTY =  'VghLantern__Viewport3d__MeasureEmpty';
    const CSS_ROW           =  'VghLantern__Viewport3d__MeasureRow';
    const CSS_ROW_PICKED    =  'VghLantern__Viewport3d__MeasureRow--selected';
    const CSS_ROW_MAIN      =  'VghLantern__Viewport3d__MeasureRowMain';
    const CSS_ROW_TOP       =  'VghLantern__Viewport3d__MeasureRowTop';
    const CSS_ROW_NUMBER    =  'VghLantern__Viewport3d__MeasureRowNumber';
    const CSS_ROW_VALUE     =  'VghLantern__Viewport3d__MeasureRowValue';
    const CSS_ROW_NOTE      =  'VghLantern__Viewport3d__MeasureRowNote';
    const CSS_ROW_DELETE    =  'VghLantern__Viewport3d__MeasureRowDelete';
    const CSS_AXIS_CHIP     =  'VghLantern__Viewport3d__MeasureAxis';        // <-- + --x | --y | --z | --square | --free
    const CSS_CUT_POSITION  =  'VghLantern__Viewport3d__CutPosition';        // <-- The Cut Position group, hidden while uncut
    const CSS_ROOF_VENTS    =  'VghLantern__Viewport3d__RoofVents';          // <-- The Roof Vents group, hidden with no vents and nothing to say
    const CSS_NOTICE        =  'VghLantern__Viewport3d__MenuNotice';         // <-- One plain line of news under a group's controls
    const CSS_SLIDER_ROW    =  'VghLantern__Viewport3d__MenuSliderRow';
    const CSS_SLIDER        =  'VghLantern__Viewport3d__MenuSlider';
    const CSS_NUMERIC       =  'VghLantern__Viewport3d__MenuNumeric';
    const CSS_UNIT          =  'VghLantern__Viewport3d__MenuUnit';
    const CSS_FOLD          =  'VghLantern__Viewport3d__VentOpeningFold';    // <-- The Opening fold's button
    const CSS_FOLD_VALUE    =  'VghLantern__Viewport3d__VentOpeningValue';   // <-- The angle read out on the fold, folded or not
    const CSS_FOLD_ARROW    =  'VghLantern__Viewport3d__VentOpeningArrow';
    const CSS_OPENING       =  'VghLantern__Viewport3d__VentOpening';        // <-- The panel the fold opens
    const CSS_TARGET_ROW    =  'VghLantern__Viewport3d__VentTargetRow';      // <-- The vent chooser and Open / Shut, side by side
    const CSS_PRESETS       =  'VghLantern__Viewport3d__VentPresets';        // <-- The presets, two by two
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Data Attributes and Action Keys
    // ------------------------------------------------------------
    const ATTR_PRESET        =  'data-vgh-preset';
    const ATTR_ACTION        =  'data-vgh-action';
    const ATTR_LANTERN       =  'data-vgh-lantern-select';
    const ATTR_DISPLAY_MODE  =  'data-vgh-display-mode';
    const ATTR_SECTION_MODE  =  'data-vgh-section-mode';
    const ATTR_ELEMENT_VIEW  =  'data-vgh-element-view';
    const ATTR_MENU_SECTION  =  'data-vgh-menu-section';                      // <-- On the section toggle button
    const ATTR_MENU_PANEL    =  'data-vgh-menu-panel';                        // <-- On the panel the toggle opens
    const ATTR_DRAG_HANDLE   =  'data-vgh-menu-drag';
    const ATTR_MEASURE_TOOL  =  'data-vgh-measure-tool';
    const ATTR_PRECISION     =  'data-vgh-measure-precision';
    const ATTR_MEASURE_DO    =  'data-vgh-measure-action';                    // <-- One of the three actions below
    const ATTR_MEASURE_ID    =  'data-vgh-measure-id';
    const ATTR_CUT_POSITION  =  'data-vgh-section-position';                  // <-- 'slider' or 'numeric': the two Cut Position inputs
    const ATTR_VENT_CHOOSE   =  'data-vgh-vent-choose';                       // <-- The vent chooser (value '' is All Vents)
    const ATTR_VENT_ANGLE    =  'data-vgh-vent-angle';                        // <-- 'slider' or 'numeric': the two angle inputs
    const ATTR_VENT_PRESET   =  'data-vgh-vent-preset';                       // <-- A preset button, by the runtime's key
    const ATTR_VENT_PANEL    =  'data-vgh-vent-opening';                      // <-- The Opening panel

    const ACTION_ZOOM_FIT    =  'zoomExtents';
    const ACTION_ROOF_VENTS  =  'roofVents';                                  // <-- Open All Vents, or Shut All while any is open
    const ACTION_VENT_FOLD   =  'ventOpening';                                // <-- Folds or unfolds the Opening panel
    const ACTION_VENT_TOGGLE =  'ventToggle';                                 // <-- Open / Shut for the vent chosen
    const ACTION_CLEAR       =  'clear';                                      // <-- The Measure section's Clear All
    const ACTION_SELECT      =  'select';                                     // <-- A row of the dimensions list
    const ACTION_DELETE      =  'delete';                                     // <-- A row's cross
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Static Copy
    // ------------------------------------------------------------
    const LABEL_MENU_TITLE   =  '3D View Tools';
    const LABEL_DRAG_HINT    =  'Drag to move. Double click to dock right.';

    const LABEL_SEC_DISPLAY  =  'Model Display';
    const LABEL_SEC_CAMERA   =  'Camera';
    const LABEL_SEC_SECTION  =  'Cross Section';
    const LABEL_SEC_LANTERN  =  'Lantern';
    const LABEL_SEC_MEASURE  =  'Measure';

    const LABEL_DISPLAY      =  'Display';
    const LABEL_ELEMENTS     =  'Elements';
    const LABEL_VIEWS        =  'Preset Views';
    const LABEL_TOOLS        =  'Tools';
    const LABEL_LANTERN      =  'Active Lantern';
    const LABEL_FIT          =  'Zoom to Fit';
    const LABEL_MODE_PREFIX  =  'Members: ';
    const LABEL_PRECISION    =  'Precision';
    const LABEL_DIMENSIONS   =  'Dimensions';
    const LABEL_CLEAR_ALL    =  'Clear All';
    const LABEL_CLEAR_ARMED  =  'Press Again to Clear';
    const LABEL_DELETE_ROW   =  'Delete dimension ';
    const LABEL_MEASURE_TIP  =  'How measuring snaps';
    const TIP_MEASURE        =  'measure3d.snapping';                         // <-- Its words are in Na__InfoTooltip__Config.json
    const LABEL_CUT_POSITION =  'Cut Position';
    const LABEL_CUT_TIP      =  'Where the cut is';
    const LABEL_CUT_UNIT     =  'mm';

    const LABEL_ROOF_VENTS   =  'Roof Vents';
    const LABEL_OPEN_ALL     =  'Open All Vents';
    const LABEL_SHUT_ALL     =  'Shut All Vents';
    const LABEL_OPENING      =  'Opening';
    const LABEL_VENT         =  'Vent';
    const LABEL_ALL_VENTS    =  'All Vents';
    const LABEL_OPEN         =  'Open';
    const LABEL_SHUT         =  'Shut';
    const LABEL_ANGLE        =  'Opening angle';
    const LABEL_DEG_UNIT     =  '\u00B0';
    const LABEL_VENTS_TIP    =  'Roof vents';
    const TIP_ROOF_VENTS     =  'roofVents.opening';                          // <-- Its words are in Na__InfoTooltip__Config.json
    const TIP_CUT_POSITION   =  'crossSection.position';                      // <-- Its words are in Na__InfoTooltip__Config.json
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Section Keys
    // ------------------------------------------------------------
    // The four sections the six old clusters were grouped into. Each key is also
    // the persisted field name, minus the MenuSection prefix and Open suffix, so
    // the menu, the user file and the JSON defaults all say the same word.
    const SECTION_DISPLAY  =  'display';
    const SECTION_CAMERA   =  'camera';
    const SECTION_CUT      =  'crossSection';
    const SECTION_LANTERN  =  'lantern';
    const SECTION_MEASURE  =  'measure';

    const PERSIST_FIELD  =  {
        display      : 'MenuSectionDisplayOpen',
        camera       : 'MenuSectionCameraOpen',
        crossSection : 'MenuSectionCrossSectionOpen',
        lantern      : 'MenuSectionLanternOpen',
        measure      : 'MenuSectionMeasureOpen'
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Inline Section Icons
    // ------------------------------------------------------------
    // Drawn here rather than loaded as image files: they are four small glyphs, and
    // inline strokes take the brand colour from CSS and stay crisp at any UI scale
    // without an asset to keep in step with the markup.
    const ICON_PATHS  =  {
        menu         : '<path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h9M17 17h3"/>' +
                       '<circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="15" cy="17" r="2"/>',
        display      : '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="M3 13l9 5 9-5"/>',
        camera       : '<path d="M4 8h3l2-2h6l2 2h3v11H4V8Z"/><circle cx="12" cy="13" r="3.5"/>',
        crossSection : '<path d="M4 20 20 4"/><path d="M4 20V9l7-5h9v11l-7 5H4Z"/>',
        lantern      : '<path d="M3 19h18"/><path d="M12 5 3 15h18L12 5Z"/><path d="M12 5v10M3 15l9-10 9 10"/>',
        chevron      : '<path d="m6 9 6 6 6-6"/>',
        grip         : '<circle cx="9"  cy="6"  r="1.1"/><circle cx="9"  cy="12" r="1.1"/><circle cx="9"  cy="18" r="1.1"/>' +
                       '<circle cx="15" cy="6"  r="1.1"/><circle cx="15" cy="12" r="1.1"/><circle cx="15" cy="18" r="1.1"/>',
        cross        : '<path d="M7 7l10 10M17 7 7 17"/>',
        measure      : '<path d="M236.7 240.1H369.2A206.5 206.5 0 0 1 575.7 446.6V729.9H226.2A137.7 137.7 0 0 1 88.5 592.3V388.2A148.1 148.1 0 0 1 236.7 240.1Z"/>' +
                       '<path d="M470.1 266.4A39.2 39.2 0 0 1 472 264.4L488 248.4A39.2 39.2 0 0 1 543.4 248.4L592.6 297.6A39.2 39.2 0 0 1 592.6 352.9L576.6 369A39.2 39.2 0 0 1 563.8 377.5"/>' +
                       '<circle cx="332" cy="486.7" r="148.4"/>' +
                       '<polyline points="575.7 621.7 935.7 621.7 935.7 777.6"/>' +
                       '<path d="M575.7 729.9H935.7M636.5 729.9V698.3M696.9 729.9V684.7M757.2 729.9V702.4M817.5 729.9V684.7M877.8 729.9V698.3"/>'
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Icon Frames
    // ------------------------------------------------------------
    // Every glyph above is drawn in a 24 unit box at 1.6, except the tape measure:
    // TrueVision's own path data (Icon__MeasureTools__TapeMeasure__.svg, copied
    // unchanged) in its 1024 artboard, where 68 is the same weight as 1.6 here, so
    // the five section icons read as one set.
    const ICON_FRAME_DEFAULT  =  { ViewBox : '0 0 24 24',     StrokeWidth : 1.6 };
    const ICON_FRAMES         =  { measure : { ViewBox : '0 0 1024 1024', StrokeWidth : 68 } };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Config Context Label
    // ------------------------------------------------------------
    const MODE_CONFIG_LABEL  =  'Na__Env3d__Config.json -> VghLantern__Env3d__Config__DedicatedViewportMode';
    // ------------------------------------------------------------


    // MODULE VARIABLES | Menu References and Callback Map
    // ------------------------------------------------------------
    let VghLantern__Viewport3dControls__HostElement   =  null;                // <-- Menu column this module owns
    let VghLantern__Viewport3dControls__Callbacks     =  {};                  // <-- Intent handlers supplied by Layout
    let VghLantern__Viewport3dControls__ActivePreset  =  '';                  // <-- Preset key currently highlighted
    let VghLantern__Viewport3dControls__ActiveDisplay =  '';                  // <-- Display mode key currently highlighted
    let VghLantern__Viewport3dControls__ActiveSection =  '';                  // <-- Cross section cut key currently highlighted
    let VghLantern__Viewport3dControls__CutPosition   =  null;                // <-- { PositionMm, MinMm, MaxMm, StepMm } of the cut on screen, null while uncut
    let VghLantern__Viewport3dControls__RoofVents     =  { VentCount : 0, AnyOpen : false, Notice : '', Opening : null };   // <-- As the surface last reported them
    let VghLantern__Viewport3dControls__OpeningOpen   =  false;               // <-- The Opening fold: folded on every page load, kept through repaints
    let VghLantern__Viewport3dControls__OpeningSig    =  '';                  // <-- The vents and presets the Opening panel was last built for
    let VghLantern__Viewport3dControls__ActiveElement =  '';                  // <-- Element view key currently highlighted
    let VghLantern__Viewport3dControls__IsBound       =  false;               // <-- Guards duplicate delegated listeners
    let VghLantern__Viewport3dControls__PrefsRequested=  false;               // <-- Guards a second load of the user file
    let VghLantern__Viewport3dControls__ActiveTool    =  '';                  // <-- Measure tool currently on ('' for none)
    let VghLantern__Viewport3dControls__ActiveDecimal =  '';                  // <-- Measure precision key currently highlighted
    let VghLantern__Viewport3dControls__MeasureRows   =  [];                  // <-- The dimensions taken, as the tool last reported them
    let VghLantern__Viewport3dControls__MeasureRev    =  -1;                  // <-- The list revision those rows came from
    let VghLantern__Viewport3dControls__ClearArmed    =  false;               // <-- Clear All pressed once and waiting for the second
    let VghLantern__Viewport3dControls__ClearTimerId  =  null;
    // ------------------------------------------------------------


    // MODULE VARIABLES | Menu State
    // ------------------------------------------------------------
    // Three layers, applied in order: these pre-config values, then the app config
    // block, then the user file once it arrives. The literals here are only what
    // holds in the instant before config resolves - which sections a first run
    // opens with is a JSON edit, in
    // VghLantern__AppData__UserMenuConfig__Defaults__.json.
    let VghLantern__Viewport3dControls__SectionOpen  =  {
        display      : true,
        camera       : true,
        crossSection : false,
        lantern      : false,
        measure      : false
    };

    let VghLantern__Viewport3dControls__MenuPosition  =  { left : null, top : null };
    let VghLantern__Viewport3dControls__PersistPos    =  true;
    let VghLantern__Viewport3dControls__PersistOpen   =  true;
    let VghLantern__Viewport3dControls__Drag          =  { isDragging : false, offsetX : 0, offsetY : 0 };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config and State Access
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get the Dedicated Viewport Mode Config Block
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__ModeConfig() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader) return {};

        var env3dCfg  =  ConfigLoader.VghLantern__ConfigLoader__GetSection('Env3d') || {};
        return env3dCfg['VghLantern__Env3d__Config__DedicatedViewportMode'] || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Get the Current Project's Lantern Array
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__Lanterns() {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        if (!StateManager) return [];

        var project  =  StateManager.VghLantern__StateManager__GetCurrentProject();
        if (!project) return [];

        return project['VghLantern__ProjectFile__Lanterns'] || [];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Escape Text for Safe Attribute and Content Use
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__Escape(value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Get One Block of the Measure Tool's Config
    // ------------------------------------------------------------
    // Na__Measure3d__Config.json, merged by ConfigLoader. Only the menu's own words
    // and timing are read here; what the tool does is the pipeline's business.
    function VghLantern__Viewport3dControls__MeasureConfig(blockName) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader || !ConfigLoader.VghLantern__ConfigLoader__GetMergedConfig) return {};

        var root  =  (ConfigLoader.VghLantern__ConfigLoader__GetMergedConfig() || {})['VghLantern__Measure3d__Config'] || {};
        return root['VghLantern__Measure3d__Config__' + blockName] || {};
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Persisted Menu Preferences
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Menu Data Handler, If It Loaded
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__MenuData() {
        return window.VghLantern__Viewport3d__MenuDataHandler || null;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Fold One Menu State Over What the Menu Currently Holds
    // ------------------------------------------------------------
    // A state states only the fields its block carried, so applying the config
    // defaults and then the user file leaves anything the user has never touched on
    // its configured value rather than on nothing.
    function VghLantern__Viewport3dControls__ApplyMenuState(state) {
        if (!state) return;

        VghLantern__Viewport3dControls__PersistPos   =  state.persistMenuPosition !== false;
        VghLantern__Viewport3dControls__PersistOpen  =  state.persistSections     !== false;

        // The two Persist switches are read as "restore this", not only as "save
        // this": a user who has turned one off wants the menu to open the way the
        // config says every time, so a stored value is skipped rather than applied.
        if (VghLantern__Viewport3dControls__PersistOpen) {
            var keys  =  Object.keys(PERSIST_FIELD);
            for (var i = 0; i < keys.length; i++) {
                var value  =  state[PERSIST_FIELD[keys[i]]];
                if (typeof value === 'boolean') VghLantern__Viewport3dControls__SectionOpen[keys[i]]  =  value;
            }
        }

        if (VghLantern__Viewport3dControls__PersistPos &&
            typeof state.MenuPositionX === 'number' && typeof state.MenuPositionY === 'number') {
            VghLantern__Viewport3dControls__MenuPosition.left  =  state.MenuPositionX;
            VghLantern__Viewport3dControls__MenuPosition.top   =  state.MenuPositionY;
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Rebuild the Menu State From Config, Then From the User File
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__RefreshMenuState() {
        var MenuData  =  VghLantern__Viewport3dControls__MenuData();
        if (!MenuData) return;

        VghLantern__Viewport3dControls__ApplyMenuState(
            MenuData.VghLantern__Viewport3d__MenuDataHandler__GetMenuStateDefaults());
        VghLantern__Viewport3dControls__ApplyMenuState(
            MenuData.VghLantern__Viewport3d__MenuDataHandler__GetMenuStateOverride());
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Load the User File Once, Then Repaint the Menu
    // ------------------------------------------------------------
    // The menu paints from defaults first and corrects itself when the file lands,
    // which is what keeps the 3D view instant on a slow or absent server.
    function VghLantern__Viewport3dControls__RequestPersistedState() {
        var MenuData  =  VghLantern__Viewport3dControls__MenuData();
        if (!MenuData || VghLantern__Viewport3dControls__PrefsRequested) return;

        VghLantern__Viewport3dControls__PrefsRequested  =  true;

        MenuData.VghLantern__Viewport3d__MenuDataHandler__EnsureLoaded().then(function() {
            VghLantern__Viewport3dControls__RefreshMenuState();
            VghLantern__Viewport3dControls__Paint();
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Queue a Save of the Menu State
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__QueueSave(patch) {
        var MenuData  =  VghLantern__Viewport3dControls__MenuData();
        if (!MenuData) return;

        MenuData.VghLantern__Viewport3d__MenuDataHandler__QueuePersistMenuPatch(patch);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Menu Markup Builders
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build One Inline Icon
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__BuildIcon(iconKey, extraClass) {
        var paths  =  ICON_PATHS[iconKey];
        if (!paths) return '';

        var frame  =  ICON_FRAMES[iconKey] || ICON_FRAME_DEFAULT;

        return '<svg class="' + CSS_ICON + (extraClass ? ' ' + extraClass : '') + '" viewBox="' + frame.ViewBox + '"' +
               ' fill="none" stroke="currentColor" stroke-width="' + frame.StrokeWidth + '" stroke-linecap="round"' +
               ' stroke-linejoin="round" aria-hidden="true" focusable="false">' + paths + '</svg>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build a Labelled Control Cluster
    // ------------------------------------------------------------
    // A section panel holds one or two of these. The label is what the old flat
    // overlay called a group caption, kept because two clusters can share a section
    // and the reader still needs to know which is which.
    function VghLantern__Viewport3dControls__BuildGroup(labelText, innerHtml) {
        if (!innerHtml) return '';

        return '<div class="' + CSS_GROUP + '">' +
               '<span class="' + CSS_GROUP_LABEL + '">' + VghLantern__Viewport3dControls__Escape(labelText) + '</span>' +
               innerHtml +
               '</div>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build a Stack of Choice Buttons From a Pipeline List
    // ------------------------------------------------------------
    // Every cluster in this menu is the same shape - a list of {Key, Label} asked of
    // the pipeline, one button each, one of them active - so they are all built
    // here. A view, preset, mode or cut added to config appears in the menu with no
    // edit to this module.
    function VghLantern__Viewport3dControls__BuildChoiceStack(items, attributeName, activeKey) {
        var html  =  '';
        var i, item, itemKey, itemLabel, activeClass;

        for (i = 0; i < items.length; i++) {
            item       =  items[i];
            itemKey    =  (typeof item === 'string') ? item : item.Key;
            itemLabel  =  (typeof item === 'string') ? item : (item.Label || item.Key);
            activeClass=  (itemKey === activeKey) ? ' ' + CSS_BTN_ACTIVE : '';

            html  +=  '<button type="button" class="' + CSS_BTN + activeClass + '"' +
                      ' ' + attributeName + '="' + VghLantern__Viewport3dControls__Escape(itemKey) + '">' +
                      VghLantern__Viewport3dControls__Escape(itemLabel) +
                      '</button>';
        }

        return html;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Display Mode Cluster
    // ------------------------------------------------------------
    // Switches between the finished model and the setting-out view - the datums and
    // construction triangles the factory works to.
    function VghLantern__Viewport3dControls__BuildDisplayGroup(modeConfig) {
        if (modeConfig.ShowDisplayModeToggle === false) return '';

        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        if (!pipeline || !pipeline.VghLantern__Env3d__RenderPipeline__ListDisplayModes) return '';

        var modes  =  pipeline.VghLantern__Env3d__RenderPipeline__ListDisplayModes() || [];
        if (!modes.length) return '';

        return VghLantern__Viewport3dControls__BuildGroup(LABEL_DISPLAY,
            VghLantern__Viewport3dControls__BuildChoiceStack(
                modes, ATTR_DISPLAY_MODE, VghLantern__Viewport3dControls__ActiveDisplay));
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Element View Cluster
    // ------------------------------------------------------------
    // Distinct from the display mode above it: that one chooses between solid
    // geometry and setting-out linework, this one chooses which elements of the
    // solid model are drawn, and the two are usable together. They share a section
    // because a reviewer stripping the model back reaches for both in one go.
    function VghLantern__Viewport3dControls__BuildElementGroup(modeConfig) {
        if (modeConfig.ShowElementViewToggle === false) return '';

        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        if (!pipeline || !pipeline.VghLantern__Env3d__RenderPipeline__ListElementViews) return '';

        var views  =  pipeline.VghLantern__Env3d__RenderPipeline__ListElementViews() || [];
        if (!views.length) return '';

        return VghLantern__Viewport3dControls__BuildGroup(LABEL_ELEMENTS,
            VghLantern__Viewport3dControls__BuildChoiceStack(
                views, ATTR_ELEMENT_VIEW, VghLantern__Viewport3dControls__ActiveElement));
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Camera Preset Cluster
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__BuildPresetGroup() {
        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        if (!pipeline || !pipeline.VghLantern__Env3d__RenderPipeline__ListPresets) return '';

        var presets  =  pipeline.VghLantern__Env3d__RenderPipeline__ListPresets() || [];
        if (!presets.length) return '';

        return VghLantern__Viewport3dControls__BuildGroup(LABEL_VIEWS,
            VghLantern__Viewport3dControls__BuildChoiceStack(
                presets, ATTR_PRESET, VghLantern__Viewport3dControls__ActivePreset));
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Cross Section Cluster
    // ------------------------------------------------------------
    // Three states rather than a checkbox, because "no cut" is a view in its own
    // right and reads better as the button a reviewer returns to than as an
    // un-ticked box. Comes back empty when the feature is switched off in
    // Na__CrossSection__Config.json, which leaves no section rather than an inert one.
    function VghLantern__Viewport3dControls__BuildSectionGroup(modeConfig) {
        if (modeConfig.ShowCrossSectionToggle === false) return '';

        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        if (!pipeline || !pipeline.VghLantern__Env3d__RenderPipeline__ListSectionModes) return '';

        var modes  =  pipeline.VghLantern__Env3d__RenderPipeline__ListSectionModes() || [];
        if (!modes.length) return '';

        return VghLantern__Viewport3dControls__BuildChoiceStack(
                   modes, ATTR_SECTION_MODE, VghLantern__Viewport3dControls__ActiveSection) +
               VghLantern__Viewport3dControls__BuildCutPositionGroup();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Cut Position Slider and Its Typed Box
    // ------------------------------------------------------------
    // Always in the markup, hidden while there is no cut, so showing it is an
    // attribute change rather than a repaint (SetSectionPosition). Millimetres from
    // the lantern's centre, the same measure as the cut's configured start.
    function VghLantern__Viewport3dControls__BuildCutPositionGroup() {
        var E     =  VghLantern__Viewport3dControls__Escape;
        var info  =  VghLantern__Viewport3dControls__CutPosition;

        var minMm   =  info ? info.MinMm      : 0;
        var maxMm   =  info ? info.MaxMm      : 0;
        var stepMm  =  info ? info.StepMm     : 1;
        var valMm   =  info ? VghLantern__Viewport3dControls__RoundToStep(info.PositionMm, stepMm) : 0;
        var limits  =  ' min="' + E(minMm) + '" max="' + E(maxMm) + '" step="' + E(stepMm) + '" value="' + E(valMm) + '"';

        var InfoTooltip  =  window.VghLantern__AppCore__InfoTooltip;
        var tipHtml      =  (InfoTooltip && InfoTooltip.VghLantern__InfoTooltip__IconMarkup)
            ? InfoTooltip.VghLantern__InfoTooltip__IconMarkup(TIP_CUT_POSITION, LABEL_CUT_TIP, '') : '';

        return '<div class="' + CSS_GROUP + ' ' + CSS_CUT_POSITION + '"' + (info ? '' : ' hidden') + '>' +
               '<span class="' + CSS_GROUP_LABEL + ' ' + CSS_GROUP_HEAD + '">' + E(LABEL_CUT_POSITION) + tipHtml + '</span>' +
               '<div class="' + CSS_SLIDER_ROW + '">' +
                   '<input type="range" class="' + CSS_SLIDER + '" ' + ATTR_CUT_POSITION + '="slider"' + limits +
                   ' aria-label="' + E(LABEL_CUT_POSITION) + '">' +
                   '<input type="number" class="' + CSS_NUMERIC + '" ' + ATTR_CUT_POSITION + '="numeric"' + limits +
                   ' aria-label="' + E(LABEL_CUT_POSITION + ' (' + LABEL_CUT_UNIT + ')') + '">' +
                   '<span class="' + CSS_UNIT + '">' + E(LABEL_CUT_UNIT) + '</span>' +
               '</div>' +
               '</div>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Round a Position to the Slider's Step
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__RoundToStep(valueMm, stepMm) {
        var step  =  (typeof stepMm === 'number' && stepMm > 0) ? stepMm : 1;
        return Math.round(valueMm / step) * step;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether the Roof Vents Group Has Anything to Show
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__RoofVentsShown(info) {
        return !!info && (info.VentCount > 0 || !!info.Notice);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Roof Vents Group (v0.10.17)
    // ------------------------------------------------------------
    // Always in the markup while the Model Display section is, hidden while there
    // is nothing to show, so a lantern gaining or losing its vents is an attribute
    // change (SetRoofVents) rather than a repaint. One button: Open All Vents, or
    // Shut All Vents while any vent is open or opening. The notice line says why
    // vents chosen in the editor are not drawn (the Detail Library unreachable).
    function VghLantern__Viewport3dControls__BuildRoofVentsGroup() {
        var E       =  VghLantern__Viewport3dControls__Escape;
        var info    =  VghLantern__Viewport3dControls__RoofVents;
        var hasAny  =  info.VentCount > 0;

        var InfoTooltip  =  window.VghLantern__AppCore__InfoTooltip;
        var tipHtml      =  (InfoTooltip && InfoTooltip.VghLantern__InfoTooltip__IconMarkup)
            ? InfoTooltip.VghLantern__InfoTooltip__IconMarkup(TIP_ROOF_VENTS, LABEL_VENTS_TIP, '') : '';
        var canOpen      =  VghLantern__Viewport3dControls__OpeningShown(info);
        var isOpen       =  canOpen && VghLantern__Viewport3dControls__OpeningOpen;

        VghLantern__Viewport3dControls__OpeningSig  =  VghLantern__Viewport3dControls__OpeningSignature(info.Opening);

        return '<div class="' + CSS_GROUP + ' ' + CSS_ROOF_VENTS + '"' +
               (VghLantern__Viewport3dControls__RoofVentsShown(info) ? '' : ' hidden') + '>' +
               '<span class="' + CSS_GROUP_LABEL + ' ' + CSS_GROUP_HEAD + '">' + E(LABEL_ROOF_VENTS) + tipHtml + '</span>' +
               '<button type="button" class="' + CSS_BTN + '" ' +                           // <-- An action: its words say what it does, so never the selected look (v0.10.24)
               ATTR_ACTION + '="' + ACTION_ROOF_VENTS + '"' +
               (hasAny ? '' : ' hidden') + '>' +
               E(info.AnyOpen ? LABEL_SHUT_ALL : LABEL_OPEN_ALL) + '</button>' +
               '<button type="button" class="' + CSS_BTN + ' ' + CSS_FOLD + (isOpen ? ' ' + CSS_OPEN : '') + '" ' +
               ATTR_ACTION + '="' + ACTION_VENT_FOLD + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '"' +
               (canOpen ? '' : ' hidden') + '>' +
               '<span>' + E(LABEL_OPENING) + '</span>' +
               '<span class="' + CSS_FOLD_VALUE + '">' + E(VghLantern__Viewport3dControls__AngleText(info.Opening)) + '</span>' +
               VghLantern__Viewport3dControls__BuildIcon('chevron', CSS_FOLD_ARROW) +
               '</button>' +
               '<div class="' + CSS_OPENING + '" ' + ATTR_VENT_PANEL + (isOpen ? '' : ' hidden') + '>' +
               VghLantern__Viewport3dControls__BuildOpeningBody(info.Opening) +
               '</div>' +
               '<span class="' + CSS_NOTICE + '"' + (info.Notice ? '' : ' hidden') + '>' + E(info.Notice) + '</span>' +
               '</div>';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Whether the Opening Control Has a Vent to Move
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__OpeningShown(info) {
        return !!info && info.VentCount > 0 && !!info.Opening &&
               Array.isArray(info.Opening.Vents) && info.Opening.Vents.length > 0;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | What the Opening Panel's Markup Depends On
    // ------------------------------------------------------------
    // The vents, the presets and the range. Anything else (the angle, the
    // chosen vent, open or shut) is moved in place.
    function VghLantern__Viewport3dControls__OpeningSignature(opening) {
        if (!opening) return '';
        var vents    =  (opening.Vents   || []).map(function(v) { return v.VentId + '=' + v.Label; }).join('|');
        var presets  =  (opening.Presets || []).map(function(p) { return p.Key + '=' + p.Label + '=' + p.AngleDeg; }).join('|');
        return vents + '#' + presets + '#' + opening.MaxDeg + '#' + opening.StepDeg + '#' + opening.Decimals;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | An Angle Rounded to the Places the Control Shows
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__RoundAngle(angleDeg, opening) {
        var places  =  (opening && typeof opening.Decimals === 'number') ? opening.Decimals : 1;
        var scale   =  Math.pow(10, places);
        return Math.round(Number(angleDeg) * scale) / scale;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Angle Read Out on the Fold ('' With No Vents)
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__AngleText(opening) {
        if (!opening || !Array.isArray(opening.Vents) || opening.Vents.length === 0) return '';
        return VghLantern__Viewport3dControls__RoundAngle(opening.AngleDeg, opening) + LABEL_DEG_UNIT;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Opening Panel's Controls (D33, v0.10.24)
    // ------------------------------------------------------------
    // The vent chooser beside Open / Shut, the angle slider and its typed box,
    // then the runtime's presets two by two (none until the runtime gives them).
    function VghLantern__Viewport3dControls__BuildOpeningBody(opening) {
        var E  =  VghLantern__Viewport3dControls__Escape;
        if (!opening || !Array.isArray(opening.Vents) || opening.Vents.length === 0) return '';

        var options  =  '<option value=""' + (opening.ChosenVentId ? '' : ' selected') + '>' + E(LABEL_ALL_VENTS) + '</option>';
        for (var i = 0; i < opening.Vents.length; i++) {
            var vent  =  opening.Vents[i];
            options  +=  '<option value="' + E(vent.VentId) + '"' + (vent.VentId === opening.ChosenVentId ? ' selected' : '') + '>' +
                         E(vent.Label) + '</option>';
        }

        var angle   =  VghLantern__Viewport3dControls__RoundAngle(opening.AngleDeg, opening);
        var limits  =  ' min="0" max="' + E(opening.MaxDeg) + '" step="' + E(opening.StepDeg) + '" value="' + E(angle) + '"';

        var presets  =  '';
        var list     =  opening.Presets || [];
        for (var p = 0; p < list.length; p++) {
            var isOn  =  !!list[p].On;                                               // <-- The runtime's own test, made by the builder
            presets  +=  '<button type="button" class="' + CSS_BTN + (isOn ? ' ' + CSS_BTN_ACTIVE : '') + '" ' +
                         ATTR_VENT_PRESET + '="' + E(list[p].Key) + '" data-vgh-vent-preset-deg="' + E(list[p].AngleDeg) + '"' +
                         ' aria-pressed="' + (isOn ? 'true' : 'false') + '"' +
                         (list[p].Help ? ' title="' + E(list[p].Help) + '"' : '') + '>' + E(list[p].Label) + '</button>';
        }

        return '<div class="' + CSS_TARGET_ROW + '">' +
                   '<select class="' + CSS_SELECT + '" ' + ATTR_VENT_CHOOSE + ' aria-label="' + E(LABEL_VENT) + '">' + options + '</select>' +
                   '<button type="button" class="' + CSS_BTN + '" ' +                       // <-- An action, like Open All Vents: never the selected look
                   ATTR_ACTION + '="' + ACTION_VENT_TOGGLE + '">' +
                   E(opening.AnyOpen ? LABEL_SHUT : LABEL_OPEN) + '</button>' +
               '</div>' +
               '<div class="' + CSS_SLIDER_ROW + '">' +
                   '<input type="range" class="' + CSS_SLIDER + '" ' + ATTR_VENT_ANGLE + '="slider"' + limits +
                   ' aria-label="' + E(LABEL_ANGLE) + '">' +
                   '<input type="number" class="' + CSS_NUMERIC + '" ' + ATTR_VENT_ANGLE + '="numeric"' + limits +
                   ' aria-label="' + E(LABEL_ANGLE + ' (' + LABEL_DEG_UNIT + ')') + '">' +
                   '<span class="' + CSS_UNIT + '">' + E(LABEL_DEG_UNIT) + '</span>' +
               '</div>' +
               (presets ? '<div class="' + CSS_PRESETS + '" role="group" aria-label="' + E(LABEL_OPENING) + '">' + presets + '</div>' : '');
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Tool Cluster
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__BuildToolGroup(modeConfig) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader.VghLantern__ConfigLoader__RequireBoolean(modeConfig, 'ShowZoomExtents', MODE_CONFIG_LABEL)) return '';

        return VghLantern__Viewport3dControls__BuildGroup(LABEL_TOOLS,
            '<button type="button" class="' + CSS_BTN + '" ' + ATTR_ACTION + '="' + ACTION_ZOOM_FIT + '">' +
            LABEL_FIT + '</button>');
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Lantern Selector Cluster
    // ------------------------------------------------------------
    // Only rendered when the project actually holds more than one lantern; a single
    // lantern job gets no redundant dropdown.
    function VghLantern__Viewport3dControls__BuildLanternGroup(modeConfig) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader.VghLantern__ConfigLoader__RequireBoolean(modeConfig, 'ShowLanternSelector', MODE_CONFIG_LABEL)) return '';

        var lanterns  =  VghLantern__Viewport3dControls__Lanterns();
        if (lanterns.length < 2) return '';

        var StateManager   =  window.VghLantern__AppCore__StateManager;
        var state          =  StateManager ? StateManager.VghLantern__StateManager__GetState() : {};
        var activeIndex    =  typeof state.currentLanternIndex === 'number' ? state.currentLanternIndex : 0;

        var options  =  '<select class="' + CSS_SELECT + '" ' + ATTR_LANTERN + '="1">';

        var i, identity, label, selected;
        for (i = 0; i < lanterns.length; i++) {
            identity  =  lanterns[i] ? lanterns[i]['Lantern__Identity__Config'] : null;
            label     =  (identity && identity['Lantern__Identity__Config__Title'])
                ? identity['Lantern__Identity__Config__Title']
                : 'Lantern ' + (i + 1);                                       // <-- Same fallback the editor tab strip uses
            selected  =  (i === activeIndex) ? ' selected' : '';

            options  +=  '<option value="' + i + '"' + selected + '>' +
                         VghLantern__Viewport3dControls__Escape(label) + '</option>';
        }

        return VghLantern__Viewport3dControls__BuildGroup(LABEL_LANTERN, options + '</select>');
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Skeleton Mode Readout
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__BuildModeReadout(modeConfig) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader.VghLantern__ConfigLoader__RequireBoolean(modeConfig, 'ShowSkeletonModeLabel', MODE_CONFIG_LABEL)) return '';

        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        if (!pipeline || !pipeline.VghLantern__Env3d__RenderPipeline__ActiveSkeletonMode) return '';

        var mode  =  pipeline.VghLantern__Env3d__RenderPipeline__ActiveSkeletonMode();
        if (!mode) return '';

        return '<span class="' + CSS_READOUT + '">' +
               LABEL_MODE_PREFIX + VghLantern__Viewport3dControls__Escape(mode) +
               '</span>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Dimensions List's Rows
    // ------------------------------------------------------------
    // One row per dimension taken: its number, value and the axis it snapped to on
    // the first line, then the parts it runs between, and for a free one its X Y Z
    // parts. A row selects its dimension on the model; its cross removes it.
    function VghLantern__Viewport3dControls__BuildMeasureRows() {
        var E     =  VghLantern__Viewport3dControls__Escape;
        var rows  =  VghLantern__Viewport3dControls__MeasureRows;

        if (!rows.length) {
            var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
            var emptyText     =  ConfigLoader.VghLantern__ConfigLoader__RequireString(
                VghLantern__Viewport3dControls__MeasureConfig('Copy'), 'EmptyList',
                'Na__Measure3d__Config.json -> VghLantern__Measure3d__Config__Copy');
            return '<span class="' + CSS_MEASURE_EMPTY + '">' + E(emptyText) + '</span>';
        }

        var html  =  '';
        var i, row;
        for (i = 0; i < rows.length; i++) {
            row  =  rows[i];

            html  +=  '<div class="' + CSS_ROW + (row.IsSelected ? ' ' + CSS_ROW_PICKED : '') + '">';
            html  +=      '<button type="button" class="' + CSS_ROW_MAIN + '" ' + ATTR_MEASURE_DO + '="' + ACTION_SELECT + '"' +
                          ' ' + ATTR_MEASURE_ID + '="' + E(row.Id) + '" aria-pressed="' + (row.IsSelected ? 'true' : 'false') + '">';
            html  +=          '<span class="' + CSS_ROW_TOP + '">' +
                              '<span class="' + CSS_ROW_NUMBER + '">' + E(row.Number) + '</span>' +
                              '<span class="' + CSS_ROW_VALUE + '">' + E(row.ValueText) + '</span>' +
                              '<span class="' + CSS_AXIS_CHIP + ' ' + CSS_AXIS_CHIP + '--' + E(row.AxisKey) + '">' + E(row.AxisChip) + '</span>' +
                              '</span>';
            if (row.Between) html  +=  '<span class="' + CSS_ROW_NOTE + '">' + E(row.Between) + '</span>';
            if (row.Parts)   html  +=  '<span class="' + CSS_ROW_NOTE + '">' + E(row.Parts) + '</span>';
            html  +=      '</button>';
            html  +=      '<button type="button" class="' + CSS_ROW_DELETE + '" ' + ATTR_MEASURE_DO + '="' + ACTION_DELETE + '"' +
                          ' ' + ATTR_MEASURE_ID + '="' + E(row.Id) + '" aria-label="' + E(LABEL_DELETE_ROW + row.Number) + '">' +
                          VghLantern__Viewport3dControls__BuildIcon('cross') + '</button>';
            html  +=  '</div>';
        }
        return html;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Clear All Button
    // ------------------------------------------------------------
    // Asks twice, as TrueVision's does, so one slip cannot wipe an audit: the first
    // press arms it (red, "Press Again to Clear") and it stands down by itself.
    function VghLantern__Viewport3dControls__BuildClearButton() {
        var pipeline   =  window.VghLantern__Env3d__RenderPipeline;
        var iconUrl    =  (pipeline && pipeline.VghLantern__Env3d__RenderPipeline__MeasureClearIcon)
            ? pipeline.VghLantern__Env3d__RenderPipeline__MeasureClearIcon() : '';
        var isArmed    =  VghLantern__Viewport3dControls__ClearArmed;
        var isEmpty    =  VghLantern__Viewport3dControls__MeasureRows.length === 0;

        return '<button type="button" class="' + CSS_BTN + ' ' + CSS_BTN_TOOL + (isArmed ? ' ' + CSS_BTN_CONFIRM : '') + '"' +
               ' ' + ATTR_MEASURE_DO + '="' + ACTION_CLEAR + '"' + (isEmpty ? ' disabled' : '') + '>' +
               (iconUrl ? '<img class="' + CSS_TOOL_ICON + '" src="' + VghLantern__Viewport3dControls__Escape(iconUrl) + '" alt="" aria-hidden="true" draggable="false">' : '') +
               '<span>' + (isArmed ? LABEL_CLEAR_ARMED : LABEL_CLEAR_ALL) + '</span>' +
               '</button>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Measure Section
    // ------------------------------------------------------------
    // Adam: "Add a dimension tool section to the 3D Tab menu - Vertex to vertex
    // measurement tool - Face to face measurement tool. Measure in 1mm but have the
    // ability to also change to 0.00mm". The tools carry TrueVision's measure icons;
    // how the snapping works sits behind the Vale "i", not as text in the panel.
    // Comes back empty when the tool is switched off in config, which leaves no
    // section rather than an inert one.
    function VghLantern__Viewport3dControls__BuildMeasureBody(modeConfig) {
        if (modeConfig.ShowMeasureTools === false) return '';

        var pipeline  =  window.VghLantern__Env3d__RenderPipeline;
        if (!pipeline || !pipeline.VghLantern__Env3d__RenderPipeline__ListMeasureTools) return '';

        var tools  =  pipeline.VghLantern__Env3d__RenderPipeline__ListMeasureTools() || [];
        if (!tools.length) return '';

        var E           =  VghLantern__Viewport3dControls__Escape;
        var precisions  =  pipeline.VghLantern__Env3d__RenderPipeline__ListMeasurePrecisions
            ? (pipeline.VghLantern__Env3d__RenderPipeline__ListMeasurePrecisions() || []) : [];

        var toolHtml  =  '';
        var i, tool, activeClass;
        for (i = 0; i < tools.length; i++) {
            tool         =  tools[i];
            activeClass  =  (tool.Key === VghLantern__Viewport3dControls__ActiveTool) ? ' ' + CSS_BTN_ACTIVE : '';

            toolHtml  +=  '<button type="button" class="' + CSS_BTN + ' ' + CSS_BTN_TOOL + activeClass + '"' +
                          ' ' + ATTR_MEASURE_TOOL + '="' + E(tool.Key) + '">' +
                          (tool.Icon ? '<img class="' + CSS_TOOL_ICON + '" src="' + E(tool.Icon) + '" alt="" aria-hidden="true" draggable="false">' : '') +
                          '<span>' + E(tool.Label) + '</span>' +
                          '</button>';
        }

        var InfoTooltip  =  window.VghLantern__AppCore__InfoTooltip;
        var tipHtml      =  (InfoTooltip && InfoTooltip.VghLantern__InfoTooltip__IconMarkup)
            ? InfoTooltip.VghLantern__InfoTooltip__IconMarkup(TIP_MEASURE, LABEL_MEASURE_TIP, '') : '';

        var html  =  '<div class="' + CSS_GROUP + '">' +
                     '<span class="' + CSS_GROUP_LABEL + ' ' + CSS_GROUP_HEAD + '">' + E(LABEL_TOOLS) + tipHtml + '</span>' +
                     toolHtml +
                     '</div>';

        if (precisions.length) {
            html  +=  VghLantern__Viewport3dControls__BuildGroup(LABEL_PRECISION,
                '<div class="' + CSS_CHOICE_ROW + '">' +
                VghLantern__Viewport3dControls__BuildChoiceStack(precisions, ATTR_PRECISION, VghLantern__Viewport3dControls__ActiveDecimal) +
                '</div>');
        }

        html  +=  VghLantern__Viewport3dControls__BuildGroup(LABEL_DIMENSIONS,
            '<div class="' + CSS_MEASURE_LIST + '">' + VghLantern__Viewport3dControls__BuildMeasureRows() + '</div>' +
            VghLantern__Viewport3dControls__BuildClearButton());

        return html;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build One Collapsible Section
    // ------------------------------------------------------------
    // A section with no body is not rendered at all. That is what lets a config
    // switch or a single-lantern project remove a whole heading rather than leave an
    // empty one that opens onto nothing.
    function VghLantern__Viewport3dControls__BuildSection(sectionKey, iconKey, titleText, bodyHtml) {
        if (!bodyHtml) return '';

        var isOpen     =  VghLantern__Viewport3dControls__SectionOpen[sectionKey] !== false;
        var openClass  =  isOpen ? ' ' + CSS_OPEN : '';

        var html  =  '<section class="' + CSS_SECTION + '">';
        html     +=      '<button type="button" class="' + CSS_SECTION_TGL + openClass + '"' +
                         ' ' + ATTR_MENU_SECTION + '="' + sectionKey + '"' +
                         ' aria-expanded="' + (isOpen ? 'true' : 'false') + '">';
        html     +=          VghLantern__Viewport3dControls__BuildIcon(iconKey);
        html     +=          '<span class="' + CSS_SECTION_LABEL + '">' + VghLantern__Viewport3dControls__Escape(titleText) + '</span>';
        html     +=          '<span class="' + CSS_SECTION_ARROW + '">' + VghLantern__Viewport3dControls__BuildIcon('chevron') + '</span>';
        html     +=      '</button>';
        html     +=      '<div class="' + CSS_SECTION_PANEL + openClass + '" ' + ATTR_MENU_PANEL + '="' + sectionKey + '">';
        html     +=          bodyHtml;
        html     +=      '</div>';
        html     +=  '</section>';
        return html;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Whole Menu Card
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__BuildCard(modeConfig) {
        var displayBody  =  VghLantern__Viewport3dControls__BuildDisplayGroup(modeConfig) +
                            VghLantern__Viewport3dControls__BuildElementGroup(modeConfig);

        // The Roof Vents group rides in Model Display. It never makes that section
        // appear on its own while hidden: a config with no display controls gets
        // the section only when there are vents to open (SetRoofVents repaints then).
        if (displayBody || VghLantern__Viewport3dControls__RoofVentsShown(VghLantern__Viewport3dControls__RoofVents)) {
            displayBody  +=  VghLantern__Viewport3dControls__BuildRoofVentsGroup();
        }

        var cameraBody   =  VghLantern__Viewport3dControls__BuildPresetGroup() +
                            VghLantern__Viewport3dControls__BuildToolGroup(modeConfig);

        var cutBody      =  VghLantern__Viewport3dControls__BuildSectionGroup(modeConfig);

        var lanternBody  =  VghLantern__Viewport3dControls__BuildLanternGroup(modeConfig) +
                            VghLantern__Viewport3dControls__BuildModeReadout(modeConfig);

        var measureBody  =  VghLantern__Viewport3dControls__BuildMeasureBody(modeConfig);

        // Measure sits with the other ways of looking at the model, above Lantern,
        // which says which lantern is on screen and stays last.
        var sections  =  VghLantern__Viewport3dControls__BuildSection(SECTION_DISPLAY, 'display',      LABEL_SEC_DISPLAY, displayBody) +
                         VghLantern__Viewport3dControls__BuildSection(SECTION_CAMERA,  'camera',       LABEL_SEC_CAMERA,  cameraBody)  +
                         VghLantern__Viewport3dControls__BuildSection(SECTION_CUT,     'crossSection', LABEL_SEC_SECTION, cutBody)     +
                         VghLantern__Viewport3dControls__BuildSection(SECTION_MEASURE, 'measure',      LABEL_SEC_MEASURE, measureBody) +
                         VghLantern__Viewport3dControls__BuildSection(SECTION_LANTERN, 'lantern',      LABEL_SEC_LANTERN, lanternBody);

        if (!sections) return '';                                             // <-- Nothing to show: no empty card over the model

        var html  =  '<div class="' + CSS_CARD + '">';
        html     +=      '<div class="' + CSS_HEADER + '">';
        html     +=          VghLantern__Viewport3dControls__BuildIcon('menu', CSS_ICON_HEADER);
        html     +=          '<span class="' + CSS_HEADER_LABEL + '">' + LABEL_MENU_TITLE + '</span>';
        html     +=          '<button type="button" class="' + CSS_DRAG_HANDLE + '" ' + ATTR_DRAG_HANDLE + '="1"' +
                             ' title="' + LABEL_DRAG_HINT + '" aria-label="' + LABEL_DRAG_HINT + '">';
        html     +=              VghLantern__Viewport3dControls__BuildIcon('grip');
        html     +=          '</button>';
        html     +=      '</div>';
        html     +=      '<div class="' + CSS_SECTIONS + '">' + sections + '</div>';
        html     +=  '</div>';
        return html;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Menu Position
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | The Viewport Container the Menu Floats Over
    // ------------------------------------------------------------
    // Position is held against the container rather than the window, so the menu
    // keeps its place on the canvas whatever the app chrome around it does.
    function VghLantern__Viewport3dControls__Container() {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        return hostElement ? hostElement.parentElement : null;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Clamp a Position Inside the Container
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__ClampPosition(leftPx, topPx) {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        var container    =  VghLantern__Viewport3dControls__Container();
        if (!hostElement || !container) return { left : leftPx, top : topPx };

        var margin      =  8;
        var hostWidth   =  hostElement.offsetWidth  || 280;
        var hostHeight  =  hostElement.offsetHeight || 320;
        var maxLeft     =  Math.max(margin, container.clientWidth  - hostWidth  - margin);
        var maxTop      =  Math.max(margin, container.clientHeight - hostHeight - margin);

        return {
            left : Math.min(Math.max(leftPx, margin), maxLeft),
            top  : Math.min(Math.max(topPx,  margin), maxTop)
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Push the Held Position Onto the Element
    // ------------------------------------------------------------
    // With no held position the element keeps its docked corner from the stylesheet,
    // which is the one place the default lives.
    function VghLantern__Viewport3dControls__ApplyPosition() {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        if (!hostElement) return;

        var held  =  VghLantern__Viewport3dControls__MenuPosition;

        if (typeof held.left !== 'number' || typeof held.top !== 'number') {
            hostElement.style.left   =  '';
            hostElement.style.top    =  '';
            hostElement.style.right  =  '';
            return;
        }

        var clamped  =  VghLantern__Viewport3dControls__ClampPosition(held.left, held.top);
        held.left  =  clamped.left;
        held.top   =  clamped.top;

        hostElement.style.left   =  clamped.left + 'px';
        hostElement.style.top    =  clamped.top + 'px';
        hostElement.style.right  =  'auto';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Track a Drag in Progress
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__OnDragMove(ev) {
        if (!VghLantern__Viewport3dControls__Drag.isDragging) return;

        var container  =  VghLantern__Viewport3dControls__Container();
        if (!container) return;

        var containerRect  =  container.getBoundingClientRect();
        var clamped        =  VghLantern__Viewport3dControls__ClampPosition(
            ev.clientX - containerRect.left - VghLantern__Viewport3dControls__Drag.offsetX,
            ev.clientY - containerRect.top  - VghLantern__Viewport3dControls__Drag.offsetY
        );

        VghLantern__Viewport3dControls__MenuPosition.left  =  Math.round(clamped.left);
        VghLantern__Viewport3dControls__MenuPosition.top   =  Math.round(clamped.top);
        VghLantern__Viewport3dControls__ApplyPosition();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | End a Drag and Save Where It Landed
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__OnDragEnd() {
        var wasDragging  =  VghLantern__Viewport3dControls__Drag.isDragging;
        VghLantern__Viewport3dControls__Drag.isDragging  =  false;

        document.removeEventListener('mousemove', VghLantern__Viewport3dControls__OnDragMove);
        document.removeEventListener('mouseup',   VghLantern__Viewport3dControls__OnDragEnd);

        if (!wasDragging || !VghLantern__Viewport3dControls__PersistPos) return;

        VghLantern__Viewport3dControls__QueueSave({
            MenuPositionX : VghLantern__Viewport3dControls__MenuPosition.left,
            MenuPositionY : VghLantern__Viewport3dControls__MenuPosition.top
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Return the Menu to Its Docked Corner
    // ------------------------------------------------------------
    // Saves nulls rather than the docked coordinates, so the menu follows the
    // stylesheet's corner rather than freezing at wherever that corner is today.
    function VghLantern__Viewport3dControls__DockMenu() {
        VghLantern__Viewport3dControls__MenuPosition.left  =  null;
        VghLantern__Viewport3dControls__MenuPosition.top   =  null;
        VghLantern__Viewport3dControls__ApplyPosition();

        if (!VghLantern__Viewport3dControls__PersistPos) return;
        VghLantern__Viewport3dControls__QueueSave({ MenuPositionX : null, MenuPositionY : null });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Event Binding
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Open or Close One Section
    // ------------------------------------------------------------
    // Toggled in place rather than by repainting the card, so a click never rebuilds
    // the lantern selector out from under the user's cursor.
    function VghLantern__Viewport3dControls__ToggleSection(sectionKey, toggleElement) {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        if (!hostElement || !PERSIST_FIELD[sectionKey]) return;

        var nextOpen  =  !(VghLantern__Viewport3dControls__SectionOpen[sectionKey] !== false);
        VghLantern__Viewport3dControls__SectionOpen[sectionKey]  =  nextOpen;

        var panel  =  hostElement.querySelector('[' + ATTR_MENU_PANEL + '="' + sectionKey + '"]');
        if (panel) panel.classList.toggle(CSS_OPEN, nextOpen);

        toggleElement.classList.toggle(CSS_OPEN, nextOpen);
        toggleElement.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');

        if (!VghLantern__Viewport3dControls__PersistOpen) return;

        var patch  =  {};
        patch[PERSIST_FIELD[sectionKey]]  =  nextOpen;
        VghLantern__Viewport3dControls__QueueSave(patch);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Bind Delegated Menu Interaction
    // ------------------------------------------------------------
    // Delegated once onto the menu column, which survives every repaint, so
    // rebuilding the card never leaks listeners.
    function VghLantern__Viewport3dControls__BindDelegated() {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        if (!hostElement || VghLantern__Viewport3dControls__IsBound) return;

        hostElement.addEventListener('click', function(ev) {
            var sectionToggle  =  ev.target.closest('[' + ATTR_MENU_SECTION + ']');
            if (sectionToggle) {
                ev.preventDefault();
                VghLantern__Viewport3dControls__ToggleSection(sectionToggle.getAttribute(ATTR_MENU_SECTION), sectionToggle);
                return;
            }

            var presetEl  =  ev.target.closest('[' + ATTR_PRESET + ']');
            if (presetEl) {
                VghLantern__Viewport3dControls__Invoke('OnPreset', presetEl.getAttribute(ATTR_PRESET));
                return;
            }

            var displayEl  =  ev.target.closest('[' + ATTR_DISPLAY_MODE + ']');
            if (displayEl) {
                VghLantern__Viewport3dControls__Invoke('OnDisplayMode', displayEl.getAttribute(ATTR_DISPLAY_MODE));
                return;
            }

            var elementEl  =  ev.target.closest('[' + ATTR_ELEMENT_VIEW + ']');
            if (elementEl) {
                VghLantern__Viewport3dControls__Invoke('OnElementView', elementEl.getAttribute(ATTR_ELEMENT_VIEW));
                return;
            }

            var sectionEl  =  ev.target.closest('[' + ATTR_SECTION_MODE + ']');
            if (sectionEl) {
                VghLantern__Viewport3dControls__Invoke('OnSectionMode', sectionEl.getAttribute(ATTR_SECTION_MODE));
                return;
            }

            var measureToolEl  =  ev.target.closest('[' + ATTR_MEASURE_TOOL + ']');
            if (measureToolEl) {
                VghLantern__Viewport3dControls__Invoke('OnMeasureTool', measureToolEl.getAttribute(ATTR_MEASURE_TOOL));
                return;
            }

            var precisionEl  =  ev.target.closest('[' + ATTR_PRECISION + ']');
            if (precisionEl) {
                VghLantern__Viewport3dControls__Invoke('OnMeasurePrecision', precisionEl.getAttribute(ATTR_PRECISION));
                return;
            }

            var measureEl  =  ev.target.closest('[' + ATTR_MEASURE_DO + ']');
            if (measureEl) {
                VghLantern__Viewport3dControls__OnMeasureAction(measureEl);
                return;
            }

            var actionEl  =  ev.target.closest('[' + ATTR_ACTION + ']');
            if (actionEl && actionEl.getAttribute(ATTR_ACTION) === ACTION_ZOOM_FIT) {
                VghLantern__Viewport3dControls__Invoke('OnZoomExtents');
                return;
            }
            if (actionEl && actionEl.getAttribute(ATTR_ACTION) === ACTION_ROOF_VENTS) {
                VghLantern__Viewport3dControls__Invoke('OnRoofVents');
                return;
            }
            if (actionEl && actionEl.getAttribute(ATTR_ACTION) === ACTION_VENT_FOLD) {
                VghLantern__Viewport3dControls__ToggleOpeningFold();
                return;
            }
            if (actionEl && actionEl.getAttribute(ATTR_ACTION) === ACTION_VENT_TOGGLE) {
                VghLantern__Viewport3dControls__Invoke('OnVentToggle');
                return;
            }

            var ventPresetEl  =  ev.target.closest('[' + ATTR_VENT_PRESET + ']');
            if (ventPresetEl) {
                VghLantern__Viewport3dControls__Invoke('OnVentPreset', ventPresetEl.getAttribute(ATTR_VENT_PRESET));
            }
        });

        hostElement.addEventListener('change', function(ev) {
            var cutEl  =  ev.target.closest('[' + ATTR_CUT_POSITION + ']');
            if (cutEl) {
                VghLantern__Viewport3dControls__OnCutPositionInput(cutEl);    // <-- A typed value lands on Enter or leaving the box
                return;
            }

            var chooseEl  =  ev.target.closest('[' + ATTR_VENT_CHOOSE + ']');
            if (chooseEl) {
                VghLantern__Viewport3dControls__Invoke('OnVentChoose', chooseEl.value || '');
                return;
            }

            var angleEl  =  ev.target.closest('[' + ATTR_VENT_ANGLE + ']');
            if (angleEl) {
                VghLantern__Viewport3dControls__OnVentAngleInput(angleEl,
                    angleEl.getAttribute(ATTR_VENT_ANGLE) === 'slider' ? 'commit' : 'typed');
                return;
            }

            var selectEl  =  ev.target.closest('[' + ATTR_LANTERN + ']');
            if (!selectEl) return;
            VghLantern__Viewport3dControls__Invoke('OnLanternSelected', parseInt(selectEl.value, 10));
        });

        // Every step of a slider drag, so the cut follows the hand. The typed box
        // reports on change only: a half-typed number is not a position.
        hostElement.addEventListener('input', function(ev) {
            var cutEl  =  ev.target.closest('[' + ATTR_CUT_POSITION + '="slider"]');
            if (cutEl) {
                VghLantern__Viewport3dControls__OnCutPositionInput(cutEl);
                return;
            }

            var angleEl  =  ev.target.closest('[' + ATTR_VENT_ANGLE + '="slider"]');
            if (angleEl) VghLantern__Viewport3dControls__OnVentAngleInput(angleEl, 'live');
        });

        // Drag is bound to the column too, so the handle inside a repainted card is
        // picked up without rebinding.
        hostElement.addEventListener('mousedown', function(ev) {
            var handle  =  ev.target.closest('[' + ATTR_DRAG_HANDLE + ']');
            if (!handle || ev.button !== 0) return;

            var container  =  VghLantern__Viewport3dControls__Container();
            if (!container) return;

            ev.preventDefault();
            var hostRect  =  hostElement.getBoundingClientRect();

            VghLantern__Viewport3dControls__Drag.isDragging  =  true;
            VghLantern__Viewport3dControls__Drag.offsetX     =  ev.clientX - hostRect.left;
            VghLantern__Viewport3dControls__Drag.offsetY     =  ev.clientY - hostRect.top;

            document.addEventListener('mousemove', VghLantern__Viewport3dControls__OnDragMove);
            document.addEventListener('mouseup',   VghLantern__Viewport3dControls__OnDragEnd);
        });

        hostElement.addEventListener('dblclick', function(ev) {
            if (!ev.target.closest('[' + ATTR_DRAG_HANDLE + ']')) return;
            ev.preventDefault();
            VghLantern__Viewport3dControls__DockMenu();
        });

        VghLantern__Viewport3dControls__IsBound  =  true;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Report a Cut Position Moved by the Slider or Typed
    // ------------------------------------------------------------
    // The other input is brought into step at once, so the box reads the slider's
    // value while it is dragged. An empty or unreadable box returns the cut to its
    // configured start (the Layout passes anything but a number on as that).
    function VghLantern__Viewport3dControls__OnCutPositionInput(inputEl) {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        var info         =  VghLantern__Viewport3dControls__CutPosition;
        if (!hostElement || !info) return;

        var valueMm  =  parseFloat(inputEl.value);
        if (isNaN(valueMm)) {
            VghLantern__Viewport3dControls__Invoke('OnSectionPosition', null);
            return;
        }

        valueMm  =  Math.min(info.MaxMm, Math.max(info.MinMm, valueMm));
        var role     =  inputEl.getAttribute(ATTR_CUT_POSITION);
        var otherEl  =  hostElement.querySelector('[' + ATTR_CUT_POSITION + '="' + (role === 'slider' ? 'numeric' : 'slider') + '"]');
        if (otherEl) otherEl.value  =  String(VghLantern__Viewport3dControls__RoundToStep(valueMm, info.StepMm));
        if (role === 'numeric') inputEl.value  =  String(VghLantern__Viewport3dControls__RoundToStep(valueMm, info.StepMm));

        VghLantern__Viewport3dControls__Invoke('OnSectionPosition', valueMm);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Report an Opening Angle Moved by the Slider or Typed
    // ------------------------------------------------------------
    // phase 'live' (a drag step), 'commit' (the drag ends) or 'typed'. The other
    // input and the fold's read out are brought into step at once. A typed
    // value outside the range is held to it; an unreadable one puts the box
    // back to the angle the vents are at.
    function VghLantern__Viewport3dControls__OnVentAngleInput(inputEl, phase) {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        var opening      =  VghLantern__Viewport3dControls__RoofVents.Opening;
        if (!hostElement || !opening) return;

        var angle  =  parseFloat(inputEl.value);
        if (isNaN(angle)) {
            inputEl.value  =  String(VghLantern__Viewport3dControls__RoundAngle(opening.AngleDeg, opening));
            return;
        }

        angle  =  Math.min(opening.MaxDeg, Math.max(0, angle));
        var shown    =  VghLantern__Viewport3dControls__RoundAngle(angle, opening);
        var role     =  inputEl.getAttribute(ATTR_VENT_ANGLE);
        var otherEl  =  hostElement.querySelector('[' + ATTR_VENT_ANGLE + '="' + (role === 'slider' ? 'numeric' : 'slider') + '"]');
        if (otherEl) otherEl.value  =  String(shown);
        if (role === 'numeric') inputEl.value  =  String(shown);

        var valueEl  =  hostElement.querySelector('.' + CSS_FOLD_VALUE);
        if (valueEl) valueEl.textContent  =  shown + LABEL_DEG_UNIT;

        VghLantern__Viewport3dControls__Invoke('OnVentAngle', angle, phase);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Fold or Unfold the Opening Panel
    // ------------------------------------------------------------
    // Not saved with the menu: the panel starts folded on every page load, and
    // a repaint keeps it as the reviewer left it.
    function VghLantern__Viewport3dControls__ToggleOpeningFold() {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        VghLantern__Viewport3dControls__OpeningOpen  =  !VghLantern__Viewport3dControls__OpeningOpen;
        if (!hostElement) return;

        var fold   =  hostElement.querySelector('.' + CSS_FOLD);
        var panel  =  hostElement.querySelector('[' + ATTR_VENT_PANEL + ']');
        var isOpen =  VghLantern__Viewport3dControls__OpeningOpen;
        if (fold) {
            fold.classList.toggle(CSS_OPEN, isOpen);
            fold.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        }
        if (panel) panel.hidden  =  !isOpen;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Act on a Measure Section Button
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__OnMeasureAction(buttonEl) {
        var action  =  buttonEl.getAttribute(ATTR_MEASURE_DO);
        var id      =  buttonEl.getAttribute(ATTR_MEASURE_ID) || '';

        if (action === ACTION_CLEAR) {
            VghLantern__Viewport3dControls__ArmOrClear();
            return;
        }
        if (action === ACTION_DELETE) {
            VghLantern__Viewport3dControls__Invoke('OnMeasureDelete', id);
            return;
        }
        if (action === ACTION_SELECT) {
            var isPicked  =  buttonEl.getAttribute('aria-pressed') === 'true';
            VghLantern__Viewport3dControls__Invoke('OnMeasureSelect', isPicked ? '' : id);   // <-- A second click on a picked row lets it go
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Swap the Clear All Button for a Fresh One, in Place
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__RefreshClearButton() {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        if (!hostElement) return;

        var current  =  hostElement.querySelector('[' + ATTR_MEASURE_DO + '="' + ACTION_CLEAR + '"]');
        if (!current) return;

        var holder  =  document.createElement('div');
        holder.innerHTML  =  VghLantern__Viewport3dControls__BuildClearButton();
        if (holder.firstChild) current.parentNode.replaceChild(holder.firstChild, current);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Stand Clear All Down
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__DisarmClear() {
        if (VghLantern__Viewport3dControls__ClearTimerId) clearTimeout(VghLantern__Viewport3dControls__ClearTimerId);
        VghLantern__Viewport3dControls__ClearTimerId  =  null;

        if (!VghLantern__Viewport3dControls__ClearArmed) return;
        VghLantern__Viewport3dControls__ClearArmed  =  false;
        VghLantern__Viewport3dControls__RefreshClearButton();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Arm Clear All, or Clear on the Second Press
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__ArmOrClear() {
        if (VghLantern__Viewport3dControls__ClearArmed) {
            VghLantern__Viewport3dControls__DisarmClear();
            VghLantern__Viewport3dControls__Invoke('OnMeasureClear');
            return;
        }

        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        var waitMs        =  ConfigLoader.VghLantern__ConfigLoader__RequireNumber(
            VghLantern__Viewport3dControls__MeasureConfig('Menu'), 'ClearConfirmMs',
            'Na__Measure3d__Config.json -> VghLantern__Measure3d__Config__Menu');

        VghLantern__Viewport3dControls__ClearArmed  =  true;
        VghLantern__Viewport3dControls__RefreshClearButton();
        VghLantern__Viewport3dControls__ClearTimerId  =  setTimeout(VghLantern__Viewport3dControls__DisarmClear, waitMs);
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Invoke a Registered Callback If Present
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__Invoke(callbackKey, argument, detail) {
        var handler  =  VghLantern__Viewport3dControls__Callbacks[callbackKey];
        if (typeof handler === 'function') handler(argument, detail);                // <-- detail: the vent angle's phase (v0.10.24)
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Set a Highlight Across One Attribute's Buttons
    // ------------------------------------------------------------
    // Highlights are moved in place rather than by repainting, for the same reason
    // section toggles are: a repaint would rebuild the lantern selector mid-click.
    function VghLantern__Viewport3dControls__Highlight(attributeName, activeKey) {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        if (!hostElement) return;

        var buttons  =  hostElement.querySelectorAll('[' + attributeName + ']');
        var i;
        for (i = 0; i < buttons.length; i++) {
            if (buttons[i].getAttribute(attributeName) === activeKey) {
                buttons[i].classList.add(CSS_BTN_ACTIVE);
            } else {
                buttons[i].classList.remove(CSS_BTN_ACTIVE);
            }
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API Implementation
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Paint the Card Into the Held Host
    // ------------------------------------------------------------
    function VghLantern__Viewport3dControls__Paint() {
        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        if (!hostElement) return;

        hostElement.innerHTML  =  VghLantern__Viewport3dControls__BuildCard(
            VghLantern__Viewport3dControls__ModeConfig());

        VghLantern__Viewport3dControls__ApplyPosition();
    }
    // ------------------------------------------------------------


    // FUNCTION | Render the Menu Into Its Host
    // ------------------------------------------------------------
    function VghLantern__Viewport3d__Controls__Render(hostElement, callbacks) {
        if (!hostElement) return;

        VghLantern__Viewport3dControls__HostElement  =  hostElement;
        if (callbacks) VghLantern__Viewport3dControls__Callbacks  =  callbacks;

        hostElement.classList.add(CSS_COLUMN);

        VghLantern__Viewport3dControls__RefreshMenuState();                   // <-- Config defaults now, the user file when it lands
        VghLantern__Viewport3dControls__Paint();
        VghLantern__Viewport3dControls__BindDelegated();
        VghLantern__Viewport3dControls__RequestPersistedState();
    }
    // ------------------------------------------------------------


    // FUNCTION | Highlight the Preset Currently Applied to the Camera
    // ------------------------------------------------------------
    function VghLantern__Viewport3d__Controls__SetActivePreset(presetKey) {
        VghLantern__Viewport3dControls__ActivePreset  =  presetKey || '';
        VghLantern__Viewport3dControls__Highlight(ATTR_PRESET, VghLantern__Viewport3dControls__ActivePreset);
    }
    // ------------------------------------------------------------


    // FUNCTION | Highlight the Display Mode the Surface Is In
    // ------------------------------------------------------------
    function VghLantern__Viewport3d__Controls__SetActiveDisplayMode(modeKey) {
        VghLantern__Viewport3dControls__ActiveDisplay  =  modeKey || '';
        VghLantern__Viewport3dControls__Highlight(ATTR_DISPLAY_MODE, VghLantern__Viewport3dControls__ActiveDisplay);
    }
    // ------------------------------------------------------------


    // FUNCTION | Highlight the Element View the Surface Is In
    // ------------------------------------------------------------
    function VghLantern__Viewport3d__Controls__SetActiveElementView(viewKey) {
        VghLantern__Viewport3dControls__ActiveElement  =  viewKey || '';
        VghLantern__Viewport3dControls__Highlight(ATTR_ELEMENT_VIEW, VghLantern__Viewport3dControls__ActiveElement);
    }
    // ------------------------------------------------------------


    // FUNCTION | Highlight the Cut the Surface Is Showing
    // ------------------------------------------------------------
    function VghLantern__Viewport3d__Controls__SetActiveSectionMode(modeKey) {
        VghLantern__Viewport3dControls__ActiveSection  =  modeKey || '';
        VghLantern__Viewport3dControls__Highlight(ATTR_SECTION_MODE, VghLantern__Viewport3dControls__ActiveSection);
    }
    // ------------------------------------------------------------


    // FUNCTION | Show Where the Cut Is, or Hide the Slider While Uncut
    // ------------------------------------------------------------
    // info is the pipeline's GetSectionPosition: { PositionMm, MinMm, MaxMm, StepMm }
    // or null. Moved in place; an input that has the focus (being dragged or typed
    // in) keeps its own value, so a report never fights the hand.
    function VghLantern__Viewport3d__Controls__SetSectionPosition(info) {
        VghLantern__Viewport3dControls__CutPosition  =  info || null;

        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        if (!hostElement) return;

        var group  =  hostElement.querySelector('.' + CSS_CUT_POSITION);
        if (!group) return;

        if (!info) {
            group.hidden  =  true;
            return;
        }
        group.hidden  =  false;

        var inputs  =  group.querySelectorAll('[' + ATTR_CUT_POSITION + ']');
        var valueText  =  String(VghLantern__Viewport3dControls__RoundToStep(info.PositionMm, info.StepMm));
        var i;
        for (i = 0; i < inputs.length; i++) {
            inputs[i].min   =  String(info.MinMm);
            inputs[i].max   =  String(info.MaxMm);
            inputs[i].step  =  String(info.StepMm);
            if (inputs[i] !== document.activeElement) inputs[i].value  =  valueText;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Show the Roof Vents Group as the Surface Reports It (v0.10.17)
    // ------------------------------------------------------------
    // info: { VentCount, AnyOpen, Notice } from the pipeline. Updated in place; the
    // card is repainted only when the group must appear and is not in the markup
    // (a config with no other display controls).
    function VghLantern__Viewport3d__Controls__SetRoofVents(info) {
        var next  =  {
            VentCount : (info && typeof info.VentCount === 'number') ? info.VentCount : 0,
            AnyOpen   : !!(info && info.AnyOpen),
            Notice    : (info && typeof info.Notice === 'string') ? info.Notice : '',
            Opening   : (info && info.Opening && typeof info.Opening === 'object') ? info.Opening : null
        };
        VghLantern__Viewport3dControls__RoofVents  =  next;

        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        if (!hostElement) return;

        var shown  =  VghLantern__Viewport3dControls__RoofVentsShown(next);
        var group  =  hostElement.querySelector('.' + CSS_ROOF_VENTS);
        if (!group) {
            if (shown) VghLantern__Viewport3dControls__Paint();
            return;
        }
        group.hidden  =  !shown;

        var button  =  group.querySelector('[' + ATTR_ACTION + '="' + ACTION_ROOF_VENTS + '"]');
        if (button) {
            button.hidden       =  next.VentCount === 0;
            button.textContent  =  next.AnyOpen ? LABEL_SHUT_ALL : LABEL_OPEN_ALL;   // <-- An action, never shown as selected (v0.10.24)
        }

        var notice  =  group.querySelector('.' + CSS_NOTICE);
        if (notice) {
            notice.hidden       =  !next.Notice;
            notice.textContent  =  next.Notice;
        }

        VghLantern__Viewport3dControls__SyncOpening(group, next);
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Keep the Opening Fold and Panel in Step, In Place (D33)
    // ------------------------------------------------------------
    // The panel is rebuilt only when its vents, presets or range change; the
    // angle, the chosen vent and Open / Shut are moved in place. An input the
    // reviewer has hold of (a slider mid-drag, a box being typed in) is never
    // written over.
    function VghLantern__Viewport3dControls__SyncOpening(group, info) {
        var fold     =  group.querySelector('.' + CSS_FOLD);
        var panel    =  group.querySelector('[' + ATTR_VENT_PANEL + ']');
        var opening  =  info.Opening;
        var canOpen  =  VghLantern__Viewport3dControls__OpeningShown(info);
        if (!fold || !panel) return;

        fold.hidden   =  !canOpen;
        var isOpen    =  canOpen && VghLantern__Viewport3dControls__OpeningOpen;
        panel.hidden  =  !isOpen;
        fold.classList.toggle(CSS_OPEN, isOpen);
        fold.setAttribute('aria-expanded', isOpen ? 'true' : 'false');

        var valueEl  =  fold.querySelector('.' + CSS_FOLD_VALUE);
        if (valueEl) valueEl.textContent  =  VghLantern__Viewport3dControls__AngleText(opening);

        if (!canOpen) {
            panel.innerHTML  =  '';
            VghLantern__Viewport3dControls__OpeningSig  =  '';
            return;
        }

        var signature  =  VghLantern__Viewport3dControls__OpeningSignature(opening);
        if (signature !== VghLantern__Viewport3dControls__OpeningSig) {
            var active  =  document.activeElement;
            var holding =  active && panel.contains(active) && active.getAttribute(ATTR_VENT_ANGLE) === 'slider';
            if (!holding) {
                panel.innerHTML  =  VghLantern__Viewport3dControls__BuildOpeningBody(opening);
                VghLantern__Viewport3dControls__OpeningSig  =  signature;
                return;
            }
        }

        var chooser  =  panel.querySelector('[' + ATTR_VENT_CHOOSE + ']');
        if (chooser && chooser !== document.activeElement) chooser.value  =  opening.ChosenVentId || '';

        var shown  =  String(VghLantern__Viewport3dControls__RoundAngle(opening.AngleDeg, opening));
        var inputs =  panel.querySelectorAll('[' + ATTR_VENT_ANGLE + ']');
        for (var i = 0; i < inputs.length; i++) {
            if (inputs[i] === document.activeElement) continue;
            inputs[i].max    =  String(opening.MaxDeg);
            inputs[i].value  =  shown;
        }

        var toggle  =  panel.querySelector('[' + ATTR_ACTION + '="' + ACTION_VENT_TOGGLE + '"]');
        if (toggle) {
            toggle.textContent  =  opening.AnyOpen ? LABEL_SHUT : LABEL_OPEN;
        }

        var presetOn  =  {};
        (opening.Presets || []).forEach(function(preset) { presetOn[preset.Key]  =  !!preset.On; });
        var presetEls  =  panel.querySelectorAll('[' + ATTR_VENT_PRESET + ']');
        for (var p = 0; p < presetEls.length; p++) {
            var isOn  =  !!presetOn[presetEls[p].getAttribute(ATTR_VENT_PRESET)];
            presetEls[p].classList.toggle(CSS_BTN_ACTIVE, isOn);
            presetEls[p].setAttribute('aria-pressed', isOn ? 'true' : 'false');
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Highlight the Measure Tool That Is On ('' for none)
    // ------------------------------------------------------------
    function VghLantern__Viewport3d__Controls__SetActiveMeasureTool(toolKey) {
        VghLantern__Viewport3dControls__ActiveTool  =  toolKey || '';
        VghLantern__Viewport3dControls__Highlight(ATTR_MEASURE_TOOL, VghLantern__Viewport3dControls__ActiveTool);
    }
    // ------------------------------------------------------------


    // FUNCTION | Highlight the Precision Dimensions Print At
    // ------------------------------------------------------------
    function VghLantern__Viewport3d__Controls__SetActiveMeasurePrecision(precisionKey) {
        VghLantern__Viewport3dControls__ActiveDecimal  =  precisionKey || '';
        VghLantern__Viewport3dControls__Highlight(ATTR_PRECISION, VghLantern__Viewport3dControls__ActiveDecimal);
    }
    // ------------------------------------------------------------


    // FUNCTION | Show the Dimensions Taken, Repainting the List in Place
    // ------------------------------------------------------------
    // revision is the tool's list revision. A report with the same revision is a
    // frame of a live line, which changes nothing here, so the rows are left alone
    // and never rebuilt under a cursor reaching for one.
    function VghLantern__Viewport3d__Controls__SetMeasurements(rows, revision) {
        if (revision === VghLantern__Viewport3dControls__MeasureRev) return;

        VghLantern__Viewport3dControls__MeasureRev   =  revision;
        VghLantern__Viewport3dControls__MeasureRows  =  Array.isArray(rows) ? rows : [];

        var hostElement  =  VghLantern__Viewport3dControls__HostElement;
        if (!hostElement) return;

        var list  =  hostElement.querySelector('.' + CSS_MEASURE_LIST);
        if (list) list.innerHTML  =  VghLantern__Viewport3dControls__BuildMeasureRows();

        if (!VghLantern__Viewport3dControls__MeasureRows.length) VghLantern__Viewport3dControls__DisarmClear();
        VghLantern__Viewport3dControls__RefreshClearButton();
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__Viewport3d__Controls__Render               : VghLantern__Viewport3d__Controls__Render,
        VghLantern__Viewport3d__Controls__SetActivePreset      : VghLantern__Viewport3d__Controls__SetActivePreset,
        VghLantern__Viewport3d__Controls__SetActiveDisplayMode : VghLantern__Viewport3d__Controls__SetActiveDisplayMode,
        VghLantern__Viewport3d__Controls__SetActiveElementView : VghLantern__Viewport3d__Controls__SetActiveElementView,
        VghLantern__Viewport3d__Controls__SetActiveSectionMode : VghLantern__Viewport3d__Controls__SetActiveSectionMode,
        VghLantern__Viewport3d__Controls__SetSectionPosition   : VghLantern__Viewport3d__Controls__SetSectionPosition,
        VghLantern__Viewport3d__Controls__SetRoofVents         : VghLantern__Viewport3d__Controls__SetRoofVents,
        VghLantern__Viewport3d__Controls__SetActiveMeasureTool : VghLantern__Viewport3d__Controls__SetActiveMeasureTool,
        VghLantern__Viewport3d__Controls__SetActiveMeasurePrecision : VghLantern__Viewport3d__Controls__SetActiveMeasurePrecision,
        VghLantern__Viewport3d__Controls__SetMeasurements      : VghLantern__Viewport3d__Controls__SetMeasurements
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Viewport3d__Controls  =  VghLantern__Viewport3d__Controls;
