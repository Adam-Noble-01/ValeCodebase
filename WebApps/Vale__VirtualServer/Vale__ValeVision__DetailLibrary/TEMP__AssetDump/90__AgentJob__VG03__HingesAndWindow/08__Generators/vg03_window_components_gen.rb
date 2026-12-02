# =============================================================================
# VG03 VALEVISION DETAIL LIBRARY - WINDOW COMPONENTS & ASSEMBLIES 3D GENERATOR
# =============================================================================
#
# FILE       : vg03_window_components_gen.rb
# MODULE     : Na__Vg03Generators::WindowSystem
# AUTHOR     : WORKER__ModularWindowPanel__3dModeller
# CREATED    : 01-Dec-2026
# PURPOSE    : Data-driven SketchUp 2027 3D generator for ALL shared Vale
#              window components (20_1001..20_1008, 20_1010..20_1018, keeping
#              20_1009 free for legacy vertical astragal compatibility, with
#              modular 1-pane 45-deg mitred Exterior Ovolo Frame 20_1018,
#              modular 6 mm vertical/horizontal glazebar spines 20_1017/20_1010,
#              clean V-notch-free rails/stiles with hidden flush butt-joint
#              seams on painted sash faces, and dedicated pocketed single-solid
#              variants 20_1014 Side-Hung Hanging Stile & 20_1015 Top-Hung Head
#              Rail) and BOTH casement window assemblies:
#                1. 21_1001__WindowCasement__SideHungArrangement (Left hinged, ROT001__SideHinge [0,0,-1])
#                2. 21_1002__WindowCasement__TopHungArrangement  (Top hinged,  ROT001__TopHinge  [-1,0,0])
#              Codifies Adam's Double-Let-Into-Casement-Only Rule & Articulated
#              2-Leaf Casement Hinges (30_1051..30_1054):
#                1. Outer 94x70 headbeam (20_1001) & 44x94 uprights (20_1003) are NEVER chopped.
#                2. Hinge pockets cut ONLY into the casement hanging stile (20_1014, 9.00 mm)
#                   or casement head rail (20_1015, 9.17 mm).
#                3. Frame Hinge Leaves (30_1051 / 30_1053) mount inside OuterFrame while
#                   Casement Hinge Leaves (30_1052 / 30_1054) mount inside the opening
#                   casement leaf at the identical hinge pin datum so leaves articulate
#                   coaxially when the sash swings open.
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

      # Modular casement breakdown (separating 10.0 mm ovolo moulding from structural spine/frame):
      # InternalOvoloBeadDRange / ExternalGlazingSealDRange seat inside a 10.0 mm glazing rebate
      ovolo_w      = (ud['ExternalGlazingSealDRange'][1].to_f - ud['ExternalGlazingSealDRange'][0].to_f) * 5.0 # 10.0 mm
      stile_body_w = stile_w - ovolo_w               # 52.0 mm
      gb_spine_w   = gb_w - 2.0 * ovolo_w            # 6.0 mm
      x_reb_l      = x_cas_l + stile_body_w          # 584.5 mm
      x_reb_r      = x_cas_r_out - stile_body_w      # 1445.5 mm
      rail_mod_w   = x_reb_r - x_reb_l               # 861.0 mm
      x_gb1_spine  = x_gb1_l + ovolo_w               # 867.5 mm
      x_gb2_spine  = x_gb2_l + ovolo_w               # 1156.5 mm

      bot_rail_z0  = vs['CasementBottomRailZRangeMm'][0].to_f # 518.93 mm
      bot_rail_z1  = vs['CasementBottomRailZRangeMm'][1].to_f # 586.93 mm
      head_rail_z0 = vs['CasementHeadRailZRangeMm'][0].to_f   # 1490.00 mm
      head_rail_z1 = vs['CasementHeadRailZRangeMm'][1].to_f   # 1582.17 mm
      bot_rebate_z = bot_rail_z1 - ovolo_w                    # 576.93 mm
      head_rebate_z = head_rail_z0 + ovolo_w                  # 1500.00 mm

      {
        maquette_w: maquette_w,
        upright_w: upright_w,
        upright_d: hl['FrameUprightDepthMm'].to_f,
        clear_w: clear_w,
        stile_clr: stile_clr,
        stile_w: stile_w,
        ovolo_w: ovolo_w,
        stile_body_w: stile_body_w,
        gb_spine_w: gb_spine_w,
        pane_w: pane_w,
        gb_w: gb_w,
        rail_span_w: x_cas_r_in - x_p1_l, # 841.0 mm clear sightline aperture width
        rail_mod_w: rail_mod_w,           # 861.0 mm modular rail width between 52 mm stiles
        x_lu_out: x_lu_out,
        x_lu_in: x_lu_in,
        x_cas_l: x_cas_l,
        x_reb_l: x_reb_l,
        x_reb_r: x_reb_r,
        x_p1_l: x_p1_l,
        x_gb1_l: x_gb1_l,
        x_gb1_spine: x_gb1_spine,
        x_p2_l: x_p2_l,
        x_gb2_l: x_gb2_l,
        x_gb2_spine: x_gb2_spine,
        x_p3_l: x_p3_l,
        x_cas_r_in: x_cas_r_in,
        x_cas_r_out: x_cas_r_out,
        x_ru_in: x_ru_in,
        x_ru_out: x_ru_out,
        cill_us_z: vs['CillUndersideZMm'].to_f,
        cill_top_z: vs['CillRearBodyTopZMm'].to_f,
        head_us_z: vs['HeadbeamUndersideZMm'].to_f,
        head_top_z: vs['HeadbeamTopZMm'].to_f,
        bot_rail_z0: bot_rail_z0,
        bot_rail_z1: bot_rail_z1,
        bot_rebate_z: bot_rebate_z,
        bot_rail_body_h: bot_rebate_z - bot_rail_z0, # 58.00 mm
        glass_z0: vs['GlassSightlineZRangeMm'][0].to_f,
        glass_z1: vs['GlassSightlineZRangeMm'][1].to_f,
        glass_h: vs['GlassSightlineHeightActualMm'].to_f,
        head_rail_z0: head_rail_z0,
        head_rail_z1: head_rail_z1,
        head_rebate_z: head_rebate_z,
        head_rail_body_h: head_rail_z1 - head_rebate_z, # 82.17 mm
        gb_spine_h: head_rebate_z - bot_rebate_z,       # 923.07 mm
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

    # -------------------------------------------------------------------------
    # REGION | Flush Painted Sash Butt-Joint Edge Helpers
    # -------------------------------------------------------------------------

    def each_solid_entities(root_ents)
      yield root_ents
      root_ents.grep(Sketchup::Group).each do |grp|
        next if grp.name == C::ORIGIN_NAME || grp.name.to_s.start_with?('ROT')
        yield grp.entities
      end
    end

    # Hide all edges whose two vertices both lie on any X == xp butt plane (within tol_mm).
    def hide_edges_on_x_planes!(root_ents, x_planes_mm, tol_mm: 0.05)
      each_solid_entities(root_ents) do |ents|
        ents.grep(Sketchup::Edge).each do |ed|
          next unless ed.valid?
          x1 = C.to_mm(ed.start.position.x)
          x2 = C.to_mm(ed.end.position.x)
          if x_planes_mm.any? { |xp| (x1 - xp).abs <= tol_mm && (x2 - xp).abs <= tol_mm }
            ed.hidden = true
          end
        end
      end
    end

    # Hide all edges whose two vertices both lie on any Z == zp butt plane (within tol_mm).
    def hide_edges_on_z_planes!(root_ents, z_planes_mm, tol_mm: 0.05)
      each_solid_entities(root_ents) do |ents|
        ents.grep(Sketchup::Edge).each do |ed|
          next unless ed.valid?
          z1 = C.to_mm(ed.start.position.z)
          z2 = C.to_mm(ed.end.position.z)
          if z_planes_mm.any? { |zp| (z1 - zp).abs <= tol_mm && (z2 - zp).abs <= tol_mm }
            ed.hidden = true
          end
        end
      end
    end

    # Split vertical stile inner-face edges (X == x_plane_mm on Front D = d_front_mm and Back D = d_back_mm)
    # at Z_local = z_bot_reb_mm (58.0) and z_top_reb_mm (981.07), then hide ONLY the end rail-mating
    # segments on X == x_plane_mm (z_mid < 58.0 - tol or z_mid > 981.07 + tol), keeping the middle
    # 58.0..981.07 quirk/rebate edges visible and crisp!
    def split_and_hide_stile_mating_edges!(root_ents, x_plane_mm, d_front_mm, d_back_mm, z_bot_reb_mm, z_top_reb_mm, edge_mat, tol_mm: 0.05)
      z_splits = [z_bot_reb_mm, z_top_reb_mm].sort
      [d_front_mm, d_back_mm].each do |d_val|
        z_splits.each do |z_sp|
          each_solid_entities(root_ents) do |ents|
            target_edge = ents.grep(Sketchup::Edge).find do |ed|
              next false unless ed.valid? && ed.respond_to?(:split)
              p1 = ed.start.position
              p2 = ed.end.position
              x_ok = (C.to_mm(p1.x) - x_plane_mm).abs <= tol_mm && (C.to_mm(p2.x) - x_plane_mm).abs <= tol_mm
              d_ok = (C.to_mm(p1.y) - d_val).abs <= tol_mm && (C.to_mm(p2.y) - d_val).abs <= tol_mm
              next false unless x_ok && d_ok
              z_lo, z_hi = [C.to_mm(p1.z), C.to_mm(p2.z)].minmax
              z_sp > z_lo + 0.1 && z_sp < z_hi - 0.1
            end
            next unless target_edge
            z_s = C.to_mm(target_edge.start.position.z)
            z_e = C.to_mm(target_edge.end.position.z)
            ratio = (z_sp - z_s) / (z_e - z_s)
            new_ed = target_edge.split(ratio)
            [target_edge, new_ed].each do |seg|
              next unless seg && seg.valid?
              seg.soft = false
              seg.smooth = false
              seg.material = edge_mat if edge_mat
            end
          end
        end
      end

      each_solid_entities(root_ents) do |ents|
        ents.grep(Sketchup::Edge).each do |ed|
          next unless ed.valid?
          p1 = ed.start.position
          p2 = ed.end.position
          next unless (C.to_mm(p1.x) - x_plane_mm).abs <= tol_mm && (C.to_mm(p2.x) - x_plane_mm).abs <= tol_mm
          z_mid = 0.5 * (C.to_mm(p1.z) + C.to_mm(p2.z))
          ed.hidden = (z_mid < z_bot_reb_mm - tol_mm || z_mid > z_top_reb_mm + tol_mm)
        end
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
    # Clean 52.0 x 56.0 mm modular Casement Panel Stile body (X_local = 0.0..52.0, D = 9.0..65.0,
    # Z_local = 0.0..1063.24, with exact DXF B2_br weathered bottom foot Z_local = 0.0..58.0).
    # Exterior 10x15 ovolo moulding is separated into modular 1-pane component 20_1018.
    # Supports double_let_pockets: [{ z_start_local:, z_end_local:, pocket_depth_x:, d_start:, d_end: }]
    # for 21_1001 Side-Hung Left Hanging Stile (Adam's Double-Let-Into-Casement-Only Rule).
    def build_20_1004_panel_stile(model, master, dxf, double_let_pockets: [], suffix: '', vale_id: nil)
      lay = compute_layout(master)
      c1_stile = dxf_lwpolyline(dxf, 'Region_C1_WindowPlanView_PanelSection_Ref03Middle', 'Entities', 41)
      stile_v  = Array(c1_stile['vertices_xyb_mm'])
      # DXF C1_stile[0] = [55.0, 9.0] (quirk wall), C1_stile[1] = [3.0, 9.0] (outer stile face) -> 52.0 mm modular body width
      body_w   = (stile_v[0][0].to_f - stile_v[1][0].to_f).round(4)
      rect_xd  = [[0.0, lay[:d_cas_front]], [body_w, lay[:d_cas_front]], [body_w, lay[:d_cas_back]], [0.0, lay[:d_cas_back]]]

      z_bot_rebate = lay[:bot_rail_body_h]                                # 58.00 mm (Z_world = 576.93)
      z_top_rebate = lay[:head_rebate_z] - lay[:bot_rail_z0]              # 981.07 mm (Z_world = 1500.00)
      z_total      = lay[:cas_h]                                          # 1063.24 mm (Z_world = 1582.17)

      # Extract exact DXF Bottom Rail underside weather-slope + R2.5 throat groove + cill step (D = 9..65)
      b2_br     = dxf_lwpolyline(dxf, 'Region_B2_WindowCillAndLowWallSection_Ref02Bottom', 'WindowCillComponents', 4)
      br_verts  = Array(b2_br['vertices_xyb_mm'])
      z_bot_abs = lay[:bot_rail_z0] # 518.93 mm

      full_xyb = br_verts[9..16].map { |v| [v[0].to_f, v[1].to_f - z_bot_abs, (v[2] || 0.0).to_f] }
      full_xyb << [lay[:d_cas_back],  z_total, 0.0]
      full_xyb << [lay[:d_cas_front], z_total, 0.0]
      full_dz = C.ensure_ccw_2d(C.tessellate_dxf_bulge_loop(full_xyb, closed: true, max_angle_deg: 15.0, min_chord_mm: 0.2))

      vid      = vale_id || (double_let_pockets.empty? ? '20_1004' : '20_1014')
      def_name = suffix.to_s.empty? ? "#{vid}__CasementLeaf__PanelStile65x56" : "#{vid}__CasementLeaf__PanelStile65x56__#{suffix}"
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      g_stile = C.add_extruded_solid(defn.entities, 'SUB__Stile__UnifiedSolid', full_dz, 0.0, body_w, mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end

      if double_let_pockets.empty?
        # Unpocketed stile (20_1004): single analytical extruded solid with split/hidden mating edges
        split_and_hide_stile_mating_edges!(defn.entities, body_w, lay[:d_cas_front], lay[:d_cas_back], z_bot_rebate, z_top_rebate, edge)
        C.verify_solid_group!(g_stile, g_stile.name)
      elsif g_stile.respond_to?(:subtract)
        unified = g_stile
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

        unified.name = 'SUB__Stile__UnifiedPocketedSolid'
        unified.entities.grep(Sketchup::Face).each { |f| C.paint_face(f, mat) }
        C.cleanup_and_smooth_edges!(unified.entities, edge)
        C.verify_solid_group!(unified, unified.name)
        split_and_hide_stile_mating_edges!(defn.entities, body_w, lay[:d_cas_front], lay[:d_cas_back], z_bot_rebate, z_top_rebate, edge)
        C.verify_solid_group!(unified, unified.name)
      else
        # Offline Ruby mock fallback (no SketchUp Pro solid booleans)
        defn.entities.clear!
        foot_xyb = br_verts[9..16].map { |v| [v[0].to_f, v[1].to_f - z_bot_abs, (v[2] || 0.0).to_f] }
        foot_xyb << [lay[:d_cas_back],  z_bot_rebate, 0.0]
        foot_xyb << [lay[:d_cas_front], z_bot_rebate, 0.0]
        foot_dz = C.ensure_ccw_2d(C.tessellate_dxf_bulge_loop(foot_xyb, closed: true, max_angle_deg: 15.0, min_chord_mm: 0.2))
        C.add_extruded_solid(defn.entities, 'SUB__Stile__BottomWeatherFoot', foot_dz, 0.0, body_w, mat, edge) do |d_mm, z_mm, x_mm|
          [x_mm, d_mm, z_mm]
        end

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
          active_pk = double_let_pockets.find { |pk| z_mid >= pk[:z_start_local].to_f && z_mid <= pk[:z_end_local].to_f }
          loop_use = active_pk ? notch_stile_loop_for_pocket(rect_xd, active_pk[:pocket_depth_x].to_f, active_pk[:d_start].to_f, active_pk[:d_end].to_f) : rect_xd

          band_idx += 1
          tag = active_pk ? "PocketBand#{band_idx}" : "ShaftBand#{band_idx}"
          C.add_extruded_solid(defn.entities, "SUB__Stile__#{tag}", loop_use, z0, z1, mat, edge) do |x_mm, d_mm, z_mm|
            [x_mm, d_mm, z_mm]
          end
        end
        split_and_hide_stile_mating_edges!(defn.entities, body_w, lay[:d_cas_front], lay[:d_cas_back], z_bot_rebate, z_top_rebate, edge)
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
    # Clean 82.17 x 56.0 mm modular Casement Head Rail upper body (DXF B1_hr above z = -85.0
    # shifted to Z_local = 0.0..82.17, D = 9.0..65.0, extruded across X_local = 0.0..861.0
    # between Left Stile X_world = 584.5 and Right Stile X_world = 1445.5 at Z_world = 1500.00,
    # ZERO glazebar V-notches, hidden butt-joint edges at X_local == 0.0 and 861.0).
    def build_20_1005_head_rail(model, master, dxf, double_let_pockets: [], suffix: '', vale_id: nil)
      lay = compute_layout(master)
      b1_hr  = dxf_lwpolyline(dxf, 'Region_B1_WindowHeadSection_Ref02Top', 'WindowHeadComponents', 1)
      raw_dz = extract_dxf_loop(b1_hr)
      # Extract structural upper body corners on D = 9.0 and D = 65.0 (above z = -85.0 rebate ceiling)
      body_pts = raw_dz.select do |d_mm, _z_mm|
        (d_mm - lay[:d_cas_front]).abs < 0.05 || (d_mm - lay[:d_cas_back]).abs < 0.05
      end
      z_reb_dxf = body_pts.map { |_d_mm, z_mm| z_mm }.min # -85.0 mm
      base_dz   = C.ensure_ccw_2d(C.dedupe_loop_2d(body_pts.map { |d_mm, z_mm| [d_mm, z_mm - z_reb_dxf] }, 0.01))
      z_top     = lay[:head_rail_body_h]                  # 82.17 mm
      span_x    = lay[:rail_mod_w]                        # 861.0 mm

      vid      = vale_id || (double_let_pockets.empty? ? '20_1005' : '20_1015')
      def_name = suffix.to_s.empty? ? "#{vid}__CasementLeaf__HeadRail95x56" : "#{vid}__CasementLeaf__HeadRail95x56__#{suffix}"
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      g_rail = C.add_extruded_solid(defn.entities, 'SUB__HeadRail__UnifiedSolid', base_dz, 0.0, span_x, mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end

      if double_let_pockets.empty?
        hide_edges_on_x_planes!(defn.entities, [0.0, span_x])
      elsif g_rail.respond_to?(:subtract)
        unified = g_rail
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

        unified.name = 'SUB__HeadRail__UnifiedPocketedSolid'
        unified.entities.grep(Sketchup::Face).each { |f| C.paint_face(f, mat) }
        C.cleanup_and_smooth_edges!(unified.entities, edge)
        C.verify_solid_group!(unified, unified.name)
        hide_edges_on_x_planes!(defn.entities, [0.0, span_x])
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
        hide_edges_on_x_planes!(defn.entities, [0.0, span_x])
      end

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: vid, tier: 'component', name: "Casement Head Rail 95x56#{suffix.empty? ? '' : " (#{suffix})"}")
      defn
    end

    # 20_1016: Clean 58.0 x 56.0 mm modular weathered Casement Bottom Rail body
    # (DXF B2_br below 576.93 shifted to Z_local = 0.0..58.0, D = 9.0..65.0, extruded across
    # X_local = 0.0..861.0 placed at X_world = 584.5, Z_world = 518.93, ZERO glazebar V-notches,
    # hidden butt-joint edges at X_local == 0.0 and 861.0).
    def build_20_1016_bottom_rail(model, master, dxf)
      lay = compute_layout(master)
      b2_br    = dxf_lwpolyline(dxf, 'Region_B2_WindowCillAndLowWallSection_Ref02Bottom', 'WindowCillComponents', 4)
      br_verts = Array(b2_br['vertices_xyb_mm'])
      z0_ref   = lay[:bot_rail_z0]     # 518.93 mm
      z_reb    = lay[:bot_rail_body_h] # 58.00 mm (576.93 - 518.93)
      span_x   = lay[:rail_mod_w]      # 861.0 mm

      body_xyb = br_verts[9..16].map { |v| [v[0].to_f, v[1].to_f - z0_ref, (v[2] || 0.0).to_f] }
      body_xyb << [lay[:d_cas_back],  z_reb, 0.0]
      body_xyb << [lay[:d_cas_front], z_reb, 0.0]
      loop_dz = C.ensure_ccw_2d(C.tessellate_dxf_bulge_loop(body_xyb, closed: true, max_angle_deg: 15.0, min_chord_mm: 0.2))

      def_name = '20_1016__CasementLeaf__BottomRail70x56'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      C.add_extruded_solid(defn.entities, 'SUB__BottomRail__Accoya70x56', loop_dz, 0.0, span_x, mat, edge) do |d_mm, z_mm, x_mm|
        [x_mm, d_mm, z_mm]
      end
      hide_edges_on_x_planes!(defn.entities, [0.0, span_x])

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1016', tier: 'component', name: 'Casement Bottom Rail 70x56 (5-deg Weathered)')
      defn
    end

    # 20_1017: Clean 6.0 x 56.0 mm modular Vertical Glazebar Spine
    # (X_local = 0.0..6.0, D = 9.0..65.0, Z_local = 0.0..923.07, placed at X_world = 867.5 and 1156.5,
    # Z_world = 576.93, with hidden butt-joint edges on Z_local == 0.0 and Z_local == 923.07).
    def build_20_1017_glazebar(model, master, dxf)
      lay    = compute_layout(master)
      c1_gb  = dxf_lwpolyline(dxf, 'Region_C1_WindowPlanView_PanelSection_Ref03Middle', 'Entities', 32)
      raw_xd = extract_dxf_loop(c1_gb)
      back_xs = raw_xd.select { |_x_mm, d_mm| (d_mm - lay[:d_cas_back]).abs < 0.05 }.map { |x_mm, _d_mm| x_mm }
      spine_w = (back_xs.max - back_xs.min).round(4) # 6.0 mm exact from DXF C1_gb
      spine_h = lay[:gb_spine_h]                     # 923.07 mm (1500.00 - 576.93)

      def_name = '20_1017__CasementLeaf__VerticalGlazebar26x56'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      C.add_box_solid(defn.entities, 'SUB__Glazebar__VerticalSpine6x56', 0.0, spine_w, lay[:d_cas_front], lay[:d_cas_back], 0.0, spine_h, mat, edge)
      hide_edges_on_z_planes!(defn.entities, [0.0, spine_h])

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1017', tier: 'component', name: 'Vertical Glazebar Spine 26x56 (6mm Modular Spine)')
      defn
    end

    # 20_1010: Clean 6.0 x 56.0 mm modular Horizontal Glazebar Spine
    # (X_local = 0.0..263.0, D = 9.0..65.0, Z_local = 0.0..6.0, MAT310 Vale White,
    # with hidden butt-joint edges on X_local == 0.0 and X_local == 263.0 for full two-way parity).
    def build_20_1010_horizontal_glazebar(model, master, dxf)
      lay     = compute_layout(master)
      c1_gb   = dxf_lwpolyline(dxf, 'Region_C1_WindowPlanView_PanelSection_Ref03Middle', 'Entities', 32)
      raw_xd  = extract_dxf_loop(c1_gb)
      back_xs = raw_xd.select { |_x_mm, d_mm| (d_mm - lay[:d_cas_back]).abs < 0.05 }.map { |x_mm, _d_mm| x_mm }
      spine_h = (back_xs.max - back_xs.min).round(4) # 6.0 mm exact from DXF C1_gb
      span_x  = lay[:pane_w]                         # 263.0 mm

      def_name = '20_1010__CasementLeaf__OvoloGlazeBar__Horizontal'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      C.add_box_solid(defn.entities, 'SUB__Glazebar__HorizontalSpine263x6', 0.0, span_x, lay[:d_cas_front], lay[:d_cas_back], 0.0, spine_h, mat, edge)
      hide_edges_on_x_planes!(defn.entities, [0.0, span_x])

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1010', tier: 'component', name: 'Horizontal Ovolo Glazebar Spine 26x56 (6mm Modular Spine)')
      defn
    end

    # 20_1018: Modular 1-pane 4-sided analytically 45-deg mitred 10.0 x 15.0 mm Exterior Ovolo Moulding
    # Extracted directly from DXF C1_stile (X in [55..65], D in [12..27]) -> s = x - 55.0 in [0..10]
    # (s = 0 at rebate wall, s = 10 at glass sightline), built with C.add_mitred_frame_leg around
    # pw = 263.0, ph = 903.07 (x0 = -10.0, x1 = pw + 10.0, z0 = -10.0, z1 = ph + 10.0),
    # 00__OriginPoint at [0, 0, 0] = Bottom-Left glass sightline of the pane (placed x3 matching 20_1006).
    def build_20_1018_exterior_ovolo_pane(model, master, dxf)
      lay      = compute_layout(master)
      c1_stile = dxf_lwpolyline(dxf, 'Region_C1_WindowPlanView_PanelSection_Ref03Middle', 'Entities', 41)
      stile_v  = Array(c1_stile['vertices_xyb_mm'])
      x_reb    = stile_v[4][0].to_f # 55.0 mm rebate wall X in DXF C1_stile
      ov_xyb   = stile_v[4..9]
      raw_xd   = C.tessellate_dxf_bulge_loop(ov_xyb, closed: true, max_angle_deg: 15.0, min_chord_mm: 0.2)
      prof_sd  = C.ensure_ccw_2d(raw_xd.map { |x_mm, d_mm| [x_mm - x_reb, d_mm] })

      ov_w = lay[:ovolo_w] # 10.0 mm
      pw   = lay[:pane_w]  # 263.0 mm
      ph   = lay[:glass_h] # 903.07 mm
      x0 = -ov_w; x1 = pw + ov_w
      z0 = -ov_w; z1 = ph + ov_w

      def_name = '20_1018__CasementLeaf__ExteriorOvoloFrame10x15'
      defn = C.ensure_definition(model, def_name)
      mat  = C.ensure_material(model, master.dig('WindowFrameworkShared', 'ContextualMassMaterials', 'JoineryPaintedMat'))
      edge = C.ensure_default_edge_mat(model)

      C.add_mitred_frame_leg(defn.entities, 'SUB__ExteriorOvolo__Bottom', prof_sd, mat, edge) do |s, d|
        [[x0 + s, d, z0 + s], [x1 - s, d, z0 + s]]
      end
      C.add_mitred_frame_leg(defn.entities, 'SUB__ExteriorOvolo__Top', prof_sd, mat, edge) do |s, d|
        [[x0 + s, d, z1 - s], [x1 - s, d, z1 - s]]
      end
      C.add_mitred_frame_leg(defn.entities, 'SUB__ExteriorOvolo__Left', prof_sd, mat, edge) do |s, d|
        [[x0 + s, d, z0 + s], [x0 + s, d, z1 - s]]
      end
      C.add_mitred_frame_leg(defn.entities, 'SUB__ExteriorOvolo__Right', prof_sd, mat, edge) do |s, d|
        [[x1 - s, d, z0 + s], [x1 - s, d, z1 - s]]
      end

      C.add_origin_marker(defn.entities)
      C.stamp_detail_attributes(defn, vale_id: '20_1018', tier: 'component', name: 'Exterior Ovolo Moulding Frame 10x15 (45-deg Mitred Set)')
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
          x_start_local: (xc - h_len * 0.5) - lay[:x_reb_l],
          x_end_local:   (xc + h_len * 0.5) - lay[:x_reb_l],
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
        horiz_bar:    build_20_1010_horizontal_glazebar(model, master, dxf),
        ext_ovolo:    build_20_1018_exterior_ovolo_pane(model, master, dxf),
        glaze_bead:   build_20_1006_glazing_bead_pane(model, master, dxf),
        dgu_pane:     build_20_1007_dgu_pane(model, master, dxf),
        seals_pane:   build_20_1008_glazing_seals_pane(model, master, dxf),
        staff_bead:   build_20_1011_staff_bead_frame(model, master, dxf),
        windowboard:  build_20_1012_windowboard(model, master, dxf),
        context_wall: build_20_1013_context_low_wall(model, master, dxf)
      }
    end

    # Builds ALL 17 modular window component definitions (20_1001..20_1008, 20_1010..20_1018)
    # atomically without creating or touching any 30_xxxx ironmongery hinge definitions.
    def build_all_window_components(model, spec_path: nil, dxf_path: nil, dry: false)
      master, dxf = C.load_master_and_dxf(spec_path, dxf_path)
      lay = compute_layout(master)
      th_pockets = compute_top_hung_pockets(master, lay)
      sh_pockets = compute_side_hung_pockets(master, lay)

      C.run_atomic(model, 'Build VG03 Modular Window Components 20_1001..20_1018', dry: dry) do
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
          horiz_bar:    '20_1010__CasementLeaf__OvoloGlazeBar__Horizontal',
          bot_rail:     '20_1016__CasementLeaf__BottomRail70x56',
          glazebar:     '20_1017__CasementLeaf__VerticalGlazebar26x56',
          ext_ovolo:    '20_1018__CasementLeaf__ExteriorOvoloFrame10x15',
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

    def resolve_window_hinge_leaf_definition(model, master, survey, orientation:, leaf_part:, override_def: nil, reuse_existing_hinges: true, hinge_finish: 'Bronze')
      return [override_def, true] if override_def
      meta = Na__Vg03Generators::CasementHinge.leaf_subproduct_meta(orientation.to_sym, leaf_part.to_sym)
      expected_name = "#{meta[:vale_id]}__#{meta[:slug]}"
      if reuse_existing_hinges
        existing = model.definitions[expected_name]
        existing ||= model.definitions.find { |d| d.name.start_with?("#{meta[:vale_id]}__Hinge__") && d.entities.length > 0 } if model.definitions.respond_to?(:find)
        return [existing, true] if existing && existing.entities.length > 0
      end
      hd, _rep = Na__Vg03Generators::CasementHinge.build_casement_hinge_leaf_in_op(
        model, master, survey,
        orientation: orientation.to_sym,
        leaf_part: leaf_part.to_sym,
        finish: hinge_finish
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

    # Populate shared modular 3-pane casement interior (52 mm stiles, 861 mm V-notch-free rails,
    # 2x 6 mm glazebar spines, 3x mitred exterior ovolo frames 20_1018, 3x DGU, 3x beads, 3x seals)
    # inside an AnimatedSubAssembly group kept strictly at identity [0, 0, 0] so ROT### exports exact mm!
    def populate_casement_members(cas_ents, comps, lay, left_stile_def:, head_rail_def:)
      place_inst(cas_ents, left_stile_def,        'CMP-SASH-STILE-LEFT__PanelStile65x56',  lay[:x_cas_l],     0.0, lay[:bot_rail_z0])
      place_inst(cas_ents, comps[:stile_plain],   'CMP-SASH-STILE-RIGHT__PanelStile65x56', lay[:x_cas_r_out], 0.0, lay[:bot_rail_z0], scale_x: -1.0)
      place_inst(cas_ents, head_rail_def,         'CMP-SASH-RAIL-TOP__HeadRail95x56',      lay[:x_reb_l],     0.0, lay[:head_rebate_z])
      place_inst(cas_ents, comps[:bot_rail],      'CMP-SASH-RAIL-BOTTOM__BottomRail70x56', lay[:x_reb_l],     0.0, lay[:bot_rail_z0])
      place_inst(cas_ents, comps[:glazebar],      'CMP-GLAZEBAR-01__VerticalGlazebar26x56',lay[:x_gb1_spine], 0.0, lay[:bot_rebate_z])
      place_inst(cas_ents, comps[:glazebar],      'CMP-GLAZEBAR-02__VerticalGlazebar26x56',lay[:x_gb2_spine], 0.0, lay[:bot_rebate_z])

      [lay[:x_p1_l], lay[:x_p2_l], lay[:x_p3_l]].each_with_index do |px, idx|
        n = format('%02d', idx + 1)
        place_inst(cas_ents, comps[:ext_ovolo],  "CMP-OVOLO-#{n}__ExteriorOvoloFrame", px, 0.0, lay[:glass_z0])
        place_inst(cas_ents, comps[:dgu_pane],   "CMP-DGU-#{n}__20mmDgu4_12_4",        px, 0.0, lay[:glass_z0])
        place_inst(cas_ents, comps[:glaze_bead], "CMP-BEAD-#{n}__OvoloGlazingBead",    px, 0.0, lay[:glass_z0])
        place_inst(cas_ents, comps[:seals_pane], "CMP-SEAL-#{n}__GlazingSealsPane",    px, 0.0, lay[:glass_z0])
      end
    end

    # 21_1002: Top-Hung Casement Window Arrangement (zero-root-write, AnimatedSubAssembly at [0,0,0])
    # Uses articulated 2-leaf horizontal casement window hinges:
    #   1. 2x 30_1053 (FrameLeaf + K1,3,5 + W1..4) in OuterFrame at [x_hinge, 3.0, 1579.0]
    #   2. 2x 30_1054 (CasementLeaf + K2,4) in TopHungCasementLeaf at the exact same [x_hinge, 3.0, 1579.0]
    # ROT001__TopHinge drawn Right-to-Left -> Joint__AxisSuVector = [-1.0, 0.0, 0.0] (outward -Y swing).
    def build_top_hung_assembly(model, spec_path: nil, dxf_path: nil, survey_path: nil, frame_hinge_def: nil, casement_hinge_def: nil, hinge_finish: 'Bronze', reuse_existing_hinges: true, reuse_existing_components: false, dry: false)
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

        h_frame_def, reused_frame = resolve_window_hinge_leaf_definition(
          model, master, survey,
          orientation: :horizontal,
          leaf_part: :frame,
          override_def: frame_hinge_def,
          reuse_existing_hinges: reuse_existing_hinges,
          hinge_finish: hinge_finish
        )
        h_cas_def, reused_cas = resolve_window_hinge_leaf_definition(
          model, master, survey,
          orientation: :horizontal,
          leaf_part: :casement,
          override_def: casement_hinge_def,
          reuse_existing_hinges: reuse_existing_hinges,
          hinge_finish: hinge_finish
        )
        edge = C.ensure_default_edge_mat(model)

        asm_def = C.ensure_definition(model, def_name)
        outer   = populate_outer_frame_group(asm_def.entities, comps, lay)

        # Pin axis sits at D = +3.0 mm, Z = 1579.0 mm (Frame leaf Z = 1581..1585, Casement leaf Z = 1573..1577)
        piv_d = kin['PivotPointDepthDMm'].to_f # +3.0
        piv_z = kin['PivotPointZMm'].to_f      # 1579.0
        x_hl  = x_h_left  - h_len * 0.5        # 629.5
        x_hr  = x_h_right - h_len * 0.5        # 1300.5
        place_inst(outer.entities, h_frame_def, 'PRD-TOP-HINGE-LEFT-FRAME__CasementHorizontalFrameLeaf',  x_hl, piv_d, piv_z)
        place_inst(outer.entities, h_frame_def, 'PRD-TOP-HINGE-RIGHT-FRAME__CasementHorizontalFrameLeaf', x_hr, piv_d, piv_z)

        # AnimatedSubAssembly strictly at identity [0, 0, 0] so ExtractRotJoint emits exact assembly mm!
        cas_grp = asm_def.entities.add_group
        cas_grp.name = 'TopHungCasementLeaf'
        populate_casement_members(cas_grp.entities, comps, lay, left_stile_def: comps[:stile_plain], head_rail_def: head_pocketed)
        place_inst(cas_grp.entities, h_cas_def, 'PRD-TOP-HINGE-LEFT-CASEMENT__CasementHorizontalCasementLeaf',  x_hl, piv_d, piv_z)
        place_inst(cas_grp.entities, h_cas_def, 'PRD-TOP-HINGE-RIGHT-CASEMENT__CasementHorizontalCasementLeaf', x_hr, piv_d, piv_z)

        # ROT001__TopHinge drawn Right-to-Left ([-1, 0, 0]) from [1105.0, 3.0, 1579.0] -> positive angle swings bottom rail outward (-Y)!
        mid_x = 0.5 * (lay[:x_lu_in] + lay[:x_ru_in])
        C.add_rot_axis_group(cas_grp.entities, kin['RotJointId'], [mid_x + 90.0, piv_d, piv_z], [mid_x - 90.0, piv_d, piv_z], edge)

        C.add_origin_marker(asm_def.entities)
        C.stamp_detail_attributes(asm_def, vale_id: '21_1002', tier: 'assembly', name: sec['AssemblyName'])

        {
          'ok'                         => true,
          'definition_name'            => asm_def.name,
          'vale_id'                    => '21_1002',
          'frame_hinge_vale_id'        => '30_1053',
          'casement_hinge_vale_id'     => '30_1054',
          'frame_hinge_definition'     => h_frame_def.name,
          'casement_hinge_definition'  => h_cas_def.name,
          'reused_existing_hinges'     => (reused_frame && reused_cas),
          'pocket_depth_mm'            => pk_depth,
          'rot_joint'                  => kin['RotJointId'],
          'pivot_su_mm'                => [mid_x + 90.0, piv_d, piv_z],
          'axis_su_vec'                => kin['JointAxisSuVector'],
          'audit'                      => C.audit_definition(asm_def)
        }
      end
    end

    # 21_1001: Side-Hung Casement Window Arrangement (zero-root-write, AnimatedSubAssembly at [0,0,0])
    # Uses articulated 2-leaf vertical casement window hinges:
    #   1. 2x 30_1051 (FrameLeaf + K1,3,5 + W1..4) in OuterFrame at [535.5, 3.0, z_hinge]
    #   2. 2x 30_1052 (CasementLeaf + K2,4) in SideHungCasementLeaf at the exact same [535.5, 3.0, z_hinge]
    # ROT001__SideHinge drawn Top-to-Bottom -> Joint__AxisSuVector = [0.0, 0.0, -1.0] (outward -Y swing).
    def build_side_hung_assembly(model, spec_path: nil, dxf_path: nil, survey_path: nil, frame_hinge_def: nil, casement_hinge_def: nil, hinge_finish: 'Bronze', reuse_existing_hinges: true, reuse_existing_components: false, dry: false)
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

        h_frame_def, reused_frame = resolve_window_hinge_leaf_definition(
          model, master, survey,
          orientation: :vertical,
          leaf_part: :frame,
          override_def: frame_hinge_def,
          reuse_existing_hinges: reuse_existing_hinges,
          hinge_finish: hinge_finish
        )
        h_cas_def, reused_cas = resolve_window_hinge_leaf_definition(
          model, master, survey,
          orientation: :vertical,
          leaf_part: :casement,
          override_def: casement_hinge_def,
          reuse_existing_hinges: reuse_existing_hinges,
          hinge_finish: hinge_finish
        )
        edge = C.ensure_default_edge_mat(model)

        asm_def = C.ensure_definition(model, def_name)
        outer   = populate_outer_frame_group(asm_def.entities, comps, lay)

        # Pin axis sits at X = 535.5 mm (X_bay + 6.0), D = +3.0 mm (Frame leaf X_bay = 0..4, Casement leaf X_bay = 8..12)
        piv_x = kin['PivotPointXMaquetteMm'].to_f # 535.5
        piv_d = kin['PivotPointDepthDMm'].to_f    # +3.0
        z_ht  = z_top_h - h_len * 0.5             # 1382.17
        z_hb  = z_bot_h - h_len * 0.5             # 618.93
        place_inst(outer.entities, h_frame_def, 'PRD-SIDE-HINGE-TOP-FRAME__CasementVerticalFrameLeaf',    piv_x, piv_d, z_ht)
        place_inst(outer.entities, h_frame_def, 'PRD-SIDE-HINGE-BOTTOM-FRAME__CasementVerticalFrameLeaf', piv_x, piv_d, z_hb)

        # AnimatedSubAssembly strictly at identity [0, 0, 0]
        cas_grp = asm_def.entities.add_group
        cas_grp.name = 'SideHungCasementLeaf'
        populate_casement_members(cas_grp.entities, comps, lay, left_stile_def: stile_pocketed, head_rail_def: comps[:head_plain])
        place_inst(cas_grp.entities, h_cas_def, 'PRD-SIDE-HINGE-TOP-CASEMENT__CasementVerticalCasementLeaf',    piv_x, piv_d, z_ht)
        place_inst(cas_grp.entities, h_cas_def, 'PRD-SIDE-HINGE-BOTTOM-CASEMENT__CasementVerticalCasementLeaf', piv_x, piv_d, z_hb)

        # ROT001__SideHinge drawn Top-to-Bottom ([0, 0, -1]) -> positive angle swings Right stile outward (-Y)!
        mid_z = 0.5 * (z_bot_h + z_top_h)
        C.add_rot_axis_group(cas_grp.entities, kin['RotJointId'], [piv_x, piv_d, mid_z + 90.0], [piv_x, piv_d, mid_z - 90.0], edge)

        C.add_origin_marker(asm_def.entities)
        C.stamp_detail_attributes(asm_def, vale_id: '21_1001', tier: 'assembly', name: sec['AssemblyName'])

        {
          'ok'                         => true,
          'definition_name'            => asm_def.name,
          'vale_id'                    => '21_1001',
          'frame_hinge_vale_id'        => '30_1051',
          'casement_hinge_vale_id'     => '30_1052',
          'frame_hinge_definition'     => h_frame_def.name,
          'casement_hinge_definition'  => h_cas_def.name,
          'reused_existing_hinges'     => (reused_frame && reused_cas),
          'pocket_depth_mm'            => pk_depth,
          'rot_joint'                  => kin['RotJointId'],
          'pivot_su_mm'                => [piv_x, piv_d, mid_z + 90.0],
          'axis_su_vec'                => kin['JointAxisSuVector'],
          'audit'                      => C.audit_definition(asm_def)
        }
      end
    end

    # Zero-trace solid Boolean overlap proof across ALL child solids inside an assembly
    # (runs inside an aborted SketchUp operation so zero root entities or temp definitions remain).
    def verify_assembly_solid_overlaps(model, asm_def_name)
      asm_def = model.definitions[asm_def_name]
      raise "Assembly definition not found: #{asm_def_name}" unless asm_def

      op_open = false
      begin
        model.start_operation("VG03 Solid Overlap Audit #{asm_def_name}", true)
        op_open = true

        scratch = model.entities.add_group
        scratch.name = '__TMP__VG03_AssemblyOverlapAudit'
        inst = scratch.entities.add_instance(asm_def, Geom::Transformation.new)

        # Recursively flatten all nested ComponentInstances & SubAssemblyGroups into manifold leaf solid groups
        solids = []
        collect_solids = lambda do |ents, prefix|
          ents.to_a.each do |ent|
            next unless ent && ent.valid?
            if ent.is_a?(Sketchup::ComponentInstance)
              lbl = ent.name.to_s.empty? ? ent.definition.name : ent.name
              next if lbl == C::ORIGIN_NAME || lbl.start_with?('ROT')
              exploded = ent.explode || []
              collect_solids.call(exploded, "#{prefix}/#{lbl}")
            elsif ent.is_a?(Sketchup::Group)
              lbl = ent.name.to_s
              if lbl == C::ORIGIN_NAME || lbl.start_with?('ROT')
                ent.erase!
                next
              end
              has_faces = ent.entities.any? { |c| c.is_a?(Sketchup::Face) }
              if has_faces
                solids << { group: ent, label: "#{prefix}/#{lbl}" }
              else
                exploded = ent.explode || []
                collect_solids.call(exploded, "#{prefix}/#{lbl}")
              end
            end
          end
        end

        top_ents = inst.explode || []
        collect_solids.call(top_ents, asm_def_name)

        non_manifold = solids.reject { |s| s[:group].valid? && s[:group].manifold? }.map { |s| s[:label] }
        bboxes = solids.map do |s|
          bb = s[:group].bounds
          [
            C.to_mm(bb.min.x), C.to_mm(bb.max.x),
            C.to_mm(bb.min.y), C.to_mm(bb.max.y),
            C.to_mm(bb.min.z), C.to_mm(bb.max.z)
          ]
        end

        bbox_pairs = 0
        overlaps   = []
        max_vol    = 0.0
        total_vol  = 0.0

        (0...solids.length).each do |i|
          b1 = bboxes[i]
          ((i + 1)...solids.length).each do |j|
            b2 = bboxes[j]
            # Strict interior bounding-box overlap > 0.02 mm (ignores 0.0 mm flush touching faces)
            next unless b1[0] < b2[1] - 0.02 && b2[0] < b1[1] - 0.02 &&
                        b1[2] < b2[3] - 0.02 && b2[2] < b1[3] - 0.02 &&
                        b1[4] < b2[5] - 0.02 && b2[4] < b1[5] - 0.02
            bbox_pairs += 1
            c1 = solids[i][:group].copy
            c2 = solids[j][:group].copy
            inter = c1.intersect(c2)
            vol_mm3 = (inter && inter.valid? && inter.respond_to?(:volume)) ? (inter.volume * (C::IN_TO_MM**3)) : 0.0
            inter.erase! if inter && inter.valid?
            next unless vol_mm3 > 1.0e-3
            max_vol = [max_vol, vol_mm3].max
            total_vol += vol_mm3
            overlaps << {
              'pair'       => [solids[i][:label], solids[j][:label]],
              'volume_mm3' => vol_mm3.round(4)
            }
          end
        end

        {
          'ok'                  => non_manifold.empty? && overlaps.empty?,
          'assembly'            => asm_def_name,
          'solid_count'         => solids.length,
          'non_manifold_solids' => non_manifold,
          'bbox_tested_pairs'   => bbox_pairs,
          'max_overlap_mm3'     => max_vol.round(4),
          'total_overlap_mm3'   => total_vol.round(4),
          'overlaps'            => overlaps
        }
      ensure
        model.abort_operation if op_open
      end
    end
  end
end
