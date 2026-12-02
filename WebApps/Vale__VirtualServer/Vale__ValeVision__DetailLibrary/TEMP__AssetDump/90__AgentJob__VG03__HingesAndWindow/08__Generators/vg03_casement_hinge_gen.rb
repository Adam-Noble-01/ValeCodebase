# =============================================================================
# VG03 VALEVISION DETAIL LIBRARY - SURVEYED CASEMENT WINDOW HINGE 3D GENERATOR
# =============================================================================
#
# FILE       : vg03_casement_hinge_gen.rb
# MODULE     : Na__Vg03Generators::CasementHinge
# AUTHOR     : WORKER__ValeDetailAssets__3dModeller
# CREATED    : 01-Dec-2026
# PURPOSE    : Data-driven SketchUp 2027 3D generator for Adam's physically
#              surveyed Vale Casement Window Hinge (RGN_1375a5e4):
#                - 30_1002__Hinge__ValeCasementWindowHinge__Horizontal (Top-Hung complete, 21_1002)
#                - 30_1012__Hinge__ValeCasementWindowHinge__Vertical   (Side-Hung complete, 21_1001)
#                - 30_1051__Hinge__CasementVertical__FrameLeaf         (Side-Hung Frame Leaf + K1,3,5 + W1..4)
#                - 30_1052__Hinge__CasementVertical__CasementLeaf      (Side-Hung Casement Leaf + K2,4)
#                - 30_1053__Hinge__CasementHorizontal__FrameLeaf       (Top-Hung Frame Leaf + K1,3,5 + W1..4)
#                - 30_1054__Hinge__CasementHorizontal__CasementLeaf    (Top-Hung Casement Leaf + K2,4)
#              Exact surveyed geometry from VG03__MasterSetOut__v3.0__.json and
#              CasementWindowHinge__SurveyCalibration__.json:
#                - 104.0 x 100.0 x 4.0 mm leaves, dia 12.0 mm flush-back barrel
#                - Flush flat barrel ends at Z = 0.0 & Z = 100.0 mm (ZERO pin caps)
#                - 5 knuckles (19/18/18/18/19 mm; Right: K1,3,5; Left: K2,4) + 4x 2.0 mm washers
#                - 100% coplanar flat back (swage = 0.0 mm, barrel CL = +6.0 mm above back)
#                - 65-deg bevelled root on 2-knuckle leaf, +/-6.5 mm inner slots
#                - Analytical manifold 8 staggered 90-deg CSK holes (X = +/-42 / +/-33 mm,
#                  Z = [88, 62, 37, 12] mm, dia 6.0 bore, dia 12.0 CSK, 3.0 cone + 1.0 land)
#                - Exact 12.0 mm closed stack (4.0 leaf + 4.0 parallel gap + 4.0 leaf)
#
# =============================================================================

require_relative 'vg03_su_common'

