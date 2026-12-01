#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - SKETCHUP EXPORT POST-ENRICHMENT UTILITY
# =============================================================================
#
# FILE       : DetailLibrary__BuildUtil__EnrichSketchUpAssemblies__.py
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : Enrich SketchUp-exported 21_1001 (Side-Hung) and 21_1002
#              (Top-Hung) AssemblyData JSONs and MasterIndex with curated
#              architectural explode vectors, saved studio camera scenes, 3D
#              callout pins, humanised labels, and the declarative Custom
#              Configurator schema while preserving 100% of SketchUp's
#              exported node coordinates and ROT001 hinge pivots
# CREATED    : 01-Dec-2026
#
# =============================================================================

from __future__ import annotations

import json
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
    '20_1004': '65x56mm Mitred Casement Panel Stile',
    '20_1005': '95x56mm Mitred Casement Head Rail',
    '20_1006': '10x12mm Mitred Ovolo Glazing Bead',
    '20_1007': '20mm (4-12-4) Low-E Argon Double Glazed Unit',
    '20_1008': 'Perimeter EPDM Glazing Seal & Tape',
    '20_1011': '15x25mm Mitred Bullnose Staff Bead',
    '20_1012': '194x30mm Internal MDF Windowboard',
    '20_1013': 'Dwarf Masonry Wall, Packers & Floor Context',
    '20_1014': '65x56mm Side-Hung Double-Let Hanging Stile',
    '20_1015': '95x56mm Top-Hung Double-Let Head Rail',
    '20_1016': '70x56mm Mitred Casement Bottom Rail',
    '20_1017': '26x56mm Mitred Vertical Ovolo Glazebar',
    '30_1002': 'Surveyed 104x100mm Flush-Back Bronze Casement Hinge (Horizontal)',
    '30_1012': 'Surveyed 104x100mm Flush-Back Bronze Casement Hinge (Vertical)'
}


