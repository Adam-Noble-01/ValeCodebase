// =============================================================================
// VALEVISION DETAIL LIBRARY - SSOT SHARED RUNTIME: ROOF VENT OPENING PRESETS
// =============================================================================
//
// FILE       : Na__DetailLibrary__SsotRuntime__VentPresets__.js
// NAMESPACE  : Na__DlSsot (exports)
// MODULE     : SsotSharedRuntime - The Roof Vent Opening Presets (D33)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : The one home of the roof vent opening presets: Closed 0,
//              Trickle 5, Mid 10 and Full Open, with their words, help text
//              and clamping. The Detail Library's Kinematics section and the
//              Lantern Designer's 3D View both read them from here, so the
//              words are never typed twice.
//              Pure JavaScript: no three, no DOM, so Node imports it too.
// CREATED    : 09-Dec-2026
//
// DEVELOPMENT LOG:
// 09-Dec-2026 - Detail Library v0.7.18 (the opening presets in the runtime)
// - Created from the four stops the Detail Library's Main typed inline
//   (Kinematics section, roof vents only). Same words, help, clamping, the
//   0.25 degree "this one is on" tolerance and the 560 ms preset move.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Constants
// -----------------------------------------------------------------------------

    const Na__DlSsot__ROOF_VENT_PRESET_TOLERANCE_DEG = 0.25;                    // <-- A preset shows as on when the joint is within this of it
    const Na__DlSsot__ROOF_VENT_PRESET_ANIM_MS       = 560;                     // <-- The preset move, before the rig's 75% speed scale

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public Presets API
// -----------------------------------------------------------------------------

    // FUNCTION | The Roof Vent Opening Presets for a Maximum Opening Angle
    // ------------------------------------------------------------
    // maxOpenDeg : the vent joint's maximum (the record's travel, such as
    //              17.5 for ETR). Rounded to 0.1 degree, as the viewer shows it.
    // Returns four new objects, in order:
    //   { Key, Label, Deg, Help, TipTitle }
    //   Key      : 'Closed' | 'Trickle' | 'Mid' | 'FullOpen'
    //   Label    : the button's words ('Closed 0°', 'Trickle 5°', 'Mid 10°', 'Full Open')
    //   Deg      : the target angle; Trickle and Mid are clamped to the maximum
    //   Help     : the tip's instructions
    //   TipTitle : the tip's name (Full Open adds its angle: 'Full Open (17.5°)')
    // Throws when maxOpenDeg is not a number: the record must say it.
    // ------------------------------------------------------------
    function Na__DlSsot__RoofVentOpeningPresets(maxOpenDeg) {
        const raw = Number(maxOpenDeg);
        if (maxOpenDeg === null || maxOpenDeg === undefined || maxOpenDeg === '' || !Number.isFinite(raw)) {
            throw new Error('[DlSsot] RoofVentOpeningPresets needs the vent\'s maximum opening angle in degrees, got ' + String(maxOpenDeg));
        }
        const maxDeg = Math.round(raw * 10) / 10;

        const presets = [
            { Key : 'Closed',   Label : 'Closed 0°',  Deg : 0.0,                    Help : 'Close roof vent sash onto perimeter EPDM flipper seals (0°).' },
            { Key : 'Trickle',  Label : 'Trickle 5°', Deg : Math.min(maxDeg, 5.0),  Help : 'Crack roof vent open to 5° background trickle ventilation.' },
            { Key : 'Mid',      Label : 'Mid 10°',    Deg : Math.min(maxDeg, 10.0), Help : 'Open roof vent to 10° mid-stroke ventilation.' },
            { Key : 'FullOpen', Label : 'Full Open',  Deg : maxDeg,                 Help : 'Open roof vent to full safe limit (' + maxDeg + '°).' }
        ];

        presets.forEach((p) => {
            p.TipTitle = p.Key === 'FullOpen' ? (p.Label + ' (' + maxDeg + '°)') : p.Label;
        });
        return presets;
    }
    // ------------------------------------------------------------


    // FUNCTION | Is a Preset "On" for the Joint's Current Angle
    // ------------------------------------------------------------
    function Na__DlSsot__RoofVentPresetIsOn(currentDeg, presetDeg) {
        const cur = Number(currentDeg);
        const tgt = Number(presetDeg);
        return Number.isFinite(cur) && Number.isFinite(tgt) && Math.abs(cur - tgt) <= Na__DlSsot__ROOF_VENT_PRESET_TOLERANCE_DEG;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlSsot__ROOF_VENT_PRESET_TOLERANCE_DEG,
        Na__DlSsot__ROOF_VENT_PRESET_ANIM_MS,
        Na__DlSsot__RoofVentOpeningPresets,
        Na__DlSsot__RoofVentPresetIsOn
    };

// endregion -------------------------------------------------------------------
