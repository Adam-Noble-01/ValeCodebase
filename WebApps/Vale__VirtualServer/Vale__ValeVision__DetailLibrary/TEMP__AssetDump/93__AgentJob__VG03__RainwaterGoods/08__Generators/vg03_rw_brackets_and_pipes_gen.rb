# =============================================================================
# VG03 RAINWATER GOODS - BRACKETS, COLLARS & DOWNPIPE FITTINGS (52_1005..52_1018)
# =============================================================================
#
# FILE       : vg03_rw_brackets_and_pipes_gen.rb
# PURPOSE    : Build 7 wall brackets / ornate collars (52_1005 .. 52_1011) and
#              7 cast-aluminium downpipe barrels, 112.5-deg single/double
#              S-bend offsets, and eared discharge shoe (52_1012 .. 52_1018)
#              in both 3" (76.2 mm OD) and 2.5" (67.0 mm OD) from exact DXF specs.
# CREATED    : 02-Dec-2026
#
# =============================================================================

require_relative 'vg03_rw_common'

module Vg03Rainwater
    # =========================================================================
    # STAND-OFF WALL BRACKET BUILDER (52_1005, 52_1006, 52_1009, 52_1010)
    # =========================================================================
    # Exact CAD from BRK3_90_PLAN, BRK3_146_PLAN, BRK25_90_PLAN, BRK25_146_PLAN, PIPE3_SBEND_LONG_BRK:
    #   Backplate: width 90 or 146 mm, height 41.0 mm, thickness 7.5 mm (slight 0.5 mm front bevel)
    #              with twin bolt-head bosses at X = ±24.5 mm (90 mm) or ±52.5 mm (146 mm)
    #   Neck arm : 15.0 mm wide x 25.0 mm tall extending from Y = -7.5 to Y = -(pipe_cy_abs - r_collar_outer)
    #   Collar   : full cast double-astragal pipe clamp collar with Ø17 mm clamping ears & M8 bolts
    def self.build_standoff_bracket(model, mats, def_name, plate_w, pipe_cy, r_in, r_body, h_collar, z_low_b, z_high_b, ear_cx)
        defn = fresh_definition(model, def_name)
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        bolt_mat = mats[NA_BOLT_MAT]
        edge_mat = mats[NA_EDGE_BRK_MAT]
        det_mat  = mats[NA_EDGE_BRK_DET_MAT]

        z_mid = h_collar * 0.5
        hw    = plate_w * 0.5
        plate_h = 41.0
        z_p0  = z_mid - plate_h * 0.5
        z_p1  = z_mid + plate_h * 0.5

        # 1. Wall Backplate (Y = 0.0 .. -7.5, exact 0.5 mm chamfered front edges from DXF POLY[3])
        plate_xy = [[-hw, 0.0], [-hw + 0.5, -7.5], [hw - 0.5, -7.5], [hw, 0.0]]
        add_extruded_xy_solid(ents, 'SUB__WallBackplate', plate_xy, z_p0, z_p1, body_mat, edge_mat)

        # Twin smooth 24-segment M8 fixing bolts (15 deg/step -> ZERO cylinder stripes, L60 detail edges!)
        bolt_x = plate_w > 120.0 ? 52.5 : 24.5
        [-bolt_x, bolt_x].each do |bx|
            side = bx < 0 ? 'Left' : 'Right'
            b_pts = Array.new(24) do |k|
                ang = 2.0 * Math::PI * k / 24.0
                [bx + 5.0 * Math.cos(ang), z_mid + 5.0 * Math.sin(ang)]
            end
            add_extruded_xz_solid(ents, "SUB__WallBolt__#{side}", b_pts, -11.0, -7.5, bolt_mat, det_mat)
        end

        # 2. Central Stand-Off Neck Arm (15.0 mm wide x 25.0 mm tall, Y = -7.5 .. neck_front)
        neck_y_end = pipe_cy + r_body + 5.0
        add_box_solid(ents, 'SUB__StandOffNeckArm', -7.5, 7.5, neck_y_end, -7.5, z_mid - 12.5, z_mid + 12.5, body_mat, edge_mat)

        # 3. Collar Gusset Boss (22.5 mm wide x 25.0 mm tall meeting collar rear face tangentially, 0.0 mm3 overlap)
        boss_y_end = pipe_cy + r_body + 0.05
        if neck_y_end > boss_y_end + 0.4
            add_box_solid(ents, 'SUB__CollarNeckBoss', -11.25, 11.25, boss_y_end, neck_y_end, z_mid - 12.5, z_mid + 12.5, body_mat, edge_mat)
        end

        # 4. Double-Astragal Pipe Clamp Collar (32-seg revolved hollow solid)
        prof = astragal_collar_profile(r_in, r_body, 5.0, h_collar, z_low_b, z_high_b, 0.0, 10)
        add_revolved_solid(ents, 'SUB__DoubleAstragalCollar', prof, 0.0, pipe_cy, 32, body_mat, edge_mat)

        # 5. Twin Side Clamping Ears (L45) & Smooth 24-seg Bolts (L60)
        add_collar_ear_pair(ents, 0.0, pipe_cy, z_mid, r_body + 0.05, ear_cx, 8.5, 7.0, body_mat, bolt_mat, edge_mat, det_mat)

        add_origin_marker(ents)
        defn
    end

    # =========================================================================
    # 52_1007 | 3" 90-Deg Corner V-Bracket (Exact DXF BRK3_CORNERV_TOP)
    # =========================================================================
    # Plan: W = 158.0 mm (±79.0), wall flange Y = 0..-6.0, angled V-wings sweeping to collar
    # Collar centre: (0, -75.0), r_in = 41.0, r_body = 46.0, r_bead_outer = 48.5, H = 65.5 mm
    def self.build_corner_v_bracket_3in(model, mats)
        defn = fresh_definition(model, '52_1007__Bracket__CornerV90__3in')
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        bolt_mat = mats[NA_BOLT_MAT]
        edge_mat = mats[NA_EDGE_BRK_MAT]
        det_mat  = mats[NA_EDGE_BRK_DET_MAT]

        pipe_cy = -75.0
        h_tot   = 65.5
        z_mid   = h_tot * 0.5
        wing_h  = 25.0
        z0      = z_mid - wing_h * 0.5
        z1      = z_mid + wing_h * 0.5

        # Left & Right angled V-wings from wall flange (Y = 0..-6) to collar cylinder barrel (r = 46.0 at Z = 20.25..45.25)
        # Wing tips sit at r = 46.15 mm (flush to collar barrel between beads, strictly 0.0 mm3 collision!)
        [-1.0, 1.0].each do |side|
            tag = side < 0 ? 'Left' : 'Right'
            p_out_tip = [side * 32.70, -42.40]
            p_in_tip  = [side * 25.60, -36.55]
            wing_xy = [
                [side * 79.0,  0.0],
                [side * 79.0, -2.0],
                [side * 75.0, -6.0],
                [side * 53.61, -6.0],
                p_out_tip,
                p_in_tip,
                [side * 49.97, 0.0]
            ]
            wing_xy.reverse! if side < 0
            add_extruded_xy_solid(ents, "SUB__CornerWing__#{tag}", wing_xy, z0, z1, body_mat, edge_mat)

            # Smooth 24-segment M8 fixing bolt on wing flange (X = ±65, Y = -6..-9.5, L60 edges)
            bx = side * 65.0
            b_pts = Array.new(24) do |k|
                ang = 2.0 * Math::PI * k / 24.0
                [bx + 4.5 * Math.cos(ang), z_mid + 4.5 * Math.sin(ang)]
            end
            add_extruded_xz_solid(ents, "SUB__WingBolt__#{tag}", b_pts, -9.5, -6.0, bolt_mat, det_mat)
        end

        # Central bridge rib joining left/right flanges along wall Y = 0 (strictly inside X = -49.9..+49.9 -> 0.0 mm3 collision!)
        bridge_xy = [[-49.85, 0.0], [0.0, -17.0], [49.85, 0.0]]
        add_extruded_xy_solid(ents, 'SUB__CornerCenterBridge', bridge_xy, z0, z1, body_mat, edge_mat)

        # Heavy 3" Cast Collar (r_in=41.0, r_body=46.0, r_bead=2.5 -> OD 97.0 mm matching BRK3_CORNERV_TOP CIR[3])
        prof = astragal_collar_profile(41.0, 46.0, 2.5, h_tot, 14.5, 51.0, 0.0, 10)
        add_revolved_solid(ents, 'SUB__CornerCollar__3in', prof, 0.0, pipe_cy, 32, body_mat, edge_mat)

        add_origin_marker(ents)
        defn
    end

    # =========================================================================
    # 52_1008 | 3" Flush Eared Double-Astragal Pipe Collar (Pipe3in_Col1_Front)
    # =========================================================================
    def self.build_eared_astragal_collar_3in(model, mats)
        defn = fresh_definition(model, '52_1008__Collar__EaredAstragal__3in')
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        bolt_mat = mats[NA_BOLT_MAT]
        edge_mat = mats[NA_EDGE_BRK_MAT]
        det_mat  = mats[NA_EDGE_BRK_DET_MAT]

        pipe_cy = -48.25 # Back of astragal bead sits flush on Y = 0
        prof = astragal_collar_profile(38.3, 43.25, 5.0, 65.5, 14.5, 51.0, 0.0, 10)
        add_revolved_solid(ents, 'SUB__DoubleAstragalCollar__3in', prof, 0.0, pipe_cy, 32, body_mat, edge_mat)
        add_collar_ear_pair(ents, 0.0, pipe_cy, 32.75, 43.30, 52.5, 8.5, 8.0, body_mat, bolt_mat, edge_mat, det_mat)

        add_origin_marker(ents)
        defn
    end

    # =========================================================================
    # 52_1011 | 76mm Square Pipe Gothic Quatrefoil Cast Collar (detail_06)
    # =========================================================================
    def self.build_quatrefoil_square_collar_76mm(model, mats)
        defn = fresh_definition(model, '52_1011__Collar__SquareQuatrefoil__76mm')
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        edge_mat = mats[NA_EDGE_BRK_MAT]
        det_mat  = mats[NA_EDGE_BRK_DET_MAT]

        u_loop = lambda do |hw_out, d_out, hw_in = 40.0, d_in = 86.5|
            [
                [ hw_in,   0.0],
                [ hw_in,  -d_in],
                [-hw_in,  -d_in],
                [-hw_in,   0.0],
                [-hw_out,  0.0],
                [-hw_out, -d_out],
                [ hw_out, -d_out],
                [ hw_out,  0.0]
            ]
        end

        # Exact Z & flare stations with smooth 6-step bullnose & scotia curves (angle < 18 deg -> smooth!)
        stations = []
        # Bottom bullnose arc: Z=0..8, flare 48.5 -> 51.5 -> 48.5 (centered at Z=4, r=3.0)
        8.times do |k|
            ang = -Math::PI * 0.5 + Math::PI * k / 7.0
            zz  = 4.0 + 4.0 * Math.sin(ang)
            fl  = 48.5 + 3.0 * Math.cos(ang)
            stations << [zz, fl, fl + 46.5]
        end
        # Bottom scotia transition Z=8.1..13.1
        stations << [8.1,  48.0, 94.5]
        stations << [10.0, 48.0, 94.5]
        stations << [10.8, 47.0, 93.5]
        stations << [11.6, 46.0, 92.5]
        stations << [12.4, 45.2, 91.7]
        stations << [12.9, 44.8, 91.3]
        stations << [13.1, 44.0, 90.5]
        # Main vertical shaft Z=13.1..65.9
        stations << [65.9, 44.0, 90.5]
        # Top scotia transition Z=66.1..70.9
        stations << [66.1, 44.8, 91.3]
        stations << [66.6, 45.2, 91.7]
        stations << [67.4, 46.0, 92.5]
        stations << [68.2, 47.0, 93.5]
        stations << [69.0, 48.0, 94.5]
        stations << [70.9, 48.0, 94.5]
        # Top bullnose arc: Z=71..79, flare 48.5 -> 51.5 -> 48.5 (centered at Z=75, r=3.0)
        8.times do |k|
            ang = -Math::PI * 0.5 + Math::PI * k / 7.0
            zz  = 75.0 + 4.0 * Math.sin(ang)
            fl  = 48.5 + 3.0 * Math.cos(ang)
            stations << [zz, fl, fl + 46.5]
        end

        grp = ents.add_group
        grp.name = 'SUB__QuatrefoilCollar__UWrapBody'
        ge = grp.entities
        mesh = Geom::PolygonMesh.new

        rings_idx = stations.map do |z_m, hwo, do_m|
            u_loop.call(hwo, do_m).map { |x, y| mesh.add_point(pt_mm(x, y, z_m)) }
        end

        diag_keys = {}
        (rings_idx.length - 1).times do |k|
            r1 = rings_idx[k]
            r2 = rings_idx[k + 1]
            8.times do |j|
                j2 = (j + 1) % 8
                add_tri_safe(mesh, r1[j], r2[j],  r2[j2])
                add_tri_safe(mesh, r1[j], r2[j2], r1[j2])
                diag_keys[edge_pair_key(mesh.point_at(r1[j]), mesh.point_at(r2[j2]))] = true if r1[j] != r2[j2]
            end
        end
        b = rings_idx[0]
        [[b[0], b[7], b[6]], [b[0], b[6], b[1]],
         [b[1], b[6], b[5]], [b[1], b[5], b[2]],
         [b[2], b[5], b[4]], [b[2], b[4], b[3]]].each { |tri| add_tri_safe(mesh, *tri) }
        t = rings_idx[-1]
        [[t[0], t[1], t[6]], [t[0], t[6], t[7]],
         [t[1], t[2], t[5]], [t[1], t[5], t[6]],
         [t[2], t[3], t[4]], [t[2], t[4], t[5]]].each { |tri| add_tri_safe(mesh, *tri) }

        ge.fill_from_mesh(mesh, true, 0)
        finish_solid_group(grp, body_mat, edge_mat, 38.0)
        # Always soften triangulation diagonals while keeping crisp 90 deg miter corners!
        ge.grep(Sketchup::Edge).each do |e|
            next unless e.faces.length == 2
            if diag_keys[edge_pair_key(e.start.position, e.end.position)]
                e.soft = true
                e.smooth = true
            end
        end

        # Exact Gothic Quatrefoil Relief Motif from QUATREFOIL_FRONT POLY[1] (L60 detail edges!)
        q_xz = expand_bulge_poly([
            [-7.5, 47.0, 1.6667],
            [-7.5, 32.0, 1.6667],
            [ 7.5, 32.0, 1.6667],
            [ 7.5, 47.0, 1.6667]
        ], true, 16)
        add_extruded_xz_solid(ents, 'SUB__GothicQuatrefoilRelief', q_xz, -93.5, -90.5, body_mat, det_mat)

        # Rear wall fixing plate (strictly Y = -8.0..0.0 -> 0.5 mm clearance to 76x76 pipe!)
        add_box_solid(ents, 'SUB__RearWallFixingPlate', -39.5, 39.5, -8.0, 0.0, 8.0, 71.0, body_mat, edge_mat)

        add_origin_marker(ents)
        defn
    end

    # =========================================================================
    # STRAIGHT SOCKETED DOWNPIPES (52_1012 = 3", 52_1016 = 2.5")
    # =========================================================================
    def self.build_straight_downpipe(model, mats, def_name, r_out, r_in, r_collar, h_collar, z_low_b, z_high_b, total_h, domed_top = false)
        defn = fresh_definition(model, def_name)
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        edge_mat = mats[NA_EDGE_MAT]

        # Centre pipe at (0, -(r_collar + 5.0)) so rear of astragal collar sits cleanly on Y = 0
        pipe_cy = -(r_collar + 5.0)
        z_collar_bot = total_h - h_collar - (domed_top ? 39.0 : 0.0)

        # Single continuous watertight revolved solid: barrel + double-astragal top socket (+ optional domed cap!)
        prof = []
        prof << [r_out, 0.0]
        prof << [r_out, z_collar_bot]
        # Add collar outer contour
        c_pts = astragal_collar_profile(r_in, r_collar, 5.0, h_collar, z_low_b, z_high_b, z_collar_bot, 10)
        # Drop inner bore tail (last 2 pts)
        prof.concat(c_pts[0..-3])

        if domed_top
            # Exact CAD 2.5" domed pipe top (39 mm tall cylindrical collar + r=46.18 dome from PIPE25_SBEND ARC[16])
            z_sock_top = z_collar_bot + h_collar
            z_dome_base = z_sock_top + 25.0
            prof << [r_out, z_sock_top]
            prof << [r_out, z_dome_base]
            # Dome cap curving smoothly to pole r = 0 at z = total_h (12 steps -> 7.5 deg/step, silky smooth!)
            12.times do |k|
                t = (k + 1).to_f / 12.0
                ang = t * Math::PI * 0.5
                rr = r_out * Math.cos(ang)
                zz = z_dome_base + (total_h - z_dome_base) * Math.sin(ang)
                prof << [rr < 0.05 ? 0.0 : rr, zz]
            end
            # Inner bore rises up to underside of dome (leaving 4 mm cap thickness) and closes to pole
            prof << [0.0,  z_dome_base + (total_h - z_dome_base) - 4.0]
            prof << [r_in, z_dome_base - 2.0]
            prof << [r_in, 0.0]
        else
            prof << [r_in, z_collar_bot + h_collar]
            prof << [r_in, 0.0]
        end

        add_revolved_solid(ents, 'SUB__PipeBarrelAndSocket', prof, 0.0, pipe_cy, 32, body_mat, edge_mat)
        add_origin_marker(ents)
        defn
    end

    # =========================================================================
    # 112.5-DEG SINGLE & DOUBLE S-BEND OFFSETS (52_1013, 52_1014, 52_1017, 52_1018)
    # =========================================================================
    # Swept along exact twin circular arcs in YZ plane (top at y = y_top, shifting forward to y = y_top - throw):
    #   Single S-bend: two tangent arcs of angle alpha (derived from exact CAD throw = 2*R*(1 - cos(alpha)))
    #   Double S-bend: two 67.5-deg arcs of radius R_cl connected by an angled straight intermediate sleeve!
    def self.build_sbend_offset(model, mats, def_name, r_out, r_in, r_collar, h_collar, z_low_b, z_high_b, r_cl, throw_mm, is_double)
        defn = fresh_definition(model, def_name)
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        edge_mat = mats[NA_EDGE_MAT]

        # Place top collar rear face at Y = 0 (top centre at y_top = -(r_collar + 5.0)); lower pipe shifts forward to -Y!
        y_top = -(r_collar + 5.0)
        y_bot = y_top - throw_mm

        # Compute exact centreline geometry (going DOWN from top vertical -> lower vertical)
        if is_double
            alpha = 67.5 * Math::PI / 180.0
            arc_throw = 2.0 * r_cl * (1.0 - Math.cos(alpha))
            rem_throw = [0.0, throw_mm - arc_throw].max
            diag_len  = rem_throw / Math.sin(alpha)
        else
            # Solve 2 * r_cl * (1 - cos(alpha)) = throw_mm
            cos_a = [0.0, [1.0, 1.0 - throw_mm / (2.0 * r_cl)].min].max
            alpha = Math.acos(cos_a)
            diag_len = 0.0
        end

        dz_arc  = r_cl * Math.sin(alpha)
        dz_diag = diag_len * Math.cos(alpha)
        z_bot_collar_h = h_collar
        z_bot_bend_end = z_bot_collar_h
        z_top_bend_beg = z_bot_bend_end + 2.0 * dz_arc + dz_diag
        z_top_sleeve   = z_top_bend_beg + 30.0 # Top spigot/socket entry sleeve

        # Build smooth YZ stations from bottom (z = z_bot_collar_h) UP to top (z = z_top_sleeve)
        stations = []
        # Bottom entry vertical stub (2 mm)
        stations << { :y => y_bot, :z => z_bot_bend_end, :ty => 0.0, :tz => 1.0, :r_out => r_out, :r_in => r_in }

        # Lower arc: centre at (y_bot + r_cl, z_bot_bend_end), angle theta from 0 -> alpha
        # At theta=0: (y_bot, z_bot_bend_end), tangent (0, +1)
        # Moving up: y = (y_bot + r_cl) - r_cl*cos(theta), z = z_bot_bend_end + r_cl*sin(theta)
        arc_n = 14
        (1..arc_n).each do |k|
            th = alpha * k / arc_n.to_f
            yy = (y_bot + r_cl) - r_cl * Math.cos(th)
            zz = z_bot_bend_end + r_cl * Math.sin(th)
            stations << { :y => yy, :z => zz, :ty => Math.sin(th), :tz => Math.cos(th), :r_out => r_out, :r_in => r_in }
        end

        # Intermediate angled sleeve (for Double S-Bend, includes stepped socket lip at midpoint!)
        if is_double && diag_len > 2.0
            y_mid1 = stations[-1][:y]
            z_mid1 = stations[-1][:z]
            ty_d   = Math.sin(alpha)
            tz_d   = Math.cos(alpha)
            # Midpoint raised coupling collar (length 30 mm centered along diag_len, +3.5 mm proud)
            c_len  = [28.0, diag_len * 0.6].min
            s0     = (diag_len - c_len) * 0.5
            s1     = s0 + c_len
            [
                [s0,        r_out],
                [s0 + 1.5,  r_out + 3.5],
                [s1 - 1.5,  r_out + 3.5],
                [s1,        r_out],
                [diag_len,  r_out]
            ].each do |sd, rr|
                stations << {
                    :y => y_mid1 + sd * ty_d,
                    :z => z_mid1 + sd * tz_d,
                    :ty => ty_d, :tz => tz_d,
                    :r_out => rr, :r_in => r_in
                }
            end
        end

        # Upper arc: centre at (y_top - r_cl, z_top_bend_beg), angle th from alpha down to 0
        # At th=alpha: meets end of lower arc/diagonal smoothly!
        # At th=0: (y_top, z_top_bend_beg), tangent (0, +1)
        (1..arc_n).each do |k|
            th = alpha * (1.0 - k / arc_n.to_f)
            yy = (y_top - r_cl) + r_cl * Math.cos(th)
            zz = z_top_bend_beg - r_cl * Math.sin(th)
            stations << { :y => yy, :z => zz, :ty => Math.sin(th), :tz => Math.cos(th), :r_out => r_out, :r_in => r_in }
        end

        # Top vertical entry collar/sleeve
        stations << { :y => y_top, :z => z_top_sleeve, :ty => 0.0, :tz => 1.0, :r_out => r_out + 2.5, :r_in => r_in }

        add_swept_hollow_tube(ents, 'SUB__OffsetBendTube', stations, 0.0, 32, body_mat, edge_mat)

        # Bottom Double-Astragal Receiving Socket (Z = 0.0 .. z_bot_collar_h at y_bot, abuts bend cleanly!)
        c_prof = astragal_collar_profile(r_in, r_collar, 5.0, h_collar, z_low_b, z_high_b, 0.0, 10)
        add_revolved_solid(ents, 'SUB__BottomAstragalSocket', c_prof, 0.0, y_bot, 32, body_mat, edge_mat)

        add_origin_marker(ents)
        defn
    end

    # =========================================================================
    # 52_1015 | 3" Cast Downpipe Shoe (Discharge Spout — SHOE3_SIDE & SHOE3_FRONT)
    # =========================================================================
    # Exact CAD dims:
    #   Total H = 177.0 mm (Z = 0..112 curved spout, Z = 112..177 double-astragal eared top socket)
    #   Top socket: r_in = 38.1, r_body = 46.0, bead to 47.0, ears ±65 mm (140 mm total), Ø10 mm bolt holes
    #   Spout tube: Ø81 mm OD (r_out = 40.5), Ø73 mm ID (r_in = 36.5), sweeping forward 67.5 deg
    #   and cleanly sliced vertical at Y = pipe_cy - 63.5 (matching SHOE3_FRONT 81x89 mm oval mouth!)
    def self.build_downpipe_shoe_3in(model, mats)
        defn = fresh_definition(model, '52_1015__Downpipe__Shoe__3in')
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        bolt_mat = mats[NA_BOLT_MAT]
        edge_mat = mats[NA_EDGE_MAT]
        det_mat  = mats[NA_EDGE_DET_MAT]

        # Back of ears sits flush at Y = 0; pipe centre at Y = -75.0 (exact match to SHOE3_SIDE: back wall +75, pipe CL 0, mouth -63.5!)
        pipe_cy  = -75.0
        mouth_y  = pipe_cy - 63.5 # = -138.5 mm (exact 138.5 mm total depth from SHOE3_SIDE!)

        # 1. Top Double-Astragal Socket (Z = 112.0 .. 177.0, height = 65.0 mm, 10-seg smooth beads -> 18 deg < 22.5 deg!)
        prof = astragal_collar_profile(38.3, 46.0, 1.5, 65.0, 14.5, 50.5, 112.0, 10)
        add_revolved_solid(ents, 'SUB__ShoeTopSocket__3in', prof, 0.0, pipe_cy, 32, body_mat, edge_mat)

        # 2. Rear Eared Mounting Flange (16-seg rounded ends -> 11.25 deg/step, buttery smooth!)
        ear_xz = []
        16.times do |k|
            ang = -Math::PI * 0.5 + Math::PI * k / 16.0
            ear_xz << [56.0 + 14.0 * Math.cos(ang), 144.5 + 14.0 * Math.sin(ang)]
        end
        16.times do |k|
            ang = Math::PI * 0.5 + Math::PI * k / 16.0
            ear_xz << [-56.0 + 14.0 * Math.cos(ang), 144.5 + 14.0 * Math.sin(ang)]
        end
        add_extruded_xz_solid(ents, 'SUB__ShoeMountingBackplate', ear_xz, -6.0, 0.0, body_mat, edge_mat)

        # Standoff web connecting backplate (Y=-6) to socket back (Y=pipe_cy+46 = -29.0, 0.0 mm3 overlap!)
        add_box_solid(ents, 'SUB__ShoeStandoffNeck', -24.0, 24.0, pipe_cy + 46.05, -6.0, 130.5, 158.5, body_mat, edge_mat)

        # Twin smooth 24-segment M8 bolt heads on ears at X = ±60, Z = 144.5 (Y = -6..-9.5, L60 edges!)
        [-60.0, 60.0].each do |bx|
            side = bx < 0 ? 'Left' : 'Right'
            b_pts = Array.new(24) do |k|
                ang = 2.0 * Math::PI * k / 24.0
                [bx + 4.5 * Math.cos(ang), 144.5 + 4.5 * Math.sin(ang)]
            end
            add_extruded_xz_solid(ents, "SUB__ShoeBolt__#{side}", b_pts, -9.5, -6.0, bolt_mat, det_mat)
        end

        # 3. Curved Discharge Spout (Z = 112.0 curving forward & down to vertical mouth plane Y = mouth_y, bottom lip at exact Z = 0.0!)
        # Centreline: starts at (pipe_cy, 112.0) going straight down to (pipe_cy, 104.4),
        # then arcs forward with R_cl = 52.0 mm around centre (pipe_cy - 52.0, 104.4) through 68 deg!
        r_cl = 52.0
        z_arc_c = 104.4
        y_arc_c = pipe_cy - r_cl
        stations = []
        stations << { :y => pipe_cy, :z => 112.0, :ty => 0.0, :tz => -1.0, :r_out => 40.5, :r_in => 36.5 }
        stations << { :y => pipe_cy, :z => z_arc_c, :ty => 0.0, :tz => -1.0, :r_out => 40.5, :r_in => 36.5 }
        12.times do |k|
            th = (68.0 * Math::PI / 180.0) * (k + 1) / 12.0
            yy = y_arc_c + r_cl * Math.cos(th)
            zz = z_arc_c - r_cl * Math.sin(th)
            # Tangent going forward-down: (-sin(th), -cos(th))
            stations << { :y => yy, :z => zz, :ty => -Math.sin(th), :tz => -Math.cos(th), :r_out => 40.5, :r_in => 36.5 }
        end
        # Final straight discharge exit cut cleanly on vertical plane Y = mouth_y!
        last = stations[-1]
        stations << { :y => last[:y] + 18.0 * last[:ty], :z => last[:z] + 18.0 * last[:tz], :ty => last[:ty], :tz => last[:tz], :r_out => 40.5, :r_in => 36.5 }

        add_swept_hollow_tube(ents, 'SUB__ShoeDischargeSpout', stations, 0.0, 32, body_mat, edge_mat, mouth_y)
        add_origin_marker(ents)
        defn
    end

    def self.build_all_brackets_and_fittings(model, mats)
        defs = []
        # 7 Brackets & Collars (52_1005 .. 52_1011) with 0.2 mm real slip-fit bore clearance around pipe OD
        defs << build_standoff_bracket(model, mats, '52_1005__Bracket__StandOff90__3in',    90.0,  -139.0, 38.3, 43.25, 65.5, 14.5, 51.0, 52.5)
        defs << build_standoff_bracket(model, mats, '52_1006__Bracket__StandOff146__3in',  146.0,  -139.0, 38.3, 43.25, 65.5, 14.5, 51.0, 52.5)
        defs << build_corner_v_bracket_3in(model, mats)
        defs << build_eared_astragal_collar_3in(model, mats)
        defs << build_standoff_bracket(model, mats, '52_1009__Bracket__StandOff90__2p5in',  90.0, -125.04, 33.7, 36.50, 67.0, 14.5, 52.5, 53.0)
        defs << build_standoff_bracket(model, mats, '52_1010__Bracket__StandOff146__2p5in',146.0, -125.04, 33.7, 36.50, 67.0, 14.5, 52.5, 53.0)
        defs << build_quatrefoil_square_collar_76mm(model, mats)

        # 7 Downpipe Fittings (52_1012 .. 52_1018)
        defs << build_straight_downpipe(model, mats, '52_1012__Downpipe__StraightSocketed__3in',   38.1, 36.4, 43.25, 65.5, 14.5, 51.0, 1000.0, false)
        defs << build_sbend_offset(model, mats,      '52_1013__Downpipe__OffsetSingleSBend__3in',  38.1, 36.4, 43.25, 65.5, 14.5, 51.0, 80.0,  80.0, false)
        defs << build_sbend_offset(model, mats,      '52_1014__Downpipe__OffsetDoubleSBend__3in',  38.1, 36.4, 43.25, 65.5, 14.5, 51.0, 80.0, 130.2, true)
        defs << build_downpipe_shoe_3in(model, mats)
        defs << build_straight_downpipe(model, mats, '52_1016__Downpipe__StraightSocketed__2p5in', 33.5, 31.5, 36.50, 67.0, 14.5, 52.5, 1000.0, true)
        defs << build_sbend_offset(model, mats,      '52_1017__Downpipe__OffsetSingleSBend__2p5in',33.5, 31.5, 36.50, 67.0, 14.5, 52.5, 62.0,  62.0, false)
        defs << build_sbend_offset(model, mats,      '52_1018__Downpipe__OffsetDoubleSBend__2p5in',33.5, 31.5, 36.50, 67.0, 14.5, 52.5, 62.0, 105.2, true)
        defs
    end
end
