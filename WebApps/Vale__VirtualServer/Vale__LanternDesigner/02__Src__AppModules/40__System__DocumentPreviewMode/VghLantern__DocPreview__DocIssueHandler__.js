/* =============================================================================
   VGHLANTERN - DOCUMENT PREVIEW | DOCUMENT ISSUE HANDLER
   =============================================================================

   FILE       : VghLantern__DocPreview__DocIssueHandler__.js
   NAMESPACE  : VghLantern
   MODULE     : DocPreview - DocIssueHandler
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Collect and present anything that blocks or qualifies a document issue
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - Gathers issues from the project state, the geometry solve and the specification
     document model, then classifies each as an error or a warning.
   - Errors block PDF export. Warnings are printed on the document as a caveat.
   - This is the only module that decides whether a document may be issued, so the
     rule lives in exactly one place.

   -----------------------------------------------------------------------------

   WHY ERRORS BLOCK AND WARNINGS DO NOT:
   An error means the numbers on the page cannot be trusted - unsolved geometry, no
   lantern, nothing selected. Issuing that to a workshop is worse than issuing
   nothing. A warning means the numbers are correct but unusual, which is the
   estimator's judgement call, not the software's.

   ============================================================================= */

// =============================================================================
// REGION | Document Preview Issue Handler Module
// =============================================================================

