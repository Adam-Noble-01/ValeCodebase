/* =============================================================================
   VGHLANTERN - SPECIFICATION | SECTION MANAGER
   =============================================================================

   FILE       : VghLantern__Specification__SectionManager__.js
   NAMESPACE  : VghLantern
   MODULE     : System - Specification - SectionManager
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Orchestrate the Specification mode - factory department landing
                page, sub-department cutting sheets, editable row descriptions,
                and overview schedules
   CREATED    : 30-Jul-2026
   UPDATED    : 16-Dec-2026 (v0.10.28 - Vale Factory Department Landing Page)

   DESCRIPTION:
   - Owns the interactive Specification mode:
       1. Landing Page with bespoke Vale architectural SVG buttons for Project
          Overview and the six Vale factory sub-departments (Timber Shop, Glass
          Shop, Metal Shop, Paint Shop, Pre-Assembly, Shipping).
       2. Sub-department navigation inside Timber Shop (Saw Mill / Wood Machine
          Shop) and Metal Shop (Aluminium Metalwork / Leadwork).
       3. On-demand sheet computation: neither GlazingSchedule nor FactorySheets
          runs until its department opens (never on boot, landing page or edits).
       4. Delegated, debounced persistence for user-typable row Description
          comments stored on Lantern__Notes__Config__SpecRowDescriptions.
   - Preserves DescribeDocument() verbatim for Preview and Send and DocIssueHandler,
     keeping the client quotation pack unaffected until Stage 2 PDF integration.

   ============================================================================= */

// =============================================================================
// REGION | Specification Section Manager Module
// =============================================================================