def build_configurator_block(casement_uid: str) -> dict:
    return {
        'Configurator__Enabled'            : True,
        'Configurator__EngineType'         : 'CasementWindowParametric',
        'Configurator__CasementNodeUid'    : casement_uid,
        'Configurator__VerticalBarRefId'   : '20_1017',
        'Configurator__HorizontalBarRefId' : '20_1010',
        'Configurator__Presets'            : [
            {'Preset__Id': 'std_3_light',  'Preset__Label': '3-Light Standard (2V)',    'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 2, 'HorizontalBars': 0, 'GlazeBarWidthMm': 26}},
            {'Preset__Id': 'clear_single', 'Preset__Label': 'Single Clear Pane (0V)',   'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 0, 'HorizontalBars': 0}},
            {'Preset__Id': 'two_light',    'Preset__Label': '2-Light Mullion (1V)',     'Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 1, 'HorizontalBars': 0, 'GlazeBarWidthMm': 26}},
            {'Preset__Id': 'georgian_6',   'Preset__Label': '6-Pane Georgian (2V x 1H)','Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 2, 'HorizontalBars': 1, 'GlazeBarWidthMm': 26}},
            {'Preset__Id': 'georgian_9',   'Preset__Label': '9-Pane Georgian (2V x 2H)','Preset__Params': {'GlazeBarPattern': 'grid',     'VerticalBars': 2, 'HorizontalBars': 2, 'GlazeBarWidthMm': 22}},
            {'Preset__Id': 'marginal',     'Preset__Label': 'Regency Marginal Bars',    'Preset__Params': {'GlazeBarPattern': 'marginal', 'VerticalBars': 2, 'HorizontalBars': 2, 'MarginalOffsetMm': 110, 'GlazeBarWidthMm': 18}}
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
                'Param__Key'     : 'GlazeBarWidthMm',
                'Param__Label'   : 'Astragal Bar Width',
                'Param__Kind'    : 'select_number',
                'Param__Default' : 26,
                'Param__Options' : [
                    {'Value': 18, 'Label': '18 mm Slender Lambs-Tongue'},
                    {'Value': 22, 'Label': '22 mm Classic Ovolo'},
                    {'Value': 26, 'Label': '26 mm Standard Vale Ovolo'}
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
                    {'Value': 'MAT613__Metal__Ironmongery__Bronze',      'Label': 'Bronze (Surveyed Standard)'},
                    {'Value': 'MAT612__Metal__Ironmongery__Brass',       'Label': 'Unlacquered Brass'},
                    {'Value': 'MAT614__Metal__Ironmongery__SatinNickel', 'Label': 'Satin Nickel'},
                    {'Value': 'MAT615__Metal__Ironmongery__Chrome',      'Label': 'Polished Chrome'}
                ]
            }
        ]
    }


def enrich_nodes(nodes: list[dict], vale_id: str) -> str:
    casement_uid = 'GRP-02-SIDEHUNGCASEMENTLE'
    for n in nodes:
        uid = n['Node__Uid']
        ref = n.get('Node__RefValeId')

        if n['Node__Kind'] == 'AnimatedSubAssembly':
            casement_uid = uid
            n['Node__Label']   = 'Side-Hung Opening Casement Leaf' if vale_id == '21_1001' else 'Top-Hung Opening Fanlight Leaf'
            n['Node__JointId'] = 'JNT-SIDE-CASEMENT' if vale_id == '21_1001' else 'JNT-TOP-CASEMENT'
            continue

        if n['Node__Kind'] == 'SubAssemblyGroup':
            n['Node__Label'] = 'Outer Orangery Window Frame & Masonry Context'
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
        elif ref == '30_1012':
            pos_lbl = 'Top ' if suffix_num == '01' else 'Bottom '
            n['Node__Label']           = pos_lbl + PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [-160.0, -150.0, 40.0 if suffix_num == '01' else -40.0]
        elif ref == '30_1002':
            pos_lbl = 'Left ' if suffix_num == '01' else 'Right '
            n['Node__Label']           = pos_lbl + PART_LABELS[ref]
            n['Node__ExplodeOffsetMm'] = [-60.0 if suffix_num == '01' else 60.0, -150.0, 160.0]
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
        elif ref == '20_1007':
            n['Node__Label']           = f"{PART_LABELS[ref]} (Light {suffix_num})"
            n['Node__ExplodeOffsetMm'] = [0.0, -510.0, 0.0]
        elif ref == '20_1008':
            n['Node__Label']           = f"{PART_LABELS[ref]} (Light {suffix_num})"
            n['Node__ExplodeOffsetMm'] = [0.0, -630.0, 0.0]
        elif ref == '20_1006':
            n['Node__Label']           = f"{PART_LABELS[ref]} (Light {suffix_num})"
            n['Node__ExplodeOffsetMm'] = [0.0, 150.0, 0.0]

    return casement_uid


def enrich_library(lib_root: Path) -> dict:
    # 1. Upgrade component labels & summaries cleanly
    cmp_dir = lib_root / '02__Components' / '20_1000__WindowComponents'
    for jf in sorted(cmp_dir.rglob('*__ComponentData__.json')):
        doc   = json.loads(jf.read_text(encoding='utf-8'))
        ident = doc.get('DetailAsset__Record__Identity') or {}
        vid   = ident.get('Identity__ValeId', '')
        if vid in PART_LABELS:
            ident['Identity__Name'] = PART_LABELS[vid]
            dl_core.write_json_atomic(jf, doc, house_style=True)

    # 2. Enrich 21_1001 and 21_1002 AssemblyData JSONs
    asm_dir = lib_root / '04__Assemblies' / '21_1000__WindowArrangements'
    enriched = []

    for vale_id, is_side in (('21_1001', True), ('21_1002', False)):
        matches = list(asm_dir.rglob(f'{vale_id}__*__AssemblyData__.json'))
        if not matches:
            continue
        apath = matches[0]
        doc   = json.loads(apath.read_text(encoding='utf-8'))

        casement_uid = enrich_nodes(doc.get('DetailAssembly__Record__Nodes') or [], vale_id)
        joint_id     = 'JNT-SIDE-CASEMENT' if is_side else 'JNT-TOP-CASEMENT'

        # Update Kinematics Joint ID, Label & Collision-Verified MaxAngleDeg (85 deg Side-Hung, 45 deg Top-Hung)
        kin    = doc.setdefault('DetailAssembly__Record__Kinematics', {})
        kin['Kinematics__ExplodeLabel'] = 'Explode Joinery, Hinges & Glazing Build-Up'
        joints = kin.get('Kinematics__Joints') or []
        if joints:
            j0 = joints[0]
            j0['Joint__Id']            = joint_id
            j0['Joint__TargetNodeUid'] = casement_uid
            j0['Joint__Label']         = 'Side-Hung Casement Opening' if is_side else 'Top-Hung Fanlight Opening'
            j0['Joint__PromptLabel']   = 'Click casement to swing open or shut'
            j0['Joint__MaxAngleDeg']   = 85.0 if is_side else 45.0

        # Reorder keys cleanly so Configurator sits right after Identity
        callouts = [
            {
                'Callout__Id'            : 'CAL-01-HINGE',
                'Callout__Number'        : 1,
                'Callout__Title'         : 'Surveyed 104x100x4mm Flush-Back Bronze Hinge',
                'Callout__Body'          : (
                    'Double-let into the casement hanging stile only (9.00mm pocket); frame leaf surface-fixed directly onto the unchopped 44x94mm upright.'
                    if is_side else
                    'Double-let into the casement head rail only (9.17mm pocket); frame leaf surface-fixed directly beneath the unchopped 94x70mm headbeam.'
                ),
                'Callout__AnchorSuMm'    : [535.5, -3.0, 1432.0] if is_side else [679.5, -3.0, 1579.0],
                'Callout__OffsetSuMm'    : [-280.0, -180.0, 90.0],
                'Callout__TargetNodeUid' : 'PRT-30_1012-01' if is_side else 'PRT-30_1002-01',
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

        # Camera coordinates are in Three.js mm (X = suX, Y = suZ, Z = -suY; +Z = Front/Exterior)
        scenes = [
            {
                'Scene__Id'         : 'SCN-EXT-34',
                'Scene__Label'      : 'Exterior 3/4 View',
                'Scene__PositionMm' : [-320, 1520, 2550],
                'Scene__TargetMm'   : [1015, 960, -20],
                'Scene__FovDeg'     : 32.0,
                'Scene__JointPoses' : {joint_id: 35.0 if is_side else 28.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-HINGE-POCKET',
                'Scene__Label'      : 'Surveyed Hinge Detail',
                'Scene__PositionMm' : [190, 1460, 680] if is_side else [380, 1690, 720],
                'Scene__TargetMm'   : [545, 1425, -5] if is_side else [680, 1575, -5],
                'Scene__FovDeg'     : 26.0,
                'Scene__JointPoses' : {joint_id: 55.0 if is_side else 35.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-INT-JOINERY',
                'Scene__Label'      : 'Interior Trim & Cill',
                'Scene__PositionMm' : [2150, 1420, -2180],
                'Scene__TargetMm'   : [1015, 960, -90],
                'Scene__FovDeg'     : 34.0,
                'Scene__JointPoses' : {joint_id: 20.0 if is_side else 18.0},
                'Scene__Explode'    : 0.0
            },
            {
                'Scene__Id'         : 'SCN-EXPLODED',
                'Scene__Label'      : 'Exploded Build-Up',
                'Scene__PositionMm' : [-680, 1720, 3250],
                'Scene__TargetMm'   : [1015, 960, 80],
                'Scene__FovDeg'     : 34.0,
                'Scene__JointPoses' : {joint_id: 0.0},
                'Scene__Explode'    : 1.0
            }
        ]

        ident = doc.get('DetailAssembly__Record__Identity') or {}
        ident['Identity__Keywords'] = (
            ['21_1001', 'side hung', 'casement', 'window', 'accoya', 'bronze hinge', 'double let', 'glazebar', 'cill']
            if is_side else
            ['21_1002', 'top hung', 'fanlight', 'casement', 'window', 'accoya', 'bronze hinge', 'headbeam', 'glazebar']
        )

        ordered_doc = {
            'DetailAssembly__Record__Meta'         : doc['DetailAssembly__Record__Meta'],
            'DetailAssembly__Record__Identity'     : ident,
            'DetailAssembly__Record__Configurator' : build_configurator_block(casement_uid),
            'DetailAssembly__Record__Nodes'        : doc['DetailAssembly__Record__Nodes'],
            'DetailAssembly__Record__Kinematics'   : kin,
            'DetailAssembly__Record__Callouts'     : callouts,
            'DetailAssembly__Record__Scenes'       : scenes,
            'DetailAssembly__Record__SourceFiles'  : doc['DetailAssembly__Record__SourceFiles']
        }
        dl_core.write_json_atomic(apath, ordered_doc, house_style=True)
        enriched.append(vale_id)

    # 3. Rebuild complete MasterIndex cleanly (including UniqueRefs, PartCount, JointCount, HasConfigurator)
    reg_doc = dl_core.read_json_file(lib_root / 'ObjectLibrary__Register__SeriesAndShelves__.json') or {}
    res_doc = dl_core.read_json_file(lib_root / '01__Resources' / 'ObjectLibrary__Resources__CoreCatalogue__.json') or {}
    items: list[dict] = []

    for sub, suffix in (('02__Components', '*__ComponentData__.json'), ('03__Products', '*__ProductData__.json')):
        tdir = lib_root / sub
        if not tdir.is_dir():
            continue
        for jf in sorted(tdir.rglob(suffix)):
            d     = json.loads(jf.read_text(encoding='utf-8'))
            ident = d.get('DetailAsset__Record__Identity') or {}
            spec  = d.get('DetailAsset__Record__Specification') or {}
            rel_p = jf.relative_to(lib_root).as_posix()
            t_dir = jf.parent / 'Content__Thumbnails'
            thumbs = (sorted(t_dir.glob('*.webp')) + sorted(t_dir.glob('*.png'))) if t_dir.is_dir() else []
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
                'Item__HasSkpSource' : any(s_dir.glob('*.skp')) if s_dir.is_dir() else False,
                'Item__HasCadSource' : any(s_dir.glob('*.dxf')) if s_dir.is_dir() else False,
                'Item__Keywords'     : [str(ident.get('Identity__ValeId', '')).lower(), str(ident.get('Identity__Name', '')).lower()]
            })

    for jf in sorted((lib_root / '04__Assemblies').rglob('*__AssemblyData__.json')):
        d     = json.loads(jf.read_text(encoding='utf-8'))
        ident = d.get('DetailAssembly__Record__Identity') or {}
        nodes = d.get('DetailAssembly__Record__Nodes') or []
        kin   = d.get('DetailAssembly__Record__Kinematics') or {}
        cfg   = d.get('DetailAssembly__Record__Configurator') or {}
        rel_p = jf.relative_to(lib_root).as_posix()
        t_dir = jf.parent / 'Content__Thumbnails'
        thumbs = (sorted(t_dir.glob('*.webp')) + sorted(t_dir.glob('*.png'))) if t_dir.is_dir() else []
        s_dir  = jf.parent / 'ServerData__SourceCadFiles'
        part_nodes = [n for n in nodes if n.get('Node__RefValeId')]
        cfg_refs   = [cfg.get(k) for k in ('Configurator__VerticalBarRefId', 'Configurator__HorizontalBarRefId') if cfg.get(k)]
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
            'Item__JointCount'      : len(kin.get('Kinematics__Joints') or []),
            'Item__HasExplode'      : bool(kin.get('Kinematics__ExplodeEnabled')),
            'Item__HasConfigurator' : bool(cfg.get('Configurator__Enabled')),
            'Item__HasSkpSource'    : any(s_dir.glob('*.skp')) if s_dir.is_dir() else False,
            'Item__HasCadSource'    : any(s_dir.glob('*.dxf')) if s_dir.is_dir() else False,
            'Item__Keywords'        : ident.get('Identity__Keywords') or []
        })

    fam_dir = lib_root / '05__Families'
    if fam_dir.is_dir():
        for jf in sorted(fam_dir.rglob('*__FamilyData__.json')):
            d     = json.loads(jf.read_text(encoding='utf-8'))
            ident = d.get('DetailFamily__Record__Identity') or {}
            asms  = d.get('DetailFamily__Record__Assemblies') or []
            rel_p = jf.relative_to(lib_root).as_posix()
            fam_thumb = None
            fam_tdir  = jf.parent / 'Content__Thumbnails'
            if fam_tdir.is_dir():
                fthumbs = sorted(fam_tdir.glob('*.webp')) + sorted(fam_tdir.glob('*.svg'))
                if fthumbs:
                    fam_thumb = fthumbs[0].relative_to(lib_root).as_posix()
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
                'Item__ThumbnailUrl' : fam_thumb,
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
            'Meta__Version'     : '0.2.0',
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