const VghLantern__DocPreview__DocIssueHandler = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Severities and CSS Classes
    // ------------------------------------------------------------
    const SEVERITY_ERROR    =  'error';
    const SEVERITY_WARNING  =  'warning';

    const CSS_BLOCK         =  'VghLantern__DocPreview__IssueBlock';
    const CSS_BLOCK_ERROR   =  'VghLantern__DocPreview__IssueBlock--error';
    const CSS_TITLE         =  'VghLantern__DocPreview__IssueTitle';
    const CSS_LIST          =  'VghLantern__DocPreview__IssueList';
    const CSS_ITEM          =  'VghLantern__DocPreview__IssueItem';
    const CSS_ITEM_ERROR    =  'VghLantern__DocPreview__IssueItem--error';
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Config Label
    // ------------------------------------------------------------
    const ISSUES_LABEL      =  'Na__DocPreview__Config.json -> VghLantern__DocPreview__Config__Issues';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get the Issue Message Config Block
    // ------------------------------------------------------------
    function VghLantern__DocIssue__Config() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader) return {};

        var docCfg  =  ConfigLoader.VghLantern__ConfigLoader__GetSection('DocPreview') || {};
        return docCfg['VghLantern__DocPreview__Config__Issues'] || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Escape Text for Safe Markup Insertion
    // ------------------------------------------------------------
    function VghLantern__DocIssue__Escape(value) {
        return String(value === undefined || value === null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build One Issue Record
    // ------------------------------------------------------------
    function VghLantern__DocIssue__Make(severity, message) {
        return { Severity: severity, Message: message };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Issue Collection
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Collect Issues from the Project and Geometry State
    // ------------------------------------------------------------
    function VghLantern__DocIssue__CollectStateIssues(messages) {
        var StateManager  =  window.VghLantern__AppCore__StateManager;
        var issues        =  [];

        if (!StateManager) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_ERROR, 'Application state is unavailable.'));
            return issues;
        }

        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;

        var project  =  StateManager.VghLantern__StateManager__GetCurrentProject();
        if (!project) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_ERROR, ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'NoProjectMessage', ISSUES_LABEL)));
            return issues;                                                     // <-- Nothing further is meaningful without a project
        }

        var lanterns  =  project['VghLantern__ProjectFile__Lanterns'] || [];
        if (!lanterns.length) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_ERROR, ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'NoLanternMessage', ISSUES_LABEL)));
            return issues;
        }

        var skeleton  =  StateManager.VghLantern__StateManager__GetSolvedSkeleton
                       ? StateManager.VghLantern__StateManager__GetSolvedSkeleton()
                       : null;
        if (!skeleton) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_ERROR, ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'UnsolvedGeometryMessage', ISSUES_LABEL)));
        }

        return issues;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect Issues from the View State Selection
    // ------------------------------------------------------------
    // Asked of the page plan rather than of each switch in turn. The plan is what the
    // document actually contains, so a pack that comes out empty for any reason -
    // every switch off, or a project with no lanterns to walk - is reported the same
    // way, and adding a page kind does not mean remembering to add it here too.
    function VghLantern__DocIssue__CollectSelectionIssues(messages) {
        var DocumentState  =  window.VghLantern__DocPreview__DocumentState;
        if (!DocumentState) return [];

        if (!DocumentState.VghLantern__DocPreview__DocumentState__BuildPagePlan().length) {
            var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
            return [VghLantern__DocIssue__Make(SEVERITY_ERROR, ConfigLoader.VghLantern__ConfigLoader__RequireString(
                messages, 'EmptySelectionMessage', 'Na__DocPreview__Config.json -> VghLantern__DocPreview__Config__Issues'))];
        }

        return [];
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect Issues Raised by the Drawing Bake
    // ------------------------------------------------------------
    // Reports the state of the pack's drawings: a notice while they are still being
    // composed, and a warning naming any lantern whose sheet could not be built.
    //
    // A missing sheet is a warning here and an error at export. On screen the user can
    // see which page is blank and carry on working; issuing a pack with a drawing
    // silently absent is a different matter, so the exporter refuses.
    function VghLantern__DocIssue__CollectDrawingIssues(messages) {
        var ConfigLoader   =  window.VghLantern__AppCore__ConfigLoader;
        var DocumentState  =  window.VghLantern__DocPreview__DocumentState;
        var SheetBaker     =  window.VghLantern__DrawingEditor__SheetBaker;
        var StateManager   =  window.VghLantern__AppCore__StateManager;
        if (!DocumentState || !SheetBaker || !StateManager) return [];
        if (!DocumentState.VghLantern__DocPreview__DocumentState__IncludesDrawingPage()) return [];

        var project   =  StateManager.VghLantern__StateManager__GetCurrentProject();
        var lanterns  =  (project && Array.isArray(project['VghLantern__ProjectFile__Lanterns']))
            ? project['VghLantern__ProjectFile__Lanterns'] : [];
        if (!lanterns.length) return [];

        var sheets  =  SheetBaker.VghLantern__DrawingEditor__SheetBaker__PeekAll();
        if (sheets.length !== lanterns.length) {
            return [VghLantern__DocIssue__Make(SEVERITY_WARNING,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'SheetsBakingMessage', ISSUES_LABEL))];
        }

        // A hole in the cache means one of two different things: the sheet has not
        // been composed YET, or it could not be composed at all. They are told apart
        // by whether a bake is still running, which is why the notice and the warning
        // are separate messages rather than one hedged one.
        var pending  =  [];
        var i, identity;

        for (i = 0; i < sheets.length; i++) {
            if (sheets[i]) continue;
            identity  =  lanterns[i]['Lantern__Identity__Config'] || {};
            pending.push(identity['Lantern__Identity__Config__Title'] || ('Lantern ' + (i + 1)));
        }

        if (!pending.length) return [];

        if (!SheetBaker.VghLantern__DrawingEditor__SheetBaker__IsComplete()) {
            return [VghLantern__DocIssue__Make(SEVERITY_WARNING,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'SheetsBakingMessage', ISSUES_LABEL))];
        }

        return [VghLantern__DocIssue__Make(SEVERITY_WARNING,
            ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'LanternSheetFailedMessage', ISSUES_LABEL)
                .replace('{lanterns}', pending.join(', ')))];
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect Warnings Raised by the Specification Model
    // ------------------------------------------------------------
    function VghLantern__DocIssue__CollectSpecificationIssues() {
        var SectionManager  =  window.VghLantern__Specification__SectionManager;
        if (!SectionManager) return [];

        var described  =  SectionManager.VghLantern__Specification__SectionManager__DescribeDocument();
        if (!described || !described.Model || !described.Model.Warnings) return [];

        var issues  =  [];
        var i;

        for (i = 0; i < described.Model.Warnings.length; i++) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_WARNING, described.Model.Warnings[i]));
        }

        return issues;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect Issues Raised by the Glazing Schedule Pages
    // ------------------------------------------------------------
    // Only when the Glazing Schedule pages are in the pack, which makes this the
    // pack's first call for each lantern's schedule; the pages drawn straight after
    // reuse what it built. Lanterns still on a provisional typical build-up are named
    // in one warning, and anything the panel cut left out is reported against the
    // lantern it came from.
    function VghLantern__DocIssue__CollectGlazingIssues(messages) {
        var ConfigLoader   =  window.VghLantern__AppCore__ConfigLoader;
        var DocumentState  =  window.VghLantern__DocPreview__DocumentState;
        var Schedule       =  window.VghLantern__Specification__GlazingSchedule;
        var StateManager   =  window.VghLantern__AppCore__StateManager;
        if (!DocumentState || !Schedule || !StateManager) return [];
        if (!DocumentState.VghLantern__DocPreview__DocumentState__IncludesGlazingSchedule()) return [];

        var project   =  StateManager.VghLantern__StateManager__GetCurrentProject();
        var lanterns  =  (project && Array.isArray(project['VghLantern__ProjectFile__Lanterns']))
            ? project['VghLantern__ProjectFile__Lanterns'] : [];

        var issues       =  [];
        var provisional  =  [];
        var i, j, identity, title, schedule;

        for (i = 0; i < lanterns.length; i++) {
            identity  =  lanterns[i]['Lantern__Identity__Config'] || {};
            title     =  identity['Lantern__Identity__Config__Title'] || ('Lantern ' + (i + 1));
            schedule  =  Schedule.VghLantern__Specification__GlazingSchedule__ForLanternIndex(i);
            if (!schedule) continue;

            if (schedule.IsValid && schedule.IsProvisional) provisional.push(title);
            for (j = 0; j < schedule.Warnings.length; j++) {
                issues.push(VghLantern__DocIssue__Make(SEVERITY_WARNING, title + ': ' + schedule.Warnings[j]));
            }
        }

        if (provisional.length) {
            issues.unshift(VghLantern__DocIssue__Make(SEVERITY_WARNING,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'GlazingBuildUpProvisionalMessage', ISSUES_LABEL)
                    .replace('{lanterns}', provisional.join(', '))));
        }

        return issues;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect Issues Raised by the Welcome Letter
    // ------------------------------------------------------------
    // Only when the letter is actually being issued. A project whose letter has never
    // been opened is not a problem until someone tries to send it.
    function VghLantern__DocIssue__CollectLetterIssues(messages) {
        var ConfigLoader   =  window.VghLantern__AppCore__ConfigLoader;
        var DocumentState  =  window.VghLantern__DocPreview__DocumentState;
        var LetterModel    =  window.VghLantern__ClientDoc__LetterModel;
        if (!DocumentState || !LetterModel) return [];
        if (!DocumentState.VghLantern__DocPreview__DocumentState__IncludesWelcomeLetter()) return [];

        var letter  =  LetterModel.VghLantern__ClientDoc__LetterModel__BuildFromState();
        if (!letter) return [];

        var issues  =  [];

        if (letter.Issues.IsEmpty) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_WARNING,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'LetterEmptyMessage', ISSUES_LABEL)));
        }
        if (letter.Issues.IsUnsigned) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_WARNING,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'LetterUnsignedMessage', ISSUES_LABEL)));
        }
        if (letter.Issues.UnresolvedTokens.length) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_WARNING,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'UnresolvedTokenMessage', ISSUES_LABEL)
                    .replace('{tokens}', letter.Issues.UnresolvedTokens.join(', '))));
        }

        return issues;
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Collect Issues Raised by the Terms Document
    // ------------------------------------------------------------
    // A library file that could not be read is an ERROR: issuing a quotation whose
    // payment terms silently did not print is exactly the failure the terms exist to
    // prevent. Terms that have not been through legal review are a WARNING, so a
    // quotation can still be produced while the wording is being settled.
    function VghLantern__DocIssue__CollectTermsIssues(messages) {
        var ConfigLoader   =  window.VghLantern__AppCore__ConfigLoader;
        var DocumentState  =  window.VghLantern__DocPreview__DocumentState;
        var TermsModel     =  window.VghLantern__Terms__DocumentModel;
        if (!DocumentState || !TermsModel) return [];
        if (!DocumentState.VghLantern__DocPreview__DocumentState__IncludesTermsPages()) return [];

        var model  =  TermsModel.VghLantern__Terms__DocumentModel__BuildFromState();
        if (!model) return [];

        var issues  =  [];

        if (model.Issues.FailedSections.length) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_ERROR,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'TermsLibraryFailedMessage', ISSUES_LABEL) +
                ' Missing: ' + model.Issues.FailedSections.join(', ') + '.'));
        }

        // Not read yet is not missing: the export waits (an ERROR holds it, so terms
        // never print empty) and the load is started here in case nothing else has,
        // with the preview repainted when it lands.
        if (model.Issues.PendingSections && model.Issues.PendingSections.length) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_ERROR,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'TermsLibraryLoadingMessage', ISSUES_LABEL)));
            if (DocumentState.VghLantern__DocPreview__DocumentState__EnsureTermsLoaded) {
                DocumentState.VghLantern__DocPreview__DocumentState__EnsureTermsLoaded();
            }
        }

        if (model.Issues.IsUnreviewed) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_WARNING,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'TermsUnreviewedMessage', ISSUES_LABEL)));
        }

        if (model.Issues.EmptySections.length) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_WARNING,
                'These terms sections are switched on but contain nothing: ' +
                model.Issues.EmptySections.join(', ') + '.'));
        }

        if (model.Issues.UnresolvedTokens.length) {
            issues.push(VghLantern__DocIssue__Make(SEVERITY_WARNING,
                ConfigLoader.VghLantern__ConfigLoader__RequireString(messages, 'UnresolvedTokenMessage', ISSUES_LABEL)
                    .replace('{tokens}', model.Issues.UnresolvedTokens.join(', '))));
        }

        return issues;
    }
    // ------------------------------------------------------------


    // FUNCTION | Collect Every Issue Affecting This Document
    // ------------------------------------------------------------
    function VghLantern__DocPreview__DocIssueHandler__Collect() {
        var messages  =  VghLantern__DocIssue__Config();

        var issues  =  VghLantern__DocIssue__CollectStateIssues(messages);

        // A missing project already dominates; piling on selection and takeoff
        // complaints would only bury the one instruction the user can act on.
        var hasBlockingStateIssue  =  issues.some(function(issue) { return issue.Severity === SEVERITY_ERROR; });
        if (!hasBlockingStateIssue) {
            issues  =  issues
                .concat(VghLantern__DocIssue__CollectSelectionIssues(messages))
                .concat(VghLantern__DocIssue__CollectDrawingIssues(messages))
                .concat(VghLantern__DocIssue__CollectSpecificationIssues())
                .concat(VghLantern__DocIssue__CollectGlazingIssues(messages))
                .concat(VghLantern__DocIssue__CollectLetterIssues(messages))
                .concat(VghLantern__DocIssue__CollectTermsIssues(messages));
        }

        return issues;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Presentation and Gating
// -----------------------------------------------------------------------------

    // FUNCTION | Report Whether Export Is Blocked
    // ------------------------------------------------------------
    function VghLantern__DocPreview__DocIssueHandler__IsExportBlocked(issues) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        var config  =  VghLantern__DocIssue__Config();
        if (!ConfigLoader.VghLantern__ConfigLoader__RequireBoolean(
                config, 'BlockExportOnError', 'Na__DocPreview__Config.json -> VghLantern__DocPreview__Config__Issues')) {
            return false;
        }

        issues  =  issues || VghLantern__DocPreview__DocIssueHandler__Collect();

        return issues.some(function(issue) { return issue.Severity === SEVERITY_ERROR; });
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Issue Banner Markup
    // ------------------------------------------------------------
    function VghLantern__DocPreview__DocIssueHandler__BuildBanner(issues) {
        issues  =  issues || VghLantern__DocPreview__DocIssueHandler__Collect();
        if (!issues.length) return '';

        var hasError  =  issues.some(function(issue) { return issue.Severity === SEVERITY_ERROR; });
        var title     =  hasError ? 'Cannot issue this document yet' : 'Issue with caution';

        var html  =  '<div class="' + CSS_BLOCK + (hasError ? ' ' + CSS_BLOCK_ERROR : '') + '">' +
                     '<p class="' + CSS_TITLE + '">' + VghLantern__DocIssue__Escape(title) + '</p>' +
                     '<ul class="' + CSS_LIST + '">';
        var i, issue;

        for (i = 0; i < issues.length; i++) {
            issue  =  issues[i];
            html  +=  '<li class="' + CSS_ITEM + (issue.Severity === SEVERITY_ERROR ? ' ' + CSS_ITEM_ERROR : '') + '">' +
                      VghLantern__DocIssue__Escape(issue.Message) + '</li>';
        }

        return html + '</ul></div>';
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        SEVERITY_ERROR                                        : SEVERITY_ERROR,
        SEVERITY_WARNING                                      : SEVERITY_WARNING,
        VghLantern__DocPreview__DocIssueHandler__Collect        : VghLantern__DocPreview__DocIssueHandler__Collect,
        VghLantern__DocPreview__DocIssueHandler__IsExportBlocked: VghLantern__DocPreview__DocIssueHandler__IsExportBlocked,
        VghLantern__DocPreview__DocIssueHandler__BuildBanner    : VghLantern__DocPreview__DocIssueHandler__BuildBanner
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__DocPreview__DocIssueHandler  =  VghLantern__DocPreview__DocIssueHandler;
