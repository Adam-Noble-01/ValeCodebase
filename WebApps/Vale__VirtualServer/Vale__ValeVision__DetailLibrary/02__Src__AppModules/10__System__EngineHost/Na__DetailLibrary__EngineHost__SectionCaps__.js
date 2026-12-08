// =============================================================================
// VALEVISION DETAIL LIBRARY - ENGINE HOST: SHARED VALEVISION 3D SECTION CAPS
// =============================================================================
//
// FILE       : Na__DetailLibrary__EngineHost__SectionCaps__.js
// NAMESPACE  : Na__DlSectCapHost
// MODULE     : EngineHost - Seam to ValeVision 3D's Cross Section Cap Engine
// AUTHOR     : Adam Noble - Noble Architecture
// PURPOSE    : Hand the Detail Library ValeVision 3D's own section cap engine
//              (loop chaining, Clipper2 union, earcut with holes) and its own
//              section fill and line style, loaded and never copied
// CREATED    : 08-Dec-2026
//
// DESCRIPTION:
// - Adam, 08-Dec-2026: "Update the Vale Detail Library's 3D Viewer to use the
//   same style of Cross section fill as ValeVision 3D so it creates a lovely
//   clean infill on the cut, currently it dosnt fill the cuts correctly".
// - ONE ENGINE RULE (Adam, 01-Dec-2026): the cap geometry comes from
//   /valevision/02__Src__AppModules/41__System__CrossSectionView/ over the
//   vv3d/ import map. Nothing here re-implements it.
// - Lives beside Na__DetailLibrary__EngineHost__.js in 10__System__EngineHost
//   (the folder is the engine seam that vvdl_check.py enforces), so the
//   section seam has its own stable API.
// - The fill colour, line colour and line width are read from ValeVision 3D's
//   Na__CrossSectionView__Config.json, so a change to ValeVision's section
//   style reaches the Detail Library too. The weld and sliver tolerances are
//   NOT ValeVision's: those are tuned for whole buildings (0.25 mm weld, loops
//   under 400 mm2 dropped), which would delete glazing beads and gaskets.
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 08-Dec-2026 - Version 0.0.1 (Detail Library v0.7.9)
// - First version: Na__DlSectCapHost__ComputePartCap and
//   Na__DlSectCapHost__GetStyle / LoadStyle.
//
// =============================================================================

// SHARED VALEVISION 3D CROSS SECTION ENGINE (SINGLE ENGINE CODEBASE - NEVER COPY)
// @delegate: /valevision/02__Src__AppModules/41__System__CrossSectionView/Na__CrossSectionView__CapGeometry.js
import { Na__SectCap__ComputeSectionGeometry } from 'vv3d/41__System__CrossSectionView/Na__CrossSectionView__CapGeometry.js';


// -----------------------------------------------------------------------------
// REGION | Module Constants
// -----------------------------------------------------------------------------

    const Na__DlSectCapHost__CONFIG_URL = '/valevision/02__Src__AppModules/41__System__CrossSectionView/Na__CrossSectionView__Config.json';

    // Detail-scale tolerances (metres): construction details are millimetre parts, not buildings
    const Na__DlSectCapHost__WELD_TOL_M      = 0.00005;                        // <-- 0.05 mm endpoint weld grid
    const Na__DlSectCapHost__MIN_LOOP_M2     = 0.00000005;                     // <-- 0.05 mm2: keeps beads, gasket fins and screw holes
    const Na__DlSectCapHost__MAX_SEGMENTS    = 250000;                         // <-- Same live safety budget as ValeVision 3D

    // ValeVision 3D's defaults, used until (or if) its Config.json cannot be read
    const Na__DlSectCapHost__Style = {
        fillHex     : '#f0f0f0',
        lineHex     : '#323232',
        lineWidthPx : 2.0,
        loaded      : false
    };

    let Na__DlSectCapHost__StylePromise = null;

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Section Style (ValeVision 3D's Own Fill and Line)
// -----------------------------------------------------------------------------

    // FUNCTION | Load ValeVision 3D's Section Fill and Line Style Once
    // ------------------------------------------------------------
    function Na__DlSectCapHost__LoadStyle() {
        if (Na__DlSectCapHost__StylePromise) return Na__DlSectCapHost__StylePromise;
        Na__DlSectCapHost__StylePromise = fetch(Na__DlSectCapHost__CONFIG_URL, { cache : 'no-cache' })
            .then((res) => (res.ok ? res.json() : null))
            .then((cfg) => {
                const a = cfg && cfg.CrossSectionView__Appearance__Config;
                if (a) {
                    if (typeof a.CrossSectionView__Appearance__Config__FillColor === 'string') Na__DlSectCapHost__Style.fillHex = a.CrossSectionView__Appearance__Config__FillColor;
                    if (typeof a.CrossSectionView__Appearance__Config__LineColor === 'string') Na__DlSectCapHost__Style.lineHex = a.CrossSectionView__Appearance__Config__LineColor;
                    if (Number.isFinite(a.CrossSectionView__Appearance__Config__LineWidthPx)) Na__DlSectCapHost__Style.lineWidthPx = a.CrossSectionView__Appearance__Config__LineWidthPx;
                    Na__DlSectCapHost__Style.loaded = true;
                }
                return Na__DlSectCapHost__Style;
            })
            .catch(() => Na__DlSectCapHost__Style);                             // <-- Offline: ValeVision's defaults above
        return Na__DlSectCapHost__StylePromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | Current Section Style (Defaults Until Loaded)
    // ------------------------------------------------------------
    function Na__DlSectCapHost__GetStyle() {
        return Na__DlSectCapHost__Style;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Section Cap Geometry for One Part
// -----------------------------------------------------------------------------

    // FUNCTION | Compute Clean Cap Fill + Profile Outline for One Part
    // ------------------------------------------------------------
    // partRoot : the part's own Object3D (its asset unit group), so each part
    //            keeps its own outline and touching parts are never merged
    // plane    : THREE.Plane, normal toward the KEPT half-space
    // Returns ValeVision's result: { capPositions, outlinePositions,
    //   loopCount, openChainCount, aborted } in world metres
    // ------------------------------------------------------------
    function Na__DlSectCapHost__ComputePartCap(partRoot, plane) {
        return Na__SectCap__ComputeSectionGeometry(partRoot, plane, {
            weldToleranceUnits : Na__DlSectCapHost__WELD_TOL_M,
            minLoopAreaUnits2  : Na__DlSectCapHost__MIN_LOOP_M2,
            maxSegments        : Na__DlSectCapHost__MAX_SEGMENTS
        });
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    export {
        Na__DlSectCapHost__ComputePartCap,
        Na__DlSectCapHost__LoadStyle,
        Na__DlSectCapHost__GetStyle
    };

// endregion -------------------------------------------------------------------