const VghLantern__Specification__SectionManager = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Identifiers and CSS Classes
    // ------------------------------------------------------------
    const DOM_MODE_PANEL       =  'VghLantern__App__ModeSpecification';
    const DOM_CONTAINER        =  'VghLantern__Specification__Container';
    const DOM_HEADER           =  'VghLantern__Specification__HeaderBlock';
    const DOM_SECTIONS         =  'VghLantern__Specification__SectionsContainer';
    const DOM_NOTES_HOST       =  'VghLantern__Specification__JobNotesContainer';

    const CSS_SECTION          =  'VghLantern__Spec__Section';
    const CSS_SECTION_HEAD     =  'VghLantern__Spec__SectionHeader';
    const CSS_SECTION_BODY     =  'VghLantern__Spec__SectionBody';
    const CSS_CARET            =  'VghLantern__Spec__SectionCaret';
    const CSS_COLLAPSED        =  'VghLantern__Spec__Section--collapsed';
    const CSS_EMPTY_STATE      =  'VghLantern__Spec__EmptyState';
    const CSS_NOTES_PARKED     =  'VghLantern__Spec__NotesParked';

    const ATTR_SECTION_KEY     =  'data-vghlantern-spec-section';
    const ATTR_DEFERRED        =  'data-vghlantern-spec-deferred';
    const ATTR_DEPT_BTN        =  'data-vghlantern-spec-dept';
    const ATTR_SUBDEPT_BTN     =  'data-vghlantern-spec-subdept';
    const ATTR_JUMP_DEPT       =  'data-vghlantern-spec-jump-dept';
    const ATTR_JUMP_SUB        =  'data-vghlantern-spec-jump-sub';
    const ATTR_LANTERN_BTN     =  'data-vghlantern-spec-lantern';
    const ATTR_BACK_HOME       =  'data-vghlantern-spec-home';
    const ATTR_ROW_DESC_KEY    =  'data-vghlantern-row-desc-key';
    const ATTR_ROW_LANTERN_IDX =  'data-vghlantern-lantern-index';
    const ATTR_BUBBLE_CODE     =  'data-vghlantern-bubble-code';
    const ATTR_BUBBLE_NAME     =  'data-vghlantern-bubble-name';
    const ATTR_BUBBLE_DETAIL   =  'data-vghlantern-bubble-detail';
    const ATTR_ROW_CODE        =  'data-vghlantern-spec-row-code';
    const POPOVER_ID           =  'VghLantern__Spec__BubblePopover';
    const CSS_BUBBLE           =  'VghLantern__Spec__MapBubble';
    const CSS_BUBBLE_ACTIVE    =  'VghLantern__Spec__MapBubble--active';
    const CSS_ROW_HIGHLIGHT    =  'VghLantern__Spec__Row--highlighted';
    const STATUS_SELECT_ID     =  'VghLantern__Spec__StatusSelect';
    const METADATA_BLOCK       =  'VghLantern__ProjectFile__Metadata';
    const STATUS_FIELD         =  'VghLantern__ProjectFile__Metadata__DocumentStatus';

    const FACTORY_CONFIG_KEY   =  'VghLantern__Specification__Config__FactoryDepartments';
    const PROJECT_LANTERNS     =  'VghLantern__ProjectFile__Lanterns';
    const NOTES_BLOCK          =  'Lantern__Notes__Config';
    const ROW_DESC_FIELD       =  'Lantern__Notes__Config__SpecRowDescriptions';

    const NOTES_RENDERER       =  'notes';
    const GLAZING_RENDERER     =  'glazingPanels';
    const ON_DEMAND_RENDERERS  =  [GLAZING_RENDERER];
    // ------------------------------------------------------------


    // MODULE VARIABLES | Navigation, Collapse, Cache and Row-Note Timers
    // ------------------------------------------------------------
    let VghLantern__SectionManager__CollapseState     =  {};
    let VghLantern__SectionManager__CachedModel       =  null;
    let VghLantern__SectionManager__ActiveDepartment  =  null;                 // <-- null = Factory Landing Page
    let VghLantern__SectionManager__ActiveSubDept     =  {
        timberShop : 'sawMill',
        metalShop  : 'aluminiumMetalwork'
    };
    let VghLantern__SectionManager__ActiveLanternIdx  =  0;
    let VghLantern__SectionManager__IsBound           =  false;
    let VghLantern__SectionManager__PendingDescWrites =  {};                   // <-- compositeKey -> { LanternIndex, RowKey, Value, TimerId }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config and Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Read the Specification Config Root
    // ------------------------------------------------------------
    function VghLantern__SectionManager__SpecConfig() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader) return {};
        return ConfigLoader.VghLantern__ConfigLoader__GetSection('Specification') || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read the Factory Departments Config Block
    // ------------------------------------------------------------
    function VghLantern__SectionManager__FactoryConfig() {
        return VghLantern__SectionManager__SpecConfig()[FACTORY_CONFIG_KEY] || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Find One Department Descriptor by Key
    // ------------------------------------------------------------
    function VghLantern__SectionManager__FindDepartment(deptKey) {
        var depts  =  VghLantern__SectionManager__FactoryConfig().Departments || [];
        var i;
        for (i = 0; i < depts.length; i++) {
            if (depts[i].Key === deptKey) return depts[i];
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Escape Text for Safe Markup Insertion
    // ------------------------------------------------------------
    function VghLantern__SectionManager__Escape(value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Report Whether the Specification Panel Is Active
    // ------------------------------------------------------------
    function VghLantern__SectionManager__IsModeVisible() {
        var panel  =  document.getElementById(DOM_MODE_PANEL);
        return !!(panel && panel.classList.contains('VghLantern__App__ModePanel--active'));
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Resolve Collapsed State for an Overview Section
    // ------------------------------------------------------------
    function VghLantern__SectionManager__IsCollapsed(section) {
        if (VghLantern__SectionManager__CollapseState[section.Key] === undefined) {
            VghLantern__SectionManager__CollapseState[section.Key]  =  (section.StartExpanded === false);
        }
        return VghLantern__SectionManager__CollapseState[section.Key];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read the Live Lantern List From StateManager
    // ------------------------------------------------------------
    function VghLantern__SectionManager__ProjectLanterns() {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        if (!StateManager) return [];
        var project  =  StateManager.VghLantern__StateManager__GetCurrentProject();
        return (project && Array.isArray(project[PROJECT_LANTERNS])) ? project[PROJECT_LANTERNS] : [];
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Park the Persistent Job Notes Host Safely Before Re-Render
    // ------------------------------------------------------------
    // Never allow sectionsHost.innerHTML = ... to destroy DOM_NOTES_HOST while it
    // is mounted inside the Overview section. Moving it back to DOM_CONTAINER keeps
    // its delegated listener and live textarea intact across department switches.
    function VghLantern__SectionManager__ParkNotesHost() {
        var container  =  document.getElementById(DOM_CONTAINER);
        var notesHost  =  document.getElementById(DOM_NOTES_HOST);
        if (!container || !notesHost) return;
        notesHost.classList.add(CSS_NOTES_PARKED);
        if (notesHost.parentNode !== container) {
            container.appendChild(notesHost);
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Mount the Live Job Notes Host Into the Overview Notes Section
    // ------------------------------------------------------------
    function VghLantern__SectionManager__MountNotesHost(sectionsContainer) {
        var notesHost  =  document.getElementById(DOM_NOTES_HOST);
        if (!notesHost) return;

        var notesSection  =  sectionsContainer.querySelector('[' + ATTR_SECTION_KEY + '="jobNotes"]');
        if (!notesSection) return;

        var body  =  notesSection.querySelector('.' + CSS_SECTION_BODY);
        if (body) {
            notesHost.classList.remove(CSS_NOTES_PARKED);
            body.appendChild(notesHost);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Editable Row Description Persistence
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Write One Row Description Onto the Lantern Object
    // ------------------------------------------------------------
    function VghLantern__SectionManager__CommitRowDescription(lanternIndex, rowKey, rawValue) {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        if (!StateManager || !rowKey) return;

        var project   =  StateManager.VghLantern__StateManager__GetCurrentProject();
        var lanterns  =  (project && Array.isArray(project[PROJECT_LANTERNS])) ? project[PROJECT_LANTERNS] : [];
        var lantern   =  lanterns[lanternIndex];
        if (!lantern) return;

        var descCfg   =  VghLantern__SectionManager__FactoryConfig().RowDescriptions || {};
        var maxChars  =  Number(descCfg.MaxCharacters) || 300;
        var cleanVal  =  String(rawValue === undefined || rawValue === null ? '' : rawValue).slice(0, maxChars);

        if (!lantern[NOTES_BLOCK] || typeof lantern[NOTES_BLOCK] !== 'object') {
            lantern[NOTES_BLOCK]  =  {};
        }
        if (!lantern[NOTES_BLOCK][ROW_DESC_FIELD] || typeof lantern[NOTES_BLOCK][ROW_DESC_FIELD] !== 'object') {
            lantern[NOTES_BLOCK][ROW_DESC_FIELD]  =  {};
        }

        var map       =  lantern[NOTES_BLOCK][ROW_DESC_FIELD];
        var existing  =  typeof map[rowKey] === 'string' ? map[rowKey] : '';
        if (existing === cleanVal) return;                                     // <-- Nothing changed; never dirty the project

        if (cleanVal === '') delete map[rowKey];
        else                 map[rowKey]  =  cleanVal;

        StateManager.VghLantern__StateManager__MarkDirty();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Queue a Debounced Write for One Row Description Input
    // ------------------------------------------------------------
    function VghLantern__SectionManager__QueueRowDescription(lanternIndex, rowKey, value) {
        var descCfg     =  VghLantern__SectionManager__FactoryConfig().RowDescriptions || {};
        var debounceMs  =  Number(descCfg.AutosaveDebounceMs) || 700;
        var mapKey      =  String(lanternIndex) + '::' + rowKey;

        if (VghLantern__SectionManager__PendingDescWrites[mapKey] && VghLantern__SectionManager__PendingDescWrites[mapKey].TimerId !== null) {
            clearTimeout(VghLantern__SectionManager__PendingDescWrites[mapKey].TimerId);
        }

        var timerId  =  setTimeout(function() {
            delete VghLantern__SectionManager__PendingDescWrites[mapKey];
            VghLantern__SectionManager__CommitRowDescription(lanternIndex, rowKey, value);
        }, debounceMs);

        VghLantern__SectionManager__PendingDescWrites[mapKey]  =  {
            LanternIndex : lanternIndex,
            RowKey       : rowKey,
            Value        : value,
            TimerId      : timerId
        };
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Flush Every Pending Row Description Write Immediately
    // ------------------------------------------------------------
    function VghLantern__SectionManager__FlushRowDescriptions() {
        var keys  =  Object.keys(VghLantern__SectionManager__PendingDescWrites);
        var i, pending;
        for (i = 0; i < keys.length; i++) {
            pending  =  VghLantern__SectionManager__PendingDescWrites[keys[i]];
            if (!pending) continue;
            if (pending.TimerId !== null) clearTimeout(pending.TimerId);
            delete VghLantern__SectionManager__PendingDescWrites[keys[i]];
            VghLantern__SectionManager__CommitRowDescription(pending.LanternIndex, pending.RowKey, pending.Value);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Legacy Overview Section Body Resolution (Also Used by DescribeDocument)
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Build the Body Markup for One Overview Section
    // ------------------------------------------------------------
    function VghLantern__SectionManager__BuildSectionBody(section, documentModel, isStatic) {
        var Schedules  =  window.VghLantern__Specification__ScheduleRenderer;
        if (!Schedules) return '';

        switch (section.Renderer) {
            case 'schedule':
                return Schedules.VghLantern__Specification__ScheduleRenderer__BuildLanternSchedule(documentModel);

            case 'linear':
                return Schedules.VghLantern__Specification__ScheduleRenderer__BuildPerLantern(documentModel, 'linear') +
                       Schedules.VghLantern__Specification__ScheduleRenderer__BuildAggregate(documentModel);

            case 'cuttingList':
                return Schedules.VghLantern__Specification__ScheduleRenderer__BuildPerLantern(documentModel, 'cuttingList');

            case 'areas':
                return Schedules.VghLantern__Specification__ScheduleRenderer__BuildPerLantern(documentModel, 'areas');

            case 'components':
                return Schedules.VghLantern__Specification__ScheduleRenderer__BuildPerLantern(documentModel, 'components');

            case 'finish':
                return Schedules.VghLantern__Specification__ScheduleRenderer__BuildFinishSchedule(documentModel);

            case GLAZING_RENDERER:
                if (isStatic) return '';
                var GlazingRenderer  =  window.VghLantern__Specification__GlazingScheduleRenderer;
                return GlazingRenderer
                    ? GlazingRenderer.VghLantern__Specification__GlazingScheduleRenderer__BuildSectionHtml(documentModel)
                    : '';

            case NOTES_RENDERER:
                if (!isStatic) return '';
                var JobNotes  =  window.VghLantern__Specification__JobNotes;
                return JobNotes ? JobNotes.VghLantern__Specification__JobNotes__BuildStatic() : '';

            default:
                console.warn('[VghLantern__Specification__SectionManager] Unknown section renderer "' + section.Renderer + '".');
                return '';
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build One Collapsible Overview Section
    // ------------------------------------------------------------
    function VghLantern__SectionManager__BuildSection(section, documentModel, isStatic) {
        var isCollapsed  =  isStatic ? false : VghLantern__SectionManager__IsCollapsed(section);
        var isDeferred   =  isCollapsed && ON_DEMAND_RENDERERS.indexOf(section.Renderer) !== -1;
        var body         =  isDeferred ? '' : VghLantern__SectionManager__BuildSectionBody(section, documentModel, isStatic);

        return '<section class="' + CSS_SECTION + (isCollapsed ? ' ' + CSS_COLLAPSED : '') + '" ' +
               ATTR_SECTION_KEY + '="' + VghLantern__SectionManager__Escape(section.Key) + '"' +
               (isDeferred ? ' ' + ATTR_DEFERRED + '="true"' : '') + '>' +
               '<button type="button" class="' + CSS_SECTION_HEAD + '" ' +
               'aria-expanded="' + (isCollapsed ? 'false' : 'true') + '">' +
               '<span class="' + CSS_CARET + '">' + (isCollapsed ? '\u25B8' : '\u25BE') + '</span>' +
               '<span>' + VghLantern__SectionManager__Escape(section.Label) + '</span>' +
               '</button>' +
               '<div class="' + CSS_SECTION_BODY + '">' + body + '</div>' +
               '</section>';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Interactive Specification Header (Status, Single-Row Meta & Overview)
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Map Workflow Status Label to CSS Variant Token
    // ------------------------------------------------------------
    function VghLantern__SectionManager__StatusVariant(statusText) {
        var norm  =  String(statusText || 'Draft').trim().toLowerCase();
        if (norm === 'issued' || norm === 'approved' || norm === 'completed') return 'issued';
        if (norm === 'for approval' || norm === 'in progress' || norm === 'pending approval') return 'forApproval';
        return 'draft';
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Read Configured Workflow Status Options
    // ------------------------------------------------------------
    function VghLantern__SectionManager__StatusOptions() {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        var appConfig     =  StateManager ? StateManager.VghLantern__StateManager__GetAppConfig() : null;
        var tableCfg      =  appConfig && appConfig['VghLantern__DocManagement__Config__Table'];
        var opts          =  tableCfg && Array.isArray(tableCfg.StatusOptions) ? tableCfg.StatusOptions : null;
        return (opts && opts.length) ? opts : ['Draft', 'For Approval', 'Issued'];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Persist a Job Status Change From the Specification Header
    // ------------------------------------------------------------
    function VghLantern__SectionManager__SetDocumentStatus(newStatus) {
        var StateManager        =  window.VghLantern__AppCore__StateManager;
        var ProjectFileManager  =  window.VghLantern__AppData__ProjectFileManager;
        if (!StateManager) return;
        if (ProjectFileManager && ProjectFileManager.VghLantern__ProjectFileManager__CanWrite &&
            !ProjectFileManager.VghLantern__ProjectFileManager__CanWrite()) {
            return;
        }

        var project  =  StateManager.VghLantern__StateManager__GetCurrentProject();
        if (!project) return;
        if (!project[METADATA_BLOCK] || typeof project[METADATA_BLOCK] !== 'object') {
            project[METADATA_BLOCK]  =  {};
        }

        var clean  =  String(newStatus || 'Draft').trim() || 'Draft';
        if (project[METADATA_BLOCK][STATUS_FIELD] === clean) return;

        project[METADATA_BLOCK][STATUS_FIELD]  =  clean;
        StateManager.VghLantern__StateManager__MarkDirty();
        VghLantern__Specification__SectionManager__Render();
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Single-Row Header Metadata Cell
    // ------------------------------------------------------------
    function VghLantern__SectionManager__HeaderFieldHtml(label, value, modClass) {
        var esc  =  VghLantern__SectionManager__Escape;
        var cls  =  'VghLantern__Spec__HeaderField' + (modClass ? (' ' + modClass) : '');
        return '<div class="' + cls + '">' +
               '<span class="VghLantern__Spec__HeaderLabel">' + esc(label) + '</span>' +
               '<span class="VghLantern__Spec__HeaderValue">' + esc(value || '-') + '</span>' +
               '</div>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Interactive Specification Header Card
    // ------------------------------------------------------------
    // Keeps Preview & Send's ScheduleRenderer.BuildHeader untouched while giving
    // Specification mode a single-row project bar, ValeSpec-style colour-coded job
    // status control, and the docked top-right Project Overview card.
    function VghLantern__SectionManager__BuildSpecHeaderHtml(documentModel) {
        if (!documentModel) return '';

        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        var DOC_LABEL     =  'Na__Specification__Config.json -> VghLantern__Specification__Config__Document';
        var docCfg        =  VghLantern__SectionManager__SpecConfig()['VghLantern__Specification__Config__Document'] || {};
        if (ConfigLoader && !ConfigLoader.VghLantern__ConfigLoader__RequireBoolean(docCfg, 'ShowProjectHeader', DOC_LABEL)) {
            return '';
        }

        var esc         =  VghLantern__SectionManager__Escape;
        var meta        =  documentModel.Meta || {};
        var factoryCfg  =  VghLantern__SectionManager__FactoryConfig();
        var iconBase    =  factoryCfg.IconsBasePath || '01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/';
        var overview    =  VghLantern__SectionManager__FindDepartment('overview');

        var statusText  =  meta.DocumentStatus || 'Draft';
        var statusVar   =  VghLantern__SectionManager__StatusVariant(statusText);
        var options     =  VghLantern__SectionManager__StatusOptions();
        var Pfm         =  window.VghLantern__AppData__ProjectFileManager;
        var canWrite    =  !Pfm || !Pfm.VghLantern__ProjectFileManager__CanWrite || Pfm.VghLantern__ProjectFileManager__CanWrite();

        var statusHtml  =  '<div class="VghLantern__Spec__StatusGroup">' +
                           '<span class="VghLantern__Spec__StatusBadge VghLantern__Spec__StatusBadge--' + esc(statusVar) + '">' +
                           esc(statusText) + '</span>';
        if (canWrite) {
            statusHtml += '<select id="' + STATUS_SELECT_ID + '" class="VghLantern__Spec__StatusSelect" aria-label="Job status">';
            var sIdx;
            for (sIdx = 0; sIdx < options.length; sIdx++) {
                statusHtml += '<option value="' + esc(options[sIdx]) + '"' + (options[sIdx] === statusText ? ' selected' : '') + '>' +
                              esc(options[sIdx]) + '</option>';
            }
            statusHtml += '</select>';
        }
        statusHtml += '</div>';

        var showStamp   =  !ConfigLoader || ConfigLoader.VghLantern__ConfigLoader__RequireBoolean(docCfg, 'ShowGeneratedTimestamp', DOC_LABEL);
        var stampHtml   =  '';
        if (showStamp) {
            var DateFmt   =  window.VghLantern__AppUtils__DateFormatter;
            var dateText  =  (DateFmt && DateFmt.VghLantern__DateFormatter__FormatDdMmmYyyy)
                ? DateFmt.VghLantern__DateFormatter__FormatDdMmmYyyy(meta.GeneratedAt || new Date())
                : (meta.GeneratedAt ? meta.GeneratedAt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
            stampHtml  =  '<p class="VghLantern__Spec__HeaderTimestamp">Derived from model geometry on ' + esc(dateText) + '</p>';
        }

        var overviewHtml  =  '';
        if (overview) {
            var isOvActive  =  VghLantern__SectionManager__ActiveDepartment === 'overview';
            var lCount      =  documentModel.Lanterns ? documentModel.Lanterns.length : 0;
            var countText   =  lCount + (lCount === 1 ? ' Lantern' : ' Lanterns');
            overviewHtml    =  '<button type="button" class="VghLantern__Spec__HeaderOverviewCard' +
                               (isOvActive ? ' VghLantern__Spec__HeaderOverviewCard--active' : '') + '" ' +
                               ATTR_DEPT_BTN + '="overview">' +
                               '<img class="VghLantern__Spec__HeaderOverviewIcon" src="' + esc(iconBase + overview.IconFile) + '" alt="" width="48" height="48" />' +
                               '<span class="VghLantern__Spec__HeaderOverviewTitle">' + esc(overview.Label) + '</span>' +
                               '<span class="VghLantern__Spec__HeaderOverviewSub">' + esc(overview.Subtitle) + '</span>' +
                               '<span class="VghLantern__Spec__DeptBadge">' + esc(countText) + '</span>' +
                               '</button>';
        }

        return '<header class="VghLantern__Spec__Header VghLantern__Spec__Header--spec VghLantern__Spec__Header--status-' + esc(statusVar) + '">' +
               '<div class="VghLantern__Spec__HeaderMain">' +
               '<div class="VghLantern__Spec__HeaderTitleRow">' +
               '<h2 class="VghLantern__Spec__HeaderTitle">' + esc(meta.DocumentTitle || 'Roof Lantern Specification') + '</h2>' +
               statusHtml +
               '</div>' +
               '<div class="VghLantern__Spec__HeaderMetaRow">' +
               VghLantern__SectionManager__HeaderFieldHtml('Project',  meta.ProjectName,            'VghLantern__Spec__HeaderField--wide') +
               VghLantern__SectionManager__HeaderFieldHtml('Code',     meta.ProjectCode,            'VghLantern__Spec__HeaderField--compact') +
               VghLantern__SectionManager__HeaderFieldHtml('Client',   meta.ClientName,             'VghLantern__Spec__HeaderField--wide') +
               VghLantern__SectionManager__HeaderFieldHtml('Site',     meta.SiteAddress,            'VghLantern__Spec__HeaderField--wide') +
               VghLantern__SectionManager__HeaderFieldHtml('Revision', meta.RevisionCode,           'VghLantern__Spec__HeaderField--tight') +
               VghLantern__SectionManager__HeaderFieldHtml('Lanterns', String(meta.LanternCount || 0), 'VghLantern__Spec__HeaderField--tight') +
               '</div>' +
               stampHtml +
               '</div>' +
               overviewHtml +
               '</header>';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Factory Landing Page and Department Workspace Builders
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Build the Specification Factory Landing Page Grid
    // ------------------------------------------------------------
    // Zero geometry-heavy diagram builds run here: every department computes on
    // demand only when opened. Project Overview lives in the top-right header
    // card, leaving an even chronological 3 x 2 factory workflow grid (01 to 06).
    function VghLantern__SectionManager__BuildLandingHtml(documentModel) {
        var factoryCfg  =  VghLantern__SectionManager__FactoryConfig();
        var depts       =  Array.isArray(factoryCfg.Departments) ? factoryCfg.Departments : [];
        var iconBase    =  factoryCfg.IconsBasePath || '01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/';
        var esc         =  VghLantern__SectionManager__Escape;

        var html  =  '<section class="VghLantern__Spec__Landing">' +
                     '<div class="VghLantern__Spec__LandingIntro">' +
                     '<h3 class="VghLantern__Spec__LandingTitle">' + esc(factoryCfg.LandingTitle || 'Factory Specification & Cutting Sheets') + '</h3>' +
                     '<p class="VghLantern__Spec__LandingSubtitle">' + esc(factoryCfg.LandingSubtitle || 'Select a Vale factory department below.') + '</p>' +
                     '</div>' +
                     '<div class="VghLantern__Spec__DeptGrid">';

        var i, j, dept, subs, sub, topStripHtml, subLinksHtml, footerHtml;
        for (i = 0; i < depts.length; i++) {
            dept  =  depts[i];
            if (dept.Placement === 'header') continue;                         // <-- Project Overview lives in the header card

            subs          =  Array.isArray(dept.SubDepartments) ? dept.SubDepartments : [];
            subLinksHtml  =  '';
            topStripHtml  =  '<div class="VghLantern__Spec__DeptCardTop">' +
                             (dept.StepNumber ? '<span class="VghLantern__Spec__DeptStep">' + esc(dept.StepNumber) + '</span>' : '') +
                             (dept.StageLabel ? '<span class="VghLantern__Spec__DeptStage">' + esc(dept.StageLabel) + '</span>' : '') +
                             '</div>';

            if (subs.length > 0) {
                // Multi-sub-department card (Timber Shop, Metal Shop): direct one-click jump buttons
                subLinksHtml += '<div class="VghLantern__Spec__DeptSubLinks">';
                for (j = 0; j < subs.length; j++) {
                    sub = subs[j];
                    subLinksHtml += '<button type="button" class="VghLantern__Spec__DeptSubJump" ' +
                                    ATTR_JUMP_DEPT + '="' + esc(dept.Key) + '" ' +
                                    ATTR_JUMP_SUB  + '="' + esc(sub.Key)  + '">' +
                                    '<img class="VghLantern__Spec__DeptSubJumpIcon" src="' + esc(iconBase + sub.IconFile) + '" alt="" width="16" height="16" />' +
                                    '<span>' + esc(sub.ShortLabel || sub.Label) + '</span>' +
                                    '</button>';
                }
                subLinksHtml += '</div>';

                html += '<div class="VghLantern__Spec__DeptCard VghLantern__Spec__DeptCard--hasSubs">' +
                        '<button type="button" class="VghLantern__Spec__DeptCardMain" ' + ATTR_DEPT_BTN + '="' + esc(dept.Key) + '">' +
                        topStripHtml +
                        '<div class="VghLantern__Spec__DeptCardIconWrap">' +
                        '<img class="VghLantern__Spec__DeptCardIcon" src="' + esc(iconBase + dept.IconFile) + '" alt="" width="76" height="76" />' +
                        '</div>' +
                        '<div class="VghLantern__Spec__DeptCardBody">' +
                        '<span class="VghLantern__Spec__DeptCardTitle">' + esc(dept.Label) + '</span>' +
                        '<span class="VghLantern__Spec__DeptCardSubtitle">' + esc(dept.Subtitle) + '</span>' +
                        '</div>' +
                        '</button>' +
                        subLinksHtml +
                        '</div>';
                continue;
            }

            footerHtml  =  dept.Status === 'future'
                ? '<div class="VghLantern__Spec__DeptCardFoot VghLantern__Spec__DeptCardFoot--future">' +
                  '<span class="VghLantern__Spec__DeptBadge VghLantern__Spec__DeptBadge--future">' + esc(dept.FooterLabel || 'Future Expansion') + '</span>' +
                  '</div>'
                : '<div class="VghLantern__Spec__DeptCardFoot">' +
                  '<span class="VghLantern__Spec__DeptCardFootLink">' + esc(dept.FooterLabel || ('Open ' + dept.Label)) + '</span>' +
                  '</div>';

            html += '<button type="button" class="VghLantern__Spec__DeptCard' + (dept.Status === 'future' ? ' VghLantern__Spec__DeptCard--future' : '') + '" ' +
                    ATTR_DEPT_BTN + '="' + esc(dept.Key) + '">' +
                    '<div class="VghLantern__Spec__DeptCardMain VghLantern__Spec__DeptCardMain--static">' +
                    topStripHtml +
                    '<div class="VghLantern__Spec__DeptCardIconWrap">' +
                    '<img class="VghLantern__Spec__DeptCardIcon" src="' + esc(iconBase + dept.IconFile) + '" alt="" width="76" height="76" />' +
                    '</div>' +
                    '<div class="VghLantern__Spec__DeptCardBody">' +
                    '<span class="VghLantern__Spec__DeptCardTitle">' + esc(dept.Label) + '</span>' +
                    '<span class="VghLantern__Spec__DeptCardSubtitle">' + esc(dept.Subtitle) + '</span>' +
                    '</div>' +
                    '</div>' +
                    footerHtml +
                    '</button>';
        }

        return html + '</div></section>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Department Navigation Bar & Lantern Selector
    // ------------------------------------------------------------
    function VghLantern__SectionManager__BuildDeptNavBar(documentModel, activeDeptKey) {
        var factoryCfg  =  VghLantern__SectionManager__FactoryConfig();
        var depts       =  Array.isArray(factoryCfg.Departments) ? factoryCfg.Departments : [];
        var navBase     =  factoryCfg.NavIconsBasePath || '01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/Nav/';
        var allIconFile =  factoryCfg.AllDeptsNavIconFile || 'Icon__SpecNav__AllDepartments__.svg';
        var esc         =  VghLantern__SectionManager__Escape;
        var html        =  '<div class="VghLantern__Spec__DeptToolbar">' +
                           '<div class="VghLantern__Spec__DeptToolbarRow">' +
                           '<button type="button" class="VghLantern__Spec__BackBtn" ' + ATTR_BACK_HOME + '="true">' +
                           '<img class="VghLantern__Spec__NavIcon" src="' + esc(navBase + allIconFile) + '" alt="" width="15" height="15" />' +
                           '<span>All Departments</span></button>' +
                           '<div class="VghLantern__Spec__DeptPills" role="tablist">';

        var i, dept, isActive, navIconHtml;
        for (i = 0; i < depts.length; i++) {
            dept         =  depts[i];
            isActive     =  dept.Key === activeDeptKey;
            navIconHtml  =  dept.NavIconFile
                ? '<img class="VghLantern__Spec__NavIcon" src="' + esc(navBase + dept.NavIconFile) + '" alt="" width="15" height="15" />'
                : '';
            html        +=  '<button type="button" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '" ' +
                            'class="VghLantern__Spec__DeptPill' + (isActive ? ' VghLantern__Spec__DeptPill--active' : '') + '" ' +
                            ATTR_DEPT_BTN + '="' + esc(dept.Key) + '">' +
                            navIconHtml + '<span>' + esc(dept.Label) + '</span></button>';
        }
        html += '</div></div>';

        // Per-lantern selector bar for non-overview departments
        if (activeDeptKey !== 'overview' && documentModel.Lanterns.length > 0) {
            if (VghLantern__SectionManager__ActiveLanternIdx >= documentModel.Lanterns.length) {
                VghLantern__SectionManager__ActiveLanternIdx  =  0;
            }
            html += '<div class="VghLantern__Spec__LanternBar">' +
                    '<span class="VghLantern__Spec__LanternBarLabel">Lantern:</span>' +
                    '<div class="VghLantern__Spec__LanternTabs">';

            var entry, lActive, dimTag;
            for (i = 0; i < documentModel.Lanterns.length; i++) {
                entry    =  documentModel.Lanterns[i];
                lActive  =  i === VghLantern__SectionManager__ActiveLanternIdx;
                dimTag   =  entry.Takeoff && entry.Takeoff.Meta
                    ? (entry.Takeoff.Meta.WidthMm + ' x ' + entry.Takeoff.Meta.DepthMm + ' mm @ ' + entry.Takeoff.Meta.PitchDegrees + '\u00B0')
                    : '';
                html += '<button type="button" class="VghLantern__Spec__LanternTab' + (lActive ? ' VghLantern__Spec__LanternTab--active' : '') + '" ' +
                        ATTR_LANTERN_BTN + '="' + String(i) + '">' +
                        '<strong>' + esc(entry.Title) + '</strong>' +
                        (dimTag ? ' <span class="VghLantern__Spec__LanternTabDims">' + esc(dimTag) + '</span>' : '') +
                        '</button>';
            }
            html += '</div></div>';
        }

        return html + '</div>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Sub-Department Switcher Cards (Timber & Metal Shop)
    // ------------------------------------------------------------
    function VghLantern__SectionManager__BuildSubDeptSwitcher(dept, activeSubKey) {
        if (!dept || !Array.isArray(dept.SubDepartments) || !dept.SubDepartments.length) return '';

        var factoryCfg  =  VghLantern__SectionManager__FactoryConfig();
        var iconBase    =  factoryCfg.IconsBasePath || '01__AppAssets__VghLantern/08__UiIcons__SpecDepartments/';
        var esc         =  VghLantern__SectionManager__Escape;
        var html        =  '<div class="VghLantern__Spec__SubDeptGrid">';
        var i, sub, isActive;

        for (i = 0; i < dept.SubDepartments.length; i++) {
            sub       =  dept.SubDepartments[i];
            isActive  =  sub.Key === activeSubKey;
            html += '<button type="button" class="VghLantern__Spec__SubDeptCard' + (isActive ? ' VghLantern__Spec__SubDeptCard--active' : '') + '" ' +
                    ATTR_SUBDEPT_BTN + '="' + esc(sub.Key) + '">' +
                    '<img class="VghLantern__Spec__SubDeptIcon" src="' + esc(iconBase + sub.IconFile) + '" alt="" width="56" height="56" />' +
                    '<div class="VghLantern__Spec__SubDeptText">' +
                    '<span class="VghLantern__Spec__SubDeptTitle">' + esc(sub.Label) + '</span>' +
                    '<span class="VghLantern__Spec__SubDeptSubtitle">' + esc(sub.Subtitle) + '</span>' +
                    '</div></button>';
        }

        return html + '</div>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Active Department Workspace HTML
    // ------------------------------------------------------------
    function VghLantern__SectionManager__BuildDepartmentWorkspace(documentModel, deptKey) {
        var html  =  VghLantern__SectionManager__BuildDeptNavBar(documentModel, deptKey);
        var dept  =  VghLantern__SectionManager__FindDepartment(deptKey);

        // 1. Project Overview (Existing collapsible schedules + Job Notes)
        if (deptKey === 'overview') {
            var DocumentModel  =  window.VghLantern__Specification__DocumentModel;
            var sections       =  DocumentModel ? DocumentModel.VghLantern__Specification__DocumentModel__ListSections() : [];
            var i;
            for (i = 0; i < sections.length; i++) {
                // Skip glazingPanels inside Overview because Glass Shop owns it cleanly
                if (sections[i].Renderer === GLAZING_RENDERER) continue;
                html += VghLantern__SectionManager__BuildSection(sections[i], documentModel, false);
            }
            return html;
        }

        // Resolve selected lantern object from live project state
        var liveLanterns   =  VghLantern__SectionManager__ProjectLanterns();
        var activeEntry    =  documentModel.Lanterns[VghLantern__SectionManager__ActiveLanternIdx] || documentModel.Lanterns[0];
        var lanternIndex   =  activeEntry ? activeEntry.LanternIndex : 0;
        var activeLantern  =  liveLanterns[lanternIndex] || null;

        // 2. Glass Shop (Existing diagrammatic RU system + 2-pane counts + row notes)
        if (deptKey === 'glassShop') {
            var GlazingRenderer  =  window.VghLantern__Specification__GlazingScheduleRenderer;
            if (GlazingRenderer && typeof GlazingRenderer.VghLantern__Specification__GlazingScheduleRenderer__BuildDepartmentHtml === 'function') {
                html += GlazingRenderer.VghLantern__Specification__GlazingScheduleRenderer__BuildDepartmentHtml(activeLantern, lanternIndex);
            } else if (GlazingRenderer) {
                html += GlazingRenderer.VghLantern__Specification__GlazingScheduleRenderer__BuildSectionHtml(documentModel);
            }
            return html;
        }

        // 3. Factory Departments with Sub-Departments & Cutting Sheets
        var activeSubKey  =  '';
        if (dept && Array.isArray(dept.SubDepartments) && dept.SubDepartments.length > 0) {
            activeSubKey  =  VghLantern__SectionManager__ActiveSubDept[deptKey] || dept.SubDepartments[0].Key;
            html         +=  VghLantern__SectionManager__BuildSubDeptSwitcher(dept, activeSubKey);
        }

        var FactorySheets  =  window.VghLantern__Specification__FactorySheets;
        if (FactorySheets && activeLantern) {
            html += FactorySheets.VghLantern__Specification__FactorySheets__RenderDepartment(
                deptKey, activeSubKey, activeLantern, lanternIndex
            );
        } else {
            html += '<p class="' + CSS_EMPTY_STATE + '">Factory sheet renderer is not loaded.</p>';
        }

        return html;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Rendering and Preview Integration
// -----------------------------------------------------------------------------

    // FUNCTION | Render the Specification Mode
    // ------------------------------------------------------------
    function VghLantern__Specification__SectionManager__Render() {
        var headerHost    =  document.getElementById(DOM_HEADER);
        var sectionsHost  =  document.getElementById(DOM_SECTIONS);
        if (!headerHost || !sectionsHost) return;

        var DocumentModel  =  window.VghLantern__Specification__DocumentModel;
        var Schedules      =  window.VghLantern__Specification__ScheduleRenderer;
        if (!DocumentModel || !Schedules) return;

        // Always protect the live notes editor before rewriting sectionsHost
        VghLantern__SectionManager__FlushRowDescriptions();
        VghLantern__SectionManager__ParkNotesHost();

        var model  =  DocumentModel.VghLantern__Specification__DocumentModel__BuildFromState();
        VghLantern__SectionManager__CachedModel  =  model;
        VghLantern__SectionManager__HideBubblePopover(false);

        if (!model || !model.Lanterns.length) {
            var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
            var docCfg        =  VghLantern__SectionManager__SpecConfig()['VghLantern__Specification__Config__Document'] || {};
            headerHost.innerHTML    =  '';
            sectionsHost.innerHTML  =  '<p class="' + CSS_EMPTY_STATE + '">' +
                                       VghLantern__SectionManager__Escape(ConfigLoader.VghLantern__ConfigLoader__RequireString(
                                           docCfg, 'EmptyStateMessage', 'Na__Specification__Config.json -> VghLantern__Specification__Config__Document')) +
                                       '</p>';
            return;
        }

        headerHost.innerHTML  =  VghLantern__SectionManager__BuildSpecHeaderHtml(model) +
                                 Schedules.VghLantern__Specification__ScheduleRenderer__BuildUserWarnings(model) +
                                 Schedules.VghLantern__Specification__ScheduleRenderer__BuildWarnings(model);

        if (VghLantern__SectionManager__ActiveDepartment) {
            sectionsHost.innerHTML  =  VghLantern__SectionManager__BuildDepartmentWorkspace(
                model, VghLantern__SectionManager__ActiveDepartment
            );
            if (VghLantern__SectionManager__ActiveDepartment === 'overview') {
                VghLantern__SectionManager__MountNotesHost(sectionsHost);
            }
        } else {
            sectionsHost.innerHTML  =  VghLantern__SectionManager__BuildLandingHtml(model);
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Describe the Document for Preview and Export (Unchanged Contract)
    // ------------------------------------------------------------
    function VghLantern__Specification__SectionManager__DescribeDocument() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        var docCfg        =  VghLantern__SectionManager__SpecConfig()['VghLantern__Specification__Config__Document'] || {};
        var title         =  ConfigLoader.VghLantern__ConfigLoader__RequireString(
            docCfg, 'DocumentTitle', 'Na__Specification__Config.json -> VghLantern__Specification__Config__Document');

        var DocumentModel  =  window.VghLantern__Specification__DocumentModel;
        var Schedules      =  window.VghLantern__Specification__ScheduleRenderer;

        if (!DocumentModel || !Schedules) {
            return { Title: title, Model: null, HeaderHtml: '', SectionsHtml: '', HasContent: false };
        }

        var model  =  DocumentModel.VghLantern__Specification__DocumentModel__BuildFromState();
        VghLantern__SectionManager__CachedModel  =  model;

        if (!model || !model.Lanterns.length) {
            return { Title: title, Model: model, HeaderHtml: '', SectionsHtml: '', HasContent: false };
        }

        var sections  =  DocumentModel.VghLantern__Specification__DocumentModel__ListSections();
        var html      =  '';
        var i;

        for (i = 0; i < sections.length; i++) {
            html  +=  VghLantern__SectionManager__BuildSection(sections[i], model, true);
        }

        return {
            Title        : title,
            Model        : model,
            HeaderHtml   : Schedules.VghLantern__Specification__ScheduleRenderer__BuildHeader(model) +
                           Schedules.VghLantern__Specification__ScheduleRenderer__BuildUserWarnings(model) +
                           Schedules.VghLantern__Specification__ScheduleRenderer__BuildWarnings(model),
            SectionsHtml : html,
            HasContent   : true
        };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Navigation Actions, Event Wiring and Lifecycle
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Open One Department (Optionally Direct to a Sub-Department)
    // ------------------------------------------------------------
    function VghLantern__SectionManager__SelectDepartment(deptKey, subDeptKey) {
        VghLantern__SectionManager__FlushRowDescriptions();
        VghLantern__SectionManager__ActiveDepartment  =  deptKey || null;
        if (deptKey && subDeptKey) {
            VghLantern__SectionManager__ActiveSubDept[deptKey]  =  subDeptKey;
        }
        VghLantern__Specification__SectionManager__Render();
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build the Body of an On-Demand Overview Section as It Opens
    // ------------------------------------------------------------
    function VghLantern__SectionManager__FillDeferredBody(sectionElement, key) {
        var DocumentModel  =  window.VghLantern__Specification__DocumentModel;
        var body           =  sectionElement.querySelector('.' + CSS_SECTION_BODY);
        sectionElement.removeAttribute(ATTR_DEFERRED);
        if (!DocumentModel || !body || !VghLantern__SectionManager__CachedModel) return;

        var sections  =  DocumentModel.VghLantern__Specification__DocumentModel__ListSections();
        var i;
        for (i = 0; i < sections.length; i++) {
            if (sections[i].Key === key) {
                body.innerHTML  =  VghLantern__SectionManager__BuildSectionBody(sections[i], VghLantern__SectionManager__CachedModel, false);
                return;
            }
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Toggle an Overview Collapsible Section
    // ------------------------------------------------------------
    function VghLantern__SectionManager__ToggleSection(sectionElement) {
        var key  =  sectionElement.getAttribute(ATTR_SECTION_KEY);
        if (!key) return;

        var isCollapsed  =  !sectionElement.classList.contains(CSS_COLLAPSED);
        VghLantern__SectionManager__CollapseState[key]  =  isCollapsed;

        if (!isCollapsed && sectionElement.hasAttribute(ATTR_DEFERRED)) {
            VghLantern__SectionManager__FillDeferredBody(sectionElement, key);
        }

        sectionElement.classList.toggle(CSS_COLLAPSED, isCollapsed);

        var header  =  sectionElement.querySelector('.' + CSS_SECTION_HEAD);
        var caret   =  sectionElement.querySelector('.' + CSS_CARET);
        if (header) header.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
        if (caret)  caret.textContent  =  isCollapsed ? '\u25B8' : '\u25BE';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Dismiss Floating Annotation Bubble Popover & Active State
    // ------------------------------------------------------------
    function VghLantern__SectionManager__HideBubblePopover(clearActive) {
        var pop  =  document.getElementById(POPOVER_ID);
        if (pop && pop.parentNode) pop.parentNode.removeChild(pop);

        if (clearActive) {
            var sectionsHost  =  document.getElementById(DOM_SECTIONS);
            if (sectionsHost && sectionsHost.querySelectorAll) {
                var actives  =  sectionsHost.querySelectorAll('.' + CSS_BUBBLE_ACTIVE);
                var i;
                for (i = 0; i < actives.length; i++) actives[i].classList.remove(CSS_BUBBLE_ACTIVE);
            }
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Highlight All Location-Map Bubbles Sharing a Code
    // ------------------------------------------------------------
    function VghLantern__SectionManager__HighlightBubbles(code) {
        var sectionsHost  =  document.getElementById(DOM_SECTIONS);
        if (!sectionsHost || !sectionsHost.querySelectorAll) return;
        var all  =  sectionsHost.querySelectorAll('.' + CSS_BUBBLE);
        var i;
        for (i = 0; i < all.length; i++) {
            all[i].classList.toggle(CSS_BUBBLE_ACTIVE, all[i].getAttribute(ATTR_BUBBLE_CODE) === code);
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Jump to and Highlight the Matching Schedule Table Row
    // ------------------------------------------------------------
    function VghLantern__SectionManager__JumpToRowCode(code) {
        var sectionsHost  =  document.getElementById(DOM_SECTIONS);
        if (!sectionsHost || !code) return;

        VghLantern__SectionManager__HideBubblePopover(false);
        VghLantern__SectionManager__HighlightBubbles(code);

        // Clear any previously highlighted row
        var prevRows  =  sectionsHost.querySelectorAll ? sectionsHost.querySelectorAll('.' + CSS_ROW_HIGHLIGHT) : [];
        var i;
        for (i = 0; i < prevRows.length; i++) prevRows[i].classList.remove(CSS_ROW_HIGHLIGHT);

        // Locate matching primary schedule row safely without CSS-escape edge cases
        var rows   =  sectionsHost.querySelectorAll ? sectionsHost.querySelectorAll('tr[' + ATTR_ROW_CODE + ']') : [];
        var match  =  null;
        for (i = 0; i < rows.length; i++) {
            if (rows[i].getAttribute(ATTR_ROW_CODE) === code) {
                match  =  rows[i];
                break;
            }
        }
        if (!match) return;

        // Force reflow so repeat jumps replay the highlight pulse cleanly
        void match.offsetWidth;
        match.classList.add(CSS_ROW_HIGHLIGHT);
        if (typeof match.scrollIntoView === 'function') {
            match.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Build End-Profile Graphic Markup for One Clicked Bubble Code
    // ------------------------------------------------------------
    function VghLantern__SectionManager__BuildBubbleProfileHtml(code) {
        if (!code) return '';
        var lanterns  =  VghLantern__SectionManager__ProjectLanterns();
        var idx       =  VghLantern__SectionManager__ActiveLanternIdx;
        if (idx < 0 || idx >= lanterns.length) idx = 0;
        var lantern   =  lanterns[idx];
        if (!lantern) return '';

        var esc  =  VghLantern__SectionManager__Escape;

        // 1. Glass Shop RU bubbles (uses cached GlazingSchedule; never triggers FactorySheets)
        if (code.indexOf('RU') === 0) {
            var GlazingSchedule  =  window.VghLantern__Specification__GlazingSchedule;
            var GlazingRenderer  =  window.VghLantern__Specification__GlazingScheduleRenderer;
            if (!GlazingSchedule || !GlazingRenderer) return '';
            var sched  =  GlazingSchedule.VghLantern__Specification__GlazingSchedule__ForLanternIndex(idx);
            if (!sched) return '';
            var gRows  =  (sched.Rows || []).concat(sched.VentRows || []);
            var gi, gr;
            for (gi = 0; gi < gRows.length; gi++) {
                gr = gRows[gi];
                if (gr && gr.Code === code && gr.Drawing) {
                    var gSvg = GlazingRenderer.VghLantern__Specification__GlazingScheduleRenderer__ToSvg(
                        gr.Drawing, code + ' panel profile'
                    ).replace(/\sstyle="[^"]*"/, '');
                    return '<div class="VghLantern__Spec__BubblePopoverGraphic">' +
                           '<div class="VghLantern__Spec__BubblePopoverGraphicHead">' +
                           '<span>PANEL PROFILE</span>' +
                           (gr.AssetId ? '<span>' + esc(gr.AssetId) + '</span>' : '') +
                           '</div>' +
                           '<div class="VghLantern__Spec__BubblePopoverGraphicBox VghLantern__Spec__BubblePopoverGraphicBox--wide">' +
                           gSvg +
                           '</div></div>';
                }
            }
            return '';
        }

        // 2. Timber, Sheet, Aluminium & Leadwork bubbles (reads cached FactorySheets takeoff)
        var FactorySheets  =  window.VghLantern__Specification__FactorySheets;
        var Prim           =  window.VghLantern__Specification__DiagramPrimitives;
        if (!FactorySheets || !Prim) return '';

        var mfg      =  FactorySheets.VghLantern__Specification__FactorySheets__ForLantern(lantern);
        if (!mfg) return '';
        var diagCfg  =  VghLantern__SectionManager__FactoryConfig().Diagrams || {};
        var i, row, diag = null, tagRight = '', isWide = false;

        // 2a. Aluminium extrusions (AL*)
        var aluRows  =  mfg.AluminiumFabrication || [];
        for (i = 0; i < aluRows.length; i++) {
            row = aluRows[i];
            if (row.Code === code) {
                diag     = Prim.VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram(row, diagCfg, diagCfg.AluminiumFillColour);
                tagRight = row.ProfileId || '';
                break;
            }
        }

        // 2b. Finished timber profiles (ST*, DT*, PT*)
        if (!diag) {
            var timRows = mfg.TimberFinished || [];
            for (i = 0; i < timRows.length; i++) {
                row = timRows[i];
                if (row.Code === code) {
                    diag     = Prim.VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram(row, diagCfg, diagCfg.TimberFillColour);
                    tagRight = (row.ProfileId ? (row.ProfileId + ' · ') : '') + (row.Species || '');
                    break;
                }
            }
        }

        // 2c. Timber sheet material (SM*)
        if (!diag && mfg.TimberSheetMaterial && Array.isArray(mfg.TimberSheetMaterial.Items)) {
            var smRows = mfg.TimberSheetMaterial.Items;
            for (i = 0; i < smRows.length; i++) {
                row = smRows[i];
                if (row.Code === code) {
                    if (row.ShapeKind === 'hipCapContour') {
                        diag   = Prim.VghLantern__Specification__DiagramPrimitives__BuildSheetCutDiagram(row, diagCfg);
                        isWide = true;
                    } else {
                        diag   = Prim.VghLantern__Specification__DiagramPrimitives__BuildEndProfileDiagram(
                            { SectionWidthMm: row.CutWidthMm, SectionHeightMm: row.ThicknessMm, Species: row.Material },
                            diagCfg,
                            diagCfg.SheetFillColour || diagCfg.TimberFillColour
                        );
                    }
                    tagRight = (row.ProfileId ? (row.ProfileId + ' · ') : '') + (row.Material || '');
                    break;
                }
            }
        }

        // 2d. Leadwork patterns (LD*)
        if (!diag) {
            var ldRows = mfg.LeadManufacture || [];
            for (i = 0; i < ldRows.length; i++) {
                row = ldRows[i];
                if (row.Code === code) {
                    diag     = Prim.VghLantern__Specification__DiagramPrimitives__BuildLeadBlankDiagram(row, diagCfg);
                    tagRight = (row.ProfileId ? (row.ProfileId + ' · ') : '') + (row.LeadCode || '');
                    isWide   = true;
                    break;
                }
            }
        }

        if (!diag) return '';
        var svgHtml = Prim.VghLantern__Specification__DiagramPrimitives__ToSvg(
            diag,
            code + ' end profile',
            diagCfg.FontFamily,
            'VghLantern__Spec__BubblePopoverSvg'
        );

        return '<div class="VghLantern__Spec__BubblePopoverGraphic">' +
               '<div class="VghLantern__Spec__BubblePopoverGraphicHead">' +
               '<span>PROFILE</span>' +
               (tagRight ? '<span>' + esc(tagRight) + '</span>' : '') +
               '</div>' +
               '<div class="VghLantern__Spec__BubblePopoverGraphicBox' + (isWide ? ' VghLantern__Spec__BubblePopoverGraphicBox--wide' : '') + '">' +
               svgHtml +
               '</div></div>';
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Show Component Name & End-Profile Popover Anchored to Clicked Bubble
    // ------------------------------------------------------------
    function VghLantern__SectionManager__ShowBubblePopover(bubbleEl) {
        if (!bubbleEl) return;
        var code    =  bubbleEl.getAttribute(ATTR_BUBBLE_CODE)   || '';
        var name    =  bubbleEl.getAttribute(ATTR_BUBBLE_NAME)   || code;
        var detail  =  bubbleEl.getAttribute(ATTR_BUBBLE_DETAIL) || '';
        if (!code) return;

        VghLantern__SectionManager__HideBubblePopover(false);
        VghLantern__SectionManager__HighlightBubbles(code);

        if (!document.body || !document.createElement) return;
        var esc         =  VghLantern__SectionManager__Escape;
        var profileHtml =  VghLantern__SectionManager__BuildBubbleProfileHtml(code);
        var pop         =  document.createElement('div');
        pop.id         =  POPOVER_ID;
        pop.className  =  'VghLantern__Spec__BubblePopover';
        pop.setAttribute('role', 'dialog');
        pop.setAttribute('aria-label', code + ' ' + name);
        pop.innerHTML  =  '<div class="VghLantern__Spec__BubblePopoverHead">' +
                          '<span class="VghLantern__Spec__BubblePopoverCode">' + esc(code) + '</span>' +
                          '<strong class="VghLantern__Spec__BubblePopoverName">' + esc(name) + '</strong>' +
                          '<button type="button" class="VghLantern__Spec__BubblePopoverClose" aria-label="Close">&times;</button>' +
                          '</div>' +
                          profileHtml +
                          (detail ? '<div class="VghLantern__Spec__BubblePopoverDetail">' + esc(detail) + '</div>' : '') +
                          '<div class="VghLantern__Spec__BubblePopoverFoot">' +
                          '<button type="button" class="VghLantern__Spec__BubblePopoverJump" data-vghlantern-popover-jump="' + esc(code) + '">Locate in table</button>' +
                          '<span class="VghLantern__Spec__BubblePopoverHint">or double-click bubble</span>' +
                          '</div>';

        document.body.appendChild(pop);

        var rect   =  bubbleEl.getBoundingClientRect ? bubbleEl.getBoundingClientRect() : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
        var popW   =  pop.offsetWidth  || 260;
        var popH   =  pop.offsetHeight || 96;
        var vw     =  window.innerWidth  || 1280;
        var vh     =  window.innerHeight || 800;
        var left   =  rect.left + (rect.width * 0.5) - (popW * 0.5);
        var top    =  rect.top - popH - 10;

        if (top < 12) top = rect.bottom + 10;
        if (top + popH > vh - 12) top = Math.max(12, vh - popH - 12);
        left  =  Math.max(12, Math.min(vw - popW - 12, left));

        pop.style.left  =  Math.round(left) + 'px';
        pop.style.top   =  Math.round(top)  + 'px';

        var closeBtn  =  pop.querySelector('.VghLantern__Spec__BubblePopoverClose');
        if (closeBtn) {
            closeBtn.addEventListener('click', function() {
                VghLantern__SectionManager__HideBubblePopover(true);
            });
        }
        var jumpBtn   =  pop.querySelector('.VghLantern__Spec__BubblePopoverJump');
        if (jumpBtn) {
            jumpBtn.addEventListener('click', function() {
                VghLantern__SectionManager__JumpToRowCode(code);
            });
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Bind Listeners for the Specification Mode (One-Shot)
    // ------------------------------------------------------------
    function VghLantern__Specification__SectionManager__Init() {
        if (VghLantern__SectionManager__IsBound) return;

        var headerHost    =  document.getElementById(DOM_HEADER);
        var sectionsHost  =  document.getElementById(DOM_SECTIONS);
        var StateManager  =  window.VghLantern__AppCore__StateManager;

        if (headerHost) {
            headerHost.addEventListener('click', function(e) {
                if (!e.target || !e.target.closest) return;
                var deptBtn  =  e.target.closest('[' + ATTR_DEPT_BTN + ']');
                if (deptBtn) {
                    VghLantern__SectionManager__HideBubblePopover(true);
                    VghLantern__SectionManager__SelectDepartment(deptBtn.getAttribute(ATTR_DEPT_BTN));
                }
            });

            headerHost.addEventListener('change', function(e) {
                var target  =  e.target;
                if (target && target.id === STATUS_SELECT_ID) {
                    VghLantern__SectionManager__SetDocumentStatus(target.value);
                }
            });
        }

        if (sectionsHost) {
            sectionsHost.addEventListener('click', function(e) {
                if (!e.target || !e.target.closest) return;

                var bubbleEl  =  e.target.closest('.' + CSS_BUBBLE);
                if (bubbleEl) {
                    e.stopPropagation();
                    VghLantern__SectionManager__ShowBubblePopover(bubbleEl);
                    return;
                }

                VghLantern__SectionManager__HideBubblePopover(false);

                var homeBtn  =  e.target.closest('[' + ATTR_BACK_HOME + ']');
                if (homeBtn) {
                    VghLantern__SectionManager__SelectDepartment(null);
                    return;
                }

                var jumpBtn  =  e.target.closest('[' + ATTR_JUMP_DEPT + ']');
                if (jumpBtn) {
                    VghLantern__SectionManager__SelectDepartment(
                        jumpBtn.getAttribute(ATTR_JUMP_DEPT),
                        jumpBtn.getAttribute(ATTR_JUMP_SUB)
                    );
                    return;
                }

                var deptBtn  =  e.target.closest('[' + ATTR_DEPT_BTN + ']');
                if (deptBtn) {
                    VghLantern__SectionManager__SelectDepartment(deptBtn.getAttribute(ATTR_DEPT_BTN));
                    return;
                }

                var subBtn  =  e.target.closest('[' + ATTR_SUBDEPT_BTN + ']');
                if (subBtn && VghLantern__SectionManager__ActiveDepartment) {
                    VghLantern__SectionManager__FlushRowDescriptions();
                    VghLantern__SectionManager__ActiveSubDept[VghLantern__SectionManager__ActiveDepartment]  =  subBtn.getAttribute(ATTR_SUBDEPT_BTN);
                    VghLantern__Specification__SectionManager__Render();
                    return;
                }

                var lanternBtn  =  e.target.closest('[' + ATTR_LANTERN_BTN + ']');
                if (lanternBtn) {
                    VghLantern__SectionManager__FlushRowDescriptions();
                    VghLantern__SectionManager__ActiveLanternIdx  =  parseInt(lanternBtn.getAttribute(ATTR_LANTERN_BTN), 10) || 0;
                    VghLantern__Specification__SectionManager__Render();
                    return;
                }

                var header  =  e.target.closest('.' + CSS_SECTION_HEAD);
                if (header) {
                    var section  =  header.closest('.' + CSS_SECTION);
                    if (section) VghLantern__SectionManager__ToggleSection(section);
                }
            });

            sectionsHost.addEventListener('dblclick', function(e) {
                if (!e.target || !e.target.closest) return;
                var bubbleEl  =  e.target.closest('.' + CSS_BUBBLE);
                if (!bubbleEl) return;
                e.preventDefault();
                e.stopPropagation();
                VghLantern__SectionManager__JumpToRowCode(bubbleEl.getAttribute(ATTR_BUBBLE_CODE));
            });

            sectionsHost.addEventListener('keydown', function(e) {
                if (!e.target || !e.target.closest) return;
                var bubbleEl  =  e.target.closest('.' + CSS_BUBBLE);
                if (!bubbleEl) return;
                if (e.key === 'Enter') {
                    e.preventDefault();
                    VghLantern__SectionManager__JumpToRowCode(bubbleEl.getAttribute(ATTR_BUBBLE_CODE));
                } else if (e.key === ' ') {
                    e.preventDefault();
                    VghLantern__SectionManager__ShowBubblePopover(bubbleEl);
                }
            });

            // Delegated user-typable row Description input persistence
            sectionsHost.addEventListener('input', function(e) {
                var target  =  e.target;
                if (!target || !target.hasAttribute || !target.hasAttribute(ATTR_ROW_DESC_KEY)) return;

                var lIdx    =  parseInt(target.getAttribute(ATTR_ROW_LANTERN_IDX), 10) || 0;
                var rowKey  =  target.getAttribute(ATTR_ROW_DESC_KEY);
                VghLantern__SectionManager__QueueRowDescription(lIdx, rowKey, target.value);
            });

            sectionsHost.addEventListener('focusout', function(e) {
                var target  =  e.target;
                if (!target || !target.hasAttribute || !target.hasAttribute(ATTR_ROW_DESC_KEY)) return;
                VghLantern__SectionManager__FlushRowDescriptions();
            });
        }

        if (document.addEventListener) {
            document.addEventListener('click', function(e) {
                var pop  =  document.getElementById(POPOVER_ID);
                if (!pop) return;
                if (e.target && e.target.closest && (e.target.closest('#' + POPOVER_ID) || e.target.closest('.' + CSS_BUBBLE))) return;
                VghLantern__SectionManager__HideBubblePopover(false);
            });
            document.addEventListener('keydown', function(e) {
                if (e.key === 'Escape') VghLantern__SectionManager__HideBubblePopover(true);
            });
        }

        if (StateManager) {
            StateManager.VghLantern__StateManager__On('geometrySolved', function() {
                if (VghLantern__SectionManager__IsModeVisible()) VghLantern__Specification__SectionManager__Render();
            });

            StateManager.VghLantern__StateManager__On('projectChanged', function() {
                VghLantern__SectionManager__CachedModel       =  null;
                VghLantern__SectionManager__ActiveDepartment  =  null;
                VghLantern__SectionManager__ActiveLanternIdx  =  0;
                if (VghLantern__SectionManager__IsModeVisible()) VghLantern__Specification__SectionManager__Render();
            });
        }

        var JobNotes  =  window.VghLantern__Specification__JobNotes;
        if (JobNotes && JobNotes.VghLantern__Specification__JobNotes__Init) {
            JobNotes.VghLantern__Specification__JobNotes__Init();
        }

        VghLantern__SectionManager__IsBound  =  true;
    }
    // ------------------------------------------------------------


    // FUNCTION | Release Mode Resources & Flush Edits on Exit
    // ------------------------------------------------------------
    function VghLantern__Specification__SectionManager__OnModeExit() {
        VghLantern__SectionManager__HideBubblePopover(true);
        VghLantern__SectionManager__FlushRowDescriptions();
        var JobNotes  =  window.VghLantern__Specification__JobNotes;
        if (JobNotes && JobNotes.VghLantern__Specification__JobNotes__Flush) {
            JobNotes.VghLantern__Specification__JobNotes__Flush();
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__Specification__SectionManager__Init             : VghLantern__Specification__SectionManager__Init,
        VghLantern__Specification__SectionManager__Render           : VghLantern__Specification__SectionManager__Render,
        VghLantern__Specification__SectionManager__DescribeDocument : VghLantern__Specification__SectionManager__DescribeDocument,
        VghLantern__Specification__SectionManager__SelectDepartment : VghLantern__SectionManager__SelectDepartment,
        VghLantern__Specification__SectionManager__OnModeExit       : VghLantern__Specification__SectionManager__OnModeExit
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__Specification__SectionManager  =  VghLantern__Specification__SectionManager;
