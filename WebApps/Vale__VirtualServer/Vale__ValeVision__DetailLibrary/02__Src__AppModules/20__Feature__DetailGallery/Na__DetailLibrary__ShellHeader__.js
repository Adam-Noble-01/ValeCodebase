// =============================================================================
// VALEVISION DETAIL LIBRARY - SHELL HEADER (ICON BUTTONS AND THEIR TIPS)
// =============================================================================
//
// FILE       : Na__DetailLibrary__ShellHeader__.js
// NAMESPACE  : Na__DlShell
// MODULE     : Feature - DetailGallery
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Give the 60 px header's buttons their icons and hover tips, from what index.html
//              declares on each one, so the header reads at a glance and its words live in the tips
// CREATED    : 02-Dec-2026
//
// DESCRIPTION:
// - WHY. Adam, 02-Dec-2026: "this app is visually absoltely poor, let create a bunch of good
//   graphical icons and ui elements for this app and upgrade it". The look is the one he called
//   "Good work" in ValeVision's Layout Editor: tools as icons with hover tips, a destination as an
//   icon in front of its words.
// - DECLARED IN index.html, DRAWN HERE. Each header button carries data-na-dl-icon (its icon's
//   name in Na__DetailLibrary__UiIcons__.js), data-na-dl-mode ("icon": the icon replaces the words;
//   "words": the icon goes in front of them) and data-na-dl-tip (its old title, "Name (Key)" style,
//   split by Na__DlTip__FromTitle). Its aria-label is its old word, so anything that finds a
//   button by name still does.
// - IDS, HIDDEN STATES, CLICKS AND KEYS ARE UNTOUCHED: Main.js still owns every one of them.
//
// INTEGRATION:
// - Called once by Na__DlGallery__Initialize (the gallery is set up at boot in every staff
//   session; a client link hides these buttons with na-dl-staff-only anyway).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 02-Dec-2026 - Version 0.0.1 (ValeVision Detail Library v0.5.1)
// - Initial build: Na__DlShell__DecorateHeader.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module Imports
// -----------------------------------------------------------------------------

    import { Na__DlIcon__Lead, Na__DlIcon__Put } from '../03__AppUtils/Na__DetailLibrary__UiIcons__.js';
    import { Na__DlTip__Attach, Na__DlTip__FromTitle } from '../03__AppUtils/Na__DetailLibrary__UiTip__.js';

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module State
// -----------------------------------------------------------------------------

    let Na__DlShell__Decorated = false;                                       // <-- Once a page: the header is static

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The Header
// -----------------------------------------------------------------------------

    // FUNCTION | Give Every Declared Header Button Its Icon and Tip
    // ------------------------------------------------------------
    function Na__DlShell__DecorateHeader() {
        if (Na__DlShell__Decorated) return;
        const header = document.querySelector('.na-dl-header');
        if (!header) return;
        Na__DlShell__Decorated = true;

        header.querySelectorAll('[data-na-dl-icon]').forEach((button) => {
            const name = button.getAttribute('data-na-dl-icon');
            const mode = button.getAttribute('data-na-dl-mode') || 'icon';
            const word = button.getAttribute('aria-label') || button.textContent.trim();
            const tip  = button.getAttribute('data-na-dl-tip') || word;

            if (mode === 'words') Na__DlIcon__Lead(button, name, 'na-dl-hdr-btn__icon');   // <-- In front of the words; nothing while its file is missing
            else Na__DlIcon__Put(button, name, word);                                        // <-- Squared to 32 px; its short word stands in while the file is missing
            Na__DlTip__Attach(button, Na__DlTip__FromTitle(word, tip));
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlShell__DecorateHeader
    };

// endregion -------------------------------------------------------------------
