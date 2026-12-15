// =============================================================================
// VALEVISION3D - CROSS SECTION VIEWS - DEV MENU EDITOR (PLACEHOLDER)
// =============================================================================
//
// FILE       : Na__CrossSection__DevMenu__Editor__.js
// NAMESPACE  : Na__XSecDev
// MODULE     : Cross Section Views - Dev Menu Editor
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Hold the Cross Sections place in the Dev Tools menu, in the same shape as Floor Plans and Elevations, until the system is built
// CREATED    : 20-Sep-2026
//
// DESCRIPTION:
// - A PLACEHOLDER, ON PURPOSE. Adam, 20-Sep-2026: "Add a cross-sections section
//   to the menu as well. We will add the full system, but I just want the
//   placeholder added there now... the cross-sections menu will use the same
//   style of menu as the elevations and plans because it's effectively just
//   another take using the cross-sections (but allowing you to cut anywhere
//   through the building, rather than an elevation or a plan)."
// - So this is the third panel of the family and nothing more: the shared head
//   with its + (switched off, and saying why), and a note that says what the
//   panel will do and where a section is drawn in the meantime. It authors
//   nothing, stores nothing and saves nothing.
// - IT LISTS WHAT ALREADY EXISTS. A section can be drawn today - it is an
//   elevation whose Drawing type is Section - so the panel names those, which
//   stops it reading as "this project has no sections" on a project that has
//   three. They are edited in Elevations; the list is not a second editor.
//
// WHEN THE SYSTEM IS BUILT:
// - Rows fold through Na__DrawView__RowAccordion__, an open row is a draft
//   through Na__DrawView__DraftGuard__ (register an owner for the new type),
//   and the head, the chips, Update / Revert, the danger zone and the two
//   dialogs all come from Na__DrawView__DevRowShell__ - exactly as the other
//   two panels do. A free cut needs a plane with a bearing AND a tilt, which
//   is what 47__System__DrawingPlanes's source adapter was shaped to allow.
//
// INTEGRATION:
// - Initialized from Index.html beside the Floor Plans and Elevations editors.
// // @delegate: ../40__System__DrawingViewCore/Na__DrawView__DevRowShell__.js
//
// -----------------------------------------------------------------------------
//
// PORT NOTE:
// - Ported from   : TrueVision3D 02__Src__AppModules/48__System__CrossSectionViews/Na__CrossSection__DevMenu__Editor__.js
// - Source version: 0.1.0 (TrueVision3D v2.86.0, 20-Sep-2026; read at b2aa9151) - not confirmed by Adam in
//                   TrueVision yet; ported under DR-01 (c)
// - Ported on     : 02-Oct-2026 for ValeVision3D v2.71.4
// - Parity        : verbatim. Its DOM ids are TrueVision's: ValeVision's own Cross Section Tool gate gave
//                   them up and is naCrossSectionToolDev* (K2 S4, DR-26).
// - Divergences   :
//   - Banner reads ValeVision3D. (No console output in this file.)
// - Back-port     : none.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 0.2.0 (ValeVision3D v2.99.58)
// - Hosted container support ({ container, isOpen }) for the combined Cross
//   Sections pop-out window (Na__UiFeature__CrossSections__Controls__.js).
//
// 20-Sep-2026 - Version 0.1.0
// - Placeholder panel: the menu entry, the shared head, the note, and the list
//   of sections already drawn as elevations.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    // MODULE IMPORTS | The Shared Panel Head, and the Sections That Exist Today
    // ------------------------------------------------------------
    import { Na__DrawShell__BuildPanelHead } from '../40__System__DrawingViewCore/Na__DrawView__DevRowShell__.js';
    import { Na__DrawData__CHANGED_EVENT } from '../40__System__DrawingViewCore/Na__DrawView__ProjectData__.js';
    import {
        Na__ElevData__GetElevations,
        Na__ElevData__IsSection
    } from '../45__System__ElevationViews/Na__Elevation__ProjectJson__Data__.js';
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | DOM Identifiers and Wording
    // ------------------------------------------------------------
    const Na__XSecDev__PANEL_ID  = 'naCrossSectionDevPanel';
    const Na__XSecDev__ITEM_ID   = 'naCrossSectionDevItem';
    const Na__XSecDev__TOGGLE_ID = 'naCrossSectionDevToggle';

    const Na__XSecDev__TITLE     = 'Cross Sections';
    const Na__XSecDev__ADD_TITLE = 'Cross sections are not built yet. Until they are, add an elevation and set its Drawing type to Section.';
    const Na__XSecDev__NOTE      = 'Coming next: a section cut anywhere through the building - at any bearing, not only square to a '
                                 + 'face - authored here the way floor plans and elevations are: one drawing open at a time, a plane '
                                 + 'you can see and drag in the 3D view, and a green Update that asks before it keeps anything.';
    const Na__XSecDev__MEANWHILE = 'Until then a section is drawn in Elevations: open an elevation and set its Drawing type to Section.';
    // ------------------------------------------------------------

    // MODULE VARIABLES | The Panel
    // ------------------------------------------------------------
    let Na__XSecDev__Panel       = null;
    let Na__XSecDev__IsOpenFn    = null;
    let Na__XSecDev__Initialized = false;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Panel Render
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Build a Quiet Paragraph
    // ------------------------------------------------------------
    function Na__XSecDev__Note(text) {
        const note = document.createElement('p');
        note.className   = 'na-fp-dev__empty';
        note.textContent = text;
        return note;
    }
    // ------------------------------------------------------------


    // FUNCTION | Rebuild the Placeholder Panel
    // ------------------------------------------------------------
    function Na__XSecDev__Render() {
        if (!Na__XSecDev__Panel) return;
        Na__XSecDev__Panel.innerHTML = '';

        Na__XSecDev__Panel.appendChild(Na__DrawShell__BuildPanelHead({
            title       : Na__XSecDev__TITLE,
            addTitle    : Na__XSecDev__ADD_TITLE,
            addDisabled : true
        }));

        Na__XSecDev__Panel.appendChild(Na__XSecDev__Note(Na__XSecDev__NOTE));
        Na__XSecDev__Panel.appendChild(Na__XSecDev__Note(Na__XSecDev__MEANWHILE));

        // WHAT EXISTS TODAY | Named, not editable: Elevations owns them.
        const sections = Na__ElevData__GetElevations(null).filter((elevation) => Na__ElevData__IsSection(elevation));
        if (sections.length > 0) {
            const caption = document.createElement('div');
            caption.className   = 'na-draw-dev__caption';
            caption.textContent = 'Sections on this project (edit them in Elevations)';
            Na__XSecDev__Panel.appendChild(caption);

            const list = document.createElement('ul');
            list.className = 'na-draw-dev__placeholder-list';
            sections.forEach((section) => {
                const item = document.createElement('li');
                item.textContent = section.Elevation__Name;
                list.appendChild(item);
            });
            Na__XSecDev__Panel.appendChild(list);
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Initialization
// -----------------------------------------------------------------------------

    // FUNCTION | Initialize the Localhost-Only Cross Sections Placeholder
    // ------------------------------------------------------------
    // context (optional): { container, isOpen } when hosted inside the combined
    // Cross Sections pop-out window.
    // ------------------------------------------------------------
    function Na__CrossSection__DevMenu__Initialize(context) {
        if (Na__XSecDev__Initialized) return { render : Na__XSecDev__Render };

        const opts     = (context && typeof context === 'object') ? context : {};
        const hosted   = Boolean(opts.container);
        const menuItem = hosted ? null : document.getElementById(Na__XSecDev__ITEM_ID);
        const toggle   = hosted ? null : document.getElementById(Na__XSecDev__TOGGLE_ID);
        const panel    = hosted ? opts.container : document.getElementById(Na__XSecDev__PANEL_ID);
        if (!panel || (!hosted && (!menuItem || !toggle))) return false;         // <-- Markup absent: nothing to mount into

        Na__XSecDev__Panel       = panel;
        Na__XSecDev__IsOpenFn    = typeof opts.isOpen === 'function' ? opts.isOpen : null;
        Na__XSecDev__Initialized = true;

        const isOpen = () => (typeof Na__XSecDev__IsOpenFn === 'function'
            ? Na__XSecDev__IsOpenFn() === true
            : panel.classList.contains('is-open'));

        if (!hosted) {
            menuItem.style.display = '';                                         // <-- Reveal alongside the other dev tools

            toggle.addEventListener('click', () => {
                const open = panel.classList.contains('is-open');
                panel.classList.toggle('is-open', !open);
                toggle.setAttribute('aria-expanded', String(!open));
                if (!open) Na__XSecDev__Render();
            });
        } else {
            Na__XSecDev__Render();
        }

        window.addEventListener(Na__DrawData__CHANGED_EVENT, () => {
            if (isOpen()) Na__XSecDev__Render();                                 // <-- A section was added, renamed or deleted in Elevations
        });
        return { render : Na__XSecDev__Render };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Cross Sections Dev Menu API
    // ------------------------------------------------------------
    export {
        Na__CrossSection__DevMenu__Initialize
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
