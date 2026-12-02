#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - SKETCHUP EXPORT POST-ENRICHMENT UTILITY
# =============================================================================
#
# FILE       : DetailLibrary__BuildUtil__EnrichSketchUpAssemblies__.py
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Enrich SketchUp-exported 21_1001 (Side-Hung) and 21_1002
#              (Top-Hung) AssemblyData JSONs and MasterIndex with curated
#              architectural explode vectors, baseline articulated casement
#              stays & fasteners, closed-loop linkage descriptors, saved studio
#              camera scenes, 3D callout pins, humanised labels, and the
#              declarative Custom Configurator schema
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

APP_ROOT = Path(__file__).resolve().parents[1]
API_DIR  = APP_ROOT.parent / 'Server__Api' / 'Api__ValeVision__DetailLibrary'
sys.path.insert(0, str(API_DIR))

import DetailLibrary__Api__Core__ as dl_core  # noqa: E402


PART_LABELS = {
    '20_1001': '94x70mm Accoya Outer Frame Headbeam',
    '20_1002': '216x70mm Weathered Hardwood Window Cill',
    '20_1003': '44x94mm Outer Frame Upright',
    '20_1004': '52x56mm Modular Casement Panel Stile',
    '20_1005': '82x56mm Modular Casement Head Rail',
    '20_1006': '10x12mm Mitred Interior Ovolo Glazing Bead',
    '20_1007': '20mm (4-12-4) Low-E Argon Double Glazed Unit',
    '20_1008': 'Perimeter EPDM Glazing Seal & Tape',
    '20_1010': '6x56mm Modular Horizontal Glazebar Spine',
    '20_1011': '15x25mm Mitred Bullnose Staff Bead',
    '20_1012': '194x30mm Internal MDF Windowboard',
    '20_1013': 'Dwarf Masonry Wall, Packers & Floor Context',
    '20_1014': '52x56mm Side-Hung Double-Let Hanging Stile',
    '20_1015': '82x56mm Top-Hung Double-Let Head Rail',
    '20_1016': '58x56mm Modular Weathered Casement Bottom Rail',
    '20_1017': '6x56mm Modular Vertical Glazebar Spine',
    '20_1018': '10x15mm Mitred Exterior Ovolo Moulding Frame',
    '30_1002': 'Surveyed 104x100mm Flush-Back Bronze Casement Hinge (Horizontal)',
    '30_1003': 'Vale Traditional Spoon-End Casement Fastener (Left-Hand / Right Stile)',
    '30_1004': 'Vale Traditional Spoon-End Peg Casement Stay 10" (254mm)',
    '30_1012': 'Surveyed 104x100mm Flush-Back Bronze Casement Hinge (Vertical)',
    '30_1013': 'Vale Traditional Spoon-End Peg Casement Stay 12" (305mm)',
    '30_1014': 'Vale Screw-Down Sliding Casement Stay 10" (254mm)',
    '30_1015': 'Vale Screw-Down Sliding Casement Stay 12" (305mm)',
    '30_1016': 'Vale Traditional Spoon-End Casement Fastener (Right-Hand / Left Stile)',
    '30_1017': 'Vale Jamb-Mounted Casement Wedge Keep Plate',
    '30_1018': 'Vale Locking Double-Night-Vent Casement Fastener (Showroom Chrome)',
    '30_1051': 'Surveyed Casement Hinge Frame Leaf (Vertical 3-Knuckle)',
    '30_1052': 'Surveyed Casement Hinge Casement Leaf (Vertical 2-Knuckle)',
    '30_1053': 'Surveyed Casement Hinge Frame Leaf (Horizontal 3-Knuckle)',
    '30_1054': 'Surveyed Casement Hinge Casement Leaf (Horizontal 2-Knuckle)',
    '30_1061': 'Peg Casement Stay Sill Pin & Stadium Baseplate',
    '30_1062': 'Peg Casement Stay Sash Clevis Bracket',
    '30_1063': 'Peg Casement Stay Dual-Axis Swivel Knuckle',
    '30_1064': 'Peg Casement Stay Spoon-End Cast Brass Arm (10")',
    '30_1065': 'Peg Casement Stay Spoon-End Cast Brass Arm (12")',
    '30_1066': 'Sliding Casement Stay Sill Rest Pin & Plate',
    '30_1067': 'Sliding Casement Stay Sill Saddle Baseplate',
    '30_1068': 'Sliding Casement Stay Swivel Tunnel Housing',
    '30_1069': 'Sliding Casement Stay Clamping Thumbwheel Screw',
    '30_1070': 'Sliding Casement Stay Sash Clevis Bracket',
    '30_1071': 'Sliding Casement Stay Bar & End-Stop (10")',
    '30_1072': 'Sliding Casement Stay Bar & End-Stop (12")',
    '30_1073': 'Traditional Spoon Casement Fastener Backplate & Trunnion',
    '30_1074': 'Traditional Spoon Casement Fastener Pivoting Handle & Tongue',
    '30_1075': 'Locking Night-Vent Fastener Backplate & Swivel Collar',
    '30_1076': 'Locking Night-Vent Fastener Double-Slotted Body & Handle'
}

SUBPART_HARDWARE_IDS = {
    '30_1051', '30_1052', '30_1053', '30_1054',
    '30_1061', '30_1062', '30_1063', '30_1064', '30_1065',
    '30_1066', '30_1067', '30_1068', '30_1069', '30_1070', '30_1071', '30_1072',
    '30_1073', '30_1074', '30_1075', '30_1076'
}

EXTRA_HARDWARE_REFS = [
    '30_1017',
    '30_1061', '30_1062', '30_1063', '30_1064', '30_1065',
    '30_1066', '30_1067', '30_1068', '30_1069', '30_1070', '30_1071', '30_1072',
    '30_1073', '30_1074', '30_1075', '30_1076'
]


