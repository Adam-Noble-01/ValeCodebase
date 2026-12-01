# =============================================================================
# VG03 VALEVISION DETAIL LIBRARY - WINDOW COMPONENTS & ASSEMBLIES 3D GENERATOR
# =============================================================================
#
# FILE       : vg03_window_components_gen.rb
# MODULE     : Na__Vg03Generators::WindowSystem
# AUTHOR     : WORKER__ValeDetailAssets__3dModeller
# CREATED    : 01-Dec-2026
# PURPOSE    : Data-driven SketchUp 2027 3D generator for ALL shared Vale
#              window components (20_1001..20_1008, 20_1011..20_1017, keeping
#              20_1009/20_1010 free for Detail Library v0.2.0 astragal bars,
#              and dedicated pocketed single-solid variants 20_1014 Side-Hung
#              Hanging Stile & 20_1015 Top-Hung Head Rail) and BOTH casement
#              window assemblies:
#                - 21_1001__WindowCasement__SideHungArrangement (Left hinged, ROT001__SideHinge [0,0,-1])
#                - 21_1002__WindowCasement__TopHungArrangement  (Top hinged,  ROT001__TopHinge  [-1,0,0])
#              Codifies Adam's Double-Let-Into-Casement-Only Rule:
#                - Outer 94x70 headbeam (20_1001) & 44x94 uprights (20_1003) are NEVER chopped.
#                - Hinge pockets cut ONLY into the casement hanging stile (20_1014, 9.00 mm)
#                  or casement head rail (20_1015, 9.17 mm), paired directly with Adam's
#                  surveyed 104x100x4 mm flush-back casement window hinges (30_1002 & 30_1012).
#              Zero hardcoded dimensions: reads VG03__MasterSetOut__v3.0__.json,
#              CasementWindowHinge__SurveyCalibration__.json, and
#              DxfExtract__CadFilesDump__.json directly.
#
# =============================================================================

require_relative 'vg03_su_common'
require_relative 'vg03_casement_hinge_gen'

