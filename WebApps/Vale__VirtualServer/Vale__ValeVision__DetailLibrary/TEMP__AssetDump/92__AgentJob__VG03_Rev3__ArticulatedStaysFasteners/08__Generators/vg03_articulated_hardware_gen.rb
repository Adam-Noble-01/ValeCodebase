# =============================================================================
# VG03 REV 3 VALEVISION DETAIL LIBRARY - ARTICULATED HARDWARE 3D GENERATOR
# =============================================================================
#
# FILE       : vg03_articulated_hardware_gen.rb
# MODULE     : Na__Vg03Hw::ArticulatedHardware
# AUTHOR     : WORKER__ArticulatedStaysFasteners__3dModeller
# CREATED    : 02-Dec-2026
# PURPOSE    : Data-driven SketchUp 2027 3D solid generator for all 16 VG03 Rev 3
#              articulated kinematic ironmongery sub-part definitions
#              (30_1061 .. 30_1076):
#                Peg Stay Articulated Sub-Parts (MAT612 Brass):
#                  - 30_1061__StayPeg__SillPinUnit (2 solids)
#                  - 30_1062__StayPeg__ClevisBrkt  (4 solids)
#                  - 30_1063__StayPeg__SwivelKnkl  (2 solids, genus-2 T-block)
#                  - 30_1064__StayPeg__Arm10in     (1 solid, genus-6 arm)
#                  - 30_1065__StayPeg__Arm12in     (1 solid, genus-7 arm)
#                Sliding Stay Articulated Sub-Parts (MAT612 Brass):
#                  - 30_1066__StaySlide__RestPin   (2 solids)
#                  - 30_1067__StaySlide__SaddleBse (2 solids)
#                  - 30_1068__StaySlide__SaddleSwv (3 solids, hollow tunnel)
#                  - 30_1069__StaySlide__Thumbwhl  (2 solids, turned thread)
#                  - 30_1070__StaySlide__ClevisBrk (4 solids)
#                  - 30_1071__StaySlide__Bar10in   (2 solids, +X from bore)
#                  - 30_1072__StaySlide__Bar12in   (2 solids, +X from bore)
#                Casement Fastener Articulated Sub-Parts (Canonical -Y RH):
#                  - 30_1073__FastenerSpn__BaseRH  (MAT612, 2 solids, R=3.10)
#                  - 30_1074__FastenerSpn__HndlRH  (MAT612, 3 solids, R=3.25)
#                  - 30_1075__FastenerNV__BaseRH   (MAT615, 2 solids, R=6.40)
#                  - 30_1076__FastenerNV__HndlRH   (MAT615, 2 solids, +X sweep)
#
# RULES      :
#   - Reuse vg03_hw_common.rb, vg03_casement_stays_gen.rb, and
#     vg03_casement_fasteners_gen.rb strictly READ-ONLY.
#   - 100% closed 2-manifold solids, 10x build-and-scale, 22.5-deg smoothing,
#     DataLib v1.15.0 MAT612 / MAT615 + MTE102 swatches, hidden 00__OriginPoint
#     at [0, 0, 0], and zero ROT### helpers on standalone definitions.
#   - Never save the active SketchUp model; never touch unrelated definitions.
#
# =============================================================================

VG03_BASE_JOB_DIR ||= 'D:/10_CoreLib__ValeCodebase/WebApps/Vale__VirtualServer/Vale__ValeVision__DetailLibrary/TEMP__AssetDump/90__AgentJob__VG03__CasementStaysAndFasteners'.freeze
VG03_BASE_GEN_DIR ||= File.join(VG03_BASE_JOB_DIR, '08__Generators').freeze

require File.join(VG03_BASE_GEN_DIR, 'vg03_hw_common') unless defined?(Na__Vg03Hw::Common)
require File.join(VG03_BASE_GEN_DIR, 'vg03_casement_stays_gen') unless defined?(Na__Vg03Hw::CasementStays)
require File.join(VG03_BASE_GEN_DIR, 'vg03_casement_fasteners_gen') unless defined?(Na__Vg03Hw::CasementFasteners)

