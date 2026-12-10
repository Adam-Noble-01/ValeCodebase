/* =============================================================================
   VGHLANTERN - ROOF VENT RULES LOADER
   =============================================================================

   FILE       : VghLantern__AppData__RoofVentRulesLoader__.js
   NAMESPACE  : VghLantern
   MODULE     : AppData - RoofVentRulesLoader
   AUTHOR     : Adam Noble - Noble Architecture
   PURPOSE    : Bring the roof vent set-out rules over from the Detail Library
   CREATED    : 08-Dec-2026

   DESCRIPTION:
   - The Detail Library is the single source of truth for the Vale roof vent
     (assembly 44_3001). Its record carries Configurator__SetOutRules: the width
     limits, the 631 mm kerb, the ridge datum s0(theta), the host pane station,
     the into-eaves rule and the trim swap. This loader reads that record and
     hands the placement solve ONE normalised rules object. No vent number is
     typed in the Lantern (Lantern L224, Detail Library L071).
   - Browser: the Detail Library API, same-origin sign-in, through the status
     gate (placement contract v1.1, 6.6), loaded by boot AFTER sign-in; a failed
     load is retried by the next call and on the next sign-in (POST 10). Node:
     the caller reads the record from
     disk (VghLantern__AppData__RoofVentRules__Config__.json, Source__NodeRecordPath)
     and passes it to UseRecord, because a classic script in a vm sandbox has no
     require.
   - Unreachable or malformed rules give null and a reason, never a guess: the
     solve then reports Enabled false with Warning VentRulesUnavailable (6.7).
     The Lantern's own policy (VghLantern__AppData__RoofVentRules__Config__.json)
     is read the same way: a missing key is named in the reason, never typed
     here (POST 15).
   - Rules.SensorAndControl { RainSensor { ValeId, Name }, Thermostat { ValeId,
     Name } }: the codes from SetOut__SensorAndControl, the names from the
     record's own nodes (D23). Optional: left off when the record has no key.
   - Rules.OutermostPartInsetMm: how far inside its outer glaze bar centre the
     vent's outermost own part stops, along the ridge (SetOut__OutermostPartInsetMm,
     D26). With Placement.RidgeEndStopsAtRidgeBlock on, the solve stops that part
     at the face of a ridge block and the key is required; off (the shipped
     value, POST 36) it may be null.
   - Rules.Hinges { KerbLeafValeId, CornerInsetMm, CornerEndClearMm,
     MiddleHingeBays, LeafLengthMm, BayEndClearMm, LeafClearMm }: where the
     builder puts each vent's hinges (SetOut__Hinges, Detail Library 0.7.17,
     agreed 09-Dec-2026). Optional: null, and named in MissingOptional, when the
     record has no key or any part of it; the solve then gives no hinge stations
     and nothing is typed in their place.
   - Rules.Hinges.LeafEnvelope { TipDownSlopeMm, TopOverDatumMm,
     BottomOverDatumMm, SectionMm, AlongRidgeFromStationMm }: the kerb leaf in
     the record's canonical vent frame (down the slope from
     SetOut__RidgeDatumPointSuMm, over the 03 - Datum square to the slope), as
     the builder writes it from 30_2071 (DATUM v1.47 and v1.49, D29): its tip
     and the top and bottom of its flat leg (SetOut__Hinges.LeafTipDownSlopeMm,
     .LeafTopOverDatumMm, .LeafBottomOverDatumMm), its section as an ordered
     outline of [down-slope, over-datum] pairs (.LeafSectionMm; the leaf is a
     straight extrusion along the ridge) and its extent along the detail's +X
     from the hinge station (.LeafAlongRidgeFromStationMm). Optional as one
     group: null, and each missing key named in MissingOptional, when any part
     is missing or malformed; the hinge stations stand without it.

   THE ONE MAPPING:
   - NormaliseRules is the only place that knows the record's key names
     (SetOut__* and the configurator Param__ list). Rename a key in the record
     and this one function changes; nothing downstream does.

   ============================================================================= */

// =============================================================================
// REGION | Roof Vent Rules Loader Module
// =============================================================================