module Na__Vg03Generators
  module CasementHinge
    C = Na__Vg03Generators::Common

    CATALOGUE_IDS = {
      horizontal: {
        vale_id: '30_1002',
        slug:    'Hinge__ValeCasementWindowHinge__Horizontal',
        title:   'Vale Surveyed Casement Window Hinge 104x100mm (Horizontal Top-Hung)'
      },
      vertical: {
        vale_id: '30_1012',
        slug:    'Hinge__ValeCasementWindowHinge__Vertical',
        title:   'Vale Surveyed Casement Window Hinge 104x100mm (Vertical Side-Hung)'
      }
    }.freeze

    LEAF_SUBPRODUCT_IDS = {
      vertical_frame: {
        vale_id:     '30_1051',
        slug:        'Hinge__CasementVertical__FrameLeaf',
        title:       'Vale Surveyed Casement Window Hinge 104x100mm - Frame Leaf (Side-Hung Vertical)',
        orientation: :vertical,
        leaf_part:   :frame
      },
      vertical_casement: {
        vale_id:     '30_1052',
        slug:        'Hinge__CasementVertical__CasementLeaf',
        title:       'Vale Surveyed Casement Window Hinge 104x100mm - Casement Leaf (Side-Hung Vertical)',
        orientation: :vertical,
        leaf_part:   :casement
      },
      horizontal_frame: {
        vale_id:     '30_1053',
        slug:        'Hinge__CasementHorizontal__FrameLeaf',
        title:       'Vale Surveyed Casement Window Hinge 104x100mm - Frame Leaf (Top-Hung Horizontal)',
        orientation: :horizontal,
        leaf_part:   :frame
      },
      horizontal_casement: {
        vale_id:     '30_1054',
        slug:        'Hinge__CasementHorizontal__CasementLeaf',
        title:       'Vale Surveyed Casement Window Hinge 104x100mm - Casement Leaf (Top-Hung Horizontal)',
        orientation: :horizontal,
        leaf_part:   :casement
      }
    }.freeze

    module_function

    # -------------------------------------------------------------------------
    # REGION | Spec & Finish Lookups
    # -------------------------------------------------------------------------

    def leaf_subproduct_meta(orientation, leaf_part)
      key = :"#{orientation}_#{leaf_part}"
      meta = LEAF_SUBPRODUCT_IDS[key]
      raise "Unsupported articulated hinge leaf '#{key}'. Expected vertical_frame, vertical_casement, horizontal_frame, or horizontal_casement." unless meta
      meta
    end

    def compute_definition_vertex_bounds_mm(defn)
      all_xs = []; all_ys = []; all_zs = []
      leaf_xs = []; leaf_ys = []; leaf_zs = []

      defn.entities.grep(Sketchup::Group).each do |grp|
        next if grp.name == C::ORIGIN_NAME || grp.name.to_s.start_with?('ROT')
        xf = grp.transformation
        is_leaf = grp.name.to_s.include?('Leaf')
        grp.entities.grep(Sketchup::Edge).each do |ed|
          [ed.start.position, ed.end.position].each do |pt_local|
            pt_w = pt_local.transform(xf)
            x_mm = C.to_mm(pt_w.x)
            y_mm = C.to_mm(pt_w.y)
            z_mm = C.to_mm(pt_w.z)
            all_xs << x_mm; all_ys << y_mm; all_zs << z_mm
            if is_leaf
              leaf_xs << x_mm; leaf_ys << y_mm; leaf_zs << z_mm
            end
          end
        end
      end

      {
        'overall_min_mm' => all_xs.empty? ? [0.0, 0.0, 0.0] : [all_xs.min.round(3), all_ys.min.round(3), all_zs.min.round(3)],
        'overall_max_mm' => all_xs.empty? ? [0.0, 0.0, 0.0] : [all_xs.max.round(3), all_ys.max.round(3), all_zs.max.round(3)],
        'leaf_min_mm'    => leaf_xs.empty? ? [0.0, 0.0, 0.0] : [leaf_xs.min.round(3), leaf_ys.min.round(3), leaf_zs.min.round(3)],
        'leaf_max_mm'    => leaf_xs.empty? ? [0.0, 0.0, 0.0] : [leaf_xs.max.round(3), leaf_ys.max.round(3), leaf_zs.max.round(3)]
      }
    end

    def resolve_finish_mat_name(master, finish_key)
      key = finish_key.to_s.strip
      return key if key.start_with?('MAT')
      finishes = Array(master.dig('DoorHinges', 'Finishes'))
      hit = finishes.find { |f| f['ValeSpecName'].to_s.casecmp(key).zero? }
      hit ? hit['MatCode'] : 'MAT613__Metal__Ironmongery__Bronze'
    end

    # -------------------------------------------------------------------------
    # REGION | Flush-Back Knuckle + Tang & Bevelled 8-Hole CSK Leaf Builders
    # -------------------------------------------------------------------------

    # Builds a closed CCW 2D cross-section loop (X, Y) in mm for one flush-back
    # knuckle (radius R = 6.0 mm centred at (0, 0), flat back at Y = +R, front
    # leaf face at Y = +(R - leaf_t)) fused cleanly with its integral leaf tang.
    #   side_sign = +1 (Right 3-knuckle leaf: K1, K3, K5): vertical tang face at X = +u_in_front
    #   side_sign = -1 (Left 2-knuckle leaf:  K2, K4):     65-deg bevel tang mating (-u_in_front, y_front)
    #                                                      to (-u_in_back, y_back) with 0.0 mm3 overlap.
    def build_flush_back_knuckle_with_tang_loop_xy(barrel_r, leaf_t, u_in_front, u_in_back, side_sign, radial_segs)
      y_front = barrel_r - leaf_t   # +2.0 mm
      y_back  = barrel_r            # +6.0 mm (flush flat back tangent to barrel)
      sin_val = [[y_front / barrel_r, -0.999].max, 0.999].min
      theta_f = Math.asin(sin_val)  # +19.47 deg

      pts = []
      if side_sign > 0
        # Right 3-knuckle leaf: sweep outer barrel CCW from back tangent (+90 deg)
        # around -X, -Y to front intersection (+360 + theta_f), then out to tang.
        a_start = Math::PI * 0.5
        a_end   = (2.0 * Math::PI) + theta_f
        n_arc   = [((a_end - a_start) / (2.0 * Math::PI) * radial_segs).round, 12].max
        (0..n_arc).each do |i|
          ang = a_start + (a_end - a_start) * (i.to_f / n_arc)
          pts << [barrel_r * Math.cos(ang), barrel_r * Math.sin(ang)]
        end
        pts << [u_in_front, y_front]
        pts << [u_in_back,  y_back]
      else
        # Left 2-knuckle leaf: sweep outer barrel CCW from front-left intersection
        # (pi - theta_f) around -X, -Y, +X to back tangent (2*pi + pi/2),
        # then along flat back to -u_in_back and up the 65-deg bevel to -u_in_front.
        a_start = Math::PI - theta_f
        a_end   = 2.5 * Math::PI
        n_arc   = [((a_end - a_start) / (2.0 * Math::PI) * radial_segs).round, 12].max
        (0..n_arc).each do |i|
          ang = a_start + (a_end - a_start) * (i.to_f / n_arc)
          pts << [barrel_r * Math.cos(ang), barrel_r * Math.sin(ang)]
        end
        pts << [-u_in_back,  y_back]
        pts << [-u_in_front, y_front]
      end
      C.ensure_ccw_2d(C.dedupe_loop_2d(pts, 0.01))
    end

    # Analytical manifold flush-back casement hinge leaf solid with 4 staggered
    # 90-deg countersunk screw holes and optional 65-deg bevelled inner root.
    # Built at 10x scale and scaled down to eliminate SketchUp small-face merges.
    # Coordinates in native vertical :folded_out frame:
    #   X = side_sign * u (u_in_front..u_max on front Y = y_front; u_in_back..u_max on back Y = y_back)
    #   Y = y_front + t   (t = 0 is CSK front face facing -Y; t = leaf_t is flush flat back at Y = +R)
    #   Z = 0.0..barrel_h (100.0 mm)
    def build_flush_back_csk_leaf_solid(parent_ents, group_name, u_in_front, u_in_back, u_max, barrel_h, leaf_t, y_front, side_sign, hole_uz_list, hole_spec, face_mat, edge_mat, hole_segs: 16, scale_up: 10.0)
      r_csk  = hole_spec['CountersinkOuterDiameterNominalMm'].to_f * 0.5
      r_bore = hole_spec['ThroughBoreDiameterNominalMm'].to_f * 0.5
      t_cone = [hole_spec['CountersinkConeDepthMm'].to_f, leaf_t - 0.25].min

      grp = parent_ents.add_group
      grp.name = group_name
      ents = grp.entities
      sc = scale_up.to_f

      map_pt = lambda do |u_mm, t_mm, z_mm|
        x_mm = side_sign * u_mm
        y_mm = y_front + t_mm
        C.pt_mm(x_mm * sc, y_mm * sc, z_mm * sc)
      end

      csk_n  = Geom::Vector3d.new(0.0, -1.0, 0.0)
      back_n = Geom::Vector3d.new(0.0, +1.0, 0.0)

      # 1. Countersunk front face (t = 0, facing -Y Front)
      outer_csk = [
        map_pt.call(u_in_front, 0.0, 0.0),
        map_pt.call(u_max,      0.0, 0.0),
        map_pt.call(u_max,      0.0, barrel_h),
        map_pt.call(u_in_front, 0.0, barrel_h)
      ]
      f_csk = C.add_oriented_face(ents, outer_csk, csk_n, face_mat)
      raise "#{group_name}: failed to create countersunk front face." unless f_csk

      # 2. Flush coplanar flat back face (t = leaf_t, facing +Y Back)
      outer_back = [
        map_pt.call(u_in_back, leaf_t, 0.0),
        map_pt.call(u_max,     leaf_t, 0.0),
        map_pt.call(u_max,     leaf_t, barrel_h),
        map_pt.call(u_in_back, leaf_t, barrel_h)
      ]
      f_back = C.add_oriented_face(ents, outer_back, back_n, face_mat)
      raise "#{group_name}: failed to create flush flat back face." unless f_back

      # 3. Four perimeter walls (including 65-deg bevelled inner root when u_in_back < u_in_front)
      bevel_dx = (u_in_front - u_in_back).to_f
      inner_nrm = Geom::Vector3d.new(-side_sign * leaf_t, -bevel_dx, 0.0).normalize
      perim_quads = [
        [[u_in_front, 0.0, 0.0], [u_in_back, leaf_t, 0.0], [u_in_back, leaf_t, barrel_h], [u_in_front, 0.0, barrel_h], inner_nrm],
        [[u_max,      0.0, 0.0], [u_max,     0.0,    barrel_h], [u_max, leaf_t, barrel_h], [u_max, leaf_t, 0.0], Geom::Vector3d.new(side_sign, 0.0, 0.0)],
        [[u_in_front, 0.0, 0.0], [u_max,     0.0,    0.0], [u_max, leaf_t, 0.0], [u_in_back, leaf_t, 0.0], Geom::Vector3d.new(0.0, 0.0, -1.0)],
        [[u_in_front, 0.0, barrel_h], [u_in_back, leaf_t, barrel_h], [u_max, leaf_t, barrel_h], [u_max, 0.0, barrel_h], Geom::Vector3d.new(0.0, 0.0, +1.0)]
      ]
      perim_quads.each do |q0, q1, q2, q3, nrm|
        pts_q = [map_pt.call(*q0), map_pt.call(*q1), map_pt.call(*q2), map_pt.call(*q3)]
        C.add_oriented_face(ents, pts_q, nrm, face_mat)
      end

      # 4. Punch 4 staggered holes & stitch 90-deg CSK frustums + 1.0 mm cylindrical lands
      angles = (0...hole_segs).map { |k| (2.0 * Math::PI * k) / hole_segs }
      hole_uz_list.each do |hu, hz|
        ring_csk  = angles.map { |a| map_pt.call(hu + r_csk  * Math.cos(a), 0.0,    hz + r_csk  * Math.sin(a)) }
        ring_shld = angles.map { |a| map_pt.call(hu + r_bore * Math.cos(a), t_cone, hz + r_bore * Math.sin(a)) }
        ring_back = angles.map { |a| map_pt.call(hu + r_bore * Math.cos(a), leaf_t, hz + r_bore * Math.sin(a)) }

        disc_csk = ents.add_face(ring_csk)
        disc_csk.erase! if disc_csk && disc_csk.valid? && disc_csk != f_csk

        disc_back = ents.add_face(ring_back)
        disc_back.erase! if disc_back && disc_back.valid? && disc_back != f_back

        hole_segs.times do |k|
          kn = (k + 1) % hole_segs
          ang_mid = angles[k] + (Math::PI / hole_segs)
          inward_cone = Geom::Vector3d.new(-side_sign * Math.cos(ang_mid) * 0.707, -0.707, -Math.sin(ang_mid) * 0.707)
          inward_cyl  = Geom::Vector3d.new(-side_sign * Math.cos(ang_mid), 0.0, -Math.sin(ang_mid))

          C.add_oriented_face(ents, [ring_csk[k], ring_csk[kn], ring_shld[kn], ring_shld[k]], inward_cone, face_mat)
          C.add_oriented_face(ents, [ring_shld[k], ring_shld[kn], ring_back[kn], ring_back[k]], inward_cyl, face_mat)
        end
      end

      if f_csk && f_csk.valid? && f_csk.normal.dot(csk_n) < 0.0
        f_csk.reverse!
        C.paint_face(f_csk, face_mat)
      end
      if f_back && f_back.valid? && f_back.normal.dot(back_n) < 0.0
        f_back.reverse!
        C.paint_face(f_back, face_mat)
      end

      if sc != 1.0
        xf_down = Geom::Transformation.scaling(Geom::Point3d.new(0, 0, 0), 1.0 / sc)
        ents.transform_entities(xf_down, ents.to_a)
      end

      C.cleanup_and_smooth_edges!(ents, edge_mat)
      C.verify_solid_group!(grp, group_name)
      grp
    end

    # -------------------------------------------------------------------------
    # REGION | Main Casement Window Hinge Definition Builder (Zero-Root-Write)
    # -------------------------------------------------------------------------

    # Internal non-atomic definition builder safe to call inside an enclosing
    # assembly C.run_atomic transaction (avoids nested model.start_operation).
    # Supports leaf_part: :both (complete 30_1002 / 30_1012 catalogue hinge),
    # :frame (30_1051 / 30_1053 stationary Frame Leaf + K1,3,5 + W1..4), or
    # :casement (30_1052 / 30_1054 rotating Casement Leaf + K2,4).
    # Returns [ComponentDefinition, metadata_hash].
    def build_casement_hinge_in_op(model, master, survey, orientation: :vertical, leaf_part: :both, pose: :closed, open_angle_deg: nil, finish: 'Bronze', washer_mat_name: nil, z_grid: :grid_1mm, radial_segs: 24, def_name_override: nil)
      hinge_spec = master['SurveyedCasementWindowHinge']
      dims       = hinge_spec['OverallDimensionsMm']
      kw_spec    = hinge_spec['KnucklesAndWashers']
      hole_spec  = hinge_spec['ScrewHoleSpec']

      orient_sym = orientation.to_sym
      part_sym   = leaf_part.to_sym
      raise "Unsupported orientation '#{orientation}'. Use :horizontal or :vertical." unless CATALOGUE_IDS.key?(orient_sym)
      raise "Unsupported leaf_part '#{leaf_part}'. Use :both, :frame, or :casement." unless %i[both frame casement].include?(part_sym)

      cat_meta = part_sym == :both ? CATALOGUE_IDS[orient_sym] : leaf_subproduct_meta(orient_sym, part_sym)
      include_frame    = (part_sym == :both || part_sym == :frame)
      include_casement = (part_sym == :both || part_sym == :casement)

      pose_angle = if !open_angle_deg.nil?
                     open_angle_deg.to_f
                   elsif pose.to_sym == :folded_out
                     180.0
                   else
                     0.0
                   end

      pose_suffix = (pose.to_sym == :closed && open_angle_deg.nil?) ? '' : "__#{pose}"
      def_name    = def_name_override ? def_name_override.to_s : "#{cat_meta[:vale_id]}__#{cat_meta[:slug]}#{pose_suffix}"

      # Exact dimensions from VG03__MasterSetOut__v3.0__.json & SurveyCalibration JSON
      barrel_h   = dims['HeightMm'].to_f                        # 100.0
      half_w     = dims['HalfWidthFromPinClMm'].to_f            # 52.0
      leaf_t     = dims['LeafThicknessMm'].to_f                 # 4.0
      barrel_r   = dims['BarrelOuterRadiusNominalMm'].to_f      # 6.0
      u_in_front = dims['InnerLeafSlotFromPinClMm'].to_f        # 6.5
      bevel_deg  = dims['TwoKnuckleLeafBevelAngleDeg'].to_f     # 65.0
      bevel_dx   = leaf_t / Math.tan(bevel_deg * C::DEG_TO_RAD) # 1.8652 mm
      u_in_back_l = u_in_front - bevel_dx                       # 4.6348 mm (Left 2-knuckle bevel root)
      u_in_back_r = u_in_front                                  # 6.5000 mm (Right 3-knuckle square slot)
      y_front    = barrel_r - leaf_t                            # +2.0 mm (flat back at Y = +6.0 mm)

      knuckle_hs = Array(kw_spec['KnuckleHeightsNominalMm']).map(&:to_f)
      washer_t   = kw_spec['WasherThicknessNominalMm'].to_f
      washer_zs  = Array(kw_spec['WasherCentresZMm']).map(&:to_f)
      r_knuckles = Array(kw_spec.dig('OwnershipUprightFrontView', 'RightLeaf_3Knuckles')).map(&:to_i)
      l_knuckles = Array(kw_spec.dig('OwnershipUprightFrontView', 'LeftLeaf_2Knuckles')).map(&:to_i)

      # Cross-verify flush-back contract from SurveyCalibration JSON
      swage_mm = survey.dig('EndViewAndClosedStackGeometry', 'FlushBackAndBevelRootProof', 'SwageOffset_mm').to_f
      raise "Expected 0.0 mm swage on surveyed casement hinge, got #{swage_mm}." unless swage_mm.abs < 1.0e-4

      # Staggered 8-hole CSK coordinates (Left 2-knuckle: inner/outer/inner/outer; Right 3-knuckle: outer/inner/outer/inner)
      u_outer = hole_spec['OuterColumnAbsXFromPinClMm'].to_f # 42.0
      u_inner = hole_spec['InnerColumnAbsXFromPinClMm'].to_f # 33.0
      z_rows  = z_grid.to_sym == :grid_0p5 ? Array(hole_spec['RowsZMm_0p5mmGrid']).map(&:to_f) : Array(hole_spec['RowsZMm_1mmGrid']).map(&:to_f)

      left_holes  = [[u_inner, z_rows[0]], [u_outer, z_rows[1]], [u_inner, z_rows[2]], [u_outer, z_rows[3]]]
      right_holes = [[u_outer, z_rows[0]], [u_inner, z_rows[1]], [u_outer, z_rows[2]], [u_inner, z_rows[3]]]

      body_mat_name  = resolve_finish_mat_name(master, finish)
      washer_mat_str = washer_mat_name || 'MAT613__Metal__Ironmongery__Bronze'

      # Knuckle Z bands (K1 bottom -> K5 top; flush flat ends at Z = 0.0 and Z = 100.0, ZERO proud pin caps!)
      knuckle_bands = []
      z_cur = 0.0
      knuckle_hs.each_with_index do |kh, idx|
        k_num = idx + 1
        knuckle_bands << { num: k_num, z0: z_cur, z1: z_cur + kh }
        z_cur += kh + (idx < washer_zs.length ? washer_t : 0.0)
      end

      defn = C.ensure_definition(model, def_name)
      ents = defn.entities

      body_mat   = C.ensure_material(model, body_mat_name)
      washer_mat = C.ensure_material(model, washer_mat_str)
      edge_mat   = C.ensure_default_edge_mat(model)

      # Build leaves & knuckles natively in vertical :folded_out (180 deg) frame,
      # then fold Right (Frame) leaf by +fold_rad and Left (Casement) leaf by -fold_rad
      # around Z pin axis:
      #   At pose_angle = 0 deg (:closed):
      #     Right (3-knuckle Frame) leaf -> X in [-6.0, -2.0], Y in [+6.5, +52.0] (flat back at X = -6.0)
      #     Left  (2-knuckle Casement)   -> X in [+2.0, +6.0], Y in [+6.5, +52.0] (flat back at X = +6.0)
      #     Exact 12.0 mm closed back-to-back stack!
      fold_rad = ((180.0 - pose_angle) * 0.5) * C::DEG_TO_RAD
      xf_right = Geom::Transformation.rotation(Geom::Point3d.new(0, 0, 0), Geom::Vector3d.new(0, 0, 1), +fold_rad)
      xf_left  = Geom::Transformation.rotation(Geom::Point3d.new(0, 0, 0), Geom::Vector3d.new(0, 0, 1), -fold_rad)

      # 1. Right (3-knuckle Frame) Leaf + K1, K3, K5 flush-back knuckles
      if include_frame
        g_right = build_flush_back_csk_leaf_solid(
          ents, 'SUB__FrameLeaf__Right3Knuckle',
          u_in_front, u_in_back_r, half_w, barrel_h, leaf_t, y_front,
          +1.0, right_holes, hole_spec, body_mat, edge_mat
        )
        g_right.transform!(xf_right) if fold_rad.abs > 1.0e-6

        right_k_loop = build_flush_back_knuckle_with_tang_loop_xy(barrel_r, leaf_t, u_in_front, u_in_back_r, +1.0, radial_segs)
        knuckle_bands.select { |b| r_knuckles.include?(b[:num]) }.each do |band|
          gk = C.add_extruded_solid(ents, "SUB__Knuckle__K#{band[:num]}__Frame", right_k_loop, band[:z0], band[:z1], body_mat, edge_mat, scale_up: 10.0) do |x_mm, y_mm, z_mm|
            [x_mm, y_mm, z_mm]
          end
          gk.transform!(xf_right) if fold_rad.abs > 1.0e-6
        end
      end

      # 2. Left (2-knuckle Casement) Leaf with 65-deg bevelled root + K2, K4 knuckles
      if include_casement
        g_left = build_flush_back_csk_leaf_solid(
          ents, 'SUB__CasementLeaf__Left2Knuckle',
          u_in_front, u_in_back_l, half_w, barrel_h, leaf_t, y_front,
          -1.0, left_holes, hole_spec, body_mat, edge_mat
        )
        g_left.transform!(xf_left) if fold_rad.abs > 1.0e-6

        left_k_loop = build_flush_back_knuckle_with_tang_loop_xy(barrel_r, leaf_t, u_in_front, u_in_back_l, -1.0, radial_segs)
        knuckle_bands.select { |b| l_knuckles.include?(b[:num]) }.each do |band|
          gk = C.add_extruded_solid(ents, "SUB__Knuckle__K#{band[:num]}__Casement", left_k_loop, band[:z0], band[:z1], body_mat, edge_mat, scale_up: 10.0) do |x_mm, y_mm, z_mm|
            [x_mm, y_mm, z_mm]
          end
          gk.transform!(xf_left) if fold_rad.abs > 1.0e-6
        end
      end

      # 3. 4x 2.0 mm thrust washers (carried on stationary Frame Leaf & complete hinge)
      if include_frame
        washer_loop = (0...radial_segs).map do |k|
          ang = (2.0 * Math::PI * k) / radial_segs
          [barrel_r * Math.cos(ang), barrel_r * Math.sin(ang)]
        end
        washer_zs.each_with_index do |wz, idx|
          C.add_extruded_solid(ents, "SUB__ThrustWasher__W#{idx + 1}", washer_loop, wz - washer_t * 0.5, wz + washer_t * 0.5, washer_mat, edge_mat, scale_up: 10.0) do |x_mm, y_mm, z_mm|
            [x_mm, y_mm, z_mm]
          end
        end
      end

      # 4. If Horizontal Top-Hung (30_1002, 30_1053, 30_1054), apply proper +90 deg rotation about +Y:
      #    (x, y, z) -> (z, y, -x), det = +1:
      #      Barrel runs X = 0..100 mm; Frame leaf flat back sits at Top Z = +6.0 mm;
      #      Casement leaf flat back sits at Bottom Z = -6.0 mm; leaves extend +Y (Back +D).
      if orient_sym == :horizontal
        xf_horiz = Geom::Transformation.rotation(Geom::Point3d.new(0, 0, 0), Geom::Vector3d.new(0, 1, 0), 90.0 * C::DEG_TO_RAD)
        ents.grep(Sketchup::Group).each { |g| g.transform!(xf_horiz) }
      end

      # 5. Local 00__OriginPoint on exact pin axis [0.0, 0.0, 0.0]
      C.add_origin_marker(ents)
      C.stamp_detail_attributes(defn, vale_id: cat_meta[:vale_id], tier: 'product', name: "#{cat_meta[:title]} (#{finish})")

      report = {
        'ok'               => true,
        'definition_name'  => defn.name,
        'vale_id'          => cat_meta[:vale_id],
        'slug'             => cat_meta[:slug],
        'orientation'      => orient_sym.to_s,
        'leaf_part'        => part_sym.to_s,
        'pose'             => pose.to_s,
        'open_angle_deg'   => pose_angle,
        'opened_width_mm'  => dims['OpenedWidthMm'].to_f,
        'barrel_height_mm' => barrel_h,
        'barrel_dia_mm'    => barrel_r * 2.0,
        'closed_stack_mm'  => dims['ClosedStackBackToBackNominalMm'].to_f,
        'swage_mm'         => swage_mm,
        'bevel_deg'        => bevel_deg,
        'finish_mat'       => body_mat_name,
        'bounds_mm'        => compute_definition_vertex_bounds_mm(defn),
        'audit'            => C.audit_definition(defn)
      }
      [defn, report]
    end

    # Non-atomic builder for a single articulated hinge leaf sub-product (30_1051..30_1054),
    # safe to invoke inside an enclosing assembly C.run_atomic block.
    def build_casement_hinge_leaf_in_op(model, master, survey, orientation:, leaf_part:, finish: 'Bronze', washer_mat_name: nil, z_grid: :grid_1mm, radial_segs: 24, def_name_override: nil)
      build_casement_hinge_in_op(
        model, master, survey,
        orientation: orientation,
        leaf_part: leaf_part,
        pose: :closed,
        finish: finish,
        washer_mat_name: washer_mat_name,
        z_grid: z_grid,
        radial_segs: radial_segs,
        def_name_override: def_name_override
      )
    end

    # Builds all 4 articulated leaf sub-products (30_1051, 30_1052, 30_1053, 30_1054)
    # non-atomically inside an active SketchUp operation.
    def build_all_articulated_leaves_in_op(model, master, survey, finish: 'Bronze', washer_mat_name: nil, z_grid: :grid_1mm, radial_segs: 24)
      LEAF_SUBPRODUCT_IDS.each_value.map do |meta|
        build_casement_hinge_leaf_in_op(
          model, master, survey,
          orientation: meta[:orientation],
          leaf_part: meta[:leaf_part],
          finish: finish,
          washer_mat_name: washer_mat_name,
          z_grid: z_grid,
          radial_segs: radial_segs
        )
      end
    end

    # Builds Adam's surveyed 104.0 x 100.0 x 4.0 mm, dia 12.0 mm flush-back
    # casement window hinge ComponentDefinition atomically (zero-root-write).
    def build_casement_hinge_definition(model, orientation: :vertical, leaf_part: :both, pose: :closed, open_angle_deg: nil, finish: 'Bronze', washer_mat_name: nil, z_grid: :grid_1mm, spec_path: nil, survey_path: nil, radial_segs: 24, def_name_override: nil, dry: false)
      master, survey = C.load_master_and_casement_survey(spec_path, survey_path)
      orient_sym = orientation.to_sym
      part_sym   = leaf_part.to_sym
      raise "Unsupported orientation '#{orientation}'. Use :horizontal or :vertical." unless CATALOGUE_IDS.key?(orient_sym)
      cat_meta = part_sym == :both ? CATALOGUE_IDS[orient_sym] : leaf_subproduct_meta(orient_sym, part_sym)

      op_label = def_name_override ? def_name_override.to_s : "#{cat_meta[:vale_id]}__#{cat_meta[:slug]}"
      C.run_atomic(model, "Build #{op_label}", dry: dry) do
        _defn, report = build_casement_hinge_in_op(
          model, master, survey,
          orientation: orient_sym,
          leaf_part: part_sym,
          pose: pose,
          open_angle_deg: open_angle_deg,
          finish: finish,
          washer_mat_name: washer_mat_name,
          z_grid: z_grid,
          radial_segs: radial_segs,
          def_name_override: def_name_override
        )
        report
      end
    end

    # Atomic wrapper for a single articulated hinge leaf sub-product (30_1051..30_1054).
    def build_casement_hinge_leaf_definition(model, orientation:, leaf_part:, finish: 'Bronze', washer_mat_name: nil, z_grid: :grid_1mm, spec_path: nil, survey_path: nil, radial_segs: 24, def_name_override: nil, dry: false)
      build_casement_hinge_definition(
        model,
        orientation: orientation,
        leaf_part: leaf_part,
        pose: :closed,
        finish: finish,
        washer_mat_name: washer_mat_name,
        z_grid: z_grid,
        spec_path: spec_path,
        survey_path: survey_path,
        radial_segs: radial_segs,
        def_name_override: def_name_override,
        dry: dry
      )
    end

    # Batch-builds all 4 articulated leaf sub-products (30_1051..30_1054) inside
    # one single atomic SketchUp operation while preserving 30_1002 and 30_1012
    # (building 30_1002 / 30_1012 if not already present in model.definitions).
    def build_all_articulated_leaves(model, finish: 'Bronze', washer_mat_name: nil, z_grid: :grid_1mm, spec_path: nil, survey_path: nil, radial_segs: 24, ensure_complete_catalogue: true, dry: false)
      master, survey = C.load_master_and_casement_survey(spec_path, survey_path)
      C.run_atomic(model, 'Build VG03 Articulated Casement Hinge Leaves (30_1051..30_1054)', dry: dry) do
        preserved = {}
        if ensure_complete_catalogue
          CATALOGUE_IDS.each do |orient_sym, cmeta|
            dname = "#{cmeta[:vale_id]}__#{cmeta[:slug]}"
            existing = model.definitions[dname]
            if existing && existing.entities.length > 0
              preserved[cmeta[:vale_id]] = { 'definition_name' => dname, 'status' => 'kept_intact' }
            else
              _d, rep = build_casement_hinge_in_op(model, master, survey, orientation: orient_sym, leaf_part: :both, pose: :closed, finish: finish, washer_mat_name: washer_mat_name, z_grid: z_grid, radial_segs: radial_segs)
              preserved[cmeta[:vale_id]] = { 'definition_name' => rep['definition_name'], 'status' => 'built_missing' }
            end
          end
        end

        leaf_reports = build_all_articulated_leaves_in_op(
          model, master, survey,
          finish: finish,
          washer_mat_name: washer_mat_name,
          z_grid: z_grid,
          radial_segs: radial_segs
        ).map { |_d, rep| rep }

        {
          'ok'                => leaf_reports.all? { |r| r['ok'] && r.dig('audit', 'ok') },
          'catalogue_hinges'  => preserved,
          'articulated_leaves'=> leaf_reports
        }
      end
    end

    # Batch-builds both horizontal (30_1002) and vertical (30_1012) definitions.
    def build_both_orientations(model, pose: :closed, finish: 'Bronze', z_grid: :grid_1mm, spec_path: nil, survey_path: nil, dry: false)
      %i[horizontal vertical].map do |orient|
        build_casement_hinge_definition(
          model,
          orientation: orient,
          pose: pose,
          finish: finish,
          z_grid: z_grid,
          spec_path: spec_path,
          survey_path: survey_path,
          dry: dry
        )
      end
    end

    # Proves using temporary in-memory groups inside an aborted SketchUp operation
    # (0 root leaks, 0 orphan definitions) that rotating 30_1052 around [0,0,0]
    # axis [0,0,-1] against stationary 30_1051 (at 0, 35, 65, 85 deg) and rotating
    # 30_1054 around [0,0,0] axis [-1,0,0] against stationary 30_1053 (at 0, 25, 45 deg)
    # produces 0.0 mm3 solid Boolean intersection across all leaf/knuckle/washer pairs.
    def verify_articulated_clearance(model, vertical_angles_deg: [0.0, 35.0, 65.0, 85.0], horizontal_angles_deg: [0.0, 25.0, 45.0])
      cases = [
        {
          label:      'vertical_side_hung',
          frame_def:  '30_1051__Hinge__CasementVertical__FrameLeaf',
          leaf_def:   '30_1052__Hinge__CasementVertical__CasementLeaf',
          axis_vec:   Geom::Vector3d.new(0.0, 0.0, -1.0),
          angles_deg: vertical_angles_deg
        },
        {
          label:      'horizontal_top_hung',
          frame_def:  '30_1053__Hinge__CasementHorizontal__FrameLeaf',
          leaf_def:   '30_1054__Hinge__CasementHorizontal__CasementLeaf',
          axis_vec:   Geom::Vector3d.new(-1.0, 0.0, 0.0),
          angles_deg: horizontal_angles_deg
        }
      ]

      root_before = model.entities.length
      defs_before = model.definitions.length
      results = []
      op_open = false

      begin
        model.start_operation('VG03 Articulated Hinge Clearance Proof (Aborted)', true)
        op_open = true
        scratch = model.entities.add_group
        scratch.name = '__TMP__VG03_ClearanceProof'
        pivot_pt = Geom::Point3d.new(0.0, 0.0, 0.0)

        cases.each do |tc|
          d_frame = model.definitions[tc[:frame_def]]
          d_leaf  = model.definitions[tc[:leaf_def]]
          raise "Missing definition #{tc[:frame_def]}" unless d_frame
          raise "Missing definition #{tc[:leaf_def]}" unless d_leaf

          tc[:angles_deg].each do |ang_deg|
            angle_grp = scratch.entities.add_group
            angle_grp.name = "__TMP__#{tc[:label]}_#{ang_deg}"

            inst_f = angle_grp.entities.add_instance(d_frame, Geom::Transformation.new)
            xf_rot = Geom::Transformation.rotation(pivot_pt, tc[:axis_vec], ang_deg.to_f * C::DEG_TO_RAD)
            inst_l = angle_grp.entities.add_instance(d_leaf, xf_rot)

            ents_f = inst_f.explode || []
            ents_l = inst_l.explode || []

            solids_f = ents_f.grep(Sketchup::Group).reject { |g| g.name == C::ORIGIN_NAME || g.entities.grep(Sketchup::Face).empty? }
            solids_l = ents_l.grep(Sketchup::Group).reject { |g| g.name == C::ORIGIN_NAME || g.entities.grep(Sketchup::Face).empty? }

            solids_f.each { |g| raise "#{tc[:frame_def]}/#{g.name} not manifold" unless g.manifold? }
            solids_l.each { |g| raise "#{tc[:leaf_def]}/#{g.name} not manifold" unless g.manifold? }

            pair_count = 0
            max_vol_mm3 = 0.0
            total_vol_mm3 = 0.0
            collisions = []

            solids_f.each do |gf|
              solids_l.each do |gl|
                pair_count += 1
                cf = gf.copy
                cl = gl.copy
                res = cf.intersect(cl)
                vol_mm3 = 0.0
                if res && res.valid?
                  if res.manifold? && res.volume > 0.0
                    vol_mm3 = res.volume * (C::IN_TO_MM**3)
                  elsif res.entities.grep(Sketchup::Face).any?
                    bb = res.bounds
                    bx = bb.width * C::IN_TO_MM
                    by = bb.height * C::IN_TO_MM
                    bz = bb.depth * C::IN_TO_MM
                    vol_mm3 = bx * by * bz if bx > 0.05 && by > 0.05 && bz > 0.05
                  end
                  res.erase! if res.valid?
                end
                cf.erase! if cf && cf.valid?
                cl.erase! if cl && cl.valid?

                if vol_mm3 > 1.0e-6
                  collisions << { 'frame_solid' => gf.name, 'casement_solid' => gl.name, 'volume_mm3' => vol_mm3.round(6) }
                end
                max_vol_mm3 = [max_vol_mm3, vol_mm3].max
                total_vol_mm3 += vol_mm3
              end
            end

            angle_grp.erase! if angle_grp.valid?

            results << {
              'case'                   => tc[:label],
              'frame_def'              => tc[:frame_def],
              'casement_def'           => tc[:leaf_def],
              'axis_su_vec'            => [tc[:axis_vec].x, tc[:axis_vec].y, tc[:axis_vec].z],
              'angle_deg'              => ang_deg.to_f,
              'frame_solids'           => solids_f.length,
              'casement_solids'        => solids_l.length,
              'pairs_tested'           => pair_count,
              'max_pair_volume_mm3'    => max_vol_mm3.round(6),
              'total_intersection_mm3' => total_vol_mm3.round(6),
              'collisions'             => collisions,
              'ok'                     => collisions.empty? && total_vol_mm3 <= 1.0e-6
            }
          end
        end
      ensure
        model.abort_operation if op_open
      end

      root_after = model.entities.length
      defs_after = model.definitions.length
      {
        'ok'               => results.all? { |r| r['ok'] } && root_after == root_before,
        'root_ents_before' => root_before,
        'root_ents_after'  => root_after,
        'root_leaks'       => root_after - root_before,
        'defs_before'      => defs_before,
        'defs_after'       => defs_after,
        'aborted_cleanly'  => true,
        'matrix'           => results
      }
    end
  end
end