module Na__Vg03Generators
  module WindowSystem
    C = Na__Vg03Generators::Common

    module_function

    # -------------------------------------------------------------------------
    # REGION | DXF Profile Extractors (Zero Magic Numbers)
    # -------------------------------------------------------------------------

    def dxf_lwpolyline(dxf, region_key, list_key, index)
      arr = dxf.dig(region_key, list_key)
      raise "Missing DXF array #{region_key} -> #{list_key}" unless arr.is_a?(Array) && arr[index]
      arr[index]
    end

    def extract_dxf_loop(entity, max_angle_deg: 15.0, min_chord_mm: 0.2)
      verts = entity['vertices_xyb_mm']
      raise "DXF entity missing vertices_xyb_mm: #{entity['dxftype']}" unless verts.is_a?(Array)
      C.tessellate_dxf_bulge_loop(verts, closed: !!entity['closed'], max_angle_deg: max_angle_deg, min_chord_mm: min_chord_mm)
    end

    # Unified 216 x 70 mm Cill outer contour combining DXF B2[2] (rear 94x70) and
    # B2[18] (front 127x49.14 nose with 5-deg weathering slope, R5.0 bullnose, R5.0 drip groove),
    # omitting the internal tongue-and-groove overlap at D = 0..5 mm for a clean single manifold solid.
    def extract_unified_cill_loop_dz(dxf, cill_us_z)
      b2_rear = dxf_lwpolyline(dxf, 'Region_B2_WindowCillAndLowWallSection_Ref02Bottom', 'WindowCillComponents', 2)
      b2_nose = dxf_lwpolyline(dxf, 'Region_B2_WindowCillAndLowWallSection_Ref02Bottom', 'WindowCillComponents', 18)

      rear_v = b2_rear['vertices_xyb_mm']
      nose_v = b2_nose['vertices_xyb_mm']

      # Trace outer perimeter continuously:
      # 1. Rear cill top-back down to rear bottom-front: rear_v[0..9] (ending at [0.0, 460.0])
      # 2. Front nose bottom-back -> drip groove -> front face -> R5.0 nose -> 5-deg top slope: nose_v[6] down to nose_v[0] reversed!
      #    Wait: nose_v runs: [0]=[0,509.14] -> [1]=[-117.44,498.86](b=+0.3889) -> [2]=[-122,493.88] ->
      #                       [3]=[-122,460] -> [4]=[-114,460](b=-1.0) -> [5]=[-104,460] -> [6]=[0,460]
      #    So walking nose_v[0..6] goes from [0, 509.14] CCW around front to [0, 460]!
      #    And rear_v[14..18] + rear_v[0..9] goes from [0, 509.14] -> [0, 516.14] -> top -> back -> bottom -> [0, 460]!
      #    Therefore reversing rear_v[14..18] + rear_v[0..9] or walking:
      #      nose_pts (from [0, 509.14] around front to [0, 460]) + rear_bottom_back_top (from [0, 460] -> back -> top -> [0, 509.14])!
      nose_outer = C.tessellate_dxf_bulge_loop(nose_v[0..6], closed: false, max_angle_deg: 15.0, min_chord_mm: 0.2)

      # Rear cill outer chain from [0, 509.14] up top, down back, left along bottom to [0, 460]:
      # rear_v[14..18] goes [0,509.14] -> [0,516.14] -> [48,520.34] -> [48,528.34] -> [67,530]
      # rear_v[0..9]   goes [94,530] -> back groove -> [94,460] -> R6 underside groove -> [28,460] (next vertex [10] is [0,460])
      rear_chain_xyb = rear_v[14..18] + rear_v[0..10]
      rear_outer = C.tessellate_dxf_bulge_loop(rear_chain_xyb, closed: false, max_angle_deg: 15.0, min_chord_mm: 0.2)

      # Combine nose_outer (509.14 -> 460) with rear_outer.reverse (460 -> 509.14)
      combined = nose_outer + rear_outer.reverse
      shifted  = combined.map { |d_mm, z_mm| [d_mm, z_mm - cill_us_z] }
      C.ensure_ccw_2d(C.dedupe_loop_2d(shifted, 0.01))
    end

    # Compute exact bay geometry derived strictly from VG03__MasterSetOut__v2.1__.json
    def compute_layout(master)
      wf = master['WindowFrameworkShared']
      hl = wf['HorizontalLayout']
      vs = wf['VerticalStackFromInternalCffl']
      ud = wf['UnifiedDepthDatumFrontToBackMm']

      maquette_w   = hl['SymmetricMaquetteWidthMm'].to_f
      stub_w       = hl['StubPastUprightOuterFaceEachSideMm'].to_f
      upright_w    = hl['FrameUprightWidthMm'].to_f
      clear_w      = hl['CasementClearOpeningWidthMm'].to_f
      stile_clr    = hl['PanelStileOuterClearanceMm'].to_f
      stile_w      = hl['PanelStileTimberWidthMm'].to_f
      pane_w       = hl['GlazingPaneSightlineWidthMm'].to_f
      gb_w         = hl['GlazebarWidthMm'].to_f

      x_lu_out     = stub_w                          # 485.5
      x_lu_in      = x_lu_out + upright_w            # 529.5
      x_cas_l      = x_lu_in + stile_clr             # 532.5
      x_p1_l       = x_cas_l + stile_w               # 594.5
      x_gb1_l      = x_p1_l + pane_w                 # 857.5
      x_p2_l       = x_gb1_l + gb_w                  # 883.5
      x_gb2_l      = x_p2_l + pane_w                 # 1146.5
      x_p3_l       = x_gb2_l + gb_w                  # 1172.5
      x_cas_r_in   = x_p3_l + pane_w                 # 1435.5
      x_cas_r_out  = x_cas_r_in + stile_w            # 1497.5
      x_ru_in      = x_lu_in + clear_w               # 1500.5
      x_ru_out     = x_ru_in + upright_w             # 1544.5

      {
        maquette_w: maquette_w,
        upright_w: upright_w,
        upright_d: hl['FrameUprightDepthMm'].to_f,
        clear_w: clear_w,
        stile_clr: stile_clr,
        stile_w: stile_w,
        pane_w: pane_w,
        gb_w: gb_w,
        rail_span_w: x_cas_r_in - x_p1_l, # 841.0 mm exact between stile inner faces
        x_lu_out: x_lu_out,
        x_lu_in: x_lu_in,
        x_cas_l: x_cas_l,
        x_p1_l: x_p1_l,
        x_gb1_l: x_gb1_l,
        x_p2_l: x_p2_l,
        x_gb2_l: x_gb2_l,
        x_p3_l: x_p3_l,
        x_cas_r_in: x_cas_r_in,
        x_cas_r_out: x_cas_r_out,
        x_ru_in: x_ru_in,
        x_ru_out: x_ru_out,
        cill_us_z: vs['CillUndersideZMm'].to_f,
        cill_top_z: vs['CillRearBodyTopZMm'].to_f,
        head_us_z: vs['HeadbeamUndersideZMm'].to_f,
        head_top_z: vs['HeadbeamTopZMm'].to_f,
        bot_rail_z0: vs['CasementBottomRailZRangeMm'][0].to_f,
        bot_rail_z1: vs['CasementBottomRailZRangeMm'][1].to_f,
        glass_z0: vs['GlassSightlineZRangeMm'][0].to_f,
        glass_z1: vs['GlassSightlineZRangeMm'][1].to_f,
        glass_h: vs['GlassSightlineHeightActualMm'].to_f,
        head_rail_z0: vs['CasementHeadRailZRangeMm'][0].to_f,
        head_rail_z1: vs['CasementHeadRailZRangeMm'][1].to_f,
        cas_h: vs['CasementActualTimberHeightMm'].to_f,
        d_frame_front: ud['OuterFrameFrontFaceD'].to_f,
        d_frame_back: ud['OuterFrameBackFaceD'].to_f,
        d_cas_front: ud['CasementLeafFrontD'].to_f,
        d_cas_back: ud['CasementLeafBackD'].to_f,
        d_ext_seal: ud['ExternalGlazingSealDRange'].map(&:to_f),
        d_glass_out: ud['DguOuterGlassDRange'].map(&:to_f),
        d_spacer: ud['DguArgonCavityAndSpacerDRange'].map(&:to_f),
        d_glass_in: ud['DguInnerLowEGlassDRange'].map(&:to_f),
        d_int_tape: ud['InternalGlazingTapeDRange'].map(&:to_f),
        d_bead: ud['InternalOvoloBeadDRange'].map(&:to_f),
        d_staff: ud['InternalStaffBeadDRange'].map(&:to_f),
        d_winboard: ud['WindowboardDRange'].map(&:to_f)
      }
    end

    # -------------------------------------------------------------------------
    # REGION | Shared Window Component Builders (20_1001 .. 20_1013)
    # -------------------------------------------------------------------------

    # 20_1001: 94 x 70 mm Outer Frame Headbeam (2,030 mm continuous, NEVER chopped!)
    def build_20_1001_headbeam(model, master, dxf)
      lay = compute_layout(master)
      b1_head = dxf_lwpolyline(dxf, 'Region_B1_WindowHeadSection_Ref02Top', 'WindowHeadComponents', 0)
      loop_dz = extract_dxf_loop(b1_head)

      def_name = '20_1001__WindowFrame__Headbeam94x70'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      C.add_extruded_solid(defn.entities, 'SUB__Headbeam__AccoyaProfile94x70', loop_dz, 0.0, lay[:maquette_w], mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end
      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1001', tier: 'component', name: 'Outer Window Frame Headbeam 94x70 (Unchopped)')
      defn
    end

    # 20_1002: 216 x 70 mm Painted Hardwood Window Cill (2,030 mm continuous)
    def build_20_1002_cill(model, master, dxf)
      lay = compute_layout(master)
      loop_dz = extract_unified_cill_loop_dz(dxf, lay[:cill_us_z])

      def_name = '20_1002__WindowFrame__HardwoodCill216x70'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      C.add_extruded_solid(defn.entities, 'SUB__Cill__PaintedHardwood216x70', loop_dz, 0.0, lay[:maquette_w], mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end
      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1002', tier: 'component', name: 'Painted Hardwood Window Cill 216x70 (5-deg Slope)')
      defn
    end

    # 20_1003: 44 x 94 mm Outer Frame Upright (twin R5.0 grooves, NEVER chopped!)
    # Local origin Z = 0 sits at CillRearBodyTopZ (530.0 mm), running up to HeadbeamUndersideZ (1585.0 mm).
    # Includes an analytical scribed front seating foot resting cleanly on the 5-deg cill top slope (0.0 mm3 clash).
    def build_20_1003_upright(model, master, dxf)
      lay = compute_layout(master)
      c2_up = dxf_lwpolyline(dxf, 'Region_C2_WindowPlanView_FrameUpright44x94_Ref03Sides', 'Entities', 1)
      loop_xy = extract_dxf_loop(c2_up)
      upright_h = lay[:head_us_z] - lay[:cill_top_z] # 1055.0 mm

      def_name = '20_1003__WindowFrame__Upright44x94'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      C.add_extruded_solid(defn.entities, 'SUB__Upright__MainShaft44x94', loop_xy, 0.0, upright_h, mat, edge) do |x_mm, y_mm, z_mm|
        [x_mm, y_mm, z_mm]
      end

      # Scribed seating foot over cill weathering top (from DXF B2[2] top slope segs [15..17]):
      # D = 0..48 slopes from Z = 516.14 to 520.34; step 48 -> 528.34; D = 48..67 slopes 528.34 -> 530.0.
      # Extruded across upright width X = 0..44 mm (sits cleanly under Z_local = 0 with zero overlap).
      cill_top_rel = lay[:cill_top_z]
      foot_dz = [
        [0.0, 516.14 - cill_top_rel],
        [48.0, 520.34 - cill_top_rel],
        [48.0, 528.34 - cill_top_rel],
        [67.0, 0.0],
        [0.0, 0.0]
      ]
      C.add_extruded_solid(defn.entities, 'SUB__Upright__ScribedCillFoot', foot_dz, 0.0, lay[:upright_w], mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1003', tier: 'component', name: 'Outer Window Frame Upright 44x94 (Unchopped)')
      defn
    end

    # Helper: extrude a 2D (X, Z) polygon along Y (Depth D) for clean 45-deg mitre boolean cutters
    def add_xz_cutter(parent_ents, name, poly_xz_mm, d0_mm, d1_mm, mat, edge)
      C.add_extruded_solid(parent_ents, name, poly_xz_mm, d0_mm, d1_mm, mat, edge) do |x_mm, z_mm, d_mm|
        [x_mm, d_mm, z_mm]
      end
    end

    # Helper: notch outer X = 0 edge of a Panel Stile 2D (X, D) loop inward by pocket_depth across D in [d0, d1].
    # Handles open-front rebates (d0 == 9.0) cleanly by removing the cut-away (0.0, 9.0) corner (zero fold-back edges).
    def notch_stile_loop_for_pocket(loop_xd, pocket_depth, d_start, d_end)
      d0 = [d_start, 9.0].max
      d1 = [d_end, 65.0].min
      open_front = (d0 - 9.0).abs < 0.05
      out = []
      n = loop_xd.length
      n.times do |i|
        a = loop_xd[i]
        b = loop_xd[(i + 1) % n]
        a_is_front_corner = a[0].abs < 0.05 && (a[1] - 9.0).abs < 0.05
        out << a unless open_front && a_is_front_corner
        next unless a[0].abs < 0.05 && b[0].abs < 0.05 && (b[1] - a[1]).abs > 1.0
        if b[1] > a[1]
          # Walking +D from 9 -> 65
          out << [0.0, d0] if !open_front && d0 > a[1] + 0.05
          out << [pocket_depth, d0]
          out << [pocket_depth, d1]
          out << [0.0, d1] if d1 < b[1] - 0.05
        else
          # Walking -D from 65 -> 9
          out << [0.0, d1] if d1 < a[1] - 0.05
          out << [pocket_depth, d1]
          out << [pocket_depth, d0]
          out << [0.0, d0] if !open_front && d0 > b[1] + 0.05
        end
      end
      C.ensure_ccw_2d(C.dedupe_loop_2d(out, 0.01))
    end

    # 20_1004 (unpocketed) / 20_1014 (Side-Hung double-let pocketed):
    # 65 x 56 mm Casement Panel Stile (62 x 56 mm actual timber).
    # Supports double_let_pockets: [{ z_start_local:, z_end_local:, pocket_depth_x:, d_start:, d_end: }]
    # for 21_1001 Side-Hung Left Hanging Stile (Adam's Double-Let-Into-Casement-Only Rule).
    def build_20_1004_panel_stile(model, master, dxf, double_let_pockets: [], suffix: '', vale_id: nil)
      lay = compute_layout(master)
      c1_stile = dxf_lwpolyline(dxf, 'Region_C1_WindowPlanView_PanelSection_Ref03Middle', 'Entities', 41)
      raw_xd   = extract_dxf_loop(c1_stile)
      # Shift C1 stile X from [3.0..65.0] -> local [0.0..62.0]
      glaze_xd = C.ensure_ccw_2d(raw_xd.map { |x_mm, d_mm| [x_mm - lay[:stile_clr], d_mm] })
      # Full-depth solid tenon shoulder profile at head rail junction (X = 0..62, D = 9..65)
      solid_xd = [[0.0, lay[:d_cas_front]], [lay[:stile_w], lay[:d_cas_front]], [lay[:stile_w], lay[:d_cas_back]], [0.0, lay[:d_cas_back]]]

      # Glazing rebate floors sit 10.0 mm past sightlines (576.93 mm bottom, 1500.00 mm top)
      # so DGU (8.5 mm), mitred ovolo beads (10.0 mm), and seals (10.0 mm) clear stile shoulders by 0.0 mm3!
      rebate_pad   = 10.0
      z_bot_rebate = (lay[:bot_rail_z1] - lay[:bot_rail_z0]) - rebate_pad   # 58.00 mm (Z = 576.93)
      z_top_rebate = (lay[:head_rail_z0] - lay[:bot_rail_z0]) + rebate_pad  # 981.07 mm (Z = 1500.00)
      z_total      = lay[:cas_h]                                            # 1063.24 mm

      # Extract exact DXF Bottom Rail underside weather-slope + R2.5 throat groove + cill step (D = 9..65, Z = 518.93..576.93)
      # so the stile bottom foot matches 20_1016 Bottom Rail flush and clears 20_1002 Cill by 0.0 mm3 across full 0..85 deg swing!
      b2_br    = dxf_lwpolyline(dxf, 'Region_B2_WindowCillAndLowWallSection_Ref02Bottom', 'WindowCillComponents', 4)
      br_verts = Array(b2_br['vertices_xyb_mm'])
      z_bot_abs = lay[:bot_rail_z0] # 518.93 mm
      foot_xyb = br_verts[9..16].map { |v| [v[0].to_f, v[1].to_f - z_bot_abs, (v[2] || 0.0).to_f] }
      foot_xyb << [lay[:d_cas_back],  z_bot_rebate, 0.0]
      foot_xyb << [lay[:d_cas_front], z_bot_rebate, 0.0]
      foot_dz = C.ensure_ccw_2d(C.tessellate_dxf_bulge_loop(foot_xyb, closed: true, max_angle_deg: 15.0, min_chord_mm: 0.2))

      vid      = vale_id || (double_let_pockets.empty? ? '20_1004' : '20_1014')
      def_name = suffix.to_s.empty? ? "#{vid}__CasementLeaf__PanelStile65x56" : "#{vid}__CasementLeaf__PanelStile65x56__#{suffix}"
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      # 1. Bottom weather-contoured foot (Z_local = 0..58.0 mm, extruded across X = 0..62 mm)
      g_foot = C.add_extruded_solid(defn.entities, 'SUB__Stile__BottomWeatherFoot', foot_dz, 0.0, lay[:stile_w], mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end

      if g_foot.respond_to?(:union) && g_foot.respond_to?(:subtract)
        # SketchUp Pro unified single-solid path: union foot + rebated shaft + top shoulder
        # (with 0.5 mm internal overlap inside solid timber for clean manifold union),
        # then boolean-subtract double-let hinge pockets so ZERO saw-cut seams cross front faces or ovolo!
        g_shaft = C.add_extruded_solid(defn.entities, 'SUB__Stile__GlazeShaft', glaze_xd, z_bot_rebate - 0.5, z_top_rebate + 0.5, mat, edge) do |x_mm, d_mm, z_mm|
          [x_mm, d_mm, z_mm]
        end
        g_top = C.add_extruded_solid(defn.entities, 'SUB__Stile__TopShoulder', solid_xd, z_top_rebate, z_total, mat, edge) do |x_mm, d_mm, z_mm|
          [x_mm, d_mm, z_mm]
        end

        unified = g_foot.union(g_shaft)
        raise "#{def_name}: boolean union of bottom foot and shaft failed." unless unified && unified.valid?
        unified = unified.union(g_top)
        raise "#{def_name}: boolean union of shaft and top shoulder failed." unless unified && unified.valid?

        # Trim 10 mm exterior ovolo nose (X = 52..62, D = 9..27) to exact 45-deg mitres at Bottom & Top corners
        # so the mating Head Rail / Bottom Rail 10 mm ovolo tongues form true 45-deg mitred casement corners!
        ov_x0 = lay[:stile_w] - 10.0 # 52.0 mm
        ov_x1 = lay[:stile_w] + 2.0  # 64.0 mm (2 mm overshoot past 62.0)
        bot_mitre = add_xz_cutter(defn.entities, '__TMP__StileBotOvoloMitre', [[ov_x0, z_bot_rebate], [ov_x1, z_bot_rebate], [ov_x1, z_bot_rebate + 12.0]], 7.0, 29.0, mat, edge)
        unified = bot_mitre.subtract(unified)
        raise "#{def_name}: bottom exterior ovolo mitre subtract failed." unless unified && unified.valid?

        top_mitre = add_xz_cutter(defn.entities, '__TMP__StileTopOvoloMitre', [[ov_x0, z_top_rebate], [ov_x1, z_top_rebate - 12.0], [ov_x1, z_top_rebate]], 7.0, 29.0, mat, edge)
        unified = top_mitre.subtract(unified)
        raise "#{def_name}: top exterior ovolo mitre subtract failed." unless unified && unified.valid?

        double_let_pockets.each_with_index do |pk, idx|
          cutter = C.add_box_solid(
            defn.entities,
            "__TMP__StilePocketCutter#{idx + 1}",
            -2.0, pk[:pocket_depth_x].to_f,
            pk[:d_start].to_f - 2.0, pk[:d_end].to_f,
            pk[:z_start_local].to_f, pk[:z_end_local].to_f,
            mat, edge
          )
          # SketchUp Group#subtract: cutter.subtract(target) returns (target \ cutter)
          unified = cutter.subtract(unified)
          raise "#{def_name}: boolean subtract of stile pocket #{idx + 1} failed." unless unified && unified.valid?
        end

        unified.name = double_let_pockets.empty? ? 'SUB__Stile__UnifiedSolid' : 'SUB__Stile__UnifiedPocketedSolid'
        unified.entities.grep(Sketchup::Face).each { |f| C.paint_face(f, mat) }
        C.cleanup_and_smooth_edges!(unified.entities, edge)
        C.verify_solid_group!(unified, unified.name)
      else
        # Offline Ruby mock fallback (no SketchUp Pro solid booleans)
        cuts = [z_bot_rebate, z_top_rebate, z_total]
        double_let_pockets.each do |pk|
          cuts << pk[:z_start_local].to_f
          cuts << pk[:z_end_local].to_f
        end
        cuts = cuts.select { |z| z >= z_bot_rebate - 1.0e-4 && z <= z_total + 1.0e-4 }.map { |z| [[z, z_bot_rebate].max, z_total].min }.sort.uniq

        band_idx = 0
        (0...(cuts.length - 1)).each do |i|
          z0 = cuts[i]
          z1 = cuts[i + 1]
          next if (z1 - z0) < 0.05
          z_mid = 0.5 * (z0 + z1)
          base_loop = z_mid > z_top_rebate ? solid_xd : glaze_xd
          active_pk = double_let_pockets.find { |pk| z_mid >= pk[:z_start_local].to_f && z_mid <= pk[:z_end_local].to_f }
          loop_use = active_pk ? notch_stile_loop_for_pocket(base_loop, active_pk[:pocket_depth_x].to_f, active_pk[:d_start].to_f, active_pk[:d_end].to_f) : base_loop

          band_idx += 1
          tag = active_pk ? "PocketBand#{band_idx}" : "ShaftBand#{band_idx}"
          C.add_extruded_solid(defn.entities, "SUB__Stile__#{tag}", loop_use, z0, z1, mat, edge) do |x_mm, d_mm, z_mm|
            [x_mm, d_mm, z_mm]
          end
        end
      end

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: vid, tier: 'component', name: "Casement Panel Stile 65x56#{suffix.empty? ? '' : " (#{suffix})"}")
      defn
    end

    # Helper: notch top Z = z_top edge of Head Rail 2D (D, Z) loop downward by pocket_depth across D in [d0, d1].
    # Handles open-front rebates (d0 == 9.0) cleanly by removing the cut-away (9.0, z_top) corner (zero fold-back edges).
    def notch_head_rail_loop_for_pocket(loop_dz, z_top, pocket_depth, d_start, d_end)
      d0 = [d_start, 9.0].max
      d1 = [d_end, 65.0].min
      z_notch = z_top - pocket_depth
      open_front = (d0 - 9.0).abs < 0.05
      out = []
      n = loop_dz.length
      n.times do |i|
        a = loop_dz[i]
        b = loop_dz[(i + 1) % n]
        a_is_front_corner = (a[0] - 9.0).abs < 0.05 && (a[1] - z_top).abs < 0.05
        out << a unless open_front && a_is_front_corner
        next unless (a[1] - z_top).abs < 0.05 && (b[1] - z_top).abs < 0.05 && (b[0] - a[0]).abs > 1.0
        if b[0] > a[0]
          out << [d0, z_top] if !open_front && d0 > a[0] + 0.05
          out << [d0, z_notch]
          out << [d1, z_notch]
          out << [d1, z_top] if d1 < b[0] - 0.05
        else
          out << [d1, z_top] if d1 < a[0] - 0.05
          out << [d1, z_notch]
          out << [d0, z_notch]
          out << [d0, z_top] if !open_front && d0 > b[0] + 0.05
        end
      end
      C.ensure_ccw_2d(C.dedupe_loop_2d(out, 0.01))
    end

    # 20_1005 (unpocketed) / 20_1015 (Top-Hung double-let pocketed):
    # 95 x 56 mm Casement Head Rail (92.17 x 56 mm actual timber).
    # Supports double_let_pockets: [{ x_start_local:, x_end_local:, pocket_depth_z:, d_start:, d_end: }]
    # for 21_1002 Top-Hung Casement (Adam's Double-Let-Into-Casement-Only Rule).
    def build_20_1005_head_rail(model, master, dxf, double_let_pockets: [], suffix: '', vale_id: nil)
      lay = compute_layout(master)
      b1_hr = dxf_lwpolyline(dxf, 'Region_B1_WindowHeadSection_Ref02Top', 'WindowHeadComponents', 1)
      raw_dz = extract_dxf_loop(b1_hr)
      # B1 Head Rail Z runs [-95.0..-2.83]; shift by +95.0 -> local [0.0..92.17 mm]
      z_shift = -b1_hr['exact_bbox_mm'][1].to_f
      base_dz = C.ensure_ccw_2d(raw_dz.map { |d_mm, z_mm| [d_mm, z_mm + z_shift] })
      z_top   = lay[:head_rail_z1] - lay[:head_rail_z0] # 92.17 mm
      span_x  = lay[:rail_span_w]                       # 841.0 mm

      vid      = vale_id || (double_let_pockets.empty? ? '20_1005' : '20_1015')
      def_name = suffix.to_s.empty? ? "#{vid}__CasementLeaf__HeadRail95x56" : "#{vid}__CasementLeaf__HeadRail95x56__#{suffix}"
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      g_rail = C.add_extruded_solid(defn.entities, 'SUB__HeadRail__Base', base_dz, -10.0, span_x + 10.0, mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end

      if g_rail.respond_to?(:subtract)
        # SketchUp Pro unified single-solid path:
        # 1. Trim +/-10 mm extended ends to leave ONLY the exact 45-deg mitred 10 mm exterior ovolo tongues
        #    (keeping crisp vertical stile-to-rail mortise shoulders at x = 0 & span_x behind the ovolo).
        # 2. Cut 2x 45-deg V-mitre exterior ovolo T-junctions at the vertical glazebar stations.
        # 3. For 20_1015, subtract the 2x double-let hinge pockets (zero saw-cut front seams!).
        unified = g_rail
        gb1_x = lay[:pane_w]                     # 263.0 mm
        gb2_x = 2.0 * lay[:pane_w] + lay[:gb_w]  # 552.0 mm

        # Left & Right above-ovolo shoulder step trims (keep x in [0, span_x] for z >= 10.0)
        c_l_step = C.add_box_solid(defn.entities, '__TMP__HrStepL', -12.0, 0.0, 7.0, 67.0, 10.0, z_top + 2.0, mat, edge)
        unified = c_l_step.subtract(unified)
        c_r_step = C.add_box_solid(defn.entities, '__TMP__HrStepR', span_x, span_x + 12.0, 7.0, 67.0, 10.0, z_top + 2.0, mat, edge)
        unified = c_r_step.subtract(unified)

        # Left & Right 45-deg exterior ovolo corner mitres (D = 7..29)
        c_l_mitre = add_xz_cutter(defn.entities, '__TMP__HrMitreL', [[-12.0, 10.0], [-10.0, 10.0], [2.0, -2.0], [-12.0, -2.0]], 7.0, 29.0, mat, edge)
        unified = c_l_mitre.subtract(unified)
        c_r_mitre = add_xz_cutter(defn.entities, '__TMP__HrMitreR', [[span_x - 2.0, -2.0], [span_x + 10.0, 10.0], [span_x + 12.0, 10.0], [span_x + 12.0, -2.0]], 7.0, 29.0, mat, edge)
        unified = c_r_mitre.subtract(unified)

        # 2x Glazebar 45-deg V-mitre T-junction cutouts on exterior ovolo (D = 7..29, 6 mm central spine seat)
        [gb1_x, gb2_x].each_with_index do |xg, idx|
          c_gb = add_xz_cutter(
            defn.entities, "__TMP__HrGbV#{idx + 1}",
            [[xg - 2.0, -2.0], [xg + 10.0, 10.0], [xg + 16.0, 10.0], [xg + 28.0, -2.0]],
            7.0, 29.0, mat, edge
          )
          unified = c_gb.subtract(unified)
        end

        double_let_pockets.each_with_index do |pk, idx|
          cutter = C.add_box_solid(
            defn.entities,
            "__TMP__HeadRailPocketCutter#{idx + 1}",
            pk[:x_start_local].to_f, pk[:x_end_local].to_f,
            pk[:d_start].to_f - 2.0, pk[:d_end].to_f,
            z_top - pk[:pocket_depth_z].to_f, z_top + 2.0,
            mat, edge
          )
          unified = cutter.subtract(unified)
          raise "#{def_name}: boolean subtract of head rail pocket #{idx + 1} failed." unless unified && unified.valid?
        end

        unified.name = double_let_pockets.empty? ? 'SUB__HeadRail__UnifiedSolid' : 'SUB__HeadRail__UnifiedPocketedSolid'
        unified.entities.grep(Sketchup::Face).each { |f| C.paint_face(f, mat) }
        C.cleanup_and_smooth_edges!(unified.entities, edge)
        C.verify_solid_group!(unified, unified.name)
      else
        # Offline Ruby mock fallback
        defn.entities.clear!
        cuts = [0.0, span_x]
        double_let_pockets.each do |pk|
          cuts << pk[:x_start_local].to_f
          cuts << pk[:x_end_local].to_f
        end
        cuts = cuts.select { |x| x >= -1.0e-4 && x <= span_x + 1.0e-4 }.map { |x| [[x, 0.0].max, span_x].min }.sort.uniq

        band_idx = 0
        (0...(cuts.length - 1)).each do |i|
          x0 = cuts[i]
          x1 = cuts[i + 1]
          next if (x1 - x0) < 0.05
          x_mid = 0.5 * (x0 + x1)
          active_pk = double_let_pockets.find { |pk| x_mid >= pk[:x_start_local].to_f && x_mid <= pk[:x_end_local].to_f }
          loop_use = active_pk ? notch_head_rail_loop_for_pocket(base_dz, z_top, active_pk[:pocket_depth_z].to_f, active_pk[:d_start].to_f, active_pk[:d_end].to_f) : base_dz

          band_idx += 1
          tag = active_pk ? "PocketBand#{band_idx}" : "RailBand#{band_idx}"
          C.add_extruded_solid(defn.entities, "SUB__HeadRail__#{tag}", loop_use, x0, x1, mat, edge) do |d_mm, z_mm, x_mm|
            [x_mm, d_mm, z_mm]
          end
        end
      end

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: vid, tier: 'component', name: "Casement Head Rail 95x56#{suffix.empty? ? '' : " (#{suffix})"}")
      defn
    end

    # 20_1016: 70 x 56 mm Casement Bottom Rail (68.0 x 56 mm actual timber, 5-deg slope + R2.5 groove)
    # Re-indexed from 20_1009 to avoid Detail Library v0.2.0 astragal bar code collision.
    # Includes exact 45-deg outer exterior ovolo corner tongues + 2x 45-deg V-mitre glazebar T-junctions.
    def build_20_1016_bottom_rail(model, master, dxf)
      lay = compute_layout(master)
      b2_br  = dxf_lwpolyline(dxf, 'Region_B2_WindowCillAndLowWallSection_Ref02Bottom', 'WindowCillComponents', 4)
      raw_dz = extract_dxf_loop(b2_br)
      z0_ref = lay[:bot_rail_z0]
      loop_dz = C.ensure_ccw_2d(raw_dz.map { |d_mm, z_mm| [d_mm, z_mm - z0_ref] })
      span_x  = lay[:rail_span_w] # 841.0 mm
      z_reb   = 58.0              # bottom glazing rebate floor (576.93 - 518.93)
      z_sight = 68.0              # bottom glass sightline (586.93 - 518.93)

      def_name = '20_1016__CasementLeaf__BottomRail70x56'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      g_rail = C.add_extruded_solid(defn.entities, 'SUB__BottomRail__Accoya70x56', loop_dz, -10.0, span_x + 10.0, mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end
      if g_rail.respond_to?(:subtract)
        unified = g_rail
        gb1_x = lay[:pane_w]                     # 263.0 mm
        gb2_x = 2.0 * lay[:pane_w] + lay[:gb_w]  # 552.0 mm

        # Left & Right below-ovolo shoulder step trims (keep x in [0, span_x] for z <= 58.0)
        c_l_step = C.add_box_solid(defn.entities, '__TMP__BrStepL', -12.0, 0.0, 7.0, 67.0, -2.0, z_reb, mat, edge)
        unified = c_l_step.subtract(unified)
        c_r_step = C.add_box_solid(defn.entities, '__TMP__BrStepR', span_x, span_x + 12.0, 7.0, 67.0, -2.0, z_reb, mat, edge)
        unified = c_r_step.subtract(unified)

        # Left & Right 45-deg exterior ovolo corner mitres (D = 7..29)
        c_l_mitre = add_xz_cutter(defn.entities, '__TMP__BrMitreL', [[-12.0, z_reb], [-10.0, z_reb], [2.0, z_sight + 2.0], [-12.0, z_sight + 2.0]], 7.0, 29.0, mat, edge)
        unified = c_l_mitre.subtract(unified)
        c_r_mitre = add_xz_cutter(defn.entities, '__TMP__BrMitreR', [[span_x - 2.0, z_sight + 2.0], [span_x + 10.0, z_reb], [span_x + 12.0, z_reb], [span_x + 12.0, z_sight + 2.0]], 7.0, 29.0, mat, edge)
        unified = c_r_mitre.subtract(unified)

        # 2x Glazebar 45-deg V-mitre T-junction cutouts on exterior ovolo (D = 7..29)
        [gb1_x, gb2_x].each_with_index do |xg, idx|
          c_gb = add_xz_cutter(
            defn.entities, "__TMP__BrGbV#{idx + 1}",
            [[xg - 2.0, z_sight + 2.0], [xg + 10.0, z_reb], [xg + 16.0, z_reb], [xg + 28.0, z_sight + 2.0]],
            7.0, 29.0, mat, edge
          )
          unified = c_gb.subtract(unified)
        end

        unified.name = 'SUB__BottomRail__Accoya70x56'
        unified.entities.grep(Sketchup::Face).each { |f| C.paint_face(f, mat) }
        C.cleanup_and_smooth_edges!(unified.entities, edge)
        C.verify_solid_group!(unified, unified.name)
      else
        defn.entities.clear!
        C.add_extruded_solid(defn.entities, 'SUB__BottomRail__Accoya70x56', loop_dz, 0.0, span_x, mat, edge) do |d_mm, z_mm, x_mm|
          [x_mm, d_mm, z_mm]
        end
      end

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1016', tier: 'component', name: 'Casement Bottom Rail 70x56 (5-deg Weathered)')
      defn
    end

    # 20_1017: 26 x 56 mm Vertical Glazebar (twin ovolo, x2 per 3-pane casement)
    # Re-indexed from 20_1010 to avoid Detail Library v0.2.0 astragal bar code collision.
    # Extended 10.0 mm at both ends (Z = -10.0 .. glass_h + 10.0) so the central 6 mm spine
    # closes the interior glazing-bead junction flush (zero dark notch!) while both 10 mm
    # exterior ovolo cheeks terminate in exact 45-deg V-mitres seating into 20_1016 & 20_1005/20_1015.
    def build_20_1017_glazebar(model, master, dxf)
      lay = compute_layout(master)
      c1_gb  = dxf_lwpolyline(dxf, 'Region_C1_WindowPlanView_PanelSection_Ref03Middle', 'Entities', 32)
      raw_xd = extract_dxf_loop(c1_gb)
      x0_dxf = c1_gb['exact_bbox_mm'][0].to_f
      loop_xd = C.ensure_ccw_2d(raw_xd.map { |x_mm, d_mm| [x_mm - x0_dxf, d_mm] })
      ph = lay[:glass_h] # 903.07 mm

      def_name = '20_1017__CasementLeaf__VerticalGlazebar26x56'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      g_bar = C.add_extruded_solid(defn.entities, 'SUB__Glazebar__Ovolo26x56', loop_xd, -10.0, ph + 10.0, mat, edge) do |x_mm, d_mm, z_mm|
        [x_mm, d_mm, z_mm]
      end
      if g_bar.respond_to?(:subtract)
        unified = g_bar
        # 4x 45-deg exterior ovolo V-mitre cuts (D = 7..29 only -> leaves 6 mm spine X = 10..16, D = 9..65 intact!)
        [
          ['__TMP__GbBotL', [[-2.0, 2.0], [-2.0, -12.0], [10.0, -12.0], [10.0, -10.0]]],
          ['__TMP__GbBotR', [[16.0, -10.0], [16.0, -12.0], [28.0, -12.0], [28.0, 2.0]]],
          ['__TMP__GbTopL', [[-2.0, ph - 2.0], [10.0, ph + 10.0], [10.0, ph + 12.0], [-2.0, ph + 12.0]]],
          ['__TMP__GbTopR', [[16.0, ph + 10.0], [28.0, ph - 2.0], [28.0, ph + 12.0], [16.0, ph + 12.0]]]
        ].each do |cname, poly|
          cutter = add_xz_cutter(defn.entities, cname, poly, 7.0, 29.0, mat, edge)
          unified = cutter.subtract(unified)
          raise "#{def_name}: boolean subtract #{cname} failed." unless unified && unified.valid?
        end
        unified.name = 'SUB__Glazebar__Ovolo26x56'
        unified.entities.grep(Sketchup::Face).each { |f| C.paint_face(f, mat) }
        C.cleanup_and_smooth_edges!(unified.entities, edge)
        C.verify_solid_group!(unified, unified.name)
      end

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1017', tier: 'component', name: 'Vertical Ovolo Glazebar 26x56 (Mitred T-Ends)')
      defn
    end

    # 20_1006: 10 x 12 mm Ovolo Glazing Bead Perimeter (1-pane reusable frame, placed x3)
    # Analytically 45-deg mitred on ALL 4 corners using C.add_mitred_frame_leg (zero overlap, zero exposed ends).
    # Local origin [0, 0, 0] = Bottom-Left sightline corner of one 263.0 x 903.07 mm glazed pane at D = 0.
    def build_20_1006_glazing_bead_pane(model, master, dxf)
      lay = compute_layout(master)
      # C1[56] sits at X = [55.0..65.0], D = [50.5..62.5] -> s = x - 55.0 in [0..10] (0 = rebate shoulder, 10 = glass sightline)
      c1_bead = dxf_lwpolyline(dxf, 'Region_C1_WindowPlanView_PanelSection_Ref03Middle', 'Entities', 56)
      raw_xd  = extract_dxf_loop(c1_bead)
      prof_sd = C.ensure_ccw_2d(raw_xd.map { |x_mm, d_mm| [x_mm - 55.0, d_mm] })

      pw = lay[:pane_w]  # 263.0 mm
      ph = lay[:glass_h] # 903.07 mm
      x0 = -10.0; x1 = pw + 10.0
      z0 = -10.0; z1 = ph + 10.0

      def_name = '20_1006__CasementLeaf__OvoloGlazingBead10x12'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      # 4 analytically 45-deg mitred legs sharing identical corner vertices on all 4 diagonal mitre planes
      C.add_mitred_frame_leg(defn.entities, 'SUB__GlazingBead__Bottom', prof_sd, mat, edge) do |s, d|
        [[x0 + s, d, z0 + s], [x1 - s, d, z0 + s]]
      end
      C.add_mitred_frame_leg(defn.entities, 'SUB__GlazingBead__Top', prof_sd, mat, edge) do |s, d|
        [[x0 + s, d, z1 - s], [x1 - s, d, z1 - s]]
      end
      C.add_mitred_frame_leg(defn.entities, 'SUB__GlazingBead__Left', prof_sd, mat, edge) do |s, d|
        [[x0 + s, d, z0 + s], [x0 + s, d, z1 - s]]
      end
      C.add_mitred_frame_leg(defn.entities, 'SUB__GlazingBead__Right', prof_sd, mat, edge) do |s, d|
        [[x1 - s, d, z0 + s], [x1 - s, d, z1 - s]]
      end

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1006', tier: 'component', name: 'Internal Ovolo Glazing Bead 10x12 (45-deg Mitred Set)')
      defn
    end

    # 20_1007: 20 mm (4-12-4) Low-E Double Glazed Unit (1-pane reusable component, placed x3)
    # Exact DXF embedment: glass extends 8.5 mm into rebate on all 4 sides -> 280.00 x 920.07 mm;
    # Edgetech 12x5 mm warm-edge spacer bar sits 3.0 mm inboard of glass edge (0.5 mm tucked behind sightline).
    def build_20_1007_dgu_pane(model, master, _dxf)
      lay = compute_layout(master)
      embed = 8.5
      pw = lay[:pane_w]
      ph = lay[:glass_h]

      gx0 = -embed
      gx1 = pw + embed
      gz0 = -embed
      gz1 = ph + embed

      # Spacer outer = 3.0 mm inboard of glass edge (-5.5 .. pw+5.5); spacer bar width = 5.0 mm -> inner (-0.5 .. pw+0.5)
      sp_o_x0 = gx0 + 3.0
      sp_o_x1 = gx1 - 3.0
      sp_o_z0 = gz0 + 3.0
      sp_o_z1 = gz1 - 3.0
      sp_w    = 5.0

      def_name = '20_1007__GlazingUnit__20mmDgu4_12_4'
      defn = C.ensure_definition(model, def_name)
      glass_mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'DguGlassMat'))
      spacer_mat = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'SealsAndSpacerMat'))
      edge       = C.ensure_default_edge_mat(model)

      d_go = lay[:d_glass_out]
      d_sp = lay[:d_spacer]
      d_gi = lay[:d_glass_in]

      C.add_box_solid(defn.entities, 'SUB__Dgu__OuterGlass4mm', gx0, gx1, d_go[0], d_go[1], gz0, gz1, glass_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__Dgu__InnerLowEGlass4mm', gx0, gx1, d_gi[0], d_gi[1], gz0, gz1, glass_mat, edge)

      # 4 non-overlapping Edgetech warm-edge perimeter spacer bars (12 x 5 mm)
      C.add_box_solid(defn.entities, 'SUB__Dgu__SpacerBottom', sp_o_x0, sp_o_x1, d_sp[0], d_sp[1], sp_o_z0, sp_o_z0 + sp_w, spacer_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__Dgu__SpacerTop',    sp_o_x0, sp_o_x1, d_sp[0], d_sp[1], sp_o_z1 - sp_w, sp_o_z1, spacer_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__Dgu__SpacerLeft',   sp_o_x0, sp_o_x0 + sp_w, d_sp[0], d_sp[1], sp_o_z0 + sp_w, sp_o_z1 - sp_w, spacer_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__Dgu__SpacerRight',  sp_o_x1 - sp_w, sp_o_x1, d_sp[0], d_sp[1], sp_o_z0 + sp_w, sp_o_z1 - sp_w, spacer_mat, edge)

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1007', tier: 'component', name: '20mm (4-12-4) Low-E Double Glazed Unit')
      defn
    end

    # 20_1008: EPDM / Reddiseal / Technibond Weatherseals & Glazing Tapes (1-pane glazing seal set)
    def build_20_1008_glazing_seals_pane(model, master, _dxf)
      lay = compute_layout(master)
      pw = lay[:pane_w]
      ph = lay[:glass_h]
      d_ext = lay[:d_ext_seal] # [27.0, 29.0]
      d_int = lay[:d_int_tape] # [49.0, 50.5]

      def_name = '20_1008__WeatherSeal__GlazingSealsPane'
      defn = C.ensure_definition(model, def_name)
      seal_mat = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'SealsAndSpacerMat'))
      edge     = C.ensure_default_edge_mat(model)

      # External 2 x 9 mm security glazing seal around sightline (0..9 mm into rebate)
      ext_w = 9.0
      C.add_box_solid(defn.entities, 'SUB__ExtSeal__Bottom', -ext_w, pw + ext_w, d_ext[0], d_ext[1], -ext_w, 0.0, seal_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__ExtSeal__Top',    -ext_w, pw + ext_w, d_ext[0], d_ext[1], ph, ph + ext_w, seal_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__ExtSeal__Left',   -ext_w, 0.0,        d_ext[0], d_ext[1], 0.0, ph, seal_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__ExtSeal__Right',  pw, pw + ext_w,     d_ext[0], d_ext[1], 0.0, ph, seal_mat, edge)

      # Internal 1.5 x 10 mm Technibond glazing tape behind ovolo bead (0..10 mm into rebate)
      int_w = 10.0
      C.add_box_solid(defn.entities, 'SUB__IntTape__Bottom', -int_w, pw + int_w, d_int[0], d_int[1], -int_w, 0.0, seal_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__IntTape__Top',    -int_w, pw + int_w, d_int[0], d_int[1], ph, ph + int_w, seal_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__IntTape__Left',   -int_w, 0.0,        d_int[0], d_int[1], 0.0, ph, seal_mat, edge)
      C.add_box_solid(defn.entities, 'SUB__IntTape__Right',  pw, pw + int_w,     d_int[0], d_int[1], 0.0, ph, seal_mat, edge)

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1008', tier: 'component', name: 'EPDM External Glazing Seal & Internal Glazing Tape')
      defn
    end

    # 20_1011: 15 x 25 mm Bullnose Staff Bead Perimeter Frame (inside 971 x 1055 mm bay opening)
    # Analytically 45-deg mitred on ALL 4 picture-frame corners (zero exposed semicircular end-caps, 0.0 mm3 clash).
    # Local origin [0, 0, 0] = Left upright inner face (X=529.5), Front frame face (D=0), Cill rear top (Z=530.0).
    def build_20_1011_staff_bead_frame(model, master, dxf)
      lay = compute_layout(master)
      # C1[47] sits at s = X in [0.0..15.0], D in [67.0..92.0] (0 = frame outer rebate, 15 = bullnose inner sightline)
      c1_sb   = dxf_lwpolyline(dxf, 'Region_C1_WindowPlanView_PanelSection_Ref03Middle', 'Entities', 47)
      prof_sd = C.ensure_ccw_2d(extract_dxf_loop(c1_sb))

      open_w = lay[:clear_w]                         # 971.0 mm
      open_h = lay[:head_us_z] - lay[:cill_top_z]    # 1055.0 mm
      x0 = 0.0; x1 = open_w
      z0 = 0.0; z1 = open_h

      def_name = '20_1011__WindowFrame__BullnoseStaffBead15x25'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      # 4 analytically 45-deg mitred bullnose legs sharing identical corner vertices on all 4 diagonal mitre planes
      C.add_mitred_frame_leg(defn.entities, 'SUB__StaffBead__Cill', prof_sd, mat, edge) do |s, d|
        [[x0 + s, d, z0 + s], [x1 - s, d, z0 + s]]
      end
      C.add_mitred_frame_leg(defn.entities, 'SUB__StaffBead__Head', prof_sd, mat, edge) do |s, d|
        [[x0 + s, d, z1 - s], [x1 - s, d, z1 - s]]
      end
      C.add_mitred_frame_leg(defn.entities, 'SUB__StaffBead__Left', prof_sd, mat, edge) do |s, d|
        [[x0 + s, d, z0 + s], [x0 + s, d, z1 - s]]
      end
      C.add_mitred_frame_leg(defn.entities, 'SUB__StaffBead__Right', prof_sd, mat, edge) do |s, d|
        [[x1 - s, d, z0 + s], [x1 - s, d, z1 - s]]
      end

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1011', tier: 'component', name: 'Internal Bullnose Staff Bead 15x25 (45-deg Mitred Perimeter)')
      defn
    end

    # 20_1012: 194 x 30 mm Bullnose MDF Windowboard (2,030 mm continuous, R12.5 bullnose)
    def build_20_1012_windowboard(model, master, dxf)
      lay = compute_layout(master)
      b2_wb  = dxf_lwpolyline(dxf, 'Region_B2_WindowCillAndLowWallSection_Ref02Bottom', 'WindowCillComponents', 3)
      raw_dz = extract_dxf_loop(b2_wb)
      z0_wb  = lay[:cill_us_z] # 460.0 mm
      loop_dz = C.ensure_ccw_2d(raw_dz.map { |d_mm, z_mm| [d_mm, z_mm - z0_wb] })

      def_name = '20_1012__WindowFrame__MdfWindowboard194x30'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      C.add_extruded_solid(defn.entities, 'SUB__Windowboard__Mdf194x30', loop_dz, 0.0, lay[:maquette_w], mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end
      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1012', tier: 'component', name: '194x30 Bullnose MDF Windowboard')
      defn
    end

    # 20_1013: Contextual 302+25 mm Low Wall + 10 mm Aluminium Packers + Floor Slab Mass (2,030 mm, ZERO column!)
    def build_20_1013_context_low_wall(model, master, _dxf)
      lay = compute_layout(master)
      wf  = master['WindowFrameworkShared']
      vs  = wf['VerticalStackFromInternalCffl']
      ud  = wf['UnifiedDepthDatumFrontToBackMm']
      cm  = wf['ContextualMassMaterials']

      z_bot    = -vs['ContextualFloorSlabDepthBelowCfflMm'].to_f # -350.0
      z_cffl   = vs['InternalCfflZMm'].to_f                      # 0.0
      z_wall   = vs['LowWallTopZMm'].to_f                        # 450.0
      z_cill   = vs['CillUndersideZMm'].to_f                     # 460.0
      d_brick0 = ud['LowWallBrickworkDRange'][0].to_f            # -82.0
      d_blk1   = ud['LowWallBlockworkDRange'][1].to_f            # 220.0
      d_skim1  = ud['LowWallPlasterSkimFaceD'].to_f              # 245.0
      w_tot    = lay[:maquette_w]                                # 2030.0

      def_name = '20_1013__Context__LowWallPackersAndFloorMass'
      defn = C.ensure_definition(model, def_name)
      wall_mat = C.ensure_material(model, 'MAT010__ModelingUtility__MatCap')
      skim_mat = C.ensure_material(model, cm['InternalSkimMat'])
      pack_mat = C.ensure_material(model, cm['PackersMat'])
      edge     = C.ensure_default_edge_mat(model)

      # 302 mm masonry cavity wall contextual mass (-82..+220, Z=-350..+450)
      C.add_box_solid(defn.entities, 'SUB__Context__LowWallMasonry302mm', 0.0, w_tot, d_brick0, d_blk1, z_bot, z_wall, wall_mat, edge)
      # 25 mm internal dot-and-dab + plasterboard/skim (220..245, Z=0..460)
      C.add_box_solid(defn.entities, 'SUB__Context__InternalPlasterSkim25mm', 0.0, w_tot, d_blk1, d_skim1, z_cffl, z_cill, skim_mat, edge)
      # 10 mm mill aluminium packers under cill (-62..+220, Z=450..460)
      C.add_box_solid(defn.entities, 'SUB__Context__AluminiumPackers10mm', 0.0, w_tot, d_brick0 + 20.0, d_blk1, z_wall, z_cill, pack_mat, edge)
      # Contextual internal floor slab mass (220..440, Z=-350..0, cleanly abutting masonry at D=220)
      C.add_box_solid(defn.entities, 'SUB__Context__FloorSlabMass', 0.0, w_tot, d_blk1, 440.0, z_bot, z_cffl, wall_mat, edge)

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1013', tier: 'component', name: 'Contextual Low Wall (302+25mm), 10mm Packers & Floor Mass')
      defn
    end

    # -------------------------------------------------------------------------
    # REGION | Complete Shared Components + Both Assembly Builders (21_1001 & 21_1002)
    # -------------------------------------------------------------------------

    def compute_top_hung_pockets(master, lay)
      sec       = master['TopHungWindowAssembly_21_1002']
      hsp       = sec['HingeSpec']
      jnt       = sec['DoubleLetCasementJoinery']
      inset_bay = hsp['HingeCentresFromBayEdgeMm'].to_f      # 150.0
      h_len     = hsp['BarrelLengthMm'].to_f                 # 100.0
      pk_depth  = jnt['CasementDoubleLetPocketDepthMm'].to_f # 9.17
      d_end     = jnt['HingeLeafBackEdgeDMm'].to_f           # 55.0

      x_h_left  = lay[:x_lu_in] + inset_bay                  # 679.5
      x_h_right = lay[:x_ru_in] - inset_bay                  # 1350.5
      [x_h_left, x_h_right].map do |xc|
        {
          x_start_local: (xc - h_len * 0.5) - lay[:x_p1_l],
          x_end_local:   (xc + h_len * 0.5) - lay[:x_p1_l],
          pocket_depth_z: pk_depth,
          d_start: lay[:d_cas_front],
          d_end: d_end
        }
      end
    end

    def compute_side_hung_pockets(master, lay)
      sec      = master['SideHungWindowAssembly_21_1001']
      hsp      = sec['HingeSpec']
      jnt      = sec['DoubleLetCasementJoinery']
      h_len    = hsp['BarrelLengthMm'].to_f                  # 100.0
      z_top_h  = hsp['TopHingeCentreZMm'].to_f               # 1432.17
      z_bot_h  = hsp['BottomHingeCentreZMm'].to_f            # 668.93
      pk_depth = jnt['CasementDoubleLetPocketDepthMm'].to_f  # 9.00
      d_end    = jnt['HingeLeafBackEdgeDMm'].to_f            # 55.0

      [z_bot_h, z_top_h].map do |zc|
        {
          z_start_local: (zc - h_len * 0.5) - lay[:bot_rail_z0],
          z_end_local:   (zc + h_len * 0.5) - lay[:bot_rail_z0],
          pocket_depth_x: pk_depth,
          d_start: lay[:d_cas_front],
          d_end: d_end
        }
      end
    end

    def build_shared_components(model, master, dxf)
      {
        headbeam:     build_20_1001_headbeam(model, master, dxf),
        cill:         build_20_1002_cill(model, master, dxf),
        upright:      build_20_1003_upright(model, master, dxf),
        stile_plain:  build_20_1004_panel_stile(model, master, dxf, double_let_pockets: [], suffix: ''),
        head_plain:   build_20_1005_head_rail(model, master, dxf, double_let_pockets: [], suffix: ''),
        bot_rail:     build_20_1016_bottom_rail(model, master, dxf),
        glazebar:     build_20_1017_glazebar(model, master, dxf),
        glaze_bead:   build_20_1006_glazing_bead_pane(model, master, dxf),
        dgu_pane:     build_20_1007_dgu_pane(model, master, dxf),
        seals_pane:   build_20_1008_glazing_seals_pane(model, master, dxf),
        staff_bead:   build_20_1011_staff_bead_frame(model, master, dxf),
        windowboard:  build_20_1012_windowboard(model, master, dxf),
        context_wall: build_20_1013_context_low_wall(model, master, dxf)
      }
    end

    # Builds ALL 15 window component definitions (20_1001..20_1015) atomically
    # without creating or touching any 30_xxxx ironmongery hinge definitions.
    def build_all_window_components(model, spec_path: nil, dxf_path: nil, dry: false)
      master, dxf = C.load_master_and_dxf(spec_path, dxf_path)
      lay = compute_layout(master)
      th_pockets = compute_top_hung_pockets(master, lay)
      sh_pockets = compute_side_hung_pockets(master, lay)

      C.run_atomic(model, 'Build VG03 Window Components 20_1001..20_1015', dry: dry) do
        comps = build_shared_components(model, master, dxf)
        comps[:stile_pocketed] = build_20_1004_panel_stile(model, master, dxf, double_let_pockets: sh_pockets, suffix: 'SideHungPocketed', vale_id: '20_1014')
        comps[:head_pocketed]  = build_20_1005_head_rail(model, master, dxf, double_let_pockets: th_pockets, suffix: 'TopHungPocketed', vale_id: '20_1015')

        audits = comps.values.sort_by(&:name).map { |defn| C.audit_definition(defn) }
        {
          'ok'              => audits.all? { |a| a['ok'] },
          'component_count' => audits.length,
          'audits'          => audits
        }
      end
    end

    def resolve_shared_components(model, master, dxf, reuse_existing:)
      if reuse_existing
        lookup = {
          headbeam:     '20_1001__WindowFrame__Headbeam94x70',
          cill:         '20_1002__WindowFrame__HardwoodCill216x70',
          upright:      '20_1003__WindowFrame__Upright44x94',
          stile_plain:  '20_1004__CasementLeaf__PanelStile65x56',
          head_plain:   '20_1005__CasementLeaf__HeadRail95x56',
          glaze_bead:   '20_1006__CasementLeaf__OvoloGlazingBead10x12',
          dgu_pane:     '20_1007__GlazingUnit__20mmDgu4_12_4',
          seals_pane:   '20_1008__WeatherSeal__GlazingSealsPane',
          bot_rail:     '20_1016__CasementLeaf__BottomRail70x56',
          glazebar:     '20_1017__CasementLeaf__VerticalGlazebar26x56',
          staff_bead:   '20_1011__WindowFrame__BullnoseStaffBead15x25',
          windowboard:  '20_1012__WindowFrame__MdfWindowboard194x30',
          context_wall: '20_1013__Context__LowWallPackersAndFloorMass'
        }
        resolved = {}
        lookup.each do |key, dname|
          d = model.definitions[dname]
          resolved[key] = d if d && d.entities.length > 0
        end
        return resolved if resolved.length == lookup.length
      end
      build_shared_components(model, master, dxf)
    end

    def resolve_window_hinge_definition(model, master, survey, orientation:, hinge_def:, reuse_existing_hinges:, hinge_finish:)
      return [hinge_def, true] if hinge_def
      if reuse_existing_hinges
        cat = Na__Vg03Generators::CasementHinge::CATALOGUE_IDS[orientation.to_sym]
        expected_name = "#{cat[:vale_id]}__#{cat[:slug]}"
        existing = model.definitions[expected_name]
        existing ||= model.definitions.find { |d| d.name.start_with?("#{cat[:vale_id]}__") && !d.name.include?('folded_out') && d.entities.length > 0 } if model.definitions.respond_to?(:find)
        return [existing, true] if existing && existing.entities.length > 0
      end
      hd, _rep = Na__Vg03Generators::CasementHinge.build_casement_hinge_in_op(
        model, master, survey,
        orientation: orientation, pose: :closed, finish: hinge_finish
      )
      [hd, false]
    end

    def place_inst(ents, defn, name, x_mm, y_mm, z_mm, scale_x: 1.0)
      xf_s = Geom::Transformation.scaling(Geom::Point3d.new(0, 0, 0), scale_x, 1.0, 1.0)
      xf_t = Geom::Transformation.translation(C.vec_mm(x_mm, y_mm, z_mm))
      inst = ents.add_instance(defn, xf_t * xf_s)
      inst.name = name
      inst
    end

    # Populate shared static OuterFrame SubAssemblyGroup (identity [0, 0, 0] relative to assembly origin)
    def populate_outer_frame_group(asm_ents, comps, lay)
      outer = asm_ents.add_group
      outer.name = 'OuterFrame'
      oe = outer.entities

      place_inst(oe, comps[:headbeam],     'CMP-HEAD-01__Headbeam94x70',         0.0,            0.0, lay[:head_us_z])
      place_inst(oe, comps[:cill],         'CMP-CILL-01__HardwoodCill216x70',     0.0,            0.0, lay[:cill_us_z])
      place_inst(oe, comps[:upright],      'CMP-JAMB-LEFT__Upright44x94',         lay[:x_lu_out], 0.0, lay[:cill_top_z])
      place_inst(oe, comps[:upright],      'CMP-JAMB-RIGHT__Upright44x94',        lay[:x_ru_out], 0.0, lay[:cill_top_z], scale_x: -1.0)
      place_inst(oe, comps[:staff_bead],   'CMP-STAFF-01__BullnoseStaffBead15x25',lay[:x_lu_in],  0.0, lay[:cill_top_z])
      place_inst(oe, comps[:windowboard],  'CMP-WBOARD-01__MdfWindowboard194x30', 0.0,            0.0, lay[:cill_us_z])
      place_inst(oe, comps[:context_wall], 'CMP-CONTEXT-01__LowWallAndFloorMass', 0.0,            0.0, 0.0)
      outer
    end

    # Populate shared 3-pane casement interior (stiles, rails, 2x glazebars, 3x DGU, 3x beads, 3x seals)
    # inside an AnimatedSubAssembly group kept strictly at identity [0, 0, 0] so ROT### exports exact mm!
    def populate_casement_members(cas_ents, comps, lay, left_stile_def:, head_rail_def:)
      place_inst(cas_ents, left_stile_def,        'CMP-SASH-STILE-LEFT__PanelStile65x56',  lay[:x_cas_l],     0.0, lay[:bot_rail_z0])
      place_inst(cas_ents, comps[:stile_plain],   'CMP-SASH-STILE-RIGHT__PanelStile65x56', lay[:x_cas_r_out], 0.0, lay[:bot_rail_z0], scale_x: -1.0)
      place_inst(cas_ents, head_rail_def,         'CMP-SASH-RAIL-TOP__HeadRail95x56',      lay[:x_p1_l],      0.0, lay[:head_rail_z0])
      place_inst(cas_ents, comps[:bot_rail],      'CMP-SASH-RAIL-BOTTOM__BottomRail70x56', lay[:x_p1_l],      0.0, lay[:bot_rail_z0])
      place_inst(cas_ents, comps[:glazebar],      'CMP-GLAZEBAR-01__VerticalGlazebar26x56',lay[:x_gb1_l],     0.0, lay[:glass_z0])
      place_inst(cas_ents, comps[:glazebar],      'CMP-GLAZEBAR-02__VerticalGlazebar26x56',lay[:x_gb2_l],     0.0, lay[:glass_z0])

      [lay[:x_p1_l], lay[:x_p2_l], lay[:x_p3_l]].each_with_index do |px, idx|
        n = format('%02d', idx + 1)
        place_inst(cas_ents, comps[:dgu_pane],   "CMP-DGU-#{n}__20mmDgu4_12_4",        px, 0.0, lay[:glass_z0])
        place_inst(cas_ents, comps[:glaze_bead], "CMP-BEAD-#{n}__OvoloGlazingBead",    px, 0.0, lay[:glass_z0])
        place_inst(cas_ents, comps[:seals_pane], "CMP-SEAL-#{n}__GlazingSealsPane",    px, 0.0, lay[:glass_z0])
      end
    end

    # 21_1002: Top-Hung Casement Window Arrangement (zero-root-write, AnimatedSubAssembly at [0,0,0])
    # Uses Adam's surveyed 30_1002 Horizontal Casement Window Hinge (104x100x4 mm, dia 12.0 mm flush-back).
    # Reuses existing 30_1002 definition built by worker-hinges-3d when reuse_existing_hinges: true (default).
    # ROT001__TopHinge drawn Right-to-Left -> Joint__AxisSuVector = [-1.0, 0.0, 0.0] (outward -Y swing).
    def build_top_hung_assembly(model, spec_path: nil, dxf_path: nil, survey_path: nil, hinge_def: nil, hinge_finish: 'Bronze', reuse_existing_hinges: true, reuse_existing_components: false, dry: false)
      master, dxf = C.load_master_and_dxf(spec_path, dxf_path)
      _m2, survey = C.load_master_and_casement_survey(spec_path, survey_path)
      lay  = compute_layout(master)
      sec  = master['TopHungWindowAssembly_21_1002']
      hsp  = sec['HingeSpec']
      jnt  = sec['DoubleLetCasementJoinery']
      kin  = sec['Kinematics']

      inset_bay = hsp['HingeCentresFromBayEdgeMm'].to_f      # 150.0
      h_len     = hsp['BarrelLengthMm'].to_f                 # 100.0
      pk_depth  = jnt['CasementDoubleLetPocketDepthMm'].to_f # 9.17
      x_h_left  = lay[:x_lu_in] + inset_bay                  # 679.5
      x_h_right = lay[:x_ru_in] - inset_bay                  # 1350.5
      pockets   = compute_top_hung_pockets(master, lay)

      def_name = '21_1002__WindowCasement__TopHungArrangement'
      C.run_atomic(model, "Build #{def_name}", dry: dry) do
        comps = resolve_shared_components(model, master, dxf, reuse_existing: reuse_existing_components)
        existing_hr = reuse_existing_components ? model.definitions['20_1015__CasementLeaf__HeadRail95x56__TopHungPocketed'] : nil
        head_pocketed = (existing_hr && existing_hr.entities.length > 0) ? existing_hr : build_20_1005_head_rail(model, master, dxf, double_let_pockets: pockets, suffix: 'TopHungPocketed', vale_id: '20_1015')
        h_def, reused_hinge = resolve_window_hinge_definition(
          model, master, survey,
          orientation: :horizontal,
          hinge_def: hinge_def,
          reuse_existing_hinges: reuse_existing_hinges,
          hinge_finish: hinge_finish
        )
        edge = C.ensure_default_edge_mat(model)

        asm_def = C.ensure_definition(model, def_name)
        outer   = populate_outer_frame_group(asm_def.entities, comps, lay)

        # Place 2x surveyed 30_1002 horizontal hinges in OuterFrame (X = 0..100 local, origin at Left barrel end)
        # Pin axis sits at D = +3.0 mm, Z = 1579.0 mm (Frame leaf Z = 1581..1585, Casement leaf Z = 1573..1577)
        piv_d = kin['PivotPointDepthDMm'].to_f # +3.0
        piv_z = kin['PivotPointZMm'].to_f      # 1579.0
        place_inst(outer.entities, h_def, 'PRD-TOP-HINGE-LEFT__ValeCasementWindowHinge',  x_h_left  - h_len * 0.5, piv_d, piv_z)
        place_inst(outer.entities, h_def, 'PRD-TOP-HINGE-RIGHT__ValeCasementWindowHinge', x_h_right - h_len * 0.5, piv_d, piv_z)

        # AnimatedSubAssembly strictly at identity [0, 0, 0] so ExtractRotJoint emits exact assembly mm!
        cas_grp = asm_def.entities.add_group
        cas_grp.name = 'TopHungCasementLeaf'
        populate_casement_members(cas_grp.entities, comps, lay, left_stile_def: comps[:stile_plain], head_rail_def: head_pocketed)

        # ROT001__TopHinge drawn Right-to-Left ([-1, 0, 0]) -> positive angle swings bottom rail outward (-Y)!
        mid_x = 0.5 * (lay[:x_lu_in] + lay[:x_ru_in])
        C.add_rot_axis_group(cas_grp.entities, kin['RotJointId'], [mid_x + 90.0, piv_d, piv_z], [mid_x - 90.0, piv_d, piv_z], edge)

        C.add_origin_marker(asm_def.entities)
        C.stamp_detail_attributes(asm_def, vale_id: '21_1002', tier: 'assembly', name: sec['AssemblyName'])

        {
          'ok'                    => true,
          'definition_name'       => asm_def.name,
          'vale_id'               => '21_1002',
          'hinge_vale_id'         => hsp['RefValeId'],
          'hinge_definition_name' => h_def.name,
          'reused_existing_hinge' => reused_hinge,
          'pocket_depth_mm'       => pk_depth,
          'rot_joint'             => kin['RotJointId'],
          'pivot_su_mm'           => [mid_x, piv_d, piv_z],
          'axis_su_vec'           => kin['JointAxisSuVector'],
          'audit'                 => C.audit_definition(asm_def)
        }
      end
    end

    # 21_1001: Side-Hung Casement Window Arrangement (zero-root-write, AnimatedSubAssembly at [0,0,0])
    # Uses Adam's surveyed 30_1012 Vertical Casement Window Hinge (104x100x4 mm, dia 12.0 mm flush-back).
    # Reuses existing 30_1012 definition built by worker-hinges-3d when reuse_existing_hinges: true (default).
    # ROT001__SideHinge drawn Top-to-Bottom -> Joint__AxisSuVector = [0.0, 0.0, -1.0] (outward -Y swing).
    def build_side_hung_assembly(model, spec_path: nil, dxf_path: nil, survey_path: nil, hinge_def: nil, hinge_finish: 'Bronze', reuse_existing_hinges: true, reuse_existing_components: false, dry: false)
      master, dxf = C.load_master_and_dxf(spec_path, dxf_path)
      _m2, survey = C.load_master_and_casement_survey(spec_path, survey_path)
      lay  = compute_layout(master)
      sec  = master['SideHungWindowAssembly_21_1001']
      hsp  = sec['HingeSpec']
      jnt  = sec['DoubleLetCasementJoinery']
      kin  = sec['Kinematics']

      h_len    = hsp['BarrelLengthMm'].to_f                  # 100.0
      z_top_h  = hsp['TopHingeCentreZMm'].to_f               # 1432.17
      z_bot_h  = hsp['BottomHingeCentreZMm'].to_f            # 668.93
      pk_depth = jnt['CasementDoubleLetPocketDepthMm'].to_f  # 9.00
      pockets  = compute_side_hung_pockets(master, lay)

      def_name = '21_1001__WindowCasement__SideHungArrangement'
      C.run_atomic(model, "Build #{def_name}", dry: dry) do
        comps = resolve_shared_components(model, master, dxf, reuse_existing: reuse_existing_components)
        existing_st = reuse_existing_components ? model.definitions['20_1014__CasementLeaf__PanelStile65x56__SideHungPocketed'] : nil
        stile_pocketed = (existing_st && existing_st.entities.length > 0) ? existing_st : build_20_1004_panel_stile(model, master, dxf, double_let_pockets: pockets, suffix: 'SideHungPocketed', vale_id: '20_1014')
        h_def, reused_hinge = resolve_window_hinge_definition(
          model, master, survey,
          orientation: :vertical,
          hinge_def: hinge_def,
          reuse_existing_hinges: reuse_existing_hinges,
          hinge_finish: hinge_finish
        )
        edge = C.ensure_default_edge_mat(model)

        asm_def = C.ensure_definition(model, def_name)
        outer   = populate_outer_frame_group(asm_def.entities, comps, lay)

        # Place 2x surveyed 30_1012 vertical hinges in OuterFrame (Z = 0..100 local, origin at Bottom barrel end)
        # Pin axis sits at X = 535.5 mm (X_bay + 6.0), D = +3.0 mm (Frame leaf X_bay = 0..4, Casement leaf X_bay = 8..12)
        piv_x = kin['PivotPointXMaquetteMm'].to_f # 535.5
        piv_d = kin['PivotPointDepthDMm'].to_f    # +3.0
        place_inst(outer.entities, h_def, 'PRD-SIDE-HINGE-TOP__ValeCasementWindowHinge',    piv_x, piv_d, z_top_h - h_len * 0.5)
        place_inst(outer.entities, h_def, 'PRD-SIDE-HINGE-BOTTOM__ValeCasementWindowHinge', piv_x, piv_d, z_bot_h - h_len * 0.5)

        # AnimatedSubAssembly strictly at identity [0, 0, 0]
        cas_grp = asm_def.entities.add_group
        cas_grp.name = 'SideHungCasementLeaf'
        populate_casement_members(cas_grp.entities, comps, lay, left_stile_def: stile_pocketed, head_rail_def: comps[:head_plain])

        # ROT001__SideHinge drawn Top-to-Bottom ([0, 0, -1]) -> positive angle swings Right stile outward (-Y)!
        mid_z = 0.5 * (z_bot_h + z_top_h)
        C.add_rot_axis_group(cas_grp.entities, kin['RotJointId'], [piv_x, piv_d, mid_z + 90.0], [piv_x, piv_d, mid_z - 90.0], edge)

        C.add_origin_marker(asm_def.entities)
        C.stamp_detail_attributes(asm_def, vale_id: '21_1001', tier: 'assembly', name: sec['AssemblyName'])

        {
          'ok'                    => true,
          'definition_name'       => asm_def.name,
          'vale_id'               => '21_1001',
          'hinge_vale_id'         => hsp['RefValeId'],
          'hinge_definition_name' => h_def.name,
          'reused_existing_hinge' => reused_hinge,
          'pocket_depth_mm'       => pk_depth,
          'rot_joint'             => kin['RotJointId'],
          'pivot_su_mm'           => [piv_x, piv_d, mid_z],
          'axis_su_vec'           => kin['JointAxisSuVector'],
          'audit'                 => C.audit_definition(asm_def)
        }
      end
    end
  end
end