var VghLantern__AppData__RoofVentRulesLoader = (function() {

// -----------------------------------------------------------------------------
// REGION | Module Constants and State
// -----------------------------------------------------------------------------

    // MODULE CONSTANTS | Where the Lantern's Own Vent Policy Lives
    // ------------------------------------------------------------
    var CONFIG_PATH      =  '02__Src__AppModules/02__AppData/VghLantern__AppData__RoofVentRules__Config__.json';
    var CONFIG_ROOT_KEY  =  'VghLantern__RoofVentRules__Config';
    // ------------------------------------------------------------

    // MODULE STATE | One Shared Load
    // ------------------------------------------------------------
    // Every caller shares one promise, so a boot that asks three times fetches
    // once. State is 'idle', 'loading', 'loaded' or 'unavailable'. A FAILED load
    // is never kept: the shared promise is cleared, so the next LoadRules fetches
    // again (POST 10, VALIDATOR V1: a 401 before sign-in used to stick).
    var loadPromise      =  null;
    var loadGeneration   =  0;                                               // <-- Bumped by every load and by Reset, so a stale attempt never clears a newer one
    var signInListening  =  false;
    var config           =  null;
    var rules            =  null;
    var status           =  { State : 'idle', Reason : '', VersionStamp : null };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Small Readers
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | A Finite Number or Null
    // ------------------------------------------------------------
    function VghLantern__RoofVentRulesLoader__Num(value) {
        var n  =  (typeof value === 'string' && value.trim() !== '') ? Number(value) : value;
        return (typeof n === 'number' && isFinite(n)) ? n : null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Hinge Set-Out (SetOut__Hinges, optional)
    // ------------------------------------------------------------
    // All or nothing: a record missing any part gives null and names the part,
    // so a hinge station is never set out from a number typed here.
    function VghLantern__RoofVentRulesLoader__Hinges(raw, missingOptional) {
        if (!raw || typeof raw !== 'object') { missingOptional.push('SetOut__Hinges'); return null; }
        var num     =  VghLantern__RoofVentRulesLoader__Num;
        var middle  =  Array.isArray(raw.MiddleHingeBays)
            ? raw.MiddleHingeBays.map(function(b) { return num(b); })
            : null;
        var hinges  =  {
            KerbLeafValeId   : (typeof raw.KerbLeafValeId === 'string' && raw.KerbLeafValeId) ? raw.KerbLeafValeId : null,
            CornerInsetMm    : num(raw.CornerInsetMm),
            CornerEndClearMm : num(raw.CornerEndClearMm),
            MiddleHingeBays  : (middle && middle.indexOf(null) < 0) ? middle : null,
            LeafLengthMm     : num(raw.LeafLengthMm),
            BayEndClearMm    : num(raw.BayEndClearMm),
            LeafClearMm      : num(raw.LeafClearMm)
        };
        var gaps  =  Object.keys(hinges).filter(function(k) { return hinges[k] === null; });
        if (gaps.length > 0) {
            gaps.forEach(function(k) { missingOptional.push('SetOut__Hinges.' + k); });
            return null;
        }
        hinges.LeafEnvelope  =  VghLantern__RoofVentRulesLoader__LeafEnvelope(raw, missingOptional);
        return hinges;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Kerb Leaf (SetOut__Hinges.Leaf*, optional, D29 v1.47 and v1.49)
    // ------------------------------------------------------------
    // What the builder writes from 30_2071, in the record's canonical vent
    // frame. All or nothing as a group, apart from the stations: a record
    // without it still sets out its hinges. The section needs three pairs at
    // least; the extent runs from a lower end to a higher one.
    function VghLantern__RoofVentRulesLoader__LeafEnvelope(raw, missingOptional) {
        var num    =  VghLantern__RoofVentRulesLoader__Num;
        var pairs  =  function(v, size, least) {
            if (!Array.isArray(v) || v.length < least) return null;
            var out  =  v.map(function(q) {
                if (!Array.isArray(q) || q.length !== size) return null;
                var n  =  q.map(num);
                return n.indexOf(null) < 0 ? n : null;
            });
            return out.indexOf(null) < 0 ? out : null;
        };
        var extent  =  (function(v) {
            var e  =  Array.isArray(v) && v.length === 2 ? v.map(num) : null;
            return (e && e[0] !== null && e[1] !== null && e[0] < e[1]) ? e : null;
        })(raw.LeafAlongRidgeFromStationMm);
        var leaf   =  {
            TipDownSlopeMm          : num(raw.LeafTipDownSlopeMm),
            TopOverDatumMm          : num(raw.LeafTopOverDatumMm),
            BottomOverDatumMm       : num(raw.LeafBottomOverDatumMm),
            SectionMm               : pairs(raw.LeafSectionMm, 2, 3),
            AlongRidgeFromStationMm : extent
        };
        var keyOf  =  {
            TipDownSlopeMm          : 'LeafTipDownSlopeMm',
            TopOverDatumMm          : 'LeafTopOverDatumMm',
            BottomOverDatumMm       : 'LeafBottomOverDatumMm',
            SectionMm               : 'LeafSectionMm',
            AlongRidgeFromStationMm : 'LeafAlongRidgeFromStationMm'
        };
        var gaps   =  Object.keys(leaf).filter(function(k) { return leaf[k] === null; });
        if (gaps.length > 0) {
            gaps.forEach(function(k) { missingOptional.push('SetOut__Hinges.' + keyOf[k]); });
            return null;
        }
        return leaf;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Accept the File Object or Its Inner Block
    // ------------------------------------------------------------
    function VghLantern__RoofVentRulesLoader__ConfigBlock(raw) {
        if (!raw || typeof raw !== 'object') return null;
        if (raw[CONFIG_ROOT_KEY]) return raw[CONFIG_ROOT_KEY];
        if (raw[CONFIG_ROOT_KEY + '__Placement']) return raw;
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | One Configurator Parameter by Key
    // ------------------------------------------------------------
    function VghLantern__RoofVentRulesLoader__Param(params, key) {
        var i;
        for (i = 0; i < params.length; i++) {
            if (params[i] && params[i].Param__Key === key) return params[i];
        }
        return null;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | The Rain Sensor and Thermostat, Named by the Record
    // ------------------------------------------------------------
    // D23 (POST 11 item 3, POST 21): the codes are the record's
    // SetOut__SensorAndControl; each name is the label of the record's own node
    // with that code, its trailing " (code)" stripped. Optional throughout: no
    // key gives null (the entry is left off the rules), a missing code leaves
    // its entry off, a missing node leaves its Name null. Each gap is listed.
    function VghLantern__RoofVentRulesLoader__SensorAndControl(raw, nodes, missingOptional) {
        if (!raw || typeof raw !== 'object') { missingOptional.push('SetOut__SensorAndControl'); return null; }
        var list   =  Array.isArray(nodes) ? nodes : [];
        var named  =  function(valeIdKey) {
            var valeId  =  raw[valeIdKey];
            if (typeof valeId !== 'string' || !valeId) { missingOptional.push('SetOut__SensorAndControl.' + valeIdKey); return null; }
            var i, label  =  null;
            for (i = 0; i < list.length; i++) {
                if (list[i] && list[i].Node__RefValeId === valeId && typeof list[i].Node__Label === 'string') { label = list[i].Node__Label; break; }
            }
            if (label === null) { missingOptional.push('the record node for ' + valeId); return { ValeId : valeId, Name : null }; }
            var tail  =  ' (' + valeId + ')';
            var name  =  label.replace(/\s+$/, '');
            if (name.length > tail.length && name.slice(-tail.length) === tail) name = name.slice(0, -tail.length).replace(/\s+$/, '');
            return { ValeId : valeId, Name : name };
        };
        var out         =  {};
        var rain        =  named('RainSensorValeId');
        var thermostat  =  named('ThermostatValeId');
        if (rain) out.RainSensor = rain;
        if (thermostat) out.Thermostat = thermostat;
        return out;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | The One Mapping (record keys to the rules object)
// -----------------------------------------------------------------------------

    // FUNCTION | Normalise a 44_3001 Record into the Placement Rules
    // ------------------------------------------------------------
    // Returns { Rules, Reason }. Rules is null when a field the placement cannot
    // work without is missing; Reason then names it. Optional fields (into eaves,
    // the trim map) that are absent switch their feature off and are listed in
    // Rules.MissingOptional, so a record that lags behind the Lantern still gives
    // plain vents rather than none.
    function VghLantern__RoofVentRulesLoader__NormaliseRules(record, configRaw, versionStamp) {
        var num   =  VghLantern__RoofVentRulesLoader__Num;
        var cfg   =  VghLantern__RoofVentRulesLoader__ConfigBlock(configRaw);
        if (!cfg) return { Rules : null, Reason : 'The Lantern vent config (' + CONFIG_PATH + ') is missing.' };

        var placementCfg  =  cfg[CONFIG_ROOT_KEY + '__Placement'];
        var sourceCfg     =  cfg[CONFIG_ROOT_KEY + '__Source'];
        if (!placementCfg) return { Rules : null, Reason : 'The Lantern vent config has no Placement block.' };
        if (!sourceCfg) return { Rules : null, Reason : 'The Lantern vent config has no Source block.' };

        var valeId  =  sourceCfg.Source__ValeId;                             // <-- Read, never typed (POST 15): a missing id names its key
        if (typeof valeId !== 'string' || !valeId) return { Rules : null, Reason : 'The roof vent rules are incomplete: Source__ValeId.' };

        var configurator  =  record && record.DetailAssembly__Record__Configurator;
        var setOut        =  configurator && configurator.Configurator__SetOutRules;
        var params        =  (configurator && configurator.Configurator__Parameters) || [];
        if (!setOut) return { Rules : null, Reason : 'The ' + valeId + ' record has no Configurator__SetOutRules.' };

        var missing  =  [];
        var need     =  function(value, name) { if (value === null || value === undefined) missing.push(name); return value; };
        var bool     =  function(value) { return (value === true || value === false) ? value : null; };
        var oneOf    =  function(value, allowed) { return allowed.indexOf(value) >= 0 ? value : null; };   // <-- The valid values, not a default: anything else is missing

        // -- Widths, per bay count and opener ---------------------------------
        var minByBaysRaw  =  setOut.SetOut__MinOverallWidthMmByBays || null;
        var minByBays     =  {};
        var bayKeys       =  minByBaysRaw ? Object.keys(minByBaysRaw) : [];
        var i, k, entry;
        for (i = 0; i < bayKeys.length; i++) {
            k      =  bayKeys[i];
            entry  =  minByBaysRaw[k] || {};
            minByBays[k]  =  { etr : num(entry.etr), manual : num(entry.manual) };
            if (minByBays[k].etr === null || minByBays[k].manual === null) missing.push('SetOut__MinOverallWidthMmByBays.' + k);
        }
        if (!minByBaysRaw) missing.push('SetOut__MinOverallWidthMmByBays');

        var baysAllowed  =  Array.isArray(setOut.SetOut__BaysAllowed)
            ? setOut.SetOut__BaysAllowed.map(function(b) { return num(b); }).filter(function(b) { return b !== null; })
            : bayKeys.map(function(b) { return num(b); }).filter(function(b) { return b !== null; });
        baysAllowed.sort(function(a, b) { return a - b; });

        // -- The kerb, the ridge datum, the host pane ----------------------------
        var kerbRaw  =  setOut.SetOut__KerbUpSlopeMm || {};
        var kerb     =  {
            TopRail    : num(kerbRaw.TopRail),
            Clear      : num(kerbRaw.Clear),
            BottomRail : num(kerbRaw.BottomRail),
            Total      : need(num(kerbRaw.Total), 'SetOut__KerbUpSlopeMm.Total'),
            Min        : num(kerbRaw.Min),
            Max        : num(kerbRaw.Max)
        };

        var s0Raw  =  setOut.SetOut__RidgeDatumS0 || {};
        var s0     =  {
            DTimberMm     : need(num(s0Raw.DTimberMm), 'SetOut__RidgeDatumS0.DTimberMm'),
            SoffitDepthMm : need(num(s0Raw.SoffitDepthMm), 'SetOut__RidgeDatumS0.SoffitDepthMm')
        };

        var pRaw   =  setOut.SetOut__RidgeDatumPointSuMm;
        var point  =  (Array.isArray(pRaw) && pRaw.length === 3) ? pRaw.map(num) : null;
        if (!point || point.indexOf(null) >= 0) { missing.push('SetOut__RidgeDatumPointSuMm'); point = null; }

        var hostRaw  =  setOut.SetOut__HostPaneUnderVentMm || {};
        var host     =  {
            HeadDs      : need(num(hostRaw.HeadDs), 'SetOut__HostPaneUnderVentMm.HeadDs'),
            SlopeLength : num(hostRaw.SlopeLength)
        };

        var maxWidth  =  need(num(setOut.SetOut__MaxOverallWidthMm), 'SetOut__MaxOverallWidthMm');

        // -- D26: how far inside its outer bar centre the vent's outermost own part
        //    stops, along the ridge. Required only with the Lantern's switch
        //    Placement__RidgeEndStopsAtRidgeBlock on (checked below); off, null is fine.
        var outerInset  =  num(setOut.SetOut__OutermostPartInsetMm);

        // -- Into eaves and the trim swap (placement contract v1.3, 8.1 and 8.2) ----
        var missingOptional  =  [];
        var intoRaw    =  setOut.SetOut__IntoEaves || {};
        var intoEaves  =  {
            TriggerWithinMm : need(num(intoRaw.TriggerWithinMm), 'SetOut__IntoEaves.TriggerWithinMm'),
            BottomRailMm    : need(num(intoRaw.BottomRailMm), 'SetOut__IntoEaves.BottomRailMm'),
            KerbTotalMm     : need(num(intoRaw.KerbTotalMm), 'SetOut__IntoEaves.KerbTotalMm'),
            MaxOverrunPastEavesMm : need(num(intoRaw.MaxOverrunPastEavesMm), 'SetOut__IntoEaves.MaxOverrunPastEavesMm')   // <-- Past this the slope is too short (VentSlopeTooShort); the record's since BuilderCleanupAndPitch RELEASE 2, placement v1.5, 10.2
        };

        var trimMap  =  {};
        if (setOut.SetOut__TrimOverrideMap && typeof setOut.SetOut__TrimOverrideMap === 'object') {
            Object.keys(setOut.SetOut__TrimOverrideMap).forEach(function(from) {
                var to  =  setOut.SetOut__TrimOverrideMap[from];
                if (typeof to === 'string' && to) trimMap[from] = to;
            });
        } else {
            missing.push('SetOut__TrimOverrideMap');
        }
        if (!setOut.SetOut__StoppedBarTopDs) missing.push('SetOut__StoppedBarTopDs');
        if (!setOut.SetOut__EtrBracketByBays) missingOptional.push('SetOut__EtrBracketByBays');
        if (!setOut.SetOut__MaxOpeningAngleDeg) missingOptional.push('SetOut__MaxOpeningAngleDeg');
        var sensorAndControl  =  VghLantern__RoofVentRulesLoader__SensorAndControl(setOut.SetOut__SensorAndControl, record.DetailAssembly__Record__Nodes, missingOptional);
        var hinges            =  VghLantern__RoofVentRulesLoader__Hinges(setOut.SetOut__Hinges, missingOptional);

        // -- The configurator's own defaults (the builder's valid values) ----------
        var defaultOf  =  function(key) { var p = VghLantern__RoofVentRulesLoader__Param(params, key); return p ? p.Param__Default : null; };
        var boundsOf   =  function(key) {
            var p  =  VghLantern__RoofVentRulesLoader__Param(params, key);
            return { Min : p ? num(p.Param__Min) : null, Max : p ? num(p.Param__Max) : null };
        };
        var openerParam  =  VghLantern__RoofVentRulesLoader__Param(params, 'OpenerType');
        var openerTypes  =  (openerParam && Array.isArray(openerParam.Param__Options))
            ? openerParam.Param__Options.map(function(o) { return o && o.Value; }).filter(function(v) { return typeof v === 'string'; })
            : [];
        if (openerTypes.length === 0) missing.push('Param OpenerType options');

        var paramDefaults  =  {
            ExternalFinishMat     : need(defaultOf('ExternalFinishMat'), 'Param ExternalFinishMat'),
            InternalFinishMat     : need(defaultOf('InternalFinishMat'), 'Param InternalFinishMat'),
            HardwareFinishMat     : need(defaultOf('HardwareFinishMat'), 'Param HardwareFinishMat'),
            TopRailWidthMm        : defaultOf('TopRailWidthMm'),
            ShowSensorsAndControl : defaultOf('ShowSensorsAndControl')
        };

        // -- The Lantern's own placement policy (JSON, never JS defaults) ---------
        var placement  =  {
            DefaultVentBays                 : need(num(placementCfg.Placement__DefaultVentBays), 'Placement__DefaultVentBays'),
            DefaultVentsPerSide             : need(num(placementCfg.Placement__DefaultVentsPerSide), 'Placement__DefaultVentsPerSide'),
            DefaultVentSides                : need(placementCfg.Placement__DefaultVentSides, 'Placement__DefaultVentSides'),
            WarnBelowPitchDeg               : need(num(placementCfg.Placement__WarnBelowPitchDeg), 'Placement__WarnBelowPitchDeg'),
            StationToleranceMm              : need(num(placementCfg.Placement__StationToleranceMm), 'Placement__StationToleranceMm'),
            EqualBayToleranceMm             : need(num(placementCfg.Placement__EqualBayToleranceMm), 'Placement__EqualBayToleranceMm'),
            PyramidRidgeLengthMm            : need(num(placementCfg.Placement__PyramidRidgeLengthMm), 'Placement__PyramidRidgeLengthMm'),
            RidgeEndsAreStationsInMode02    : need(bool(placementCfg.Placement__RidgeEndsAreStationsInMode02), 'Placement__RidgeEndsAreStationsInMode02'),
            RidgeEndStopsAtRidgeBlock       : need(bool(placementCfg.Placement__RidgeEndStopsAtRidgeBlock), 'Placement__RidgeEndStopsAtRidgeBlock'),
            TwoPerSideTieBreak              : need(oneOf(placementCfg.Placement__TwoPerSideTieBreak, ['outer', 'inner']), 'Placement__TwoPerSideTieBreak')
        };
        if (placement.RidgeEndStopsAtRidgeBlock === true && outerInset === null) missing.push('SetOut__OutermostPartInsetMm');   // <-- D26 on: the stop needs the record's measured inset, never a typed one

        if (missing.length > 0) {
            return { Rules : null, Reason : 'The roof vent rules are incomplete: ' + missing.join(', ') + '.' };
        }

        var normalised  =  {
            Rules : {
                ValeId                  : valeId,
                VersionStamp            : versionStamp || null,
                SchemaVersion           : num(setOut.SetOut__SchemaVersion),
                CanonicalPitchDeg       : num(setOut.SetOut__CanonicalPitchDeg),
                PitchMinDeg             : num(setOut.SetOut__PitchMinDeg),
                PitchMaxDeg             : num(setOut.SetOut__PitchMaxDeg),
                BaysAllowed             : baysAllowed,
                MinOverallWidthMmByBays : minByBays,
                MaxOverallWidthMm       : maxWidth,
                OutermostPartInsetMm    : outerInset,                       // <-- D26: the outermost own part sits this far inside the outer bar centre; null when the record has no key (allowed with the switch off)
                KerbUpSlopeMm           : kerb,
                IntoEaves               : intoEaves,
                TrimOverrideMap         : trimMap,
                RidgeDatumS0            : s0,
                RidgeDatumPointSuMm     : point,
                HostPaneUnderVentMm     : host,
                EtrBracketByBays        : setOut.SetOut__EtrBracketByBays || {},
                MaxOpeningAngleDeg      : setOut.SetOut__MaxOpeningAngleDeg || {},
                OpenerTypes             : openerTypes,
                ParamDefaults           : paramDefaults,
                ParamBounds             : {
                    OverallVentWidthMm : boundsOf('OverallVentWidthMm'),
                    BarCentresMm       : boundsOf('BarCentresMm'),
                    VentUpSlopeMm      : boundsOf('VentUpSlopeMm')
                },
                Placement               : placement,
                Hinges                  : hinges,                           // <-- SetOut__Hinges, or null when the record lags (the vents then carry no hinge stations)
                MissingOptional         : missingOptional
            },
            Reason : ''
        };
        if (sensorAndControl) normalised.Rules.SensorAndControl = sensorAndControl;   // <-- { RainSensor { ValeId, Name }, Thermostat { ValeId, Name } }; left off when the record has no key
        return normalised;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Loading
// -----------------------------------------------------------------------------

    // HELPER FUNCTION | Record Unavailable With a Reason
    // ------------------------------------------------------------
    function VghLantern__RoofVentRulesLoader__SetUnavailable(reason) {
        rules   =  null;
        status  =  { State : 'unavailable', Reason : reason, VersionStamp : null };
        if (typeof console !== 'undefined' && console.warn) console.warn('[VghLantern] Roof vent rules unavailable: ' + reason);
        return null;
    }
    // ------------------------------------------------------------


    // FUNCTION | Use a Record Already in Hand (Node, tests, a cached bundle)
    // ------------------------------------------------------------
    // configRaw may be omitted when LoadRules has already read the config.
    function VghLantern__RoofVentRulesLoader__UseRecord(record, configRaw, versionStamp) {
        if (configRaw) config = VghLantern__RoofVentRulesLoader__ConfigBlock(configRaw);
        var result  =  VghLantern__RoofVentRulesLoader__NormaliseRules(record, config, versionStamp);
        if (!result.Rules) return VghLantern__RoofVentRulesLoader__SetUnavailable(result.Reason);
        rules   =  result.Rules;
        status  =  { State : 'loaded', Reason : '', VersionStamp : versionStamp || null };
        return rules;
    }
    // ------------------------------------------------------------


    // HELPER FUNCTION | Load Again When Someone Signs In While the Rules Are Missing
    // ------------------------------------------------------------
    // Boot signs in BEFORE it loads the libraries (Init: SessionManager__Start,
    // then LoadDataLibraries), so its LoadRules runs signed in. This is the
    // fallback for everything else: a session that expired, a sign-out and a
    // different sign-in. Subscribed once, from the first LoadRules, because the
    // StateManager loads after this script.
    function VghLantern__RoofVentRulesLoader__ListenForSignIn() {
        if (signInListening) return;
        var StateManager  =  (typeof window !== 'undefined') ? window.VghLantern__AppCore__StateManager : null;
        if (!StateManager || typeof StateManager.VghLantern__StateManager__On !== 'function') return;
        signInListening  =  true;
        StateManager.VghLantern__StateManager__On('userChanged', function(user) {
            if (user && !rules) VghLantern__RoofVentRulesLoader__LoadRules();
        });
    }
    // ------------------------------------------------------------


    // FUNCTION | Load the Rules Through the Detail Library API (browser)
    // ------------------------------------------------------------
    // Resolves to the rules object or null; never rejects, so a boot that awaits
    // it with Promise.all is never taken down by an offline Detail Library. A
    // 401 or 403 reads 'not signed in'. A failure clears the shared promise, so
    // the next call (or the next sign-in) fetches again. Rules already in hand
    // (UseRecord in Node, or an earlier load) are returned without a fetch, so a
    // late call can never swap good rules for a failure (VentSketchUpExport's
    // finding 13.1); Reset first to load afresh.
    function VghLantern__RoofVentRulesLoader__LoadRules() {
        VghLantern__RoofVentRulesLoader__ListenForSignIn();
        if (rules) return Promise.resolve(rules);
        if (loadPromise) return loadPromise;
        status  =  { State : 'loading', Reason : '', VersionStamp : null };

        var generation  =  ++loadGeneration;
        var attempt     =  (async function() {
            try {
                var cfgResponse  =  await fetch(CONFIG_PATH, { cache : 'no-store' });
                if (!cfgResponse.ok) return VghLantern__RoofVentRulesLoader__SetUnavailable('config HTTP ' + cfgResponse.status);
                config  =  VghLantern__RoofVentRulesLoader__ConfigBlock(await cfgResponse.json());
                if (!config) return VghLantern__RoofVentRulesLoader__SetUnavailable('config has no ' + CONFIG_ROOT_KEY);

                var source  =  config[CONFIG_ROOT_KEY + '__Source'] || {};
                var url     =  source.Source__BrowserUrl;
                if (typeof url !== 'string' || !url) return VghLantern__RoofVentRulesLoader__SetUnavailable('config has no Source__BrowserUrl');

                var response  =  await fetch(url, { cache : 'no-store', credentials : 'same-origin' });
                if (response.status === 401 || response.status === 403) return VghLantern__RoofVentRulesLoader__SetUnavailable('not signed in');
                if (!response.ok) return VghLantern__RoofVentRulesLoader__SetUnavailable('Detail Library HTTP ' + response.status);

                var body    =  await response.json();
                var record  =  (body && body.record) ? body.record : body;     // <-- A bundle or a bare record
                var stamp   =  (body && body.versionStamp) ? body.versionStamp : null;
                return VghLantern__RoofVentRulesLoader__UseRecord(record, null, stamp);
            } catch (error) {
                return VghLantern__RoofVentRulesLoader__SetUnavailable(error && error.message ? error.message : String(error));
            }
        })();

        loadPromise  =  attempt.then(function(loaded) {
            if (!loaded && generation === loadGeneration) loadPromise = null;    // <-- A failure never sticks (POST 10)
            return loaded;
        });
        return loadPromise;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Loaded Rules, or Null
    // ------------------------------------------------------------
    function VghLantern__RoofVentRulesLoader__GetRules() {
        return rules;
    }
    // ------------------------------------------------------------


    // FUNCTION | The Load State, for the Warning System and the 3D Notice
    // ------------------------------------------------------------
    function VghLantern__RoofVentRulesLoader__GetStatus() {
        return { State : status.State, Reason : status.Reason, VersionStamp : status.VersionStamp };
    }
    // ------------------------------------------------------------


    // FUNCTION | Forget Everything (tests, and a forced re-fetch)
    // ------------------------------------------------------------
    function VghLantern__RoofVentRulesLoader__Reset() {
        loadGeneration++;
        loadPromise  =  null;
        rules        =  null;
        status       =  { State : 'idle', Reason : '', VersionStamp : null };
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Public API
// -----------------------------------------------------------------------------

    return {
        VghLantern__RoofVentRulesLoader__LoadRules      : VghLantern__RoofVentRulesLoader__LoadRules,
        VghLantern__RoofVentRulesLoader__GetRules       : VghLantern__RoofVentRulesLoader__GetRules,
        VghLantern__RoofVentRulesLoader__GetStatus      : VghLantern__RoofVentRulesLoader__GetStatus,
        VghLantern__RoofVentRulesLoader__UseRecord      : VghLantern__RoofVentRulesLoader__UseRecord,
        VghLantern__RoofVentRulesLoader__NormaliseRules : VghLantern__RoofVentRulesLoader__NormaliseRules,
        VghLantern__RoofVentRulesLoader__Reset          : VghLantern__RoofVentRulesLoader__Reset,

        VGHLANTERN__ROOFVENTRULES__CONFIG_PATH          : CONFIG_PATH
    };

// endregion -------------------------------------------------------------------

})();

// endregion ===================================================================

window.VghLantern__AppData__RoofVentRulesLoader  =  VghLantern__AppData__RoofVentRulesLoader;

// Nothing is fetched as the script loads: that ran before sign-in and met a 401
// (POST 10). Boot loads the rules after sign-in (Init, LoadDataLibraries) and
// awaits them before the first render. Node callers hand the record to UseRecord.
