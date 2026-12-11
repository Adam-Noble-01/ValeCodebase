/* =============================================================================
   VGHLANTERN - LANTERN EDITOR | CONTROL DESCRIPTORS
   =============================================================================

   FILE       : VghLantern__LanternEditor__ControlDescriptors__.js
   NAMESPACE  : VghLantern
   MODULE     : System - LanternEditor - ControlDescriptors
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Descriptor schema, option resolution and value read/write for the
                editor control panel
   CREATED    : 30-Jul-2026

   DESCRIPTION:
   - The single definition of what a control descriptor IS. Every section module
     emits descriptors in this shape and the ControlPanel renders them blindly.
   - Owns the four descriptor types: slider, toggle, select and expandable.
   - Resolves option lists from config and from the two data library indexes, so
     no section module ever hardcodes a dropdown.
   - Owns reading a value out of a lantern block and writing one back, including
     type coercion and clamping. Sections never touch the lantern object.
   - Assembles the ordered section list from Na__LanternEditor__Config.json.

   -----------------------------------------------------------------------------

   WHY A DESCRIPTOR LAYER AT ALL:
   The editor is a continuous control panel with roughly forty controls across
   seven sections. Hand-writing markup and change handlers per control would
   mean forty near-identical blocks that drift apart. Declaring each control as
   data means one renderer, one write path, one place to fix a bug.

   DESCRIPTOR SHAPE:

     {
       Key           : 'widthMm',                       unique within its section
       Type          : 'slider' | 'toggle' | 'select' | 'expandable' | 'collapsible'
                       | 'heading' | 'divider' | 'text' | 'textarea' | 'button'
                       | 'cards' | 'swatchCards' | 'segmented',
       Label         : 'Length',
       Block         : 'Lantern__Dimensions__Config',   lantern block name
       Field         : 'Lantern__Dimensions__Config__WidthMm',
       BoundsKey     : 'WidthMm',                       ControlBounds config key
       BoundsOffsetMm: -250,                            slider only, shifts Min and Max
       Unit          : 'mm',
       OptionsSource : 'roofForms' | 'profiles:ridge' | 'components:finial' | ...
       Options       : [ { Value, Label, Disabled } ]   literal alternative
       AllowEmpty    : true,                            select may resolve to ''
       CardLayout    : 'diagram',                       cards / swatchCards only
       SelectedTick  : true,                            cards only: tick the chosen card, fade the rest
       VisibleWhen   : function(lantern) -> boolean,
       ReadOnlyWhen  : function(lantern) -> boolean,    slider only
       Children      : [ descriptors ],                 expandable / collapsible only
       SummaryFrom   : 'roofForm',                      collapsible only: the child whose value shows on the closed header
       Hint          : 'shown under the control',
       InfoTip       : 'roofVentBays',                  the label's Vale "i": a key in Na__InfoTooltip__Config.json (v0.10.14)
       MaxLength     : 500,                             text / textarea only
       Rows          : 3,                                textarea only
       Variant       : 'danger',                         button styling hook
       Action        : function(lantern) -> void,        button only
       Confirm       : { Title, Message, ConfirmLabel }  button only, optional
       DisabledWhen  : function(lantern) -> string,      cards / segmented: a non-empty note greys the control and refuses writes (v0.10.16)
       DisabledValuesWhen : function(lantern) -> [values], cards / segmented: only these options grey and refuse writes;
                                                          the rest stay pressable (v0.10.16, the vent cards on a pyramid)
       StatusWhen    : function(lantern) -> string,      a short status line under the control, '' for none (v0.10.16)
       CommitCheck   : function(candidate) -> null | { Title, Intro, Messages, ConfirmLabel },
                                                          asked about a COPY of the lantern with the change made; an answer blocks the change (v0.10.16)
       AfterWrite    : function(lantern, previousValue, nextValue) -> void, runs inside WriteValue after a real change (v0.10.16)
       DisplayValue  : function(lantern) -> value,       cards / segmented: the value shown when it differs from the stored one (v0.10.16)
     }

   Only Key, Type and Label are mandatory. Everything else is optional and the
   normaliser fills the gaps, so a section can declare a control in three lines.

   A 'heading' descriptor carries a Label and nothing else. It splits a long
   section into named subsections without introducing a nested accordion, which
   is what a section like Frame and Builders Upstand needs: two groups of controls that
   belong together and should both be visible at once.

   A 'divider' descriptor carries neither label nor value - it draws a faint rule
   and nothing else. It is the quieter half of the same job: where a heading names
   a new subsection, a divider only says that one group of controls has ended and
   another has begun. Reach for it where a name would be stating the obvious, as
   in Glaze Bars, where the set-out group and the bar section group need parting
   but neither needs announcing.

   CardLayout switches a card strip from the default square product tiles to a
   pair of wide landscape cards, for a choice whose picture is an explanatory
   diagram rather than one component outline. Only 'diagram' is defined.

   A 'button' descriptor has no Block/Field - it has no stored value, it only
   fires Action(lantern) when clicked. Confirm, when present, routes the click
   through the shared VghLantern__AppCore__ConfirmModal instead of firing
   immediately, which is how the Delete Lantern control avoids an accidental
   click destroying data.

   A 'collapsible' descriptor (20-Oct-2026) is a nested group that opens and
   closes in the panel only. Unlike an 'expandable', whose toggle is a stored
   setting (finials on or off), it stores nothing in the design: it only tucks
   away a control that is set once and rarely revisited, the Roof Form in Form
   and Size (Adam: "Put roof form in a nested collapsed by default section").
   It starts closed and stays as the user leaves it for the session. Closed, its
   header shows the current value of the child named by SummaryFrom, so what was
   chosen still reads at a glance.

   SelectedTick (20-Oct-2026) puts a tick in a circle on the chosen card and
   fades the others, for a strip where the choice must read at a glance from
   across the panel: the three Set Out To cards in Form and Size.

   ReadOnlyWhen greys a slider out and refuses writes to it while it returns
   true, for a value something else has taken charge of: the exterior Length
   and Width while the eaves datum or internal upstand sets them. The value
   still shows, and still updates, because the number the lantern is ordered as
   must stay in sight even when it is not the number being typed.

   BoundsOffsetMm shifts a slider's Min and Max by a fixed amount, for a size
   measured somewhere other than the face its bounds were written for. An eaves
   datum length is the exterior length less two head beams, so its slider runs
   over the exterior's own bounds less 250mm, and config keeps one set of limits.

   WRITES THAT MOVE THE PLAN SIZE: every write is offered to
   VghLantern__Geometry__PlanSizeBasis, which keeps the exterior size and the
   eaves datum and internal upstand sizes describing one lantern. It is offered
   the value the field held before the write, which is how a switch of basis
   keeps the lantern still.

   ============================================================================= */