def build_configurator_block(casement_uid: str, available_ids: set[str]) -> dict:
    extra_refs = [r for r in EXTRA_HARDWARE_REFS if r in available_ids]
    return {
        'Configurator__Enabled'            : True,
        'Configurator__EngineType'         : 'CasementWindowParametric',
        'Configurator__CasementNodeUid'    : casement_uid,
        'Configurator__VerticalBarRefId'   : '20_1017',
        'Configurator__HorizontalBarRefId' : '20_1010',
        'Configurator__ExtraAssetRefs'     : extra_refs,
        'Configurator__Presets'            : [
            {'Preset__Id': 'std_3_light',  'Preset__Label': '3-Light Standard (2V)',    'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 2, 'HorizontalBars': 0}},
            {'Preset__Id': 'clear_single', 'Preset__Label': 'Single Clear Pane (0V)',   'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 0, 'HorizontalBars': 0}},
            {'Preset__Id': 'two_light',    'Preset__Label': '2-Light Mullion (1V)',     'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 1, 'HorizontalBars': 0}},
            {'Preset__Id': 'georgian_6',   'Preset__Label': '6-Pane Georgian (2V x 1H)','Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 2, 'HorizontalBars': 1}},
            {'Preset__Id': 'georgian_9',   'Preset__Label': '9-Pane Georgian (2V x 2H)','Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 2, 'HorizontalBars': 2}},
            {'Preset__Id': 'marginal',     'Preset__Label': 'Regency Marginal Bars',    'Preset__Params': {'GlazeBarPattern': 'marginal', 'VerticalBars': 2, 'HorizontalBars': 2, 'MarginalOffsetMm': 110}}
        ],
        'Configurator__Parameters'         : [
            {
                'Param__Key'     : 'GlazeBarPattern',
                'Param__Label'   : 'Glaze Bar Layout',
                'Param__Kind'    : 'select',
                'Param__Default' : 'grid',
                'Param__Options' : [
                    {'Value': 'grid',     'Label': 'Equal Georgian / Mullion Grid'},
                    {'Value': 'marginal', 'Label': 'Regency Marginal Border Bars'},
                    {'Value': 'transom',  'Label': 'Upper Transom Split (70%)'}
                ]
            },
            {'Param__Key': 'VerticalBars',     'Param__Label': 'Vertical Glaze Bars',   'Param__Kind': 'integer', 'Param__Min': 0,   'Param__Max': 4,    'Param__Step': 1,  'Param__Default': 2},
            {'Param__Key': 'HorizontalBars',   'Param__Label': 'Horizontal Glaze Bars', 'Param__Kind': 'integer', 'Param__Min': 0,   'Param__Max': 4,    'Param__Step': 1,  'Param__Default': 0},
            {'Param__Key': 'MarginalOffsetMm', 'Param__Label': 'Marginal Offset (mm)',  'Param__Kind': 'integer', 'Param__Min': 65,  'Param__Max': 180,  'Param__Step': 5,  'Param__Default': 110},
            {
                'Param__Key'     : 'ShowStays',
                'Param__Label'   : 'Casement Stays',
                'Param__Kind'    : 'select',
                'Param__Default' : 'on',
                'Param__Options' : [
                    {'Value': 'on',  'Label': 'Fitted (Interactive Stay Linkage)'},
                    {'Value': 'off', 'Label': 'Omitted (No Casement Stays)'}
                ]
            },
            {
                'Param__Key'     : 'StayStyle',
                'Param__Label'   : 'Casement Stay Pattern',
                'Param__Kind'    : 'select',
                'Param__Default' : 'peg_10in',
                'Param__Options' : [
                    {'Value': 'peg_10in',     'Label': '10" Traditional Spoon-End Peg Stay (30_1004)'},
                    {'Value': 'peg_12in',     'Label': '12" Traditional Spoon-End Peg Stay (30_1013)'},
                    {'Value': 'sliding_10in', 'Label': '10" Screw-Down Sliding Stay (30_1014)'},
                    {'Value': 'sliding_12in', 'Label': '12" Screw-Down Sliding Stay (30_1015)'}
                ]
            },
            {
                'Param__Key'     : 'ShowFasteners',
                'Param__Label'   : 'Casement Fastener & Keep',
                'Param__Kind'    : 'select',
                'Param__Default' : 'on',
                'Param__Options' : [
                    {'Value': 'on',  'Label': 'Fitted (Interactive Handle & Keep)'},
                    {'Value': 'off', 'Label': 'Omitted (No Casement Fastener)'}
                ]
            },
            {
                'Param__Key'     : 'FastenerStyle',
                'Param__Label'   : 'Casement Fastener Pattern',
                'Param__Kind'    : 'select',
                'Param__Default' : 'spoon',
                'Param__Options' : [
                    {'Value': 'spoon',      'Label': 'Traditional Spoon-End Fastener (30_1003/16)'},
                    {'Value': 'night_vent', 'Label': 'Locking Double-Night-Vent Fastener (30_1018)'}
                ]
            },
            {
                'Param__Key'     : 'StaysFinishMat',
                'Param__Label'   : 'Stays & Fastener Finish',
                'Param__Kind'    : 'select',
                'Param__Default' : 'suite_default',
                'Param__Options' : [
                    {'Value': 'suite_default',                            'Label': 'Suite Default (Brass / Chrome NV)'},
                    {'Value': 'match_hinges',                             'Label': 'Match Hinge Finish'},
                    {'Value': 'MAT612__Metal__Ironmongery__Brass',        'Label': 'Unlacquered Brass'},
                    {'Value': 'MAT613__Metal__Ironmongery__Bronze',       'Label': 'Aged Bronze'},
                    {'Value': 'MAT614__Metal__Ironmongery__SatinNickel',  'Label': 'Satin Nickel'},
                    {'Value': 'MAT615__Metal__Ironmongery__Chrome',       'Label': 'Polished Chrome'},
                    {'Value': 'MAT616__Metal__Ironmongery__BrushedSteel', 'Label': 'Brushed Steel'},
                    {'Value': 'MAT617__Metal__Ironmongery__SatinChrome',  'Label': 'Satin Chrome'}
                ]
            },
            {'Param__Key': 'OverallWidthMm',   'Param__Label': 'Structural Opening Width (mm)',  'Param__Kind': 'integer', 'Param__Min': 650, 'Param__Max': 1350, 'Param__Step': 25, 'Param__Default': 971},
            {'Param__Key': 'OverallHeightMm',  'Param__Label': 'Structural Opening Height (mm)', 'Param__Kind': 'integer', 'Param__Min': 650, 'Param__Max': 1450, 'Param__Step': 25, 'Param__Default': 1055},
            {
                'Param__Key'     : 'FrameFinishMat',
                'Param__Label'   : 'Joinery Paint / Stain',
                'Param__Kind'    : 'select',
                'Param__Default' : 'MAT310__Paint__ValeCard__ValeWhite',
                'Param__Options' : [
                    {'Value': 'MAT310__Paint__ValeCard__ValeWhite',      'Label': 'Vale White'},
                    {'Value': 'MAT311__Paint__ValeCard__Lichen',         'Label': 'Vale Lichen (Sage)'},
                    {'Value': 'MAT312__Paint__ValeCard__Anthracite',     'Label': 'Vale Anthracite'},
                    {'Value': 'MAT301__Paint__FarrowAndBall__Ammonite',  'Label': 'F&B Ammonite'},
                    {'Value': 'MAT303__Paint__FarrowAndBall__Mizzle',    'Label': 'F&B Mizzle'},
                    {'Value': 'MAT304__Paint__FarrowAndBall__DownPipe',  'Label': 'F&B Down Pipe'},
                    {'Value': 'MAT542__Timber__Accoya',                  'Label': 'Natural Accoya'},
                    {'Value': 'MAT541__Timber__Sapele',                  'Label': 'Stained Sapele'}
                ]
            },
            {
                'Param__Key'     : 'HardwareFinishMat',
                'Param__Label'   : 'Hinge Finish',
                'Param__Kind'    : 'select',
                'Param__Default' : 'MAT613__Metal__Ironmongery__Bronze',
                'Param__Options' : [
                    {'Value': 'MAT613__Metal__Ironmongery__Bronze',       'Label': 'Aged Bronze (Surveyed Standard)'},
                    {'Value': 'MAT612__Metal__Ironmongery__Brass',        'Label': 'Unlacquered Brass'},
                    {'Value': 'MAT614__Metal__Ironmongery__SatinNickel',  'Label': 'Satin Nickel'},
                    {'Value': 'MAT615__Metal__Ironmongery__Chrome',       'Label': 'Polished Chrome'},
                    {'Value': 'MAT616__Metal__Ironmongery__BrushedSteel', 'Label': 'Brushed Steel'},
                    {'Value': 'MAT617__Metal__Ironmongery__SatinChrome',  'Label': 'Satin Chrome'}
                ]
            }
        ]
    }


def enrich_nodes(nodes: list[dict], vale_id: str) -> tuple[list[dict], str, str]:
    casement_uid    = 'GRP-02-SIDEHUNGCASEMENTLE'
    outer_frame_uid = 'GRP-01-OUTERFRAME'
    kept: list[dict] = []

    for n in nodes:
        uid = n.get('Node__Uid', '')
        ref = n.get('Node__RefValeId')
        if uid.startswith(('PRT-STAY-', 'PRT-FASTENER-')) or ref in EXTRA_HARDWARE_REFS:
            continue

        if n['Node__Kind'] == 'AnimatedSubAssembly':
            casement_uid       = uid
            n['Node__Label']   = 'Side-Hung Opening Casement Leaf' if vale_id == '21_1001' else 'Top-Hung Opening Fanlight Leaf'
            n['Node__JointId'] = 'JNT-SIDE-CASEMENT' if vale_id == '21_1001' else 'JNT-TOP-CASEMENT'
            kept.append(n)
            continue

        if n['Node__Kind'] == 'SubAssemblyGroup':
            outer_frame_uid  = uid
            n['Node__Label'] = 'Outer Orangery Window Frame & Masonry Context'
            kept.append(n)
            continue

        is_mirrored = bool(n.get('Node__Scale') and n['Node__Scale'][0] < 0)
        suffix_num  = uid.rsplit('-', 1)[-1]

        if ref == '20_1001':
            n['Node__Label']           = PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [0.0, 0.0, 220.0]
        elif ref == '20_1002':
            n['Node__Label']           = PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [0.0, -90.0, -140.0]
        elif ref == '20_1003':
            n['Node__Label']           = ('Right ' if is_mirrored else 'Left ') + PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [210.0 if is_mirrored else -210.0, 0.0, 0.0]
        elif ref == '20_1011':
            n['Node__Label']           = PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [0.0, 210.0, 0.0]
        elif ref == '20_1012':
            n['Node__Label']           = PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [0.0, 310.0, -40.0]
        elif ref == '20_1013':
            n['Node__Label']           = PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [0.0, 0.0, -260.0]
        elif ref in ('30_1012', '30_1051', '30_1052'):
            pos_lbl = 'Top ' if suffix_num == '01' else 'Bottom '
            n['Node__Label'] = pos_lbl + PART_LABELS[ref]
            if ref == '30_1052':
                n['Node__ExplodeOffsetMm'] = [-120.0, -240.0, 40.0 if suffix_num == '01' else -40.0]
            else:
                n['Node__ExplodeOffsetMm'] = [-165.0, -140.0, 40.0 if suffix_num == '01' else -40.0]
        elif ref in ('30_1002', '30_1053', '30_1054'):
            pos_lbl = 'Left ' if suffix_num == '01' else 'Right '
            n['Node__Label'] = pos_lbl + PART_LABELS[ref]
            if ref == '30_1054':
                n['Node__ExplodeOffsetMm'] = [-60.0 if suffix_num == '01' else 60.0, -240.0, 120.0]
            else:
                n['Node__ExplodeOffsetMm'] = [-60.0 if suffix_num == '01' else 60.0, -140.0, 165.0]
        elif ref in ('20_1014', '20_1004'):
            side_lbl = 'Right ' if is_mirrored else 'Left '
            n['Node__Label']           = side_lbl + PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [120.0 if is_mirrored else -120.0, -260.0, 0.0]
        elif ref in ('20_1005', '20_1015'):
            n['Node__Label']           = PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [0.0, -260.0, 110.0]
        elif ref == '20_1016':
            n['Node__Label']           = PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [0.0, -260.0, -110.0]
        elif ref == '20_1017':
            n['Node__Label']           = f"{PART_LABELS[ref]} ({suffix_num})"
            n['Node__ExplodeOffsetMm'] = [-35.0 if suffix_num == '01' else 35.0, -370.0, 0.0]
        elif ref == '20_1018':
            n['Node__Label']           = f"{PART_LABELS[ref]} (Light {suffix_num})"
            n['Node__ExplodeOffsetMm'] = [0.0, -420.0, 0.0]
        elif ref == '20_1007':
            n['Node__Label']           = f"{PART_LABELS[ref]} (Light {suffix_num})"
            n['Node__ExplodeOffsetMm'] = [0.0, -510.0, 0.0]
        elif ref == '20_1008':
            n['Node__Label']           = f"{PART_LABELS[ref]} (Light {suffix_num})"
            n['Node__ExplodeOffsetMm'] = [0.0, -630.0, 0.0]
        elif ref == '20_1006':
            n['Node__Label']           = f"{PART_LABELS[ref]} (Light {suffix_num})"
            n['Node__ExplodeOffsetMm'] = [0.0, 150.0, 0.0]

        kept.append(n)

    return kept, casement_uid, outer_frame_uid


def build_baseline_hardware_nodes_and_mechs(
    is_side: bool,
    outer_frame_uid: str,
    casement_uid: str,
    joint_id: str,
    available_ids: set[str]
) -> tuple[list[dict], list[dict], list[dict]]:
    """Build SSOT baseline 10" Peg Stay(s) + Spoon Fastener & Wedge Keep nodes when articulated parts exist."""
    hw_nodes: list[dict]      = []
    mechs: list[dict]         = []
    virtual_joints: list[dict] = []

    peg_radii = [72.5, 105.5, 138.5, 171.5, 239.447]
    eye_dist  = peg_radii[-1]

    if {'30_1061', '30_1062', '30_1063', '30_1064'}.issubset(available_ids):
        placements = (
            [('01', 780.0, 1, '')]
            if is_side else
            [('01', 612.5, 1, 'Left '), ('02', 1417.5, -1, 'Right ')]
        )
        for idx, x_clev, dir_x, side_lbl in placements:
            x_pin_a = round(x_clev + dir_x * 72.5, 2)
            x_pin_b = round(x_clev + dir_x * eye_dist, 2)

            uid_pina = f'PRT-STAY-PINA-{idx}'
            uid_pinb = f'PRT-STAY-PINB-{idx}'
            uid_brkt = f'PRT-STAY-BRKT-{idx}'
            uid_knkl = f'PRT-STAY-KNKL-{idx}'
            uid_arm  = f'PRT-STAY-ARM-{idx}'

            hw_nodes.extend([
                {
                    'Node__Uid'             : uid_pina,
                    'Node__ParentUid'       : outer_frame_uid,
                    'Node__Kind'            : 'ProductInstance',
                    'Node__RefValeId'       : '30_1061',
                    'Node__Label'           : f'{side_lbl}Peg Stay Active Sill Pin & Plate (10")',
                    'Node__Quantity'        : 1,
                    'Node__PositionSuMm'    : [x_pin_a, 78.0, 545.0],
                    'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
                    'Node__Scale'           : [1.0, 1.0, 1.0],
                    'Node__ExplodeOffsetMm' : [0.0, 245.0, -50.0]
                },
                {
                    'Node__Uid'             : uid_pinb,
                    'Node__ParentUid'       : outer_frame_uid,
                    'Node__Kind'            : 'ProductInstance',
                    'Node__RefValeId'       : '30_1061',
                    'Node__Label'           : f'{side_lbl}Peg Stay Parking Sill Pin & Plate (10")',
                    'Node__Quantity'        : 1,
                    'Node__PositionSuMm'    : [x_pin_b, 78.0, 545.0],
                    'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
                    'Node__Scale'           : [1.0, 1.0, 1.0],
                    'Node__ExplodeOffsetMm' : [0.0, 245.0, -50.0]
                },
                {
                    'Node__Uid'             : uid_brkt,
                    'Node__ParentUid'       : casement_uid,
                    'Node__Kind'            : 'ProductInstance',
                    'Node__RefValeId'       : '30_1062',
                    'Node__Label'           : f'{side_lbl}Peg Stay Sash Clevis Bracket (10")',
                    'Node__Quantity'        : 1,
                    'Node__PositionSuMm'    : [x_clev, 65.0, 545.0],
                    'Node__RotationSuDeg'   : [0.0, 0.0, 180.0],
                    'Node__Scale'           : [1.0, 1.0, 1.0],
                    'Node__ExplodeOffsetMm' : [0.0, -180.0, -75.0]
                },
                {
                    'Node__Uid'             : uid_knkl,
                    'Node__ParentUid'       : uid_brkt,
                    'Node__Kind'            : 'ProductInstance',
                    'Node__RefValeId'       : '30_1063',
                    'Node__Label'           : f'{side_lbl}Peg Stay Dual-Axis Swivel Knuckle',
                    'Node__Quantity'        : 1,
                    'Node__PositionSuMm'    : [0.0, -13.0, 13.0],
                    'Node__RotationSuDeg'   : [0.0, 0.0, 180.0 if dir_x > 0 else 0.0],
                    'Node__Scale'           : [1.0, 1.0, 1.0],
                    'Node__ExplodeOffsetMm' : [0.0, -35.0, 0.0]
                },
                {
                    'Node__Uid'             : uid_arm,
                    'Node__ParentUid'       : uid_knkl,
                    'Node__Kind'            : 'ProductInstance',
                    'Node__RefValeId'       : '30_1064',
                    'Node__Label'           : f'{side_lbl}Traditional Spoon-End Peg Stay Arm (10")',
                    'Node__Quantity'        : 1,
                    'Node__PositionSuMm'    : [18.5, 0.0, 1.5],
                    'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
                    'Node__Scale'           : [1.0, 1.0, 1.0],
                    'Node__ExplodeOffsetMm' : [0.0, -65.0, 20.0]
                }
            ])

            mechs.append({
                'Mech__Id'               : f'MCH-PEGSTAY-{idx}',
                'Mech__Type'             : 'PegStayLinkage',
                'Mech__CasementJointId'  : joint_id,
                'Mech__BracketNodeUid'   : uid_brkt,
                'Mech__KnuckleNodeUid'   : uid_knkl,
                'Mech__ArmNodeUid'       : uid_arm,
                'Mech__PinANodeUid'      : uid_pina,
                'Mech__PinBNodeUid'      : uid_pinb,
                'Mech__ParkedDirX'       : dir_x,
                'Mech__ClevisClosedSuMm' : [x_clev, 78.0, 558.0],
                'Mech__PinASuMm'         : [x_pin_a, 78.0, 545.0],
                'Mech__PegRadiiMm'       : peg_radii
            })

    if {'30_1017', '30_1073', '30_1074'}.issubset(available_ids):
        z_fast = 1050.55 if is_side else 828.93
        x_fast = 1464.5
        lever  = (x_fast - 535.5) if is_side else (1579.0 - z_fast)
        nv_deg = round(math.degrees(math.asin(10.0 / max(250.0, lever))), 2)

        virtual_joints.append({
            'Joint__Id'                : 'JNT-FASTENER-LATCH',
            'Joint__Label'             : 'Fastener Handle Latch',
            'Joint__Type'              : 'HingePivot',
            'Joint__IsVirtual'         : True,
            'Joint__HideFromBottomBar' : False,
            'Joint__MinAngleDeg'       : 0.0,
            'Joint__MaxAngleDeg'       : 90.0,
            'Joint__DefaultAngleDeg'   : 0.0,
            'Joint__DurationMs'        : 320,
            'Joint__ClientInteractive' : True
        })

        hw_nodes.extend([
            {
                'Node__Uid'             : 'PRT-FASTENER-KEEP-01',
                'Node__ParentUid'       : outer_frame_uid,
                'Node__Kind'            : 'ProductInstance',
                'Node__RefValeId'       : '30_1017',
                'Node__Label'           : 'Staff-Bead Casement Wedge Keep Plate',
                'Node__Quantity'        : 1,
                'Node__PositionSuMm'    : [1485.5, 73.5, round(z_fast - 1.63, 2)],
                'Node__RotationSuDeg'   : [0.0, 0.0, -90.0],
                'Node__Scale'           : [1.0, 1.0, 1.0],
                'Node__ExplodeOffsetMm' : [95.0, 235.0, 0.0]
            },
            {
                'Node__Uid'             : 'PRT-FASTENER-BASE-01',
                'Node__ParentUid'       : casement_uid,
                'Node__Kind'            : 'ProductInstance',
                'Node__RefValeId'       : '30_1073',
                'Node__Label'           : 'Traditional Spoon-End Casement Fastener Backplate',
                'Node__Quantity'        : 1,
                'Node__PositionSuMm'    : [x_fast, 65.0, z_fast],
                'Node__RotationSuDeg'   : [0.0, 0.0, 180.0],
                'Node__Scale'           : [1.0, 1.0, 1.0],
                'Node__ExplodeOffsetMm' : [65.0, -170.0, 0.0]
            },
            {
                'Node__Uid'             : 'PRT-FASTENER-HNDL-01',
                'Node__ParentUid'       : 'PRT-FASTENER-BASE-01',
                'Node__Kind'            : 'ProductInstance',
                'Node__RefValeId'       : '30_1074',
                'Node__Label'           : 'Traditional Spoon-End Casement Fastener Handle',
                'Node__Quantity'        : 1,
                'Node__PositionSuMm'    : [0.0, 0.0, -1.63],
                'Node__RotationSuDeg'   : [0.0, 0.0, 0.0],
                'Node__Scale'           : [1.0, 1.0, 1.0],
                'Node__ExplodeOffsetMm' : [-45.0, -75.0, 0.0]
            }
        ])

        mechs.append({
            'Mech__Id'                : 'MCH-FASTENER-01',
            'Mech__Type'              : 'FastenerLatch',
            'Mech__Style'             : 'spoon',
            'Mech__CasementJointId'   : joint_id,
            'Mech__LatchJointId'      : 'JNT-FASTENER-LATCH',
            'Mech__BaseNodeUid'       : 'PRT-FASTENER-BASE-01',
            'Mech__HandleNodeUid'     : 'PRT-FASTENER-HNDL-01',
            'Mech__KeepNodeUid'       : 'PRT-FASTENER-KEEP-01',
            'Mech__NightVentAngleDeg' : nv_deg
        })

    return hw_nodes, mechs, virtual_joints


def enrich_library(lib_root: Path) -> dict:
    available_ids: set[str] = set()

    # 1. Upgrade component & hardware sub-part labels cleanly (using Win32 long-path safe fs_path)
    for tier_sub, suffix in (('02__Components', '__ComponentData__.json'), ('03__Products', '__ProductData__.json')):
        t_root = lib_root / tier_sub
        for jf in dl_core.walk_matching(t_root, suffix):
            doc   = dl_core.read_json_file(jf) or {}
            ident = doc.get('DetailAsset__Record__Identity') or {}
            vid   = ident.get('Identity__ValeId', '')
            if vid:
                available_ids.add(vid)
            dirty = False
            if vid in PART_LABELS and ident.get('Identity__Name') != PART_LABELS[vid]:
                ident['Identity__Name'] = PART_LABELS[vid]
                dirty = True
            if vid in SUBPART_HARDWARE_IDS and ident.get('Identity__IsSubPart') is not True:
                ident['Identity__IsSubPart'] = True
                dirty = True
            if dirty:
                dl_core.write_json_atomic(jf, doc, house_style=True)

    # 2. Enrich 21_1001 and 21_1002 AssemblyData JSONs
    asm_dir  = lib_root / '04__Assemblies' / '21_1000__WindowArrangements'
    enriched = []

    for vale_id, is_side in (('21_1001', True), ('21_1002', False)):
        matches = [p for p in dl_core.walk_matching(asm_dir, '__AssemblyData__.json') if p.name.startswith(vale_id + '__')]
        if not matches:
            continue
        apath = matches[0]
        doc   = dl_core.read_json_file(apath) or {}

        base_nodes, casement_uid, outer_frame_uid = enrich_nodes(doc.get('DetailAssembly__Record__Nodes') or [], vale_id)
        joint_id = 'JNT-SIDE-CASEMENT' if is_side else 'JNT-TOP-CASEMENT'

        hw_nodes, mechs, virtual_joints = build_baseline_hardware_nodes_and_mechs(
            is_side, outer_frame_uid, casement_uid, joint_id, available_ids
        )
        all_nodes = base_nodes + hw_nodes

        # Update Kinematics Joint ID, Label & Collision-Verified MaxAngleDeg (85 deg Side-Hung, 45 deg Top-Hung)
        kin    = doc.setdefault('DetailAssembly__Record__Kinematics', {})
        kin['Kinematics__ExplodeLabel'] = 'Explode Joinery, Hinges, Stays & Glazing Build-Up'
        base_joints = [j for j in (kin.get('Kinematics__Joints') or []) if not j.get('Joint__IsVirtual')]
        if base_joints:
            j0 = base_joints[0]
            j0['Joint__Id']            = joint_id
            j0['Joint__TargetNodeUid'] = casement_uid
            j0['Joint__Label']         = 'Side-Hung Casement Opening' if is_side else 'Top-Hung Fanlight Opening'
            j0['Joint__PromptLabel']   = 'Click casement to swing open or shut'
            j0['Joint__MaxAngleDeg']   = 85.0 if is_side else 45.0
        kin['Kinematics__Joints']     = base_joints + virtual_joints
        kin['Kinematics__Mechanisms'] = mechs

        node_uids = {n.get('Node__Uid') for n in all_nodes}
        hinge_target_uid = (
            ('PRT-30_1052-01' if 'PRT-30_1052-01' in node_uids else 'PRT-30_1012-01')
            if is_side else
            ('PRT-30_1054-01' if 'PRT-30_1054-01' in node_uids else 'PRT-30_1002-01')
        )

        callouts = [
            {
                'Callout__Id'            : 'CAL-01-HINGE',
                'Callout__Number'        : 1,
                'Callout__Title'         : 'Surveyed 104x100x4mm Articulated Bronze Hinge',
                'Callout__Body'          : (
                    'Two-leaf articulated hinge: 2-knuckle casement leaf double-let into hanging stile (9.00mm pocket); 3-knuckle frame leaf surface-fixed onto unchopped 44x94mm upright.'
                    if is_side else
                    'Two-leaf articulated hinge: 2-knuckle casement leaf double-let into head rail (9.17mm pocket); 3-knuckle frame leaf surface-fixed beneath unchopped 94x70mm headbeam.'
                ),
                'Callout__AnchorSuMm'    : [535.5, -3.0, 1432.0] if is_side else [679.5, -3.0, 1579.0],
                'Callout__OffsetSuMm'    : [-280.0, -180.0, 90.0],
                'Callout__TargetNodeUid' : hinge_target_uid,
                'Callout__ClientVisible' : True
            },
            {
                'Callout__Id'            : 'CAL-02-GLAZEBAR',
                'Callout__Number'        : 2,
                'Callout__Title'         : '26x56mm Mitred Accoya Ovolo Glazebars & 20mm DGU',
                'Callout__Body'          : '45-degree V-mitred exterior ovolo cheeks and flush interior glazing bead spine framing 4-12-4 Low-E argon units.',
                'Callout__AnchorSuMm'    : [870.5, 9.0, 1060.0],
                'Callout__OffsetSuMm'    : [290.0, -210.0, 110.0],
                'Callout__TargetNodeUid' : 'PRT-20_1017-01',
                'Callout__ClientVisible' : True
            },
            {
                'Callout__Id'            : 'CAL-03-CILL',
                'Callout__Number'        : 3,
                'Callout__Title'         : '216x70mm Hardwood Cill, Mitred Staff Bead & Windowboard',
                'Callout__Body'          : 'Weathered hardwood cill over 10mm aluminium packers and dwarf masonry wall, finished internally with 15x25mm bullnose staff bead and 194x30mm windowboard.',
                'Callout__AnchorSuMm'    : [1015.0, -90.0, 495.0],
                'Callout__OffsetSuMm'    : [310.0, -240.0, -90.0],
                'Callout__TargetNodeUid' : 'PRT-20_1002-01',
                'Callout__ClientVisible' : True
            }
        ]

        if 'PRT-STAY-ARM-01' in node_uids:
            callouts.append({
                'Callout__Id'            : 'CAL-04-HARDWARE',
                'Callout__Number'        : 4,
                'Callout__Title'         : 'Traditional Spoon-End Peg Casement Stay & Spoon Fastener',
                'Callout__Body'          : 'Interactive solid brass stay linkage and casement fastener on 15x25mm bullnose staff bead. Click the handle or stay to operate.',
                'Callout__AnchorSuMm'    : [900.0 if is_side else 732.0, 78.0, 560.0],
                'Callout__OffsetSuMm'    : [260.0, 210.0, 95.0],
                'Callout__TargetNodeUid' : 'PRT-STAY-ARM-01',
                'Callout__ClientVisible' : True
            })

        # Camera coordinates are in Three.js mm (X = suX, Y = suZ, Z = -suY; +Z = Front/Exterior, -Z = Back/Interior)
        # Note (02-Dec-2026): Exploded preset scenes are intentionally omitted; exterior 3/4 poses windows open slightly.
        scenes = [
            {
                'Scene__Id'         : 'SCN-EXT-34',
                'Scene__Label'      : 'Exterior 3/4 View',
                'Scene__PositionMm' : [-260, 1320, 2940],
                'Scene__TargetMm'   : [1015, 855, 10],
                'Scene__FovDeg'     : 32.0,
                'Scene__JointPoses' : {joint_id: 21.0 if is_side else 13.5, 'JNT-FASTENER-LATCH': 90.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-INT-STAYS',
                'Scene__Label'      : 'Stays & Fastener',
                'Scene__PositionMm' : [1680, 1260, -1480] if is_side else [1640, 1220, -1460],
                'Scene__TargetMm'   : [1120, 760, -65] if is_side else [1040, 680, -65],
                'Scene__FovDeg'     : 30.0,
                'Scene__JointPoses' : {joint_id: 19.5 if is_side else 11.5, 'JNT-FASTENER-LATCH': 90.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-HINGE-POCKET',
                'Scene__Label'      : 'Surveyed Hinge Detail',
                'Scene__PositionMm' : [190, 1460, 680] if is_side else [380, 1690, 720],
                'Scene__TargetMm'   : [545, 1425, -5] if is_side else [680, 1575, -5],
                'Scene__FovDeg'     : 26.0,
                'Scene__JointPoses' : {joint_id: 55.0 if is_side else 35.0, 'JNT-FASTENER-LATCH': 90.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-INT-JOINERY',
                'Scene__Label'      : 'Interior Trim & Cill',
                'Scene__PositionMm' : [2060, 1340, -2420],
                'Scene__TargetMm'   : [1015, 865, -75],
                'Scene__FovDeg'     : 33.0,
                'Scene__JointPoses' : {joint_id: 0.0, 'JNT-FASTENER-LATCH': 0.0},
                'Scene__Explode'    : 0.0
            }
        ]

        # Remove any legacy exploded scene thumbnail so it can never pollute Content__Thumbnails
        legacy_exp_thumb = apath.parent / 'Content__Thumbnails' / f'{vale_id}__Scene__SCN-EXPLODED__.webp'
        if dl_core.fs_path(legacy_exp_thumb).is_file():
            dl_core.fs_path(legacy_exp_thumb).unlink()

        prev_scene_thumbs = {
            s.get('Scene__Id'): s.get('Scene__ThumbnailUrl')
            for s in (doc.get('DetailAssembly__Record__Scenes') or [])
            if isinstance(s, dict) and s.get('Scene__Id') and s.get('Scene__ThumbnailUrl')
        }
        for sc in scenes:
            sid = sc['Scene__Id']
            cand_thumb = apath.parent / 'Content__Thumbnails' / f'{vale_id}__Scene__{sid}__.webp'
            if dl_core.fs_path(cand_thumb).is_file():
                sc['Scene__ThumbnailUrl'] = cand_thumb.relative_to(lib_root).as_posix()
            elif sid in prev_scene_thumbs:
                sc['Scene__ThumbnailUrl'] = prev_scene_thumbs[sid]

        ident = doc.get('DetailAssembly__Record__Identity') or {}
        ident['Identity__Keywords'] = (
            ['21_1001', 'side hung', 'casement', 'window', 'accoya', 'bronze hinge', 'peg stay', 'sliding stay', 'fastener', 'double let', 'glazebar', 'cill']
            if is_side else
            ['21_1002', 'top hung', 'fanlight', 'casement', 'window', 'accoya', 'bronze hinge', 'peg stay', 'fastener', 'headbeam', 'glazebar']
        )

        ordered_doc = {
            'DetailAssembly__Record__Meta'         : doc['DetailAssembly__Record__Meta'],
            'DetailAssembly__Record__Identity'     : ident,
            'DetailAssembly__Record__Configurator' : build_configurator_block(casement_uid, available_ids),
            'DetailAssembly__Record__Nodes'        : all_nodes,
            'DetailAssembly__Record__Kinematics'   : kin,
            'DetailAssembly__Record__Callouts'     : doc.get('DetailAssembly__Record__Callouts') or [],   # <-- 02-Dec-2026: keep the record's own annotations (authored in the app); Adam removed the scripted set: "Remove all of the annotations from both the remaning". The `callouts` list above is no longer written.
            'DetailAssembly__Record__Scenes'       : scenes,
            'DetailAssembly__Record__SourceFiles'  : doc['DetailAssembly__Record__SourceFiles']
        }
        dl_core.write_json_atomic(apath, ordered_doc, house_style=True)
        enriched.append(vale_id)

    # 3. Rebuild complete MasterIndex cleanly (including ExtraAssetRefs, PartCount, JointCount, HasConfigurator)
    reg_doc = dl_core.read_json_file(lib_root / 'ObjectLibrary__Register__SeriesAndShelves__.json') or {}
    res_doc = dl_core.read_json_file(lib_root / '01__Resources' / 'ObjectLibrary__Resources__CoreCatalogue__.json') or {}
    items: list[dict] = []

    for sub, suffix in (('02__Components', '__ComponentData__.json'), ('03__Products', '__ProductData__.json')):
        tdir = lib_root / sub
        for jf in dl_core.walk_matching(tdir, suffix):
            d     = dl_core.read_json_file(jf) or {}
            ident = d.get('DetailAsset__Record__Identity') or {}
            spec  = d.get('DetailAsset__Record__Specification') or {}
            rel_p = jf.relative_to(lib_root).as_posix()
            t_dir = jf.parent / 'Content__Thumbnails'
            thumbs = [
                t for t in (dl_core.list_dir_matching(t_dir, ('.webp',)) + dl_core.list_dir_matching(t_dir, ('.png',)))
                if '__Scene__' not in t.name
            ]
            s_dir  = jf.parent / 'ServerData__SourceCadFiles'
            items.append({
                'Item__ValeId'       : ident.get('Identity__ValeId'),
                'Item__Tier'         : ident.get('Identity__Tier'),
                'Item__Name'         : ident.get('Identity__Name'),
                'Item__Subtitle'     : spec.get('Spec__Summary', ''),
                'Item__Shelf'        : ident.get('Identity__Shelf', 'Openings'),
                'Item__Collection'   : ident.get('Identity__Collection', 'Doors and Windows'),
                'Item__Range'        : ident.get('Identity__Range', ''),
                'Item__Status'       : ident.get('Identity__Status', 'Approved Standard'),
                'Item__ApprovedOn'   : ident.get('Identity__ApprovedOn'),
                'Item__DataPath'     : rel_p,
                'Item__ThumbnailUrl' : thumbs[0].relative_to(lib_root).as_posix() if thumbs else None,
                'Item__SizeMm'       : [spec.get('Spec__WidthMm', 0), spec.get('Spec__DepthMm', 0), spec.get('Spec__HeightMm', 0)],
                'Item__ResourceIds'  : spec.get('Spec__ResourceIds') or [],
                'Item__PartCount'    : 1,
                'Item__JointCount'   : 0,
                'Item__IsSubPart'    : bool(ident.get('Identity__IsSubPart') or (ident.get('Identity__ValeId') in SUBPART_HARDWARE_IDS)),
                'Item__HasSkpSource' : bool(dl_core.list_dir_matching(s_dir, ('.skp',))),
                'Item__HasCadSource' : bool(dl_core.list_dir_matching(s_dir, ('.dxf',))),
                'Item__Keywords'     : [str(ident.get('Identity__ValeId', '')).lower(), str(ident.get('Identity__Name', '')).lower()]
            })

    for jf in dl_core.walk_matching(lib_root / '04__Assemblies', '__AssemblyData__.json'):
        d     = dl_core.read_json_file(jf) or {}
        ident = d.get('DetailAssembly__Record__Identity') or {}
        nodes = d.get('DetailAssembly__Record__Nodes') or []
        kin   = d.get('DetailAssembly__Record__Kinematics') or {}
        cfg   = d.get('DetailAssembly__Record__Configurator') or {}
        rel_p = jf.relative_to(lib_root).as_posix()
        t_dir = jf.parent / 'Content__Thumbnails'
        thumbs = [
            t for t in (dl_core.list_dir_matching(t_dir, ('.webp',)) + dl_core.list_dir_matching(t_dir, ('.png',)))
            if '__Scene__' not in t.name
        ]
        s_dir  = jf.parent / 'ServerData__SourceCadFiles'
        part_nodes = [n for n in nodes if n.get('Node__RefValeId')]
        cfg_refs   = [cfg.get(k) for k in ('Configurator__VerticalBarRefId', 'Configurator__HorizontalBarRefId') if cfg.get(k)]
        cfg_refs.extend([r for r in (cfg.get('Configurator__ExtraAssetRefs') or []) if isinstance(r, str) and r])
        items.append({
            'Item__ValeId'          : ident.get('Identity__ValeId'),
            'Item__Tier'            : 'assembly',
            'Item__Name'            : ident.get('Identity__Name'),
            'Item__Subtitle'        : ident.get('Identity__Subtitle', ''),
            'Item__Shelf'           : ident.get('Identity__Shelf', 'Openings'),
            'Item__Collection'      : ident.get('Identity__Collection', 'Doors and Windows'),
            'Item__Range'           : ident.get('Identity__Range', ''),
            'Item__Departments'     : ident.get('Identity__Departments') or [],
            'Item__Status'          : ident.get('Identity__Status', 'Approved Standard'),
            'Item__ApprovedOn'      : ident.get('Identity__ApprovedOn'),
            'Item__DataPath'        : rel_p,
            'Item__ThumbnailUrl'    : thumbs[0].relative_to(lib_root).as_posix() if thumbs else None,
            'Item__PartCount'       : sum(int(n.get('Node__Quantity') or 1) for n in part_nodes),
            'Item__UniqueRefs'      : sorted({n['Node__RefValeId'] for n in part_nodes} | set(cfg_refs)),
            'Item__JointCount'      : len([j for j in (kin.get('Kinematics__Joints') or []) if not j.get('Joint__IsVirtual')]),
            'Item__HasExplode'      : bool(kin.get('Kinematics__ExplodeEnabled')),
            'Item__HasConfigurator' : bool(cfg.get('Configurator__Enabled')),
            'Item__HasSkpSource'    : bool(dl_core.list_dir_matching(s_dir, ('.skp',))),
            'Item__HasCadSource'    : bool(dl_core.list_dir_matching(s_dir, ('.dxf',))),
            'Item__Keywords'        : ident.get('Identity__Keywords') or []
        })

    fam_dir = lib_root / '05__Families'
    for jf in dl_core.walk_matching(fam_dir, '__FamilyData__.json'):
        d     = dl_core.read_json_file(jf) or {}
        ident = d.get('DetailFamily__Record__Identity') or {}
        asms  = d.get('DetailFamily__Record__Assemblies') or []
        rel_p = jf.relative_to(lib_root).as_posix()
        fam_tdir = jf.parent / 'Content__Thumbnails'
        fthumbs  = dl_core.list_dir_matching(fam_tdir, ('.webp',)) + dl_core.list_dir_matching(fam_tdir, ('.svg',))
        items.append({
            'Item__ValeId'       : ident.get('Identity__ValeId'),
            'Item__Tier'         : 'family',
            'Item__Name'         : ident.get('Identity__Name'),
            'Item__Subtitle'     : ident.get('Identity__Subtitle', ''),
            'Item__Shelf'        : ident.get('Identity__Shelf', 'Openings'),
            'Item__Collection'   : ident.get('Identity__Collection', 'Doors and Windows'),
            'Item__Range'        : '',
            'Item__Status'       : ident.get('Identity__Status', 'Approved Standard'),
            'Item__ApprovedOn'   : ident.get('Identity__ApprovedOn'),
            'Item__DataPath'     : rel_p,
            'Item__ThumbnailUrl' : fthumbs[0].relative_to(lib_root).as_posix() if fthumbs else None,
            'Item__PartCount'    : len(asms),
            'Item__UniqueRefs'   : [a.get('Assembly__RefValeId') for a in asms if a.get('Assembly__RefValeId')],
            'Item__JointCount'   : 0,
            'Item__HasSkpSource' : False,
            'Item__HasCadSource' : False,
            'Item__Keywords'     : ['family', 'window', 'casement']
        })

    index_doc = {
        'ObjectLibrary__MasterIndex__Meta': {
            'Meta__FileName'    : 'ObjectLibrary__MasterIndex__.json',
            'Meta__Description' : 'Generated master lookup index for ValeVision Detail Library.',
            'Meta__Version'     : '0.5.0',
            'Meta__GeneratedOn' : dl_core.today_uk()
        },
        'ObjectLibrary__MasterIndex__Shelves'   : reg_doc.get('ObjectLibrary__Register__Shelves') or [],
        'ObjectLibrary__MasterIndex__Resources' : res_doc.get('ObjectLibrary__Resources__Items') or res_doc.get('ObjectLibrary__Resources__Records') or [],
        'ObjectLibrary__MasterIndex__Items'     : items
    }
    dl_core.write_json_atomic(lib_root / 'ObjectLibrary__MasterIndex__.json', index_doc, house_style=True)
    return {'enriched': enriched, 'totalItems': len(items)}


if __name__ == '__main__':
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else (APP_ROOT / '10__ObjectLibrary__ValeStandards')
    result = enrich_library(target)
    print(json.dumps(result))
