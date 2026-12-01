// =============================================================================
// VALEVISION DETAIL LIBRARY - COORDINATE FRAMES & CONVERSIONS
// =============================================================================
//
// FILE       : Na__DetailLibrary__Coords__.js
// NAMESPACE  : Na__DlCoords
// MODULE     : MathUtils - SketchUp mm (Z-up) <-> Three.js metres (Y-up)
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Single conversion boundary between SketchUp authoring mm (+X
//              Right, +Y Back/Depth, +Z Up) and Three.js world metres (+X
//              Right, +Y Up, -Z Back/Depth)
// CREATED    : 01-Dec-2026
//
// DESCRIPTION:
// - Matches ValeVision 3D's exact coordinate swap:
//     three_m = (su_mm.x / 1000, su_mm.z / 1000, -su_mm.y / 1000)
//     su_mm   = (three_m.x * 1000, -three_m.z * 1000, three_m.y * 1000)
// - Directions / unit hinge axes swap without scaling:
//     three_dir = normalize(su_dir.x, su_dir.z, -su_dir.y)
// - Camera scenes saved in AssemblyData__.json use Three.js integer mm
//   (Na__DlCoords__ThreeMmToMetres), identical to ValeVision 3D saved scenes.
//
// =============================================================================

import * as THREE from 'three';


// -----------------------------------------------------------------------------
// REGION | Constants
// -----------------------------------------------------------------------------

    const Na__DlCoords__MM_TO_M = 0.001;
    const Na__DlCoords__M_TO_MM = 1000.0;

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Coordinate Conversions
// -----------------------------------------------------------------------------

    // FUNCTION | Convert SketchUp Millimetres (Z-up) to Three.js Metres (Y-up)
    // ------------------------------------------------------------
    function Na__DlCoords__SuMmToThreeMetres(suTuple) {
        const sx = (suTuple && Number.isFinite(suTuple[0])) ? suTuple[0] : 0;
        const sy = (suTuple && Number.isFinite(suTuple[1])) ? suTuple[1] : 0;
        const sz = (suTuple && Number.isFinite(suTuple[2])) ? suTuple[2] : 0;
        return new THREE.Vector3(
            sx * Na__DlCoords__MM_TO_M,
            sz * Na__DlCoords__MM_TO_M,
            -sy * Na__DlCoords__MM_TO_M
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Convert Three.js Metres (Y-up) Back to SketchUp Millimetres (Z-up)
    // ------------------------------------------------------------
    function Na__DlCoords__ThreeMetresToSuMm(vec3) {
        if (!vec3) return [0, 0, 0];
        return [
            Math.round(vec3.x * Na__DlCoords__M_TO_MM * 100) / 100,
            Math.round(-vec3.z * Na__DlCoords__M_TO_MM * 100) / 100,
            Math.round(vec3.y * Na__DlCoords__M_TO_MM * 100) / 100
        ];
    }
    // ------------------------------------------------------------


    // FUNCTION | Convert SketchUp Axis Direction Vector (Z-up) to Three.js Unit Axis
    // ------------------------------------------------------------
    function Na__DlCoords__SuAxisToThreeUnit(suDir) {
        const dx = (suDir && Number.isFinite(suDir[0])) ? suDir[0] : 0;
        const dy = (suDir && Number.isFinite(suDir[1])) ? suDir[1] : 0;
        const dz = (suDir && Number.isFinite(suDir[2])) ? suDir[2] : 1;
        const v  = new THREE.Vector3(dx, dz, -dy);
        if (v.lengthSq() < 1e-9) return new THREE.Vector3(0, 1, 0);
        return v.normalize();
    }
    // ------------------------------------------------------------


    // FUNCTION | Convert Three.js Integer Millimetres (Saved Scene) to Metres
    // ------------------------------------------------------------
    function Na__DlCoords__ThreeMmToMetres(mmTuple) {
        const mx = (mmTuple && Number.isFinite(mmTuple[0])) ? mmTuple[0] : 0;
        const my = (mmTuple && Number.isFinite(mmTuple[1])) ? mmTuple[1] : 0;
        const mz = (mmTuple && Number.isFinite(mmTuple[2])) ? mmTuple[2] : 0;
        return new THREE.Vector3(
            mx * Na__DlCoords__MM_TO_M,
            my * Na__DlCoords__MM_TO_M,
            mz * Na__DlCoords__MM_TO_M
        );
    }
    // ------------------------------------------------------------


    // FUNCTION | Convert Three.js Metres Vector3 to Rounded Integer Millimetres
    // ------------------------------------------------------------
    function Na__DlCoords__MetresToThreeMm(vec3) {
        if (!vec3) return [0, 0, 0];
        return [
            Math.round(vec3.x * Na__DlCoords__M_TO_MM),
            Math.round(vec3.y * Na__DlCoords__M_TO_MM),
            Math.round(vec3.z * Na__DlCoords__M_TO_MM)
        ];
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlCoords__MM_TO_M,
        Na__DlCoords__M_TO_MM,
        Na__DlCoords__SuMmToThreeMetres,
        Na__DlCoords__ThreeMetresToSuMm,
        Na__DlCoords__SuAxisToThreeUnit,
        Na__DlCoords__ThreeMmToMetres,
        Na__DlCoords__MetresToThreeMm
    };

// endregion -------------------------------------------------------------------