// =============================================================================
// REGION | Control Descriptors Module
// =============================================================================

const VghLantern__LanternEditor__ControlDescriptors = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Descriptor Type Names
    // ------------------------------------------------------------
    const TYPE_SLIDER      =  'slider';                                      // <-- Numeric range plus paired numeric entry
    const TYPE_TOGGLE      =  'toggle';                                      // <-- Boolean switch
    const TYPE_SELECT      =  'select';                                      // <-- Single choice from a resolved option list
    const TYPE_EXPANDABLE   =  'expandable';                                 // <-- Nested group revealed by its own toggle
    const TYPE_COLLAPSIBLE  =  'collapsible';                                // <-- Nested group opened and closed in the panel only, stores nothing
    const TYPE_HEADING      =  'heading';                                    // <-- Subsection label, no value and no input
    const TYPE_DIVIDER      =  'divider';                                    // <-- Faint rule between control groups, no label and no value
    const TYPE_TEXT         =  'text';                                       // <-- Single-line free text entry
    const TYPE_TEXTAREA     =  'textarea';                                   // <-- Multi-line free text entry
    const TYPE_BUTTON       =  'button';                                     // <-- Fires an Action, holds no value
    const TYPE_CARDS        =  'cards';                                      // <-- Single choice shown as selectable preview cards
    const TYPE_SWATCH_CARDS =  'swatchCards';                                // <-- Single choice shown as colour / material swatches
    const TYPE_SEGMENTED    =  'segmented';                                  // <-- Short either-or choice shown as one pill of words (v0.10.13)
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Section Builder Registry
    // ------------------------------------------------------------
    // Maps a section key from config to the module and function that builds it.
    // Declaring the binding here rather than having sections self-register keeps
    // the load order irrelevant: sections are plain builders with no side effects.
    const SECTION_BUILDERS  =  {
        'lanternInfo'      : { Global : 'VghLantern__LanternEditor__Section__LanternInfo',      Fn : 'VghLantern__Section__LanternInfo__Build'      },
        'formAndSize'      : { Global : 'VghLantern__LanternEditor__Section__FormAndSize',      Fn : 'VghLantern__Section__FormAndSize__Build'      },
        'glazeBars'        : { Global : 'VghLantern__LanternEditor__Section__GlazeBars',        Fn : 'VghLantern__Section__GlazeBars__Build'        },
        'ridgeAndHips'     : { Global : 'VghLantern__LanternEditor__Section__RidgeAndHips',     Fn : 'VghLantern__Section__RidgeAndHips__Build'     },
        'finials'          : { Global : 'VghLantern__LanternEditor__Section__Finials',          Fn : 'VghLantern__Section__Finials__Build'          },
        'buildersUpstandAndBase'      : { Global : 'VghLantern__LanternEditor__Section__BuildersUpstandAndBase',      Fn : 'VghLantern__Section__BuildersUpstandAndBase__Build'      },
        'interiorJoinery'  : { Global : 'VghLantern__LanternEditor__Section__InteriorJoinery',  Fn : 'VghLantern__Section__InteriorJoinery__Build'  },
        'finishesAndMaterials' : { Global : 'VghLantern__LanternEditor__Section__FinishesAndMaterials', Fn : 'VghLantern__Section__FinishesAndMaterials__Build' },
        'ventilation'      : { Global : 'VghLantern__LanternEditor__Section__Ventilation',      Fn : 'VghLantern__Section__Ventilation__Build'      },
        'glazing'          : { Global : 'VghLantern__LanternEditor__Section__Glazing',          Fn : 'VghLantern__Section__Glazing__Build'          },
        'warningsAndComments' : { Global : 'VghLantern__LanternEditor__Section__WarningsAndComments', Fn : 'VghLantern__Section__WarningsAndComments__Build' }
    };
    // ------------------------------------------------------------


    // MODULE CONSTANTS | Option Source Prefixes
    // ------------------------------------------------------------
    const SOURCE_PREFIX_PROFILES    =  'profiles:';                          // <-- profiles:<roleKey> from the profile index
    const SOURCE_PREFIX_COMPONENTS  =  'components:';                        // <-- components:<roleKey> from the component index
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Config Access Helpers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Get the Lantern Editor Config Section
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__EditorConfig() {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader) return {};
        return ConfigLoader.VghLantern__ConfigLoader__GetSection('LanternEditor') || {};
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Get an Arbitrary Config Section by Name
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__ConfigSection(sectionName) {
        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        if (!ConfigLoader) return {};
        return ConfigLoader.VghLantern__ConfigLoader__GetSection(sectionName) || {};
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve the Min / Max / Step Bounds for a Bounds Key
    // ------------------------------------------------------------
    // Bounds live in config so a slider can never offer a value the
    // ConstraintResolver would then reject. An unknown key yields a permissive
    // fallback rather than throwing, because a missing bound is a config
    // omission, not a reason to blank the control out.
    function VghLantern__ControlDescriptors__Bounds(boundsKey) {
        var editorCfg  =  VghLantern__ControlDescriptors__EditorConfig();
        var allBounds  =  editorCfg['VghLantern__LanternEditor__Config__ControlBounds'] || {};
        var bounds     =  boundsKey ? allBounds[boundsKey] : null;

        if (!bounds) return { Min : 0, Max : 10000, Step : 1 };

        return {
            Min  : (typeof bounds.Min  === 'number') ? bounds.Min  : 0,
            Max  : (typeof bounds.Max  === 'number') ? bounds.Max  : 10000,
            Step : (typeof bounds.Step === 'number') ? bounds.Step : 1
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Get the Control Behaviour Settings Block
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__Behaviour() {
        var editorCfg  =  VghLantern__ControlDescriptors__EditorConfig();
        return editorCfg['VghLantern__LanternEditor__Config__ControlBehaviour'] || {};
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Option List Resolution
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Wrap a Plain String List as Option Objects
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__OptionsFromStrings(stringList, disabledList) {
        if (!Array.isArray(stringList)) return [];
        var disabled  =  Array.isArray(disabledList) ? disabledList : [];

        return stringList.map(function(value) {
            return {
                Value    : value,
                Label    : value,
                Disabled : disabled.indexOf(value) !== -1
            };
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Wrap a Finish Palette as Option Objects
    // ------------------------------------------------------------
    // A palette entry is named rather than coded, and the name is what a lantern
    // stores and what a schedule prints, so value and label are the same string.
    // Keeping the palettes off the plain-string helper is deliberate: a palette
    // entry is an object and will grow more fields, and coercing it to a string
    // list here would mean re-deriving them at every later call site.
    function VghLantern__ControlDescriptors__OptionsFromPalette(paletteList) {
        if (!Array.isArray(paletteList)) return [];

        return paletteList.map(function(finish) {
            return {
                Value         : finish.Name,
                Label         : finish.Name,
                Disabled      : false,
                HexColor      : finish.HexColor || null,
                UsesMaterial  : finish.UsesMaterial || null,
                Description   : finish.Description || ''
            };
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Options from Profile Index Entries for a Role
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__OptionsFromProfiles(roleKey) {
        var ProfileLoader  =  window.VghLantern__AppData__ProfileIndexLoader;
        if (!ProfileLoader) return [];

        var entries  =  ProfileLoader.VghLantern__ProfileIndexLoader__ListEntriesForRole(roleKey);

        return entries.map(function(entry) {
            return {
                Value    : entry.ProfileId,
                Label    : entry.Name || entry.ProfileId,
                Disabled : false
            };
        });
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Build Options from Component Index Entries for a Role
    // ------------------------------------------------------------
    // Carries the baked thumbnail outline and the headline dimension alongside
    // the value, so a card control can draw a real picture of each component
    // without fetching any of the megabyte-scale asset files.
    function VghLantern__ControlDescriptors__OptionsFromComponents(roleKey) {
        var ComponentLoader  =  window.VghLantern__AppData__ComponentIndexLoader;
        if (!ComponentLoader) return [];

        var entries  =  ComponentLoader.VghLantern__ComponentIndexLoader__ListEntriesForRole(roleKey);

        return entries.map(function(entry) {
            return {
                Value      : entry.AssetId,
                Label      : entry.Name || entry.AssetId,
                Disabled   : false,
                Preview2d  : entry.Preview2d || null,
                HeightMm   : entry.OverallHeightMm,
                WidthMm    : entry.WidthMm,
                ProductCode: entry.ProductCode || entry.AssetId,
                Has3d      : entry.Has3d === true
            };
        });
    }
    // ------------------------------------------------------------


    // SUB FUNCTION | Resolve a Named Config-Backed Option Source
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__OptionsFromConfigSource(sourceName) {
        var roofCfg    =  VghLantern__ControlDescriptors__ConfigSection('RoofFormOptions');
        var glazeCfg   =  VghLantern__ControlDescriptors__ConfigSection('GlazingOptions');
        var finishCfg  =  VghLantern__ControlDescriptors__ConfigSection('FinishOptions');
        var editorCfg  =  VghLantern__ControlDescriptors__EditorConfig();

        if (sourceName === 'roofForms') {
            return VghLantern__ControlDescriptors__OptionsFromStrings(
                roofCfg['VghLantern__RoofForm__Options__Config__RoofForms'],
                roofCfg['VghLantern__RoofForm__Options__Config__DisabledRoofForms']);
        }

        if (sourceName === 'glazingSpecs') {
            return VghLantern__ControlDescriptors__OptionsFromStrings(
                glazeCfg['VghLantern__Glazing__Options__Config__GlazingSpecs'], []);
        }

        if (sourceName === 'glazingTints') {
            return VghLantern__ControlDescriptors__OptionsFromStrings(
                glazeCfg['VghLantern__Glazing__Options__Config__GlazingTints'], []);
        }

        // The two roof vent openers, ETR chain actuator and manual brass winder
        // (v0.10.13). Sourced from the module that draws their section cards,
        // like the size bases: the choice is two pictures, and the stored keys
        // are the Detail Library's own OpenerType values, ready for the roof
        // vents being built in.
        if (sourceName === 'roofVentOpeners') {
            var VentOpeners  =  window.VghLantern__AppData__RoofVentOpenerDiagrams;
            if (!VentOpeners) return [];
            return VentOpeners.VghLantern__RoofVentOpenerDiagrams__ListOpenerOptions();
        }

        // The three finish palettes. One helper rather than three, because a
        // palette is a palette: the only thing that differs between the frame, the
        // glaze bar cap and the interior joinery is which array is read.
        if (sourceName === 'finishes') {
            return VghLantern__ControlDescriptors__OptionsFromPalette(
                finishCfg['VghLantern__Finish__Options__Config__AvailableFinishes']);
        }

        if (sourceName === 'capFinishes') {
            return VghLantern__ControlDescriptors__OptionsFromPalette(
                finishCfg['VghLantern__Finish__Options__Config__CapFinishes']);
        }

        if (sourceName === 'trimFinishes') {
            return VghLantern__ControlDescriptors__OptionsFromPalette(
                finishCfg['VghLantern__Finish__Options__Config__JoineryFinishes']);
        }

        // The glaze bar trim depths. Sourced from the glaze bar system rather
        // than from config, because the depths on offer are exactly the trim
        // assets that exist, and a config list could disagree with them.
        if (sourceName === 'glazeBarTrims') {
            var GlazeBars  =  window.VghLantern__AppData__GlazeBarSystemLoader;
            if (!GlazeBars) return [];
            return GlazeBars.VghLantern__GlazeBarSystemLoader__ListTrimOptions();
        }

        // The two glaze bar set-out modes. Sourced from the app data module that
        // draws them rather than from config, because the choice is not a list of
        // values at all - it is two plan diagrams, and the keys behind them belong
        // to the geometry module that implements them.
        if (sourceName === 'glazeBarSetOutModes') {
            var SetOutModes  =  window.VghLantern__AppData__GlazeBarSetOutModes;
            if (!SetOutModes) return [];
            return SetOutModes.VghLantern__GlazeBarSetOutModes__ListModeOptions();
        }

        // The three places a lantern's size can be set out to: the finished
        // exterior, the eaves datum and the internal upstand. Sourced from the
        // module that draws their section diagrams, for the same reason as the
        // set-out modes: the choice is three pictures, and the keys behind them
        // belong to the geometry module.
        if (sourceName === 'planSizeBases') {
            var SizeDiagrams  =  window.VghLantern__AppData__PlanSizeBasisDiagrams;
            if (!SizeDiagrams) return [];
            return SizeDiagrams.VghLantern__PlanSizeBasisDiagrams__ListBasisOptions();
        }

        // Interior cornice options from the hand-authored interior joinery system.
        if (sourceName === 'interiorCornices') {
            var InteriorJoinery  =  window.VghLantern__AppData__InteriorJoinerySystemLoader;
            if (!InteriorJoinery) return [];
            return InteriorJoinery.VghLantern__InteriorJoinerySystemLoader__ListCorniceOptions();
        }

        // Ridge and hip TYPES rather than profiles. What the user picks is which
        // assembly is built - a capped ridge or a leaded one, a hip beam or a
        // glaze bar hip - and the sections inside that assembly follow from the
        // choice rather than being chosen. Sourced from the two system indexes so
        // a type added there reaches the editor with no edit here.
        if (sourceName === 'ridgeTypes') {
            var RidgeSystem  =  window.VghLantern__AppData__RidgeSystemLoader;
            if (!RidgeSystem) return [];
            return RidgeSystem.VghLantern__RidgeSystemLoader__ListTypeOptions();
        }

        if (sourceName === 'hipTypes') {
            var HipSystem  =  window.VghLantern__AppData__HipSystemLoader;
            if (!HipSystem) return [];
            return HipSystem.VghLantern__HipSystemLoader__ListTypeOptions();
        }

        return [];
    }
    // ------------------------------------------------------------


    // FUNCTION | Resolve the Option List for a Descriptor
    // ------------------------------------------------------------
    // A literal Options array always wins, so a section can override a source.
    function VghLantern__ControlDescriptors__ResolveOptions(descriptor) {
        if (!descriptor) return [];
        if (Array.isArray(descriptor.Options) && descriptor.Options.length > 0) return descriptor.Options;

        var source  =  descriptor.OptionsSource;
        if (!source) return [];

        if (source.indexOf(SOURCE_PREFIX_PROFILES) === 0) {
            return VghLantern__ControlDescriptors__OptionsFromProfiles(source.slice(SOURCE_PREFIX_PROFILES.length));
        }
        if (source.indexOf(SOURCE_PREFIX_COMPONENTS) === 0) {
            return VghLantern__ControlDescriptors__OptionsFromComponents(source.slice(SOURCE_PREFIX_COMPONENTS.length));
        }

        return VghLantern__ControlDescriptors__OptionsFromConfigSource(source);
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Descriptor Normalisation
// -----------------------------------------------------------------------------

    // FUNCTION | Fill a Sparse Descriptor Out to the Full Shape
    // ------------------------------------------------------------
    // Sections declare only what differs from the defaults. Everything the
    // renderer needs is guaranteed present after this pass.
    function VghLantern__ControlDescriptors__Normalise(descriptor) {
        if (!descriptor || !descriptor.Key) return null;

        var bounds  =  (descriptor.Type === TYPE_SLIDER)
            ? VghLantern__ControlDescriptors__Bounds(descriptor.BoundsKey)
            : null;

        // A shifted slider keeps the config bounds' Step and moves only the two
        // ends, so the shifted range is still walked in the same increments.
        var boundsOffset  =  (bounds && typeof descriptor.BoundsOffsetMm === 'number' && isFinite(descriptor.BoundsOffsetMm))
            ? descriptor.BoundsOffsetMm
            : 0;

        var normalised  =  {
            Key           : descriptor.Key,
            Type          : descriptor.Type || TYPE_SLIDER,
            Label         : descriptor.Label || descriptor.Key,
            Block         : descriptor.Block || '',
            Field         : descriptor.Field || '',
            Unit          : descriptor.Unit || '',
            Hint          : descriptor.Hint || '',
            InfoTip       : descriptor.InfoTip || '',
            BoundsKey     : descriptor.BoundsKey || '',
            Min           : bounds ? bounds.Min + boundsOffset : null,
            Max           : bounds ? bounds.Max + boundsOffset : null,
            Step          : bounds ? bounds.Step : null,
            Decimals      : (typeof descriptor.Decimals === 'number') ? descriptor.Decimals : 0,
            OptionsSource : descriptor.OptionsSource || '',
            Options       : Array.isArray(descriptor.Options) ? descriptor.Options : null,
            AllowEmpty    : descriptor.AllowEmpty !== false,
            CardLayout    : descriptor.CardLayout || '',
            SelectedTick  : descriptor.SelectedTick === true,
            VisibleWhen   : (typeof descriptor.VisibleWhen === 'function') ? descriptor.VisibleWhen : null,
            ReadOnlyWhen  : (typeof descriptor.ReadOnlyWhen === 'function') ? descriptor.ReadOnlyWhen : null,
            Multiline     : descriptor.Type === TYPE_TEXTAREA,
            MaxLength     : (typeof descriptor.MaxLength === 'number') ? descriptor.MaxLength : 0,
            Rows          : (typeof descriptor.Rows === 'number') ? descriptor.Rows : 3,
            Variant       : descriptor.Variant || '',
            Action        : (typeof descriptor.Action === 'function') ? descriptor.Action : null,
            Confirm       : (descriptor.Confirm && typeof descriptor.Confirm === 'object') ? descriptor.Confirm : null,
            SummaryFrom   : descriptor.SummaryFrom || '',
            DisabledWhen  : (typeof descriptor.DisabledWhen === 'function') ? descriptor.DisabledWhen : null,
            DisabledValuesWhen : (typeof descriptor.DisabledValuesWhen === 'function') ? descriptor.DisabledValuesWhen : null,
            StatusWhen    : (typeof descriptor.StatusWhen === 'function') ? descriptor.StatusWhen : null,
            CommitCheck   : (typeof descriptor.CommitCheck === 'function') ? descriptor.CommitCheck : null,
            AfterWrite    : (typeof descriptor.AfterWrite === 'function') ? descriptor.AfterWrite : null,
            DisplayValue  : (typeof descriptor.DisplayValue === 'function') ? descriptor.DisplayValue : null,
            AllowSameValueWrite : descriptor.AllowSameValueWrite === true,
            Children      : []
        };

        if (Array.isArray(descriptor.Children)) {
            for (var i = 0; i < descriptor.Children.length; i++) {
                var child  =  VghLantern__ControlDescriptors__Normalise(descriptor.Children[i]);
                if (child) normalised.Children.push(child);
            }
        }

        return normalised;
    }
    // ------------------------------------------------------------


    // FUNCTION | Test Whether a Descriptor Should Be Rendered
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__IsVisible(descriptor, lantern) {
        if (!descriptor) return false;
        if (!descriptor.VisibleWhen) return true;

        try {
            return descriptor.VisibleWhen(lantern) === true;
        } catch (e) {
            console.warn('[VghLantern__ControlDescriptors] VisibleWhen threw for ' + descriptor.Key + ':', e);
            return true;                                                     // <-- Show rather than silently hide a control
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Test Whether a Descriptor Is Read Only for a Lantern
    // ------------------------------------------------------------
    // A rule that throws is treated as read only. The opposite of VisibleWhen's
    // choice, for the opposite reason: a hidden control is a nuisance, but a live
    // control over a value something else is in charge of is the mistake this
    // flag exists to stop.
    function VghLantern__ControlDescriptors__IsReadOnly(descriptor, lantern) {
        if (!descriptor || !descriptor.ReadOnlyWhen) return false;

        try {
            return descriptor.ReadOnlyWhen(lantern) === true;
        } catch (e) {
            console.warn('[VghLantern__ControlDescriptors] ReadOnlyWhen threw for ' + descriptor.Key + ':', e);
            return true;
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | The Note That Greys a Control Out, or ''
    // ------------------------------------------------------------
    // DisabledWhen answers with the words to show, so a greyed control always
    // says why (the roof vent cards on a pyramid). A rule that throws greys
    // nothing: unlike read only, a disabled choice is a convenience, and a
    // fault in it must not lock anybody out of a control.
    function VghLantern__ControlDescriptors__DisabledNote(descriptor, lantern) {
        if (!descriptor || !descriptor.DisabledWhen) return '';

        try {
            var note  =  descriptor.DisabledWhen(lantern);
            return note ? String(note) : '';
        } catch (e) {
            console.warn('[VghLantern__ControlDescriptors] DisabledWhen threw for ' + descriptor.Key + ':', e);
            return '';
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | The Options of a Control That Are Greyed, as Strings
    // ------------------------------------------------------------
    // DisabledValuesWhen greys some options and leaves the rest pressable: on
    // a pyramid the ETR and Manual cards grey, while No Vent still clears a
    // vent stored before the lantern became one (VALIDATOR, 08-Dec-2026). The
    // values come back as strings, the form the markup carries. A rule that
    // throws greys nothing, as DisabledNote.
    function VghLantern__ControlDescriptors__DisabledValues(descriptor, lantern) {
        if (!descriptor || !descriptor.DisabledValuesWhen) return [];

        try {
            var values  =  descriptor.DisabledValuesWhen(lantern);
            if (!Array.isArray(values)) return [];
            var out  =  [];
            for (var i = 0; i < values.length; i++) out.push(String(values[i]));
            return out;
        } catch (e) {
            console.warn('[VghLantern__ControlDescriptors] DisabledValuesWhen threw for ' + descriptor.Key + ':', e);
            return [];
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | The Status Line Under a Control, or ''
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__StatusText(descriptor, lantern) {
        if (!descriptor || !descriptor.StatusWhen) return '';

        try {
            var text  =  descriptor.StatusWhen(lantern);
            return text ? String(text) : '';
        } catch (e) {
            console.warn('[VghLantern__ControlDescriptors] StatusWhen threw for ' + descriptor.Key + ':', e);
            return '';
        }
    }
    // ------------------------------------------------------------


    // FUNCTION | Ask a Descriptor Whether a Change May Be Stored
    // ------------------------------------------------------------
    // The change is made on a deep copy of the lantern first (a design is
    // plain JSON, so a JSON round trip is an exact copy), and the copy is what
    // CommitCheck judges. Returns { Allowed, Refusal, DidChange }: DidChange
    // false means the write would change nothing, so nothing needs asking.
    // A check that throws lets the change through: a fault in a check must
    // never freeze a control.
    function VghLantern__ControlDescriptors__CheckCommit(lantern, descriptor, rawValue) {
        if (!descriptor || !descriptor.CommitCheck || !lantern) {
            return { Allowed : true, Refusal : null, DidChange : true };
        }

        var candidate  =  JSON.parse(JSON.stringify(lantern));
        var trial      =  VghLantern__ControlDescriptors__WriteValue(candidate, descriptor, rawValue);
        if (!trial.DidChange) return { Allowed : true, Refusal : null, DidChange : false };

        try {
            var refusal  =  descriptor.CommitCheck(candidate);
            return { Allowed : !refusal, Refusal : refusal || null, DidChange : true };
        } catch (e) {
            console.warn('[VghLantern__ControlDescriptors] CommitCheck threw for ' + descriptor.Key + ':', e);
            return { Allowed : true, Refusal : null, DidChange : true };
        }
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Value Read and Write
// -----------------------------------------------------------------------------

    // FUNCTION | Read the Current Value of a Descriptor from a Lantern
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__ReadValue(lantern, descriptor) {
        if (!lantern || !descriptor || !descriptor.Block || !descriptor.Field) return null;

        var block  =  lantern[descriptor.Block];
        if (!block) return null;

        return block[descriptor.Field];
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Coerce a Raw Input Value to the Descriptor's Type
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__CoerceValue(descriptor, rawValue) {
        if (descriptor.Type === TYPE_TOGGLE || descriptor.Type === TYPE_EXPANDABLE) {
            return rawValue === true || rawValue === 'true';
        }

        // A segmented pill stores its option's own value, typed as declared:
        // Vent Bays keeps the number 2, the sensor pill the string 'on'. The
        // clicked button only carries the value as attribute text.
        if (descriptor.Type === TYPE_SEGMENTED) {
            var pillOptions  =  VghLantern__ControlDescriptors__ResolveOptions(descriptor);
            for (var p = 0; p < pillOptions.length; p++) {
                if (String(pillOptions[p].Value) === String(rawValue)) return pillOptions[p].Value;
            }
            return String(rawValue === null || rawValue === undefined ? '' : rawValue);
        }

        // Cards are a select in every respect but presentation, so they share
        // its coercion. Without this the id would fall through to the numeric
        // branch below and be parsed into NaN.
        if (descriptor.Type === TYPE_SELECT || descriptor.Type === TYPE_CARDS || descriptor.Type === TYPE_SWATCH_CARDS) {
            return String(rawValue === null || rawValue === undefined ? '' : rawValue);
        }

        if (descriptor.Type === TYPE_TEXT || descriptor.Type === TYPE_TEXTAREA) {
            var textValue  =  String(rawValue === null || rawValue === undefined ? '' : rawValue);
            if (descriptor.MaxLength > 0 && textValue.length > descriptor.MaxLength) {
                textValue  =  textValue.slice(0, descriptor.MaxLength);
            }
            return textValue;
        }

        var numeric  =  parseFloat(rawValue);
        if (!isFinite(numeric)) return null;

        if (typeof descriptor.Min === 'number') numeric  =  Math.max(descriptor.Min, numeric);
        if (typeof descriptor.Max === 'number') numeric  =  Math.min(descriptor.Max, numeric);

        if (descriptor.Decimals > 0) {
            var factor  =  Math.pow(10, descriptor.Decimals);
            return Math.round(numeric * factor) / factor;
        }

        return Math.round(numeric);
    }
    // ------------------------------------------------------------


    // FUNCTION | Write a Value into a Lantern Block
    // ------------------------------------------------------------
    // Mutates the lantern in place and reports whether anything actually changed,
    // so the caller can skip a solve and a redraw on a no-op edit. Returning a
    // result object rather than a bare boolean lets callers log the stored value,
    // which may differ from what the user typed after clamping.
    function VghLantern__ControlDescriptors__WriteValue(lantern, descriptor, rawValue) {
        if (!lantern || !descriptor || !descriptor.Block || !descriptor.Field) {
            return { DidChange : false, Value : null };
        }

        var block  =  lantern[descriptor.Block];
        if (!block) return { DidChange : false, Value : null };

        // A read only control's inputs are disabled and fire nothing, so this is
        // the second line rather than the first: no route round the markup may
        // write a value something else is in charge of.
        if (VghLantern__ControlDescriptors__IsReadOnly(descriptor, lantern)) {
            return { DidChange : false, Value : block[descriptor.Field] };
        }

        // A greyed control's buttons are disabled; this refuses any other route.
        if (VghLantern__ControlDescriptors__DisabledNote(descriptor, lantern) !== '') {
            return { DidChange : false, Value : block[descriptor.Field] };
        }

        var nextValue  =  VghLantern__ControlDescriptors__CoerceValue(descriptor, rawValue);
        if (nextValue === null) return { DidChange : false, Value : block[descriptor.Field] };

        // A greyed option's button is disabled; this refuses any other route.
        if (VghLantern__ControlDescriptors__DisabledValues(descriptor, lantern).indexOf(String(nextValue)) >= 0) {
            return { DidChange : false, Value : block[descriptor.Field] };
        }

        var sameValue  =  block[descriptor.Field] === nextValue;
        if (sameValue && !descriptor.AllowSameValueWrite) {
            return { DidChange : false, Value : nextValue };
        }

        // Snapshot before an AllowSameValueWrite so clicking a pill that is already
        // stored (for example, 2 Bays on a Mode01 lantern where placement forced 3)
        // runs AfterWrite to align SetOutMode, yet still returns DidChange false if
        // nothing on the lantern actually changed.
        var beforeSnapshot     =  sameValue ? JSON.stringify(lantern) : '';
        var VentSection        =  window.VghLantern__LanternEditor__Section__Ventilation;
        var syncsVent          =  !sameValue && VentSection
                               && typeof VentSection.VghLantern__Section__Ventilation__IsGeometrySyncField === 'function'
                               && VentSection.VghLantern__Section__Ventilation__IsGeometrySyncField(descriptor.Field);
        var prevVentDisSpaced  =  syncsVent
                               && typeof VentSection.VghLantern__Section__Ventilation__IsCurrentlyDisSpaced === 'function'
                               ? VentSection.VghLantern__Section__Ventilation__IsCurrentlyDisSpaced(lantern)
                               : false;

        var previousValue  =  block[descriptor.Field];
        block[descriptor.Field]  =  nextValue;

        // Finish macros re-sync their consumers. Advanced per-element writes may
        // diverge; the WarningSystem surfaces mixed finishes on the next evaluate.
        var FinishSync  =  window.VghLantern__AppUtils__JoineryFinishSync;
        if (FinishSync) {
            if (FinishSync.VghLantern__JoineryFinishSync__IsMacroField(descriptor)) {
                FinishSync.VghLantern__JoineryFinishSync__ApplyMacroWrite(lantern, nextValue);
            }
            if (FinishSync.VghLantern__JoineryFinishSync__IsExteriorMacroField(descriptor)) {
                FinishSync.VghLantern__JoineryFinishSync__ApplyExteriorMacroWrite(lantern, nextValue);
            }
        }

        // The plan size bases re-sync the same way. An eaves datum or internal
        // upstand size moves the exterior; the exterior, or the upstand thickness,
        // moves the sizes that do not govern. Given the value replaced, so a switch
        // of basis can start the new one from the size the lantern already is.
        // Reference: 04__MathUtils__LanternGeometry/VghLantern__Geometry__PlanSizeBasis__.js
        var PlanSizeBasis  =  window.VghLantern__Geometry__PlanSizeBasis;
        if (PlanSizeBasis && PlanSizeBasis.VghLantern__PlanSizeBasis__IsPlanSizeField(descriptor.Field)) {
            PlanSizeBasis.VghLantern__PlanSizeBasis__AfterFieldWrite(lantern, descriptor.Field, previousValue);
        }

        // Keep an active roof vent aligned with the cleanest glaze bar set-out when
        // dimensions or bar spacing change, without overriding manual SetOutMode clicks.
        if (syncsVent && typeof VentSection.VghLantern__Section__Ventilation__AfterGeometryFieldWrite === 'function') {
            VentSection.VghLantern__Section__Ventilation__AfterGeometryFieldWrite(lantern, prevVentDisSpaced);
        }

        // A section's own follow-on to its write (the roof vent standard set).
        // Inside WriteValue, so a CommitCheck copy sees exactly what will be stored.
        if (descriptor.AfterWrite) descriptor.AfterWrite(lantern, previousValue, nextValue);

        if (sameValue && JSON.stringify(lantern) === beforeSnapshot) {
            return { DidChange : false, Value : nextValue };
        }

        return { DidChange : true, Value : nextValue };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Section Assembly
// -----------------------------------------------------------------------------

    // SUB FUNCTION | Invoke One Section Builder
    // ------------------------------------------------------------
    function VghLantern__ControlDescriptors__BuildOneSection(sectionCfg, lantern) {
        var binding  =  SECTION_BUILDERS[sectionCfg.Key];
        if (!binding) {
            console.warn('[VghLantern__ControlDescriptors] No builder registered for section:', sectionCfg.Key);
            return null;
        }

        var module  =  window[binding.Global];
        if (!module || typeof module[binding.Fn] !== 'function') {
            console.warn('[VghLantern__ControlDescriptors] Section builder unavailable:', binding.Global);
            return null;
        }

        var rawControls  =  module[binding.Fn](lantern) || [];
        var controls     =  [];

        for (var i = 0; i < rawControls.length; i++) {
            var normalised  =  VghLantern__ControlDescriptors__Normalise(rawControls[i]);
            if (normalised) controls.push(normalised);
        }

        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        return {
            Key      : sectionCfg.Key,
            Label    : sectionCfg.Label || sectionCfg.Key,
            IsOpen   : ConfigLoader.VghLantern__ConfigLoader__RequireBoolean(
                sectionCfg, 'DefaultOpen', 'Na__LanternEditor__Config.json -> VghLantern__LanternEditor__Config__Sections[]'),
            Controls : controls
        };
    }
    // ------------------------------------------------------------


    // FUNCTION | Build the Full Ordered Section List for a Lantern
    // ------------------------------------------------------------
    // Order and enablement come from config, so adding or reordering a section is
    // a JSON edit. A section that yields no controls is dropped rather than
    // rendered as an empty accordion.
    function VghLantern__ControlDescriptors__BuildSections(lantern) {
        var editorCfg     =  VghLantern__ControlDescriptors__EditorConfig();
        var sectionConfig =  editorCfg['VghLantern__LanternEditor__Config__Sections'] || [];
        var sections      =  [];

        var ConfigLoader  =  window.VghLantern__AppCore__ConfigLoader;
        for (var i = 0; i < sectionConfig.length; i++) {
            var sectionCfg  =  sectionConfig[i];
            if (!sectionCfg || !ConfigLoader.VghLantern__ConfigLoader__RequireBoolean(
                    sectionCfg, 'Enabled', 'Na__LanternEditor__Config.json -> VghLantern__LanternEditor__Config__Sections[]')) {
                continue;
            }

            var section  =  VghLantern__ControlDescriptors__BuildOneSection(sectionCfg, lantern);
            if (section && section.Controls.length > 0) sections.push(section);
        }

        return sections;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    // PUBLIC API
    // ------------------------------------------------------------
    return {
        VghLantern__ControlDescriptors__TypeSlider      : TYPE_SLIDER,
        VghLantern__ControlDescriptors__TypeToggle      : TYPE_TOGGLE,
        VghLantern__ControlDescriptors__TypeSelect      : TYPE_SELECT,
        VghLantern__ControlDescriptors__TypeExpandable  : TYPE_EXPANDABLE,
        VghLantern__ControlDescriptors__TypeCollapsible : TYPE_COLLAPSIBLE,
        VghLantern__ControlDescriptors__TypeHeading     : TYPE_HEADING,
        VghLantern__ControlDescriptors__TypeDivider     : TYPE_DIVIDER,
        VghLantern__ControlDescriptors__TypeText        : TYPE_TEXT,
        VghLantern__ControlDescriptors__TypeTextarea    : TYPE_TEXTAREA,
        VghLantern__ControlDescriptors__TypeButton      : TYPE_BUTTON,
        VghLantern__ControlDescriptors__TypeCards       : TYPE_CARDS,
        VghLantern__ControlDescriptors__TypeSwatchCards : TYPE_SWATCH_CARDS,
        VghLantern__ControlDescriptors__TypeSegmented   : TYPE_SEGMENTED,

        VghLantern__ControlDescriptors__BuildSections   : VghLantern__ControlDescriptors__BuildSections,
        VghLantern__ControlDescriptors__Normalise       : VghLantern__ControlDescriptors__Normalise,
        VghLantern__ControlDescriptors__IsVisible       : VghLantern__ControlDescriptors__IsVisible,
        VghLantern__ControlDescriptors__IsReadOnly      : VghLantern__ControlDescriptors__IsReadOnly,
        VghLantern__ControlDescriptors__DisabledNote    : VghLantern__ControlDescriptors__DisabledNote,
        VghLantern__ControlDescriptors__DisabledValues  : VghLantern__ControlDescriptors__DisabledValues,
        VghLantern__ControlDescriptors__StatusText      : VghLantern__ControlDescriptors__StatusText,
        VghLantern__ControlDescriptors__CheckCommit     : VghLantern__ControlDescriptors__CheckCommit,
        VghLantern__ControlDescriptors__ResolveOptions  : VghLantern__ControlDescriptors__ResolveOptions,
        VghLantern__ControlDescriptors__ReadValue       : VghLantern__ControlDescriptors__ReadValue,
        VghLantern__ControlDescriptors__WriteValue      : VghLantern__ControlDescriptors__WriteValue,
        VghLantern__ControlDescriptors__Bounds          : VghLantern__ControlDescriptors__Bounds,
        VghLantern__ControlDescriptors__Behaviour       : VghLantern__ControlDescriptors__Behaviour
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__LanternEditor__ControlDescriptors  =  VghLantern__LanternEditor__ControlDescriptors;
