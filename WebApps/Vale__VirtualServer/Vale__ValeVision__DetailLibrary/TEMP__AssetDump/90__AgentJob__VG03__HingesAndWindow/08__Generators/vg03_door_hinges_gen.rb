# =============================================================================
# VG03 VALEVISION DETAIL LIBRARY - DOOR HINGES 3D RUBY GENERATOR
# =============================================================================
#
# FILE       : vg03_door_hinges_gen.rb
# MODULE     : Na__Vg03Generators::DoorHinges
# AUTHOR     : WORKER__ValeDetailAssets__3dModeller
# CREATED    : 01-Dec-2026
# PURPOSE    : Data-driven SketchUp 2027 3D generator for ValeSpec Door Hinges:
#                - VG_IRN0101 Standard Basic Door Hinge (30_1001, 30_1006..1008)
#                - VG_IRN0102 Decorative Urn Door Hinge (30_1005, 30_1009..1011)
#              Across all 4 ValeSpec projections (4", 5", 6", 8") and poses
#              (:folded_out 180 deg, :closed 0 deg, :installed_90 90 deg).
#              Zero hardcoded dimensions: reads VG03__MasterSetOut__v3.0__.json
#              and DxfExtract__CadFilesDump__.json directly.
#
# =============================================================================

require_relative 'vg03_su_common'