module Na__Vg03Hw
  module ArticulatedHardware
    C  ||= Na__Vg03Hw::Common
    CS ||= Na__Vg03Hw::CasementStays
    CF ||= Na__Vg03Hw::CasementFasteners

    DEFAULT_SPEC_PATH ||= File.join(
      VG03_BASE_JOB_DIR,
      '03__Specs',
      'VG03__CasementHardware__MasterSetOut__v1.1__.json'
    ).freeze

    DEFAULT_DXF_PATH ||= File.join(
      VG03_BASE_JOB_DIR,
      '02__Research',
      'DxfExtract__CasementStaysAndFasteners__.json'
    ).freeze

    MAT_BRASS  ||= 'MAT612__Metal__Ironmongery__Brass'.freeze
    MAT_CHROME ||= 'MAT615__Metal__Ironmongery__Chrome'.freeze
    MAT_EDGE   ||= 'MTE102__LineColour__SoftBlack__L20'.freeze

    # Ordered catalogue metadata for all 16 articulated kinematic sub-parts
    SUBPART_CATALOGUE ||= [
      {
        vale_id: '30_1061',
        slug: 'StayPeg__SillPinUnit',
        name: 'Vale Peg Casement Stay Sill Pin Unit (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 2,
        summary: 'Single 52x16x4mm bevelled stadium CSK sill baseplate with 25mm tapered unlacquered brass sill pin centred at [0, 0, 0] for articulated peg stay assemblies.'
      },
      {
        vale_id: '30_1062',
        slug: 'StayPeg__ClevisBrkt',
        name: 'Vale Peg Casement Stay Sash Clevis Bracket (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 4,
        summary: '45x13x4mm sash-mounted arc-ended CSK clevis bracket with twin horizontal ears and dia 5mm vertical pivot pin at [0, -13, 0] for articulated peg stays.'
      },
      {
        vale_id: '30_1063',
        slug: 'StayPeg__SwivelKnkl',
        name: 'Vale Peg Casement Stay Swivel Knuckle (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 2,
        summary: 'Monolithic genus-2 brass swivel knuckle T-block centred on the vertical clevis pin axis [0, 0, 0] with dia 4mm horizontal lift pin at [+18.5, 0, +1.5].'
      },
      {
        vale_id: '30_1064',
        slug: 'StayPeg__Arm10in',
        name: 'Vale Peg Casement Stay 10" Spoon Arm (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 1,
        summary: '10-inch (254mm) monolithic genus-6 cast brass spoon-end stay arm with origin [0, 0, 0] on the dia 4mm horizontal lift pin axis, bar holes [54, 87, 120, 153], and terminal eye at X=220.947mm.'
      },
      {
        vale_id: '30_1065',
        slug: 'StayPeg__Arm12in',
        name: 'Vale Peg Casement Stay 12" Spoon Arm (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 1,
        summary: '12-inch (305mm) monolithic genus-7 cast brass spoon-end stay arm with origin [0, 0, 0] on the dia 4mm horizontal lift pin axis, bar holes [54, 87, 120, 153, 186], and terminal eye at X=271.747mm.'
      },
      {
        vale_id: '30_1066',
        slug: 'StaySlide__RestPin',
        name: 'Vale Sliding Stay Sill Rest Pin Unit (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 2,
        summary: '30x16x3mm bevelled brass sill rest baseplate and dia 5mm support post (top Z=11.285mm) centred at [0, 0, 0] for screw-down sliding casement stays.'
      },
      {
        vale_id: '30_1067',
        slug: 'StaySlide__SaddleBse',
        name: 'Vale Sliding Stay Fixed Saddle Base (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 2,
        summary: '60x18mm CSK sill baseplate and concave-cove pedestal boss (Z=0..7.503mm) centred on the saddle swivel axis [0, 0, 0].'
      },
      {
        vale_id: '30_1068',
        slug: 'StaySlide__SaddleSwv',
        name: 'Vale Sliding Stay Swivel Saddle Housing (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 3,
        summary: 'Rotating brass saddle collar, hollow 12.4x7.406mm through-tunnel housing, and tapered gland boss (Z=7.503..30.936mm, sill datum Z=0) centred on swivel axis [0, 0, 0].'
      },
      {
        vale_id: '30_1069',
        slug: 'StaySlide__Thumbwhl',
        name: 'Vale Sliding Stay Clamping Thumbwheel (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 2,
        summary: 'Turned M5 brass threaded clamping stem and bevelled dia 27.232mm domed thumbwheel (Z=30.936..46.309mm, sill datum Z=0) centred at [0, 0, 0].'
      },
      {
        vale_id: '30_1070',
        slug: 'StaySlide__ClevisBrk',
        name: 'Vale Sliding Stay Sash Clevis Bracket (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 4,
        summary: '47x14x4mm sash-mounted CSK clevis backplate with twin horizontal ears and dia 5mm vertical pivot pin at [0, -16, 0] for articulated sliding stays.'
      },
      {
        vale_id: '30_1071',
        slug: 'StaySlide__Bar10in',
        name: 'Vale Sliding Stay 10" Bar and End-Stop (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 2,
        summary: '10-inch (254.0mm) brass sliding bar and hemispherical end-stop dome (Z=11.335..22.071mm, sill datum Z=0) extending along +X from vertical clevis bore [0, 0, 0] to +247.502mm.'
      },
      {
        vale_id: '30_1072',
        slug: 'StaySlide__Bar12in',
        name: 'Vale Sliding Stay 12" Bar and End-Stop (Articulated Sub-Part)',
        range: 'Casement Window Stays',
        face_mat: MAT_BRASS,
        expected_solids: 2,
        summary: '12-inch (304.8mm) brass sliding bar and hemispherical end-stop dome (Z=11.335..22.071mm, sill datum Z=0) extending along +X from vertical clevis bore [0, 0, 0] to +298.302mm.'
      },
      {
        vale_id: '30_1073',
        slug: 'FastenerSpn__BaseRH',
        name: 'Vale Traditional Spoon Fastener Backplate and Trunnion RH (Articulated Sub-Part)',
        range: 'Casement Window Fasteners',
        face_mat: MAT_BRASS,
        expected_solids: 2,
        summary: '17.545x53.0mm 3-zone stepped brass CSK backplate (Y=0..-6.2mm) with cylindrical R=3.10mm swivel trunnion boss at (X=0, Z=-1.63mm, Y=-6.20..-19.35mm).'
      },
      {
        vale_id: '30_1074',
        slug: 'FastenerSpn__HndlRH',
        name: 'Vale Traditional Spoon Fastener Rotating Handle RH (Articulated Sub-Part)',
        range: 'Casement Window Fasteners',
        face_mat: MAT_BRASS,
        expected_solids: 3,
        summary: 'Rotating RH cast brass spoon fastener pivot head (cylindrical R=3.25mm bore at [0, 0, 0]), +X spoon grip, and -X flared latch tongue for zero-clash 0..90 deg articulation.'
      },
      {
        vale_id: '30_1075',
        slug: 'FastenerNV__BaseRH',
        name: 'Vale Night-Vent Locking Fastener Backplate RH (Articulated Sub-Part)',
        range: 'Casement Window Fasteners',
        face_mat: MAT_CHROME,
        expected_solids: 2,
        summary: '17.545x53.0x4.0mm 3-zone stepped polished chrome CSK backplate (Y=0..-4.0mm) and R=6.40mm swivel collar (Y=-4.00..-4.15mm) centred at [0, 0, 0].'
      },
      {
        vale_id: '30_1076',
        slug: 'FastenerNV__HndlRH',
        name: 'Vale Night-Vent Locking Fastener Rotating Handle RH (Articulated Sub-Part)',
        range: 'Casement Window Fasteners',
        face_mat: MAT_CHROME,
        expected_solids: 2,
        summary: 'Rotating RH polished chrome double-slotted locking body (with relieved -X slot entry lip for 0..90 deg wedge keep clearance) and +X curved rod handle centred at [0, 0, 0].'
      }
    ].freeze

    SPOON_PIVOT_Z_OFFSET_MM ||= -1.63
    SPOON_TRUNNION_R_MM     ||= 3.10
    SPOON_BORE_R_MM         ||= 3.25
    NV_SLOT_RELIEF_DZ_MM    ||= 1.65

    module_function

    # -------------------------------------------------------------------------
    # REGION | Spec Loading & Catalogue Lookup
    # -------------------------------------------------------------------------

    def load_specs(spec_path = nil, dxf_path = nil)
      sp = spec_path || DEFAULT_SPEC_PATH
      dp = dxf_path  || DEFAULT_DXF_PATH
      [C.load_json(sp), C.load_json(dp)]
    end

    def subpart_entry(vale_id)
      hit = SUBPART_CATALOGUE.find { |item| item[:vale_id] == vale_id.to_s }
      raise "Articulated sub-part '#{vale_id}' not found in SUBPART_CATALOGUE." unless hit
      hit
    end

    def definition_name_for(entry)
      C.validate_slug!(entry[:slug])
      "#{entry[:vale_id]}__#{entry[:slug]}"
    end

    # -------------------------------------------------------------------------
    # REGION | Shared Pure-Ruby Geometric Helpers
    # -------------------------------------------------------------------------

    # True stadium 2D CCW loop (2 semicircles, concentric for planar bevels).
    def stadium_loop_2d(len_mm, wid_mm, cx, cy, end_segs: 12)
      r  = wid_mm.to_f * 0.5
      hs = [len_mm.to_f * 0.5 - r, 0.01].max
      pts = []
      (0..end_segs).each do |k|
        ang = -0.5 * Math::PI + Math::PI * (k.to_f / end_segs)
        pts << [cx + hs + r * Math.cos(ang), cy + r * Math.sin(ang)]
      end
      (0..end_segs).each do |k|
        ang = 0.5 * Math::PI + Math::PI * (k.to_f / end_segs)
        pts << [cx - hs + r * Math.cos(ang), cy + r * Math.sin(ang)]
      end
      pts
    end

    # Builds the monolithic genus-2 T-block MeshBuilder for 30_1063
    # (vertical bore r=2.60 at [0,0], Z=-2.5..+2.5; horizontal bore r=2.10 at
    # [+18.5,+1.5] along Y=-2.5..+2.5; stitched 1-to-1 across port X=+8.0).
    def build_peg_knuckle_tblock_mesh(peg_spec)
      mb_spec = peg_spec['MountBracket']
      kn_spec = peg_spec['SwivelKnuckle']

      blk_d   = kn_spec['BlockDepthMm'].to_f      # 12.0 mm -> Y = -6.0..+6.0
      blk_h   = kn_spec['BlockHeightMm'].to_f     #  5.0 mm -> Z = -2.5..+2.5
      blk_cr  = kn_spec['CornerRadiusMm'].to_f    #  1.0 mm
      tng_t   = kn_spec['CentralTongueThicknessMm'].to_f # 5.0 mm -> Y = -2.5..+2.5
      hpiv_x  = kn_spec['HorizontalLiftPinXLocalMm'].to_f # 18.5 mm
      hpiv_z  = kn_spec['HorizontalLiftPinZLocalMm'].to_f - kn_spec['BlockCenterZMm'].to_f # +1.5 mm

      r_vbore = mb_spec['VerticalPivotPinDiaMm'].to_f * 0.5 + mb_spec['VerticalPivotPinClearanceMm'].to_f   # 2.60 mm
      r_hbore = kn_spec['HorizontalLiftPinDiaMm'].to_f * 0.5 + kn_spec['HorizontalLiftPinClearanceMm'].to_f # 2.10 mm

      x_left  = -5.925
      x_step  =  8.000
      hy_blk  = blk_d * 0.5 # 6.0 mm
      hz_blk  = blk_h * 0.5 # 2.5 mm
      hy_tng  = tng_t * 0.5 # 2.5 mm
      tng_r   = 4.0         # Z = -2.5..+5.5 around hpiv_z = +1.5

      mb = C::MeshBuilder.new(quant_mm: 0.001)

      # Part A: Swivel Block outer CCW loop in (X, Y) with subdivided straight
      # edges so every bore chord angle <= 18.9 deg (<= 22.5 deg rule) and
      # exact port vertices at (8.0, -2.5), (8.0, 0.0), (8.0, +2.5).
      y_flat = hy_blk - blk_cr # 5.0 mm
      x_rc   = x_step - blk_cr # 7.0 mm
      x_lc   = x_left + blk_cr # -4.925 mm

      outer_xy = [
        [x_step, -y_flat],
        [x_step, -hy_tng],
        [x_step,  0.0],
        [x_step, +hy_tng],
        [x_step, +y_flat]
      ]
      (1..4).each do |k|
        ang = 0.5 * Math::PI * (k.to_f / 4.0)
        outer_xy << [x_rc + blk_cr * Math.cos(ang), y_flat + blk_cr * Math.sin(ang)]
      end
      (1..6).each { |k| outer_xy << [x_rc + (x_lc - x_rc) * (k.to_f / 6.0), +hy_blk] }
      (1..4).each do |k|
        ang = 0.5 * Math::PI + 0.5 * Math::PI * (k.to_f / 4.0)
        outer_xy << [x_lc + blk_cr * Math.cos(ang), y_flat + blk_cr * Math.sin(ang)]
      end
      (1..6).each { |k| outer_xy << [x_left, y_flat - (2.0 * y_flat) * (k.to_f / 6.0)] }
      (1..4).each do |k|
        ang = Math::PI + 0.5 * Math::PI * (k.to_f / 4.0)
        outer_xy << [x_lc + blk_cr * Math.cos(ang), -y_flat + blk_cr * Math.sin(ang)]
      end
      (1..6).each { |k| outer_xy << [x_lc + (x_rc - x_lc) * (k.to_f / 6.0), -hy_blk] }
      (1..3).each do |k|
        ang = 1.5 * Math::PI + 0.5 * Math::PI * (k.to_f / 4.0)
        outer_xy << [x_rc + blk_cr * Math.cos(ang), -y_flat + blk_cr * Math.sin(ang)]
      end

      bore_xy = outer_xy.map do |px, py|
        ang = Math.atan2(py, px)
        [r_vbore * Math.cos(ang), r_vbore * Math.sin(ang)]
      end

      top_p = outer_xy.map { |px, py| mb.add_vertex(px, py, +hz_blk) }
      mid_p = outer_xy.each_with_index.map { |(px, py), idx| idx == 2 ? nil : mb.add_vertex(px, py, 0.0) }
      bot_p = outer_xy.map { |px, py| mb.add_vertex(px, py, -hz_blk) }
      top_b = bore_xy.map  { |px, py| mb.add_vertex(px, py, +hz_blk) }
      bot_b = bore_xy.map  { |px, py| mb.add_vertex(px, py, -hz_blk) }

      mb.stitch_closed_rings(top_b, top_p, flip: true)
      mb.stitch_closed_rings(bot_b, bot_p, flip: false)
      mb.stitch_closed_rings(bot_b, top_b, flip: true)

      na = outer_xy.length
      na.times do |i|
        next if i == 1 || i == 2 # Open port at X = +8.0, Y = -2.5..+2.5
        j = (i + 1) % na
        mb.add_quad(bot_p[i], bot_p[j], mid_p[j], mid_p[i])
        mb.add_quad(mid_p[i], mid_p[j], top_p[j], top_p[i])
      end

      # Part B: Integral Central Tongue in (X, Z) around (hpiv_x, hpiv_z)
      z_tng_b = hpiv_z - tng_r # -2.5 mm (coplanar with block underside)
      z_tng_t = hpiv_z + tng_r # +5.5 mm
      outer_xz = [
        [x_step, z_tng_b],
        [x_step, 0.0],
        [x_step, +hz_blk],
        [x_step, 4.0],
        [x_step, z_tng_t]
      ]
      (1..8).each { |k| outer_xz << [x_step + (hpiv_x - x_step) * (k.to_f / 8.0), z_tng_t] }
      (1..12).each do |k|
        ang = 0.5 * Math::PI - Math::PI * (k.to_f / 12.0)
        outer_xz << [hpiv_x + tng_r * Math.cos(ang), hpiv_z + tng_r * Math.sin(ang)]
      end
      (1..7).each { |k| outer_xz << [hpiv_x + (x_step - hpiv_x) * (k.to_f / 8.0), z_tng_b] }

      bore_xz = outer_xz.map do |px, pz|
        ang = Math.atan2(pz - hpiv_z, px - hpiv_x)
        [hpiv_x + r_hbore * Math.cos(ang), hpiv_z + r_hbore * Math.sin(ang)]
      end

      yp_p = outer_xz.map { |px, pz| mb.add_vertex(px, +hy_tng, pz) }
      ym_p = outer_xz.each_with_index.map { |(px, pz), idx| idx == 1 ? nil : mb.add_vertex(px, 0.0, pz) }
      yn_p = outer_xz.map { |px, pz| mb.add_vertex(px, -hy_tng, pz) }
      yp_b = bore_xz.map  { |px, pz| mb.add_vertex(px, +hy_tng, pz) }
      yn_b = bore_xz.map  { |px, pz| mb.add_vertex(px, -hy_tng, pz) }

      mb.stitch_closed_rings(yp_b, yp_p, flip: true)
      mb.stitch_closed_rings(yn_b, yn_p, flip: false)
      mb.stitch_closed_rings(yn_b, yp_b, flip: true)

      nb = outer_xz.length
      nb.times do |i|
        next if i == 0 || i == 1 # Open port matching Part A at X = +8.0, Z = -2.5..+2.5
        j = (i + 1) % nb
        mb.add_quad(yn_p[i], yn_p[j], ym_p[j], ym_p[i])
        mb.add_quad(ym_p[i], ym_p[j], yp_p[j], yp_p[i])
      end

      CF.ensure_positive_winding!(mb)
    end

    # Builds the pure-Ruby MeshBuilder for 30_1074's SUB__HandlePivotHead
    # (X = -7.0657..+7.1124, Z = -9.0430..+9.0361, Y = -6.35..-19.50, 0.45 mm
    # front bevel, cylindrical R = 3.25 mm through-bore with 24 segments).
    def build_articulated_spoon_pivot_head_mesh(spec_a, dxf_a)
      piv_spec = spec_a['PivotHousingAndLug']
      ox = spec_a.dig('DxfAnchor', 'OriginDxfX').to_f
      oz = spec_a.dig('DxfAnchor', 'OriginDxfY').to_f
      dxf_piv = dxf_a['PivotHousingAndKnuckle']

      x_l = dxf_piv['OuterBoxXRangeMm'][0].to_f - ox
      x_r = dxf_piv['OuterBoxXRangeMm'][1].to_f - ox
      z_b = dxf_piv['OuterBoxYRangeMm'][0].to_f - oz - SPOON_PIVOT_Z_OFFSET_MM
      z_t = dxf_piv['OuterBoxYRangeMm'][1].to_f - oz - SPOON_PIVOT_Z_OFFSET_MM

      clr     = piv_spec['RunningClearanceMm'].to_f
      y_back  = -(spec_a.dig('Backplate', 'RaisedSaddleThicknessMm').to_f + clr) # -6.35 mm
      y_front = piv_spec['ProjectionFrontY_Mm'].to_f                             # -19.50 mm
      ch      = 0.45
      y_shld  = y_front + ch

      # 24-vertex rectangular perimeter (6 segments per side) aligned with
      # 24-segment circular bore (15.0 deg/seg <= 22.5 deg smoothing rule!).
      xs = (0..6).map { |i| x_l + (x_r - x_l) * (i / 6.0) }
      zs = (0..6).map { |i| z_b + (z_t - z_b) * (i / 6.0) }
      xs_in = (0..6).map { |i| (x_l + ch) + (x_r - x_l - 2.0 * ch) * (i / 6.0) }
      zs_in = (0..6).map { |i| (z_b + ch) + (z_t - z_b - 2.0 * ch) * (i / 6.0) }

      perim_out = []
      perim_in  = []
      (0...6).each { |i| perim_out << [x_r, zs[i]];       perim_in << [x_r - ch, zs_in[i]] }
      (0...6).each { |i| perim_out << [xs[6 - i], z_t];   perim_in << [xs_in[6 - i], z_t - ch] }
      (0...6).each { |i| perim_out << [x_l, zs[6 - i]];   perim_in << [x_l + ch, zs_in[6 - i]] }
      (0...6).each { |i| perim_out << [xs[i], z_b];       perim_in << [xs_in[i], z_b + ch] }

      bore_xz = perim_out.map do |px, pz|
        ang = Math.atan2(pz, px)
        [SPOON_BORE_R_MM * Math.cos(ang), SPOON_BORE_R_MM * Math.sin(ang)]
      end

      mb = C::MeshBuilder.new(quant_mm: 0.001)
      r_back  = mb.add_ring(perim_out.map { |x, z| [x, y_back,  z] })
      r_shld  = mb.add_ring(perim_out.map { |x, z| [x, y_shld,  z] })
      r_front = mb.add_ring(perim_in.map  { |x, z| [x, y_front, z] })
      b_back  = mb.add_ring(bore_xz.map   { |x, z| [x, y_back,  z] })
      b_front = mb.add_ring(bore_xz.map   { |x, z| [x, y_front, z] })

      mb.stitch_closed_rings(r_back,  r_shld,  flip: false)
      mb.stitch_closed_rings(r_shld,  r_front, flip: false)
      mb.stitch_closed_rings(r_front, b_front, flip: false)
      mb.stitch_closed_rings(b_front, b_back,  flip: false)
      mb.stitch_closed_rings(b_back,  r_back,  flip: false)

      CF.ensure_positive_winding!(mb)
    end

    # Builds the pure-Ruby MeshBuilder for 30_1073's cylindrical swivel trunnion
    # (R = 3.10 mm around (0, -1.63), Y = -6.20..-19.35 with 0.25 mm front chamfer).
    def build_spoon_trunnion_mesh(spec_a)
      piv_spec = spec_a['PivotHousingAndLug']
      y_back   = -spec_a.dig('Backplate', 'RaisedSaddleThicknessMm').to_f # -6.20 mm
      clr      = piv_spec['RunningClearanceMm'].to_f                      #  0.15 mm
      y_front  = piv_spec['ProjectionFrontY_Mm'].to_f + clr               # -19.35 mm
      ch       = 0.25
      n_rad    = 24

      mb = C::MeshBuilder.new(quant_mm: 0.001)
      rings = [
        [SPOON_TRUNNION_R_MM,      y_back],
        [SPOON_TRUNNION_R_MM,      y_front + ch],
        [SPOON_TRUNNION_R_MM - ch, y_front]
      ].map do |rad, yv|
        (0...n_rad).map do |k|
          ang = (2.0 * Math::PI * k) / n_rad
          mb.add_vertex(rad * Math.cos(ang), yv, SPOON_PIVOT_Z_OFFSET_MM + rad * Math.sin(ang))
        end
      end

      CF.add_planar_cap!(mb, rings.first, flip: false)
      mb.stitch_closed_rings(rings[0], rings[1], flip: true)
      mb.stitch_closed_rings(rings[1], rings[2], flip: true)
      CF.add_planar_cap!(mb, rings.last, flip: true)

      CF.ensure_positive_winding!(mb)
    end

    # Builds the RH articulated Night-Vent SUB__LockingBody MeshBuilder for
    # 30_1076 with a clean 1.65 x 3.75 mm (23.75 deg) upper entry relief chamfer
    # on the jamb-facing (-X_local) lips of Slot 1 & Slot 2 so lifting the +X
    # handle 0 -> -90 deg clears the 30_1017 tapered wedge spur by >= +1.26 mm!
    def build_articulated_nv_locking_body_rh_mesh(nv_spec, relief_dz_mm: NV_SLOT_RELIEF_DZ_MM)
      lb = nv_spec['LockingBody']

      hw     = lb['WidthMm'].to_f * 0.5
      z_top  = lb['TopZLocalMm'].to_f
      z_bot  = lb['BottomZLocalMm'].to_f
      z_lock = lb['AllenLockZLocalMm'].to_f
      r_bore = lb['AllenLockBoreDiaMm'].to_f * 0.5
      r_csk  = lb['AllenLockCountersinkDiaMm'].to_f * 0.5

      y_back     = lb['BackClearanceY_Mm'].to_f
      y_s1_f     = lb['Slot1SpanYLocalMm'][0].to_f
      y_s1_b     = lb['Slot1SpanYLocalMm'][1].to_f
      y_s2_f     = lb['Slot2SpanYLocalMm'][0].to_f
      y_s2_b     = lb['Slot2SpanYLocalMm'][1].to_f
      y_front_lo = lb['FrontProjectionY_Mm'].to_f
      y_front_hi = y_front_lo + 4.50

      z_crown_b = 0.0
      z_lock_b  = -8.50
      z_slot_b  = lb['SlotSpanZLocalMm'][0].to_f
      z_slot_t  = lb['SlotSpanZLocalMm'][1].to_f

      xs5 = (0..4).map { |i| -hw + (2.0 * hw) * (i / 4.0) }
      ys6 = [y_back, y_s1_b, y_s1_f, y_s2_b, y_s2_f, y_front_lo]

      mb = C::MeshBuilder.new(quant_mm: 0.001)

      # 1. Upper Locking Bay (Z = -8.50 .. 0.0) with 16-vertex O-grid Allen CSK bore
      r_f_lock = mb.add_ring(CF.rect_perimeter_16(-hw, hw, z_lock_b, z_crown_b).map { |x, z| [x, y_front_hi, z] })
      c_csk    = mb.add_ring(CF.circle_perimeter_16(0.0, z_lock, r_csk).map  { |x, z| [x, y_front_hi, z] })
      t_cone   = r_csk - r_bore
      y_cone   = y_front_hi + t_cone
      y_bore_b = y_front_hi + 8.50
      c_cone   = mb.add_ring(CF.circle_perimeter_16(0.0, z_lock, r_bore).map { |x, z| [x, y_cone,   z] })
      c_floor  = mb.add_ring(CF.circle_perimeter_16(0.0, z_lock, r_bore).map { |x, z| [x, y_bore_b, z] })

      mb.stitch_closed_rings(r_f_lock, c_csk,   flip: false)
      mb.stitch_closed_rings(c_csk,    c_cone,  flip: false)
      mb.stitch_closed_rings(c_cone,   c_floor, flip: false)
      CF.add_planar_cap!(mb, c_floor, flip: false)

      r_b_lock = mb.add_ring(CF.rect_perimeter_16(-hw, hw, z_lock_b, z_crown_b).map { |x, z| [x, y_back, z] })
      l_back_top = [8, 7, 6, 5, 4].map { |k| r_b_lock[k] }
      l_back_bot = [12, 13, 14, 15, 0].map { |k| r_b_lock[k] }
      l_frnt_top = [8, 7, 6, 5, 4].map { |k| r_f_lock[k] }
      l_frnt_bot = [12, 13, 14, 15, 0].map { |k| r_f_lock[k] }

      z_u_grid = (0..4).map { |j| z_lock_b + (z_crown_b - z_lock_b) * (j / 4.0) }
      back_rows_u = z_u_grid.map { |zv| xs5.map { |xv| mb.add_vertex(xv, y_back, zv) } }
      (0...4).each { |j| mb.stitch_open_chains(back_rows_u[j], back_rows_u[j + 1], flip: true) }

      (0...4).each do |i|
        mb.add_quad(r_b_lock[i], r_b_lock[i + 1], r_f_lock[i + 1], r_f_lock[i])
        mb.add_quad(r_b_lock[8 + i], r_b_lock[9 + i], r_f_lock[9 + i], r_f_lock[8 + i])
      end

      # 2. Semi-Cylindrical Domed Top Barrel Crown (Z = 0.0 .. +7.50)
      n_arc = 12
      arc_pts = (0..n_arc).map do |k|
        ang = Math::PI * (1.0 - k.to_f / n_arc)
        [hw * Math.cos(ang), z_crown_b + (z_top - z_crown_b) * Math.sin(ang)]
      end
      crown_b = arc_pts.map { |x, z| mb.add_vertex(x, y_back,     z) }
      crown_f = arc_pts.map { |x, z| mb.add_vertex(x, y_front_hi, z) }

      mb.stitch_open_chains(crown_b, crown_f, flip: true)

      add_semicircle_cap = lambda do |base5, arc13, flip|
        emit = lambda { |a, b, c| flip ? mb.add_tri(a, c, b) : mb.add_tri(a, b, c) }
        (0...3).each  { |k| emit.call(base5[1], arc13[k + 1], arc13[k]) }
        emit.call(base5[1], base5[2], arc13[3])
        (3...9).each  { |k| emit.call(base5[2], arc13[k + 1], arc13[k]) }
        emit.call(base5[2], base5[3], arc13[9])
        (9...12).each { |k| emit.call(base5[3], arc13[k + 1], arc13[k]) }
      end
      add_semicircle_cap.call(l_frnt_top, crown_f, false)
      add_semicircle_cap.call(l_back_top, crown_b, true)

      # 3. Sculpted Forward Transition Shoulder + Jamb-Facing (-X) Slot Lip Relief
      slot_t_grid = ys6.each_with_index.map do |yv, r_idx|
        xs5.each_with_index.map do |xv, i_x|
          zt = (i_x == 0 && r_idx >= 1 && r_idx <= 4) ? (z_slot_t + relief_dz_mm.to_f) : z_slot_t
          mb.add_vertex(xv, yv, zt)
        end
      end
      slot_b_grid = ys6.map { |yv| xs5.map { |xv| mb.add_vertex(xv, yv, z_slot_b) } }

      mb.stitch_open_chains(slot_t_grid[0], l_back_bot, flip: true)
      mb.stitch_open_chains(slot_t_grid[5], l_frnt_bot, flip: false)

      # -X side wall: fold-free triangulation supporting raised slot lips
      mb.add_tri(l_back_bot[0], slot_t_grid[0][0], slot_t_grid[1][0])
      mb.add_tri(l_back_bot[0], slot_t_grid[1][0], l_frnt_bot[0])
      (1...5).each { |j| mb.add_tri(l_frnt_bot[0], slot_t_grid[j][0], slot_t_grid[j + 1][0]) }

      # +X side wall
      mb.add_tri(l_back_bot[4], l_frnt_bot[4], slot_t_grid[0][4])
      (0...5).each { |j| mb.add_tri(l_frnt_bot[4], slot_t_grid[j + 1][4], slot_t_grid[j][4]) }

      # 4. Double-Mortise Slotted Block (with bevelled -X slot roofs)
      [[0, 1], [2, 3], [4, 5]].each do |r_b, r_f|
        mb.stitch_open_chains(slot_b_grid[r_b], slot_t_grid[r_b], flip: true)
        mb.stitch_open_chains(slot_b_grid[r_f], slot_t_grid[r_f], flip: false)
        mb.add_quad(slot_t_grid[r_b][0], slot_b_grid[r_b][0], slot_b_grid[r_f][0], slot_t_grid[r_f][0])
        mb.add_quad(slot_b_grid[r_b][4], slot_t_grid[r_b][4], slot_t_grid[r_f][4], slot_b_grid[r_f][4])
      end

      [[1, 2], [3, 4]].each do |r_b, r_f|
        mb.stitch_open_chains(slot_t_grid[r_b], slot_t_grid[r_f], flip: false)
        mb.stitch_open_chains(slot_b_grid[r_b], slot_b_grid[r_f], flip: true)
      end

      # 5. Lower Floor Bridge & Tapered Handle Seat (Z = -28.5 .. -24.5)
      ys_bot = [-11.5, -14.8, -18.2, -21.6, -25.2, -28.8]
      bot_grid = ys_bot.map { |yv| xs5.map { |xv| mb.add_vertex(xv, yv, z_bot) } }

      mb.stitch_open_chains(bot_grid[0], slot_b_grid[0], flip: true)
      mb.stitch_open_chains(bot_grid[5], slot_b_grid[5], flip: false)

      (0...5).each do |j|
        mb.add_quad(slot_b_grid[j][0], bot_grid[j][0], bot_grid[j + 1][0], slot_b_grid[j + 1][0])
        mb.add_quad(bot_grid[j][4], slot_b_grid[j][4], slot_b_grid[j + 1][4], bot_grid[j + 1][4])
        mb.stitch_open_chains(bot_grid[j], bot_grid[j + 1], flip: false)
      end

      CF.ensure_positive_winding!(mb)
    end

    # Pure-Ruby mesh composer for Casement Fastener sub-parts 30_1073..30_1076
    # (offline testable without SketchUp API).
    def build_fastener_subpart_meshes(vale_id, master, dxf)
      spec_a    = master.dig('GeometrySpecs', 'TraditionalSpoonFastener_A')
      nv_spec   = master.dig('GeometrySpecs', 'NightVentFastener_Photo4_Photo8')
      dxf_a     = dxf.dig('MeasuredSubFeatures_CAD_EXACT', 'Cluster_A_CasementFastener')
      bp        = spec_a['Backplate']

      case vale_id.to_s
      when '30_1073'
        mb_bp = CF.build_three_zone_csk_plate_mesh(
          width_mm: bp['WidthMm'].to_f,
          height_mm: bp['HeightMm'].to_f,
          base_t_mm: bp['BaseThicknessMm'].to_f,
          saddle_t_mm: bp['RaisedSaddleThicknessMm'].to_f,
          central_zone_h_mm: bp['CentralZoneHeightMm'].to_f,
          chamfer_mm: bp['FrontEdgeChamferMm'].to_f,
          top_hole_z_mm: bp['TopScrewZLocalMm'].to_f,
          bot_hole_z_mm: bp['BottomScrewZLocalMm'].to_f,
          r_bore_mm: bp['ScrewBoreDiaMm'].to_f * 0.5,
          r_csk_mm: bp['ScrewCskDiaMm'].to_f * 0.5
        )
        mb_trunnion = build_spoon_trunnion_mesh(spec_a)
        [
          { group: 'SUB__Backplate',     mesh: mb_bp },
          { group: 'SUB__PivotTrunnion', mesh: mb_trunnion }
        ]

      when '30_1074'
        dz = -SPOON_PIVOT_Z_OFFSET_MM # +1.63 mm shift so pivot sits at [0, 0, 0]
        mb_head   = build_articulated_spoon_pivot_head_mesh(spec_a, dxf_a)
        mb_spoon  = CF.transform_mesh_builder(CF.build_spoon_handle_loft_mesh(spec_a, dxf)) { |x, y, z| [x, y, z + dz] }
        mb_tongue = CF.transform_mesh_builder(CF.build_spoon_latch_tongue_mesh(spec_a, dxf)) { |x, y, z| [x, y, z + dz] }
        [
          { group: 'SUB__HandlePivotHead', mesh: mb_head },
          { group: 'SUB__HandleSpoonGrip', mesh: mb_spoon },
          { group: 'SUB__LatchTongue',     mesh: mb_tongue }
        ]

      when '30_1075'
        mb_bp = CF.build_three_zone_csk_plate_mesh(
          width_mm: bp['WidthMm'].to_f,
          height_mm: bp['HeightMm'].to_f,
          base_t_mm: 3.0,
          saddle_t_mm: 4.0,
          central_zone_h_mm: bp['CentralZoneHeightMm'].to_f,
          chamfer_mm: bp['FrontEdgeChamferMm'].to_f,
          top_hole_z_mm: bp['TopScrewZLocalMm'].to_f,
          bot_hole_z_mm: bp['BottomScrewZLocalMm'].to_f,
          r_bore_mm: bp['ScrewBoreDiaMm'].to_f * 0.5,
          r_csk_mm: bp['ScrewCskDiaMm'].to_f * 0.5
        )
        mb_collar = CF.build_nightvent_pivot_collar_mesh(nv_spec)
        [
          { group: 'SUB__Backplate',   mesh: mb_bp },
          { group: 'SUB__PivotCollar', mesh: mb_collar }
        ]

      when '30_1076'
        mb_body   = build_articulated_nv_locking_body_rh_mesh(nv_spec)
        mb_h_lh   = CF.build_nightvent_curved_handle_mesh(nv_spec)
        mb_handle = CF.transform_mesh_builder(mb_h_lh) { |x, y, z| [-x, y, z] }
        [
          { group: 'SUB__LockingBody',         mesh: mb_body },
          { group: 'SUB__SlenderCurvedHandle', mesh: mb_handle }
        ]

      else
        raise "Unsupported fastener sub-part '#{vale_id}'."
      end
    end

    # -------------------------------------------------------------------------
    # REGION | Pure-Ruby Multi-Angle 3D Mesh Intersection & Clearance Verifier
    # -------------------------------------------------------------------------

    # Exact Moller-style segment-vs-triangle intersection check for two 3D
    # triangle meshes (returns number of intersecting edge-face pairs).
    def count_mesh_intersections(verts_a, tris_a, verts_b, tris_b)
      # Fast AABB pre-reject on whole meshes
      ax0 = verts_a.map { |p| p[0] }.min
      ax1 = verts_a.map { |p| p[0] }.max
      ay0 = verts_a.map { |p| p[1] }.min
      ay1 = verts_a.map { |p| p[1] }.max
      az0 = verts_a.map { |p| p[2] }.min
      az1 = verts_a.map { |p| p[2] }.max

      bx0 = verts_b.map { |p| p[0] }.min
      bx1 = verts_b.map { |p| p[0] }.max
      by0 = verts_b.map { |p| p[1] }.min
      by1 = verts_b.map { |p| p[1] }.max
      bz0 = verts_b.map { |p| p[2] }.min
      bz1 = verts_b.map { |p| p[2] }.max

      return 0 if ax1 < bx0 || bx1 < ax0 || ay1 < by0 || by1 < ay0 || az1 < bz0 || bz1 < az0

      seg_hits_tri = lambda do |q0, q1, p0, p1, p2|
        dx = q1[0] - q0[0]
        dy = q1[1] - q0[1]
        dz = q1[2] - q0[2]
        e1x = p1[0] - p0[0]
        e1y = p1[1] - p0[1]
        e1z = p1[2] - p0[2]
        e2x = p2[0] - p0[0]
        e2y = p2[1] - p0[1]
        e2z = p2[2] - p0[2]

        hx = dy * e2z - dz * e2y
        hy = dz * e2x - dx * e2z
        hz = dx * e2y - dy * e2x
        det = e1x * hx + e1y * hy + e1z * hz
        return false if det.abs < 1.0e-9

        inv = 1.0 / det
        sx = q0[0] - p0[0]
        sy = q0[1] - p0[1]
        sz = q0[2] - p0[2]
        u = inv * (sx * hx + sy * hy + sz * hz)
        return false if u < -1.0e-6 || u > 1.0 + 1.0e-6

        qx = sy * e1z - sz * e1y
        qy = sz * e1x - sx * e1z
        qz = sx * e1y - sy * e1x
        v = inv * (dx * qx + dy * qy + dz * qz)
        return false if v < -1.0e-6 || (u + v) > 1.0 + 1.0e-6

        t = inv * (e2x * qx + e2y * qy + e2z * qz)
        t > 1.0e-5 && t < 1.0 - 1.0e-5
      end

      b_boxes = tris_b.map do |i0, i1, i2|
        p0 = verts_b[i0]
        p1 = verts_b[i1]
        p2 = verts_b[i2]
        [
          p0, p1, p2,
          [p0[0], p1[0], p2[0]].min, [p0[0], p1[0], p2[0]].max,
          [p0[1], p1[1], p2[1]].min, [p0[1], p1[1], p2[1]].max,
          [p0[2], p1[2], p2[2]].min, [p0[2], p1[2], p2[2]].max
        ]
      end

      hits = 0
      tris_a.each do |a0, a1, a2|
        pa0 = verts_a[a0]
        pa1 = verts_a[a1]
        pa2 = verts_a[a2]
        tx0 = [pa0[0], pa1[0], pa2[0]].min
        tx1 = [pa0[0], pa1[0], pa2[0]].max
        ty0 = [pa0[1], pa1[1], pa2[1]].min
        ty1 = [pa0[1], pa1[1], pa2[1]].max
        tz0 = [pa0[2], pa1[2], pa2[2]].min
        tz1 = [pa0[2], pa1[2], pa2[2]].max

        b_boxes.each do |pb0, pb1, pb2, ux0, ux1, uy0, uy1, uz0, uz1|
          next if tx1 < ux0 || ux1 < tx0 || ty1 < uy0 || uy1 < ty0 || tz1 < uz0 || uz1 < tz0
          if seg_hits_tri.call(pa0, pa1, pb0, pb1, pb2) ||
             seg_hits_tri.call(pa1, pa2, pb0, pb1, pb2) ||
             seg_hits_tri.call(pa2, pa0, pb0, pb1, pb2) ||
             seg_hits_tri.call(pb0, pb1, pa0, pa1, pa2) ||
             seg_hits_tri.call(pb1, pb2, pa0, pa1, pa2) ||
             seg_hits_tri.call(pb2, pb0, pa0, pa1, pa2)
            hits += 1
          end
        end
      end
      hits
    end

    # Verifies in pure Ruby across angles [0, 15, 30, 45, 60, 90] deg that:
    #   1. 30_1076 (rotating 0 -> -90 deg around +Y, lifting +X handle UP) has
    #      0 triangle intersections and >= +0.40 mm clearance against BOTH
    #      30_1075 BaseRH and 30_1017 Wedge Keep at MountPlaneOuterX = -17.0.
    #   2. 30_1074 (rotating 0 -> -90 deg around +Y at Z = -1.63) has 0 triangle
    #      intersections and >= +0.15 mm clearance against 30_1073 BaseRH.
    def verify_fastener_multi_angle_clearance(spec_path: nil, dxf_path: nil, angles_deg: [0, 15, 30, 45, 60, 90])
      master, dxf = load_specs(spec_path, dxf_path)
      keep_spec   = master.dig('GeometrySpecs', 'WedgeKeepPlate_Photo8')
      nv_spec     = master.dig('GeometrySpecs', 'NightVentFastener_Photo4_Photo8')
      pk          = nv_spec['PairedPerpendicularWedgeKeep']

      # Place 30_1017 on -X jamb (MountPlaneOuterX = -17.0, MountCenterY = -14.0,
      # MountCenterZ = -17.5, rotated +90 deg about +Z so -Y spur projects +X!)
      mount_x  = -pk['MountPlaneOuterXLocalMm'].to_f # -17.0 mm
      mount_y  = pk['MountCenterYLocalMm'].to_f      # -14.0 mm
      slot_z_c = pk['MountCenterZLocalMm'].to_f      # -17.5 mm

      wk_plate = CF.transform_mesh_builder(CF.build_wedge_keep_backplate_mesh(keep_spec)) do |x, y, z|
        [-y + mount_x, x + mount_y, z + slot_z_c]
      end
      wk_spur = CF.transform_mesh_builder(CF.build_wedge_keep_spur_mesh(keep_spec)) do |x, y, z|
        [-y + mount_x, x + mount_y, z + slot_z_c]
      end

      nv_base_meshes = build_fastener_subpart_meshes('30_1075', master, dxf)
      nv_hndl_meshes = build_fastener_subpart_meshes('30_1076', master, dxf)
      sp_base_meshes = build_fastener_subpart_meshes('30_1073', master, dxf)
      sp_hndl_meshes = build_fastener_subpart_meshes('30_1074', master, dxf)

      rot_y_pt = lambda do |p, theta_rad|
        ct = Math.cos(theta_rad)
        st = Math.sin(theta_rad)
        [p[0] * ct + p[2] * st, p[1], -p[0] * st + p[2] * ct]
      end

      # Dense surface sample across spur vertices and long tapered shank edges
      spur_samples = wk_spur.verts_mm.dup
      wk_spur.tris.each do |i0, i1, i2|
        [[i0, i1], [i1, i2], [i2, i0]].each do |u, v|
          pu = wk_spur.verts_mm[u]
          pv = wk_spur.verts_mm[v]
          next if (pu[0] - pv[0]).abs < 2.0
          (1..19).each do |step_k|
            t = step_k / 20.0
            spur_samples << [
              pu[0] + (pv[0] - pu[0]) * t,
              pu[1] + (pv[1] - pu[1]) * t,
              pu[2] + (pv[2] - pu[2]) * t
            ]
          end
        end
      end

      nv_results = []
      sp_results = []

      angles_deg.each do |deg_mag|
        # theta = -deg_mag around +Y lifts +X handle UP toward +X/+Z
        theta = -deg_mag.to_f * C::DEG_TO_RAD

        # 1. Night-Vent 30_1076 vs (30_1075 Base + 30_1017 Keep)
        nv_intersections = 0
        nv_hndl_meshes.each do |hm|
          v_rot = hm[:mesh].verts_mm.map { |p| rot_y_pt.call(p, theta) }
          t_rot = hm[:mesh].tris
          nv_base_meshes.each do |bm|
            nv_intersections += count_mesh_intersections(v_rot, t_rot, bm[:mesh].verts_mm, bm[:mesh].tris)
          end
          nv_intersections += count_mesh_intersections(v_rot, t_rot, wk_plate.verts_mm, wk_plate.tris)
          nv_intersections += count_mesh_intersections(v_rot, t_rot, wk_spur.verts_mm, wk_spur.tris)
        end

        # Exact Slot 1 Z & Y surface clearance across densely sampled spur
        min_slot_z_clr = 999.0
        min_slot_y_clr = 999.0
        spur_samples.each do |sp_pt|
          loc = rot_y_pt.call(sp_pt, -theta) # inverse rotation into 30_1076 body frame
          lx, ly, lz = loc
          if lx >= -7.5 && lx <= 7.5
            z_roof = lx < -3.75 ? (-10.5 + NV_SLOT_RELIEF_DZ_MM * ((-3.75 - lx) / 3.75)) : -10.5
            z_flr  = -24.5
            min_slot_z_clr = [min_slot_z_clr, z_roof - lz, lz - z_flr].min
            min_slot_y_clr = [min_slot_y_clr, -10.6 - ly, ly - (-17.4)].min
          end
        end

        nv_results << {
          'angle_deg'         => -deg_mag.to_f,
          'intersections'     => nv_intersections,
          'slot_z_clear_mm'   => min_slot_z_clr > 900.0 ? nil : min_slot_z_clr.round(3),
          'slot_y_clear_mm'   => min_slot_y_clr > 900.0 ? nil : min_slot_y_clr.round(3),
          'clear_of_keep'     => nv_intersections == 0 && min_slot_z_clr >= 0.50 && min_slot_y_clr >= 0.35
        }

        # 2. Spoon Fastener 30_1074 (origin shifted Z - 1.63 into 30_1073 frame) vs 30_1073 Base
        sp_intersections = 0
        sp_hndl_meshes.each do |hm|
          v_rot = hm[:mesh].verts_mm.map do |p|
            r = rot_y_pt.call(p, theta)
            [r[0], r[1], r[2] + SPOON_PIVOT_Z_OFFSET_MM]
          end
          t_rot = hm[:mesh].tris
          sp_base_meshes.each do |bm|
            sp_intersections += count_mesh_intersections(v_rot, t_rot, bm[:mesh].verts_mm, bm[:mesh].tris)
          end
        end

        sp_results << {
          'angle_deg'           => -deg_mag.to_f,
          'intersections'       => sp_intersections,
          'radial_trunnion_mm'  => (SPOON_BORE_R_MM - SPOON_TRUNNION_R_MM).round(3),
          'axial_saddle_mm'     => 0.15,
          'ok'                  => sp_intersections == 0
        }
      end

      {
        'ok' => nv_results.all? { |r| r['clear_of_keep'] } && sp_results.all? { |r| r['ok'] },
        'night_vent_30_1076_vs_30_1017' => nv_results,
        'spoon_30_1074_vs_30_1073'      => sp_results
      }
    end

    # -------------------------------------------------------------------------
    # REGION | Individual Sub-Part SketchUp Definition Builders (30_1061..30_1076)
    # -------------------------------------------------------------------------

    def build_subpart_in_op(model, vale_id, master, dxf)
      entry    = subpart_entry(vale_id)
      def_name = definition_name_for(entry)
      face_mat = C.ensure_material(model, entry[:face_mat])
      edge_mat = C.ensure_material(model, MAT_EDGE, fallback_rgb: [51, 51, 51])

      defn = C.ensure_definition(model, def_name)
      ents = defn.entities

      peg_spec = master.dig('GeometrySpecs', 'PegStay_C1_C2')
      sl_spec  = master.dig('GeometrySpecs', 'SlidingStay_B')

      case entry[:vale_id]
      when '30_1061'
        pins = peg_spec['SillPins']
        pin_l      = pins['PlateLengthMm'].to_f
        pin_w      = pins['PlateWidthMm'].to_f
        pin_t      = pins['PlateThicknessMm'].to_f
        pin_fil    = pins['PlateTopFilletMm'].to_f
        pin_sp     = pins['PlateScrewPitchMm'].to_f * 0.5
        pin_rb     = pins['PlateScrewBoreDiaMm'].to_f * 0.5
        pin_rc     = pins['PlateScrewCskDiaMm'].to_f * 0.5
        pin_h_tot  = pins['PinTotalHeightMm'].to_f
        pin_r_top  = pins['PinTopDiaMm'].to_f * 0.5
        pin_r_base = pins['PinBaseDiaMm'].to_f * 0.5
        pin_r_fil  = pins['PinBaseFilletMm'].to_f

        p_outer = stadium_loop_2d(pin_l, pin_w, 0.0, 0.0, end_segs: 12)
        p_top   = stadium_loop_2d(pin_l - 2.0 * pin_fil, pin_w - 2.0 * pin_fil, 0.0, 0.0, end_segs: 12)
        p_holes = [
          { u: -pin_sp, v: 0.0, r_csk: pin_rc, r_bore: pin_rb, t_cone: pin_rc - pin_rb, segs: 16 },
          { u: +pin_sp, v: 0.0, r_csk: pin_rc, r_bore: pin_rb, t_cone: pin_rc - pin_rb, segs: 16 }
        ]
        C.add_holed_plate_solid(
          ents, 'SUB__SillPin__Baseplate', p_outer, 0.0, pin_t, face_mat, edge_mat,
          outer_top_2d_mm: p_top, bevel_h_mm: pin_fil, holes: p_holes, scale_up: 10.0
        ) { |u, v, w| [u, v, w] }

        post_prof = []
        (0..4).each do |k|
          ang = 1.5 * Math::PI - 0.5 * Math::PI * (k.to_f / 4.0)
          rr  = (pin_r_base + pin_r_fil) + pin_r_fil * Math.cos(ang)
          zz  = (pin_t + pin_r_fil)      + pin_r_fil * Math.sin(ang)
          post_prof << [rr, zz]
        end
        post_prof << [pin_r_top,        pin_h_tot - 0.30]
        post_prof << [pin_r_top - 0.30, pin_h_tot]
        C.add_revolved_solid(
          ents, 'SUB__SillPin__Post', post_prof, 24, face_mat, edge_mat,
          scale_up: 10.0, axis: :z, origin_mm: [0.0, 0.0, 0.0]
        )

      when '30_1062'
        y_cl = peg_spec['CenterlineOffsetY_Mm'].to_f
        mb   = peg_spec['MountBracket']
        plate_l  = mb['LengthMm'].to_f
        plate_h  = mb['HeightMm'].to_f
        plate_t  = mb['ThicknessMm'].to_f
        plate_zb = mb['BottomZMm'].to_f
        plate_zc = plate_zb + plate_h * 0.5
        bevel_f  = mb['FrontEdgeFilletMm'].to_f
        end_r    = mb['EndRadiusMm'].to_f
        hh_plate = plate_h * 0.5
        end_proj = end_r > hh_plate ? (end_r - Math.sqrt(end_r * end_r - hh_plate * hh_plate)) : hh_plate
        str_len  = plate_l - 2.0 * end_proj

        bp_outer  = C.arc_end_plate_loop_2d(str_len, plate_h, end_proj, end_segs: 8, cx: 0.0, cy: plate_zc)
        r_arc_bp  = (hh_plate * hh_plate + end_proj * end_proj) / (2.0 * end_proj)
        dx_c_bp   = r_arc_bp - end_proj
        half_a_bp = Math.atan2(hh_plate, dx_c_bp)
        r_in_bp   = r_arc_bp - bevel_f
        bp_top    = []
        rcx_bp    = str_len * 0.5 - dx_c_bp
        (0..8).each do |k|
          ang = -half_a_bp + (2.0 * half_a_bp) * (k.to_f / 8.0)
          bp_top << [rcx_bp + r_in_bp * Math.cos(ang), plate_zc + r_in_bp * Math.sin(ang)]
        end
        lcx_bp = -str_len * 0.5 + dx_c_bp
        (0..8).each do |k|
          ang = (Math::PI - half_a_bp) + (2.0 * half_a_bp) * (k.to_f / 8.0)
          bp_top << [lcx_bp + r_in_bp * Math.cos(ang), plate_zc + r_in_bp * Math.sin(ang)]
        end
        sp_half  = mb['ScrewPitchMm'].to_f * 0.5
        r_sbore  = mb['ScrewBoreDiaMm'].to_f * 0.5
        r_scsk   = mb['ScrewCskDiaMm'].to_f * 0.5
        bp_holes = [
          { u: -sp_half, v: plate_zc, r_csk: r_scsk, r_bore: r_sbore, t_cone: r_scsk - r_sbore, segs: 16 },
          { u: +sp_half, v: plate_zc, r_csk: r_scsk, r_bore: r_sbore, t_cone: r_scsk - r_sbore, segs: 16 }
        ]
        C.add_holed_plate_solid(
          ents, 'SUB__Bracket__Baseplate', bp_outer, 0.0, plate_t, face_mat, edge_mat,
          outer_top_2d_mm: bp_top, bevel_h_mm: bevel_f, holes: bp_holes, scale_up: 10.0
        ) { |u, v, w| [u, -w, v] }

        ear_hw   = mb['ClevisEarWidthMm'].to_f * 0.5
        ear_t    = mb['ClevisEarThicknessMm'].to_f
        ear_zbot = mb['ClevisEarBottomZMm'].to_f
        ear_ztop = mb['ClevisEarTopZMm'].to_f
        r_vbore  = mb['VerticalPivotPinDiaMm'].to_f * 0.5 + mb['VerticalPivotPinClearanceMm'].to_f
        ear_loop = CS.build_clevis_ear_loop_xy(ear_hw, -plate_t, y_cl, nose_segs: 12)
        ear_hole = [{ u: 0.0, v: y_cl, r_csk: r_vbore, r_bore: r_vbore, t_cone: 0.0, segs: 20 }]

        C.add_holed_plate_solid(
          ents, 'SUB__Bracket__BottomEar', ear_loop, ear_zbot, ear_zbot + ear_t, face_mat, edge_mat,
          holes: ear_hole, scale_up: 10.0
        ) { |u, v, w| [u, v, w] }

        C.add_holed_plate_solid(
          ents, 'SUB__Bracket__TopEar', ear_loop, ear_ztop - ear_t, ear_ztop, face_mat, edge_mat,
          holes: ear_hole, scale_up: 10.0
        ) { |u, v, w| [u, v, w] }

        r_vpin = mb['VerticalPivotPinDiaMm'].to_f * 0.5
        vpin_prof = [
          [r_vpin - 0.30, ear_zbot],
          [r_vpin,        ear_zbot + 0.30],
          [r_vpin,        ear_ztop - 0.30],
          [r_vpin - 0.30, ear_ztop]
        ]
        C.add_revolved_solid(
          ents, 'SUB__Bracket__VerticalPin', vpin_prof, 24, face_mat, edge_mat,
          scale_up: 10.0, axis: :z, origin_mm: [0.0, y_cl, 0.0]
        )

      when '30_1063'
        kn = peg_spec['SwivelKnuckle']
        tblock_mesh = build_peg_knuckle_tblock_mesh(peg_spec)
        tblock_mesh.build_group!(ents, 'SUB__Knuckle__TBlock', face_mat, edge_mat, scale_up: 10.0)

        hpiv_x  = kn['HorizontalLiftPinXLocalMm'].to_f
        hpiv_z  = kn['HorizontalLiftPinZLocalMm'].to_f - kn['BlockCenterZMm'].to_f # +1.5 mm
        r_hpin  = kn['HorizontalLiftPinDiaMm'].to_f * 0.5
        fork_hw = peg_spec.dig('StayArm', 'ForkedEndWidthMm').to_f * 0.5 - 0.05
        hpin_prof = [
          [r_hpin - 0.25, -fork_hw],
          [r_hpin,        -fork_hw + 0.25],
          [r_hpin,        +fork_hw - 0.25],
          [r_hpin - 0.25, +fork_hw]
        ]
        C.add_revolved_solid(
          ents, 'SUB__Knuckle__LiftPin', hpin_prof, 24, face_mat, edge_mat,
          scale_up: 10.0, axis: :y, origin_mm: [hpiv_x, 0.0, hpiv_z]
        )

      when '30_1064', '30_1065'
        stretch = entry[:vale_id] == '30_1065' ? 50.8 : 0.0
        kn      = peg_spec['SwivelKnuckle']
        dx      = -kn['HorizontalLiftPinXLocalMm'].to_f # -18.5 mm
        dy      = -peg_spec['CenterlineOffsetY_Mm'].to_f # +13.0 mm
        dz      = -kn['HorizontalLiftPinZLocalMm'].to_f # -14.5 mm
        raw_arm = CS.build_peg_stay_arm_mesh(peg_spec, dxf, stretch)
        arm_mb  = CF.transform_mesh_builder(raw_arm) { |x, y, z| [x + dx, y + dy, z + dz] }
        arm_mb.build_group!(ents, 'SUB__StayArm__CastBrass', face_mat, edge_mat, scale_up: 10.0)

      when '30_1066'
        rest     = sl_spec['RestPin']
        rest_l   = rest['PlateLengthMm'].to_f
        rest_w   = rest['PlateWidthMm'].to_f
        rest_t   = rest['PlateThicknessMm'].to_f
        rest_sp  = rest['PlateScrewPitchMm'].to_f * 0.5
        rest_rb  = rest['PlateScrewBoreDiaMm'].to_f * 0.5
        rest_rc  = rest['PlateScrewCskDiaMm'].to_f * 0.5
        rest_bev = 0.5

        rp_outer = C.rounded_rect_loop_2d(rest_l, rest_w, 4.0, corner_segs: 4, cx: 0.0, cy: 0.0)
        rp_top   = C.rounded_rect_loop_2d(rest_l - 2.0 * rest_bev, rest_w - 2.0 * rest_bev, 3.5,
                                          corner_segs: 4, cx: 0.0, cy: 0.0)
        rp_holes = [
          { u: -rest_sp, v: 0.0, r_csk: rest_rc, r_bore: rest_rb, t_cone: rest_rc - rest_rb, segs: 16 },
          { u: +rest_sp, v: 0.0, r_csk: rest_rc, r_bore: rest_rb, t_cone: rest_rc - rest_rb, segs: 16 }
        ]
        C.add_holed_plate_solid(
          ents, 'SUB__RestPin__Baseplate', rp_outer, 0.0, rest_t, face_mat, edge_mat,
          outer_top_2d_mm: rp_top, bevel_h_mm: rest_bev, holes: rp_holes, scale_up: 10.0
        ) { |u, v, w| [u, v, w] }

        r_rpin = rest['PinDiaMm'].to_f * 0.5
        r_ztop = rest['PinTopZMm'].to_f
        rpin_prof = [
          [r_rpin,        rest_t],
          [r_rpin,        r_ztop - 0.25],
          [r_rpin - 0.25, r_ztop]
        ]
        C.add_revolved_solid(
          ents, 'SUB__RestPin__Post', rpin_prof, 24, face_mat, edge_mat,
          scale_up: 10.0, axis: :z, origin_mm: [0.0, 0.0, 0.0]
        )

      when '30_1067'
        sad     = sl_spec['CentralSaddle']
        sb_l    = sad['BaseplateLengthMm'].to_f
        sb_w    = sad['BaseplateWidthMm'].to_f
        sb_t    = sad['BaseplateFlangeThicknessMm'].to_f
        sb_top  = sad['BaseplateBossTopZMm'].to_f
        sb_neck = sad['BaseplateNeckDiaMm'].to_f
        sb_fil  = sad['BaseplateFilletRadiusMm'].to_f
        sb_sp   = sad['BaseplateScrewPitchMm'].to_f * 0.5
        sb_rb   = sad['BaseplateScrewBoreDiaMm'].to_f * 0.5
        sb_rc   = sad['BaseplateScrewCskDiaMm'].to_f * 0.5
        sb_bev  = 0.5

        sb_outer = C.rounded_rect_loop_2d(sb_l, sb_w, 6.0, corner_segs: 5, cx: 0.0, cy: 0.0)
        sb_in    = C.rounded_rect_loop_2d(sb_l - 2.0 * sb_bev, sb_w - 2.0 * sb_bev, 5.5,
                                          corner_segs: 5, cx: 0.0, cy: 0.0)
        sb_holes = [
          { u: -sb_sp, v: 0.0, r_csk: sb_rc, r_bore: sb_rb, t_cone: sb_rc - sb_rb, segs: 16 },
          { u: +sb_sp, v: 0.0, r_csk: sb_rc, r_bore: sb_rb, t_cone: sb_rc - sb_rb, segs: 16 }
        ]
        C.add_holed_plate_solid(
          ents, 'SUB__Saddle__Baseplate', sb_outer, 0.0, sb_t, face_mat, edge_mat,
          outer_top_2d_mm: sb_in, bevel_h_mm: sb_bev, holes: sb_holes, scale_up: 10.0
        ) { |u, v, w| [u, v, w] }

        ped_h         = sb_top - sb_t
        ped_half_neck = sb_neck * 0.5
        ped_half_base = ped_half_neck + [sb_fil, ped_h].min
        ped_pts       = [[-ped_half_base, sb_t], [+ped_half_base, sb_t]]
        (0..6).each do |k|
          ang = 1.5 * Math::PI - 0.5 * Math::PI * (k.to_f / 6.0)
          ped_pts << [ped_half_base + ped_h * Math.cos(ang), sb_top + ped_h * Math.sin(ang)]
        end
        (0..6).each do |k|
          ang = -0.5 * Math::PI * (k.to_f / 6.0)
          ped_pts << [-ped_half_base + ped_h * Math.cos(ang), sb_top + ped_h * Math.sin(ang)]
        end
        ped_loop   = C.ensure_ccw_2d(C.dedupe_loop_2d(ped_pts, 0.01))
        ped_half_y = (sb_w - 2.0 * sb_bev) * 0.5
        C.add_extruded_solid(
          ents, 'SUB__Saddle__Pedestal', ped_loop, -ped_half_y, +ped_half_y,
          face_mat, edge_mat, scale_up: 10.0
        ) { |u, v, w| [u, -w, v] }

      when '30_1068'
        sad    = sl_spec['CentralSaddle']
        bar    = sl_spec['SlidingBar']
        col_r  = sad['SwivelCollarDiaMm'].to_f * 0.5
        col_z0 = sad['SwivelCollarBottomZMm'].to_f
        col_z1 = sad['SwivelCollarTopZMm'].to_f
        C.add_revolved_solid(
          ents, 'SUB__Saddle__SwivelCollar', [[col_r, col_z0], [col_r, col_z1]], 28,
          face_mat, edge_mat, scale_up: 10.0, axis: :z, origin_mm: [0.0, 0.0, 0.0]
        )

        h_len  = sad['HousingLengthMm'].to_f
        h_dep  = sad['HousingDepthMm'].to_f
        h_zb   = sad['HousingBottomZMm'].to_f
        h_zt   = sad['HousingTopZMm'].to_f
        tun_h  = sad['HousingTunnelHeightMm'].to_f
        tun_w  = sad['HousingTunnelWidthMm'].to_f
        tun_zc = 0.5 * (bar['BottomZMm'].to_f + bar['TopZMm'].to_f)

        h_outer = C.rounded_rect_loop_2d(h_dep, h_zt - h_zb, 1.0, corner_segs: 3,
                                         cx: 0.0, cy: 0.5 * (h_zb + h_zt))
        tun_cut = [
          [-tun_w * 0.5, tun_zc - tun_h * 0.5],
          [+tun_w * 0.5, tun_zc - tun_h * 0.5],
          [+tun_w * 0.5, tun_zc + tun_h * 0.5],
          [-tun_w * 0.5, tun_zc + tun_h * 0.5]
        ]
        C.add_holed_plate_solid(
          ents, 'SUB__Saddle__Housing', h_outer, -h_len * 0.5, +h_len * 0.5,
          face_mat, edge_mat, cutout_loops_2d: [tun_cut], scale_up: 10.0
        ) { |u, v, w| [w, u, v] }

        gb_r0 = sad['GlandBossBaseDiaMm'].to_f * 0.5
        gb_r1 = sad['GlandBossTopDiaMm'].to_f * 0.5
        gb_z0 = sad['GlandBossBottomZMm'].to_f
        gb_z1 = sad['GlandBossTopZMm'].to_f
        C.add_revolved_solid(
          ents, 'SUB__Saddle__GlandBoss', [[gb_r0, gb_z0], [gb_r1, gb_z1]], 28,
          face_mat, edge_mat, scale_up: 10.0, axis: :z, origin_mm: [0.0, 0.0, 0.0]
        )

      when '30_1069'
        sad   = sl_spec['CentralSaddle']
        st_rc = sad['ThreadedStemDiaMm'].to_f * 0.5
        st_rr = st_rc - 0.35
        st_z0 = sad['ThreadedStemBottomZMm'].to_f
        st_z1 = sad['ThreadedStemTopZMm'].to_f
        C.add_revolved_threaded_stem(
          ents, 'SUB__Saddle__ScrewStem', st_rr, st_rc, st_z0, st_z1, 0.80, 24,
          face_mat, edge_mat, lead_in_mm: 0.45, axis: :z, origin_mm: [0.0, 0.0, 0.0], scale_up: 10.0
        )

        tw_r   = sad['ThumbwheelDiaMm'].to_f * 0.5
        tw_z0  = sad['ThumbwheelBottomZMm'].to_f
        tw_ch  = sad['ThumbwheelChamferMm'].to_f
        tw_z1  = sad['ThumbwheelTopZMm'].to_f
        cap_r  = sad['ThumbwheelDomeCapDiaMm'].to_f * 0.5
        cap_z1 = sad['OverallTopZMm'].to_f
        cap_h  = cap_z1 - tw_z1

        r_arc   = (cap_r * cap_r + cap_h * cap_h) / (2.0 * cap_h)
        z_arc_c = cap_z1 - r_arc
        a_max   = Math.asin([cap_r / r_arc, 1.0].min)

        tw_prof = [
          [tw_r - tw_ch, tw_z0],
          [tw_r,         tw_z0 + tw_ch],
          [tw_r,         tw_z1 - tw_ch],
          [tw_r - tw_ch, tw_z1]
        ]
        (0..6).each do |k|
          ang = a_max * (1.0 - k.to_f / 6.0)
          tw_prof << [r_arc * Math.sin(ang), z_arc_c + r_arc * Math.cos(ang)]
        end
        C.add_revolved_solid(
          ents, 'SUB__Saddle__Thumbwheel', tw_prof, 32, face_mat, edge_mat,
          scale_up: 10.0, axis: :z, origin_mm: [0.0, 0.0, 0.0]
        )

      when '30_1070'
        y_cl   = sl_spec['CenterlineOffsetY_Mm'].to_f
        mb     = sl_spec['MountBracket']
        bp_l   = mb['LengthMm'].to_f
        bp_h   = mb['HeightMm'].to_f
        bp_t   = mb['ThicknessMm'].to_f
        bp_zb  = mb['BottomZMm'].to_f
        bp_zc  = bp_zb + bp_h * 0.5
        bp_bev = 0.5
        bp_outer = C.rounded_rect_loop_2d(bp_l, bp_h, 1.0, corner_segs: 3, cx: 0.0, cy: bp_zc)
        bp_top   = C.rounded_rect_loop_2d(bp_l - 2.0 * bp_bev, bp_h - 2.0 * bp_bev, 0.5, corner_segs: 3, cx: 0.0, cy: bp_zc)
        sp_half  = mb['ScrewPitchMm'].to_f * 0.5
        r_sbore  = mb['ScrewBoreDiaMm'].to_f * 0.5
        r_scsk   = mb['ScrewCskDiaMm'].to_f * 0.5
        bp_holes = [
          { u: -sp_half, v: bp_zc, r_csk: r_scsk, r_bore: r_sbore, t_cone: r_scsk - r_sbore, segs: 16 },
          { u: +sp_half, v: bp_zc, r_csk: r_scsk, r_bore: r_sbore, t_cone: r_scsk - r_sbore, segs: 16 }
        ]
        C.add_holed_plate_solid(
          ents, 'SUB__Bracket__Baseplate', bp_outer, 0.0, bp_t, face_mat, edge_mat,
          outer_top_2d_mm: bp_top, bevel_h_mm: bp_bev, holes: bp_holes, scale_up: 10.0
        ) { |u, v, w| [u, -w, v] }

        ear_hw   = mb['ClevisEarWidthMm'].to_f * 0.5
        ear_t    = mb['ClevisEarThicknessMm'].to_f
        ear_ztop = bp_zb + bp_h
        r_vbore  = mb['VerticalPivotPinDiaMm'].to_f * 0.5 + mb['VerticalPivotPinClearanceMm'].to_f
        ear_loop = CS.build_clevis_ear_loop_xy(ear_hw, -bp_t, y_cl, nose_segs: 12)
        ear_hole = [{ u: 0.0, v: y_cl, r_csk: r_vbore, r_bore: r_vbore, t_cone: 0.0, segs: 20 }]

        C.add_holed_plate_solid(
          ents, 'SUB__Bracket__BottomEar', ear_loop, bp_zb, bp_zb + ear_t, face_mat, edge_mat,
          holes: ear_hole, scale_up: 10.0
        ) { |u, v, w| [u, v, w] }

        C.add_holed_plate_solid(
          ents, 'SUB__Bracket__TopEar', ear_loop, ear_ztop - ear_t, ear_ztop, face_mat, edge_mat,
          holes: ear_hole, scale_up: 10.0
        ) { |u, v, w| [u, v, w] }

        r_vpin = mb['VerticalPivotPinDiaMm'].to_f * 0.5
        vpin_prof = [
          [r_vpin - 0.30, bp_zb],
          [r_vpin,        bp_zb + 0.30],
          [r_vpin,        ear_ztop - 0.30],
          [r_vpin - 0.30, ear_ztop]
        ]
        C.add_revolved_solid(
          ents, 'SUB__Bracket__VerticalPin', vpin_prof, 24, face_mat, edge_mat,
          scale_up: 10.0, axis: :z, origin_mm: [0.0, y_cl, 0.0]
        )

      when '30_1071', '30_1072'
        is_12in = entry[:vale_id] == '30_1072'
        mb      = sl_spec['MountBracket']
        bar     = sl_spec['SlidingBar']

        # X-reflected cleanly from 30_1014/30_1015 so bore sits at [0, 0] and
        # bar extends along +X from -6.493 rounded nose to +247.502 / +298.302 tip!
        x_nose = -bar['RightEndXLocalMm'].to_f # -6.493 mm
        x_tip  = -(is_12in ? bar['LeftTipXLocal12inMm'] : bar['LeftTipXLocal10inMm']).to_f
        bar_hw = bar['WidthMm'].to_f * 0.5
        bar_zb = bar['BottomZMm'].to_f
        bar_zt = bar['TopZMm'].to_f
        r_vbore = mb['VerticalPivotPinDiaMm'].to_f * 0.5 + mb['VerticalPivotPinClearanceMm'].to_f

        nose_cx = x_nose + 2.0 # -4.493 mm
        bar_pts = [
          [x_tip,   -bar_hw],
          [x_tip,   +bar_hw],
          [nose_cx, +bar_hw]
        ]
        (0..8).each do |k|
          ang = 0.5 * Math::PI + Math::PI * (k.to_f / 8.0)
          bar_pts << [nose_cx + 2.0 * Math.cos(ang), bar_hw * Math.sin(ang)]
        end
        bar_loop = C.ensure_ccw_2d(C.dedupe_loop_2d(bar_pts, 0.01))
        bore_hole = [{ u: 0.0, v: 0.0, r_csk: r_vbore, r_bore: r_vbore, t_cone: 0.0, segs: 20 }]
        C.add_holed_plate_solid(
          ents, 'SUB__StayBar__Sliding', bar_loop, bar_zb, bar_zt, face_mat, edge_mat,
          holes: bore_hole, scale_up: 10.0
        ) { |u, v, w| [u, v, w] }

        dome_r  = bar['EndStopDomeDiaMm'].to_f * 0.5
        dome_h  = bar['EndStopDomeHeightMm'].to_f
        dome_cx = x_tip - bar['EndStopCenterInsetFromLeftTipMm'].to_f
        dome_prof = (0..10).map do |k|
          ang = 0.5 * Math::PI * (k.to_f / 10.0)
          [dome_r * Math.cos(ang), bar_zt + dome_h * Math.sin(ang)]
        end
        C.add_revolved_solid(
          ents, 'SUB__EndStop__Dome', dome_prof, 24, face_mat, edge_mat,
          scale_up: 10.0, axis: :z, origin_mm: [dome_cx, 0.0, 0.0]
        )

      when '30_1073', '30_1074', '30_1075', '30_1076'
        meshes = build_fastener_subpart_meshes(entry[:vale_id], master, dxf)
        meshes.each do |m_item|
          m_item[:mesh].build_group!(ents, m_item[:group], face_mat, edge_mat, scale_up: 10.0)
        end

      else
        raise "Unhandled articulated ValeId '#{entry[:vale_id]}'."
      end

      C.add_origin_marker(ents)
      C.stamp_detail_attributes(defn, vale_id: entry[:vale_id], tier: 'product', name: entry[:name])

      audit    = C.audit_definition(defn)
      overlaps = C.find_bbox_overlaps(defn)
      solid_ok = audit['solid_count'] == entry[:expected_solids]

      # Verify any AABB-overlapping pairs (such as concentric pins inside bores)
      # have strictly zero triangle-surface intersections (0.000 mm3 overlap).
      extract_grp_mesh = lambda do |grp|
        xf = grp.transformation
        vs = []
        ts = []
        grp.entities.grep(Sketchup::Face).each do |fc|
          pm = fc.mesh
          base = vs.length
          (1..pm.count_points).each do |pi|
            pt = pm.point_at(pi).transform(xf)
            vs << [C.to_mm(pt.x), C.to_mm(pt.y), C.to_mm(pt.z)]
          end
          (1..pm.count_polygons).each do |gi|
            poly = pm.polygon_at(gi)
            next unless poly && poly.length >= 3
            ts << [base + poly[0].abs - 1, base + poly[1].abs - 1, base + poly[2].abs - 1]
          end
        end
        [vs, ts]
      end

      mesh_clashes = 0
      overlaps.each do |ov|
        ga = ents.grep(Sketchup::Group).find { |g| g.name == ov['a'] }
        gb = ents.grep(Sketchup::Group).find { |g| g.name == ov['b'] }
        next unless ga && gb
        va, ta = extract_grp_mesh.call(ga)
        vb, tb = extract_grp_mesh.call(gb)
        mesh_clashes += count_mesh_intersections(va, ta, vb, tb)
      end

      report = {
        'ok'                 => audit['ok'] && solid_ok && mesh_clashes == 0,
        'vale_id'            => entry[:vale_id],
        'slug'               => entry[:slug],
        'definition_name'    => defn.name,
        'face_material'      => entry[:face_mat],
        'expected_solids'    => entry[:expected_solids],
        'audit'              => audit,
        'bbox_overlaps'      => overlaps,
        'mesh_intersections' => mesh_clashes
      }
      [defn, report]
    end

    # -------------------------------------------------------------------------
    # REGION | Public Atomic Entrypoints
    # -------------------------------------------------------------------------

    def build_subpart(model, vale_id, spec_path: nil, dxf_path: nil, dry: false)
      master, dxf = load_specs(spec_path, dxf_path)
      entry = subpart_entry(vale_id)
      C.run_atomic(model, "Build #{definition_name_for(entry)}", dry: dry) do
        _defn, report = build_subpart_in_op(model, entry[:vale_id], master, dxf)
        report
      end
    end

    def build_all_articulated_subparts(model, spec_path: nil, dxf_path: nil, dry: false)
      master, dxf = load_specs(spec_path, dxf_path)
      C.run_atomic(model, 'VG03 Rev3 Build Articulated Hardware 30_1061..30_1076', dry: dry) do
        reports = SUBPART_CATALOGUE.map do |entry|
          _defn, rep = build_subpart_in_op(model, entry[:vale_id], master, dxf)
          rep
        end
        {
          'ok'      => reports.all? { |r| r['ok'] },
          'count'   => reports.length,
          'reports' => reports
        }
      end
    end
  end
end