module Na__Vg03Generators
  module DoorHinges
    C = Na__Vg03Generators::Common

    CATALOGUE_IDS = {
      standard: {
        '4 inch' => { vale_id: '30_1001', slug: 'Hinge__ValeStandardDoorHinge__4x4' },
        '5 inch' => { vale_id: '30_1006', slug: 'Hinge__ValeStandardDoorHinge__4x5' },
        '6 inch' => { vale_id: '30_1007', slug: 'Hinge__ValeStandardDoorHinge__4x6' },
        '8 inch' => { vale_id: '30_1008', slug: 'Hinge__ValeStandardDoorHinge__4x8' }
      },
      urn: {
        '4 inch' => { vale_id: '30_1009', slug: 'Hinge__ValeUrnDoorHinge__4x4' },
        '5 inch' => { vale_id: '30_1010', slug: 'Hinge__ValeUrnDoorHinge__4x5' },
        '6 inch' => { vale_id: '30_1005', slug: 'Hinge__ValeUrnDoorHinge__4x6' },
        '8 inch' => { vale_id: '30_1011', slug: 'Hinge__ValeUrnDoorHinge__4x8' }
      }
    }.freeze

    module_function

    # -------------------------------------------------------------------------
    # REGION | Spec Lookups
    # -------------------------------------------------------------------------

    def resolve_projection(door_spec, projection_label)
      key = projection_label.to_s.strip.downcase
      hit = Array(door_spec['ValeSpecProjections']).find do |p|
        p['Label'].to_s.downcase == key || p['ImperialNominal'].to_s.downcase == key
      end
      raise "Unknown ValeSpec projection '#{projection_label}'." unless hit
      hit
    end

    def resolve_finish_mat_name(door_spec, finish_key)
      return finish_key.to_s if finish_key.to_s.start_with?('MAT')
      key = finish_key.to_s.strip.downcase
      hit = Array(door_spec['Finishes']).find { |f| f['ValeSpecName'].to_s.downcase == key }
      hit ? hit['MatCode'].to_s : 'MAT612__Metal__Ironmongery__Brass'
    end

    def extract_urn_lathe_profile_top(dxf)
      raw = dxf.dig('Region_A_Hinges_Ref01', 'UrnHinge_Green_VG_IRN0102', 'TurnedUrnFinial_LatheHalfProfile_Top_mm')
      raise 'TurnedUrnFinial_LatheHalfProfile_Top_mm missing from DXF extract JSON.' if raw.nil? || raw.empty?
      pts = raw.map { |row| [row['radius_mm'].to_f, row['z_above_barrel_top_mm'].to_f] }
      # Strip zero-thickness barrel-shoulder flange point coplanar with the Z=0 base cap
      # (Barrel knuckles K5/K1 already form the r=6.3 mm shoulder; starting the finial
      # cleanly at r=5.34 mm, z=0.0 mm guarantees a closed manifold solid with zero fin).
      pts.shift while pts.length >= 2 && (pts[0][1] - pts[1][1]).abs < 1.0e-4
      pts
    end

    # -------------------------------------------------------------------------
    # REGION | Analytical Knuckle + Tang & Countersunk Leaf Solid Builders
    # -------------------------------------------------------------------------

    # Builds one cylindrical knuckle (R_barrel) seamlessly united with its 4.0 mm
    # tang stub spanning out to leaf_inner_edge (7.30 mm) along +/-X in 180-deg flat open pose
    # (countersunk face at Y = +half_gap facing -Y Front; mortise back at Y = +(half_gap + leaf_thick)).
    # side_sign = -1.0 for Left leaf (extends -X), +1.0 for Right leaf (extends +X).
    def build_knuckle_with_tang_loop_xy(radius_mm, leaf_thick_mm, half_gap_mm, leaf_inner_mm, side_sign, radial_segs)
      y_csk  = half_gap_mm
      y_back = half_gap_mm + leaf_thick_mm
      raise 'Leaf back face exceeds barrel radius.' if y_back >= radius_mm - 0.05

      x_csk  = side_sign * Math.sqrt(radius_mm * radius_mm - y_csk * y_csk)
      x_back = side_sign * Math.sqrt(radius_mm * radius_mm - y_back * y_back)

      a_csk  = Math.atan2(y_csk, x_csk)
      a_back = Math.atan2(y_back, x_back)

      # Walk CCW around the free arc of the R_barrel cylinder (avoiding the tang attachment sector):
      # Left  (side_sign = -1): a_back ~ +135 deg, a_csk ~ +175 deg. Free arc CCW: a_csk (+175) -> 270 -> 360 -> 495 (a_back + 2*pi).
      # Right (side_sign = +1): a_csk ~ +5 deg, a_back ~ +45 deg. Free arc CCW: a_back (+45) -> 180 -> 270 -> 365 (a_csk + 2*pi).
      if side_sign < 0.0
        a_start  = a_csk
        a_end    = a_back + 2.0 * Math::PI
        tang_pts = [[side_sign * leaf_inner_mm, y_back], [side_sign * leaf_inner_mm, y_csk]]
      else
        a_start  = a_back
        a_end    = a_csk + 2.0 * Math::PI
        tang_pts = [[side_sign * leaf_inner_mm, y_csk], [side_sign * leaf_inner_mm, y_back]]
      end

      sweep = a_end - a_start
      n_arc = [(sweep / (2.0 * Math::PI) * radial_segs).round, 12].max
      pts = []
      (0..n_arc).each do |k|
        ang = a_start + sweep * (k.to_f / n_arc)
        pts << [radius_mm * Math.cos(ang), radius_mm * Math.sin(ang)]
      end
      tang_pts.each { |tp| pts << tp }
      pts
    end

    # Analytical 100% manifold hinge leaf solid with 4 true 90-deg countersunk screw holes.
    # Built in 180-deg flat open pose at 10x scale (matching Ref 04 directly):
    #   u in [u_min, u_max] (radial distance from pin CL, e.g. 7.30 .. 76.20 mm) -> X = side_sign * u
    #   t in [0.0, leaf_thick] -> Y = half_gap + t (t = 0 is COUNTERSUNK face facing -Y Front;
    #                                               t = leaf_thick is FLAT MORTISE BACK facing +Y Back)
    #   z in [0.0, barrel_h] -> Z = z (0.0 .. 100.0 mm)
    def build_countersunk_leaf_solid(parent_ents, group_name, u_min, u_max, barrel_h, leaf_thick, half_gap, side_sign, hole_uz_list, hole_spec, face_mat, edge_mat, hole_segs: 16, scale_up: 10.0)
      r_csk  = hole_spec['CountersinkOuterDiameterNominalMm'].to_f * 0.5
      r_bore = hole_spec['ThroughBoreDiameterMm'].to_f * 0.5
      t_cone = [hole_spec['CountersinkConeDepthMm'].to_f, leaf_thick - 0.25].min

      grp = parent_ents.add_group
      grp.name = group_name
      ents = grp.entities
      sc = scale_up.to_f

      map_pt = lambda do |u_mm, t_mm, z_mm|
        x_mm = side_sign * u_mm
        y_mm = half_gap + t_mm
        C.pt_mm(x_mm * sc, y_mm * sc, z_mm * sc)
      end

      csk_n  = Geom::Vector3d.new(0.0, -1.0, 0.0)
      back_n = Geom::Vector3d.new(0.0, +1.0, 0.0)

      # 1. Countersunk front face (t = 0, facing -Y Front)
      outer_csk = [
        map_pt.call(u_min, 0.0, 0.0),
        map_pt.call(u_max, 0.0, 0.0),
        map_pt.call(u_max, 0.0, barrel_h),
        map_pt.call(u_min, 0.0, barrel_h)
      ]
      f_csk = C.add_oriented_face(ents, outer_csk, csk_n, face_mat)
      raise "#{group_name}: failed to create countersunk front face." unless f_csk

      # 2. Flat mortise back face (t = leaf_thick, facing +Y Back)
      outer_back = [
        map_pt.call(u_min, leaf_thick, 0.0),
        map_pt.call(u_max, leaf_thick, 0.0),
        map_pt.call(u_max, leaf_thick, barrel_h),
        map_pt.call(u_min, leaf_thick, barrel_h)
      ]
      f_back = C.add_oriented_face(ents, outer_back, back_n, face_mat)
      raise "#{group_name}: failed to create mortise back face." unless f_back

      # 3. Four perimeter side faces
      perim_quads = [
        [[u_min, 0.0, 0.0], [u_min, leaf_thick, 0.0], [u_min, leaf_thick, barrel_h], [u_min, 0.0, barrel_h], Geom::Vector3d.new(-side_sign, 0, 0)],
        [[u_max, 0.0, 0.0], [u_max, 0.0, barrel_h], [u_max, leaf_thick, barrel_h], [u_max, leaf_thick, 0.0], Geom::Vector3d.new(side_sign, 0, 0)],
        [[u_min, 0.0, 0.0], [u_max, 0.0, 0.0], [u_max, leaf_thick, 0.0], [u_min, leaf_thick, 0.0], Geom::Vector3d.new(0, 0, -1)],
        [[u_min, 0.0, barrel_h], [u_min, leaf_thick, barrel_h], [u_max, leaf_thick, barrel_h], [u_max, 0.0, barrel_h], Geom::Vector3d.new(0, 0, 1)]
      ]
      perim_quads.each do |q0, q1, q2, q3, nrm|
        pts_q = [map_pt.call(*q0), map_pt.call(*q1), map_pt.call(*q2), map_pt.call(*q3)]
        C.add_oriented_face(ents, pts_q, nrm, face_mat)
      end

      # 4. Punch all 4 holes & stitch conical countersink + cylindrical bore walls
      angles = (0...hole_segs).map { |k| (2.0 * Math::PI * k) / hole_segs }
      hole_uz_list.each do |hu, hz|
        ring_csk  = angles.map { |a| map_pt.call(hu + r_csk  * Math.cos(a), 0.0,        hz + r_csk  * Math.sin(a)) }
        ring_shld = angles.map { |a| map_pt.call(hu + r_bore * Math.cos(a), t_cone,     hz + r_bore * Math.sin(a)) }
        ring_back = angles.map { |a| map_pt.call(hu + r_bore * Math.cos(a), leaf_thick, hz + r_bore * Math.sin(a)) }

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

      # Re-ensure front and back faces keep outward orientation after hole punching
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
    # REGION | Main Door Hinge Definition Builder (Zero-Root-Write)
    # -------------------------------------------------------------------------

    # Builds one complete door hinge ComponentDefinition (without modifying model.entities).
    # Options:
    #   style:       :urn (VG_IRN0102) or :standard (VG_IRN0101)
    #   projection:  '4 inch', '5 inch', '6 inch', or '8 inch'
    #   pose:        :folded_out (180 deg showcase facing -Y), :closed (0 deg), or :installed_90 (90 deg)
    #   open_angle_deg: optional explicit override (0.0..180.0)
    #   finish:      'Unlacquered Brass' (default MAT612), 'Satin Nickel' (MAT614), 'Bronze' (MAT613), or MAT###
    #   cad_grid:    false -> exact ValeSpec open width (101.6/127.0/152.4/203.2); true -> 1 mm rounded grid
    def build_hinge_definition(model, style: :urn, projection: '6 inch', pose: :folded_out, open_angle_deg: nil, finish: 'Unlacquered Brass', cad_grid: false, spec_path: nil, dxf_path: nil, radial_segs: 24, dry: false)
      master, dxf = C.load_master_and_dxf(spec_path, dxf_path)
      door_spec   = master['DoorHinges']
      barrel_spec = door_spec['SharedBarrelSpec']
      hole_spec   = door_spec['ScrewHoleStandard']
      proj_spec   = resolve_projection(door_spec, projection)

      style_sym   = style.to_sym
      cat_meta    = CATALOGUE_IDS.dig(style_sym, proj_spec['Label'])
      raise "Unsupported style '#{style}' or projection '#{projection}'." unless cat_meta

      pose_angle = if !open_angle_deg.nil?
                     open_angle_deg.to_f
                   elsif pose.to_sym == :closed
                     0.0
                   elsif pose.to_sym == :installed_90
                     90.0
                   else
                     180.0
                   end

      pose_suffix = pose.to_sym == :folded_out ? '' : "__#{pose}"
      def_name    = "#{cat_meta[:vale_id]}__#{cat_meta[:slug]}#{pose_suffix}"
      pretty_name = "#{style_sym == :urn ? 'Vale Decorative Urn' : 'Vale Standard Basic'} Door Hinge #{proj_spec['ImperialNominal']} (#{finish})"

      # Dimensions from MasterSetOut JSON (zero magic numbers)
      barrel_h      = barrel_spec['ValeSpecCadBarrelHeightMm'].to_f
      barrel_r      = barrel_spec['BarrelOuterRadiusMm'].to_f
      knuckle_hs    = Array(barrel_spec['KnuckleHeightsMm']).map(&:to_f)
      washer_t      = barrel_spec['WasherThicknessMm'].to_f
      washer_zs     = Array(barrel_spec['WasherCentresZMm']).map(&:to_f)
      pin_cap_r     = barrel_spec['PinCapDiameterMm'].to_f * 0.5
      pin_cap_h     = barrel_spec['PinCapHeightMm'].to_f
      leaf_thick    = barrel_spec['LeafThicknessMm'].to_f
      leaf_inner_u  = barrel_spec['LeafInnerEdgeFromPinClMm'].to_f
      half_gap      = 0.5 # 1.0 mm total closed gap between opposed countersunk leaf faces
      half_width    = cad_grid ? (proj_spec['CadGridOpenWidthMm'].to_f * 0.5) : proj_spec['HalfWidthFromPinClMm'].to_f

      # Screw hole staggered layout (Left top-to-bottom: inner, outer, inner, outer; Right: outer, inner, outer, inner)
      outer_inset   = hole_spec['OuterColumnInsetFromLeafEdgeMm'].to_f
      inner_inset   = hole_spec['InnerColumnInsetFromLeafEdgeMm'].to_f
      row_zs        = Array(hole_spec['RowsZMm_On100mmBarrel']).map(&:to_f) # [88.0, 62.5, 37.5, 12.0]
      u_outer       = half_width - outer_inset
      u_inner       = half_width - inner_inset

      left_holes_uz  = [[u_inner, row_zs[0]], [u_outer, row_zs[1]], [u_inner, row_zs[2]], [u_outer, row_zs[3]]]
      right_holes_uz = [[u_outer, row_zs[0]], [u_inner, row_zs[1]], [u_outer, row_zs[2]], [u_inner, row_zs[3]]]

      # Knuckle Z intervals from bottom (Z=0) to top (Z=100):
      # K1 (0..19), W1 (19..21), K2 (21..39), W2 (39..41), K3 (41..59), W3 (59..61), K4 (61..79), W4 (79..81), K5 (81..100)
      knuckle_z_ranges = []
      z_cur = 0.0
      knuckle_hs.each_with_index do |kh, idx|
        knuckle_z_ranges << [idx + 1, z_cur, z_cur + kh]
        z_cur += kh + (idx < knuckle_hs.length - 1 ? washer_t : 0.0)
      end
      left_knuckles  = Array(barrel_spec.dig('KnuckleOwnership', 'LeftLeafKnuckles')).map(&:to_i)
      right_knuckles = Array(barrel_spec.dig('KnuckleOwnership', 'RightLeafKnuckles')).map(&:to_i)

      urn_top_rz = style_sym == :urn ? extract_urn_lathe_profile_top(dxf) : nil

      C.run_atomic(model, "Build #{def_name}", dry: dry) do
        body_mat   = C.ensure_material(model, resolve_finish_mat_name(door_spec, finish))
        washer_mat = C.ensure_material(model, 'MAT613__Metal__Ironmongery__Bronze')
        edge_mat   = C.ensure_default_edge_mat(model)

        defn = C.ensure_definition(model, def_name)
        ents = defn.entities

        # 1. Left Leaf Sub-Assembly (rotates about pin axis Z = 0,0)
        left_grp = ents.add_group
        left_grp.name = 'SUB__Hinge__LeftLeafAssembly'
        build_countersunk_leaf_solid(
          left_grp.entities, 'SUB__LeftLeaf__Plate',
          leaf_inner_u, half_width, barrel_h, leaf_thick, half_gap, -1.0,
          left_holes_uz, hole_spec, body_mat, edge_mat
        )
        left_knuckle_loop = build_knuckle_with_tang_loop_xy(barrel_r, leaf_thick, half_gap, leaf_inner_u, -1.0, radial_segs)
        knuckle_z_ranges.each do |knum, z0, z1|
          next unless left_knuckles.include?(knum)
          C.add_extruded_solid(left_grp.entities, "SUB__LeftLeaf__Knuckle_K#{knum}", left_knuckle_loop, z0, z1, body_mat, edge_mat, scale_up: 10.0) do |u, v, w|
            [u, v, w]
          end
        end

        # 2. Right Leaf Sub-Assembly (rotates opposite direction about pin axis Z = 0,0)
        right_grp = ents.add_group
        right_grp.name = 'SUB__Hinge__RightLeafAssembly'
        build_countersunk_leaf_solid(
          right_grp.entities, 'SUB__RightLeaf__Plate',
          leaf_inner_u, half_width, barrel_h, leaf_thick, half_gap, +1.0,
          right_holes_uz, hole_spec, body_mat, edge_mat
        )
        right_knuckle_loop = build_knuckle_with_tang_loop_xy(barrel_r, leaf_thick, half_gap, leaf_inner_u, +1.0, radial_segs)
        knuckle_z_ranges.each do |knum, z0, z1|
          next unless right_knuckles.include?(knum)
          C.add_extruded_solid(right_grp.entities, "SUB__RightLeaf__Knuckle_K#{knum}", right_knuckle_loop, z0, z1, body_mat, edge_mat, scale_up: 10.0) do |u, v, w|
            [u, v, w]
          end
        end

        # Fold both leaves smoothly from 180-deg flat open pose down to pose_angle (0..180 deg):
        # At pose_angle = 180 deg (Ref 04 showcase): fold_rad = 0 -> Left stays -X (K1,3,5),
        # Right stays +X (K2,4), and both countersunk faces look directly toward Front (-Y).
        # At pose_angle = 0 deg (closed): fold_rad = 90 deg -> both leaves fold cleanly along +Y (Back)
        # with countersunk faces opposed across the 1.0 mm gap (X = +/-0.5) and barrel proud at -Y (Front).
        fold_rad = ((180.0 - pose_angle) * 0.5) * C::DEG_TO_RAD
        origin_z = Geom::Point3d.new(0, 0, 0)
        z_axis   = Geom::Vector3d.new(0, 0, 1)
        if fold_rad.abs > 1.0e-6
          left_grp.transform!(Geom::Transformation.rotation(origin_z, z_axis, -fold_rad))
          right_grp.transform!(Geom::Transformation.rotation(origin_z, z_axis, +fold_rad))
        end

        # 3. Four Phosphor-Bronze Thrust Washers (MAT613) centred at Z = 20, 40, 60, 80 mm
        washer_zs.each_with_index do |wz, idx|
          z0 = wz - washer_t * 0.5
          z1 = wz + washer_t * 0.5
          C.add_revolved_solid(
            ents, "SUB__Barrel__ThrustWasher_W#{idx + 1}",
            [[barrel_r, z0], [barrel_r, z1]], radial_segs, washer_mat, edge_mat, scale_up: 10.0
          )
        end

        # 4. End Caps (VG_IRN0101 Standard) OR Exact 32-pt DXF Turned Urn Finials (VG_IRN0102)
        if style_sym == :urn
          # Top finial: z_above_barrel_top shifted by +barrel_h (100.0..127.25 mm)
          top_prof = urn_top_rz.map { |r_mm, dz_mm| [r_mm, barrel_h + dz_mm] }
          # Bottom finial: exact vertical mirror about barrel mid-height (-27.25..0.0 mm), ordered bottom->top
          bot_prof = urn_top_rz.reverse.map { |r_mm, dz_mm| [r_mm, -dz_mm] }

          C.add_revolved_solid(ents, 'SUB__Barrel__TopUrnFinial', top_prof, radial_segs, body_mat, edge_mat, scale_up: 10.0)
          C.add_revolved_solid(ents, 'SUB__Barrel__BottomUrnFinial', bot_prof, radial_segs, body_mat, edge_mat, scale_up: 10.0)
        else
          C.add_revolved_solid(
            ents, 'SUB__Barrel__TopPinCap',
            [[pin_cap_r, barrel_h], [pin_cap_r, barrel_h + pin_cap_h]], radial_segs, body_mat, edge_mat, scale_up: 10.0
          )
          C.add_revolved_solid(
            ents, 'SUB__Barrel__BottomPinCap',
            [[pin_cap_r, -pin_cap_h], [pin_cap_r, 0.0]], radial_segs, body_mat, edge_mat, scale_up: 10.0
          )
        end

        # 5. Local datum 00__OriginPoint at (0, 0, 0) + Na__DetailLibrary attributes
        C.add_origin_marker(ents)
        C.stamp_detail_attributes(defn, vale_id: cat_meta[:vale_id], tier: 'product', name: pretty_name)

        audit = C.audit_definition(defn)
        raise "Audit failed for #{def_name}: #{audit.inspect}" unless audit['ok']
        {
          'ok'              => true,
          'definition_name' => defn.name,
          'vale_id'         => cat_meta[:vale_id],
          'style'           => style_sym.to_s,
          'projection'      => proj_spec['Label'],
          'open_width_mm'   => (half_width * 2.0).round(2),
          'barrel_height_mm'=> barrel_h,
          'pose'            => pose.to_s,
          'open_angle_deg'  => pose_angle,
          'finish'          => finish,
          'audit'           => audit
        }
      end
    end

    # Builds all 8 ValeSpec door hinge definitions (4 Basic + 4 Decorative Urn) in one pass.
    def build_all_catalogue_definitions(model, pose: :folded_out, finish: 'Unlacquered Brass', cad_grid: false, spec_path: nil, dxf_path: nil, dry: false)
      reports = []
      [:standard, :urn].each do |style_sym|
        ['4 inch', '5 inch', '6 inch', '8 inch'].each do |proj|
          reports << build_hinge_definition(
            model, style: style_sym, projection: proj, pose: pose, finish: finish,
            cad_grid: cad_grid, spec_path: spec_path, dxf_path: dxf_path, dry: dry
          )
        end
      end
      reports
    end
  end
end
