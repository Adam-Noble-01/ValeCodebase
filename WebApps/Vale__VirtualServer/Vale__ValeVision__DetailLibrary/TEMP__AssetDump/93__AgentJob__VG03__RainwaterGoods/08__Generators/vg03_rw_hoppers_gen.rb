# =============================================================================
# VG03 RAINWATER GOODS - HERITAGE CAST HOPPERS GENERATOR (52_1001 .. 52_1004)
# =============================================================================
#
# FILE       : vg03_rw_hoppers_gen.rb
# PURPOSE    : Build 4 exact-CAD, hollow, 100% manifold cast-aluminium heritage
#              hoppers in SketchUp 2027 (back wall on Y = 0, projecting to -Y):
#              - 52_1001__Hopper__StandardRectangular__3in      (326.1 x 189 x 377 mm)
#              - 52_1002__Hopper__ValeSerpentine__3in__Std220   (228.9 x 220 x 345.5 mm)
#              - 52_1003__Hopper__ValeSerpentine__3in__Deep275  (228.9 x 275 x 345.5 mm)
#              - 52_1004__Hopper__ValeCorner45__3in             (248.35 x 248.34 x 331 mm)
#              Painted MAT310__Paint__ValeCard__ValeWhite with SSOT edge hierarchy
#              (L45 main cast body, L60 decorative front cartouche plaque).
#              Inner funnel cavities mirror the EXACT outer cove/pyramid geometry
#              strictly offset inward by 6.0 mm (XY) and +6.5 mm (Z) so inner and
#              outer shells NEVER self-intersect or bulge.
# CREATED    : 02-Dec-2026
#
# =============================================================================

require_relative 'vg03_rw_common'

module Vg03Rainwater
    # Expand a closed [x, y, bulge, segs] control loop into an exact fixed-vertex-count CCW [x, y] ring!
    def self.sample_exact_loop(spec_xybs)
        out = []
        n = spec_xybs.length
        n.times do |i|
            p1 = spec_xybs[i]
            p2 = spec_xybs[(i + 1) % n]
            x1, y1 = p1[0].to_f, p1[1].to_f
            x2, y2 = p2[0].to_f, p2[1].to_f
            b      = p1[2].to_f
            segs   = p1[3].to_i

            out << [x1, y1]
            next if segs <= 1

            dx = x2 - x1
            dy = y2 - y1
            chord = Math.hypot(dx, dy)
            if b.abs > 1e-5 && chord > 1e-5
                theta = 4.0 * Math.atan(b)
                rad   = chord / (2.0 * Math.sin(theta.abs * 0.5))
                mx    = (x1 + x2) * 0.5
                my    = (y1 + y2) * 0.5
                h     = Math.sqrt([0.0, rad * rad - (chord * 0.5) ** 2].max)
                nx    = -dy / chord
                ny    = dx / chord
                sign  = ((b > 0 && theta.abs < Math::PI) || (b < 0 && theta.abs > Math::PI)) ? 1.0 : -1.0
                cx    = mx + sign * h * nx
                cy    = my + sign * h * ny
                a1    = Math.atan2(y1 - cy, x1 - cx)
                (1...segs).each do |k|
                    ang = a1 + theta * (k.to_f / segs)
                    out << [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)]
                end
            else
                (1...segs).each do |k|
                    t = k.to_f / segs
                    out << [x1 + dx * t, y1 + dy * t]
                end
            end
        end
        out
    end

    def self.circle_xy_from_ref(ref_xy, cx, cy, r_mm)
        ref_xy.map do |p|
            ang = Math.atan2(p[1] - cy, p[0] - cx)
            [cx + r_mm * Math.cos(ang), cy + r_mm * Math.sin(ang)]
        end
    end

    def self.circle_ring_from_ref(ref_xy, cx, cy, r_mm, z_mm)
        circle_xy_from_ref(ref_xy, cx, cy, r_mm).map { |p| [p[0], p[1], z_mm] }
    end

    def self.ring_at_z(loop_xy, z_mm)
        loop_xy.map { |p| [p[0], p[1], z_mm] }
    end

    def self.lerp_rings(ring_a_xy, ring_b_xy, frac, z_mm)
        ring_a_xy.each_with_index.map do |pa, idx|
            pb = ring_b_xy[idx]
            [pa[0] + (pb[0] - pa[0]) * frac, pa[1] + (pb[1] - pa[1]) * frac, z_mm]
        end
    end

    def self.eval_front_y_on_loop(loop_xy, x_val)
        n = loop_xy.length
        min_y = nil
        n.times do |i|
            x1, y1 = loop_xy[i]
            x2, y2 = loop_xy[(i + 1) % n]
            if (x1 <= x_val + 1e-6 && x2 >= x_val - 1e-6) || (x2 <= x_val + 1e-6 && x1 >= x_val - 1e-6)
                dx = x2 - x1
                next if dx.abs < 1e-7
                t = (x_val - x1) / dx
                next if t < -1e-6 || t > 1.0 + 1e-6
                t = [[t, 0.0].max, 1.0].min
                y_hit = y1 + (y2 - y1) * t
                min_y = y_hit if min_y.nil? || y_hit < min_y
            end
        end
        min_y || -200.0
    end

    def self.add_curved_strip_bar(parent_ents, name, x_samples, y_back_fn, depth_mm, z0, z1, body_mat, edge_mat)
        poly_xy = []
        x_samples.each { |xx| poly_xy << [xx, y_back_fn.call(xx) - depth_mm] }
        x_samples.reverse.each { |xx| poly_xy << [xx, y_back_fn.call(xx)] }
        add_extruded_xy_solid(parent_ents, name, poly_xy, z0, z1, body_mat, edge_mat)
    end

    def self.add_curved_front_plaque(parent_ents, w_out, h_out, w_in, h_in, z_mid_mm, y_wall_fn, body_mat, det_edge_mat, rot_z_deg = 0.0)
        plaque_grp = parent_ents.add_group
        plaque_grp.name = 'SUB__FrontCartouchePlaque'
        pe = plaque_grp.entities

        hw = w_out * 0.5; hh = h_out * 0.5
        iw = w_in * 0.5;  ih = h_in * 0.5
        y_back_fn = lambda { |x| y_wall_fn.call(x) - 0.35 }

        sample_xs = lambda do |xa, xb, steps|
            Array.new(steps + 1) { |k| xa + (xb - xa) * (k.to_f / steps) }
        end

        # Share EXACT X sample columns across left/inner/right so Top/Bottom/Left/Right bars are 100% coplanar on curved fronts!
        xs_left  = sample_xs.call(-hw, -iw, 3)
        xs_inner = sample_xs.call(-iw,  iw, 10)
        xs_right = sample_xs.call( iw,  hw, 3)
        xs_full  = xs_left[0..-2] + xs_inner + xs_right[1..-1]

        top_g   = add_curved_strip_bar(pe, 'SUB__Plaque__TopBar',     xs_full,  y_back_fn, 5.0, z_mid_mm + ih, z_mid_mm + hh, body_mat, det_edge_mat)
        bot_g   = add_curved_strip_bar(pe, 'SUB__Plaque__BottomBar',  xs_full,  y_back_fn, 5.0, z_mid_mm - hh, z_mid_mm - ih, body_mat, det_edge_mat)
        left_g  = add_curved_strip_bar(pe, 'SUB__Plaque__LeftBar',    xs_left,  y_back_fn, 5.0, z_mid_mm - ih, z_mid_mm + ih, body_mat, det_edge_mat)
        right_g = add_curved_strip_bar(pe, 'SUB__Plaque__RightBar',   xs_right, y_back_fn, 5.0, z_mid_mm - ih, z_mid_mm + ih, body_mat, det_edge_mat)

        # Fuse all 4 border bars into ONE seamless cast cartouche frame solid (eliminates the 4 corner butt-joint lines!)
        frame_g = top_g.outer_shell(left_g)
        frame_g = frame_g.outer_shell(right_g)
        frame_g = frame_g.outer_shell(bot_g)
        frame_g.name = 'SUB__Plaque__Frame'
        # Remove any coplanar seam edges left on the fused front/back/side planes
        frame_g.entities.grep(Sketchup::Edge).each do |e|
            next unless e.valid? && e.faces.length == 2
            if e.faces[0].normal.dot(e.faces[1].normal) > 0.99999
                e.erase!
            end
        end
        finish_solid_group(frame_g, body_mat, det_edge_mat)

        add_curved_strip_bar(pe, 'SUB__Plaque__InnerPanel', xs_inner, y_back_fn, 2.0, z_mid_mm - ih, z_mid_mm + ih, body_mat, det_edge_mat)

        if rot_z_deg.abs > 1e-4
            plaque_grp.transformation = Geom::Transformation.rotation(
                Geom::Point3d.new(0, 0, 0),
                Geom::Vector3d.new(0, 0, 1),
                rot_z_deg * Math::PI / 180.0
            )
        end
        plaque_grp
    end

    # =========================================================================
    # 52_1001 | Standard Rectangular Ornate Cast Hopper (3" / 76.2mm Outlet)
    # =========================================================================
    def self.build_hopper_standard_rect_3in(model, mats)
        defn = fresh_definition(model, '52_1001__Hopper__StandardRectangular__3in')
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        edge_mat = mats[NA_EDGE_MAT]
        det_mat  = mats[NA_EDGE_DET_MAT]

        pipe_cy = -75.0

        rect_loop = lambda do |w, d, y_back = 0.0|
            hw = w * 0.5
            sample_exact_loop([
                [-hw, y_back, 0.0, 8],
                [-hw, -d,     0.0, 8],
                [ hw, -d,     0.0, 8],
                [ hw, y_back, 0.0, 8]
            ])
        end

        rim_out    = rect_loop.call(326.1, 189.0,   0.0)
        rim_in     = rect_loop.call(314.1, 183.0,  -3.0)
        step_out   = rect_loop.call(306.0, 164.0,   0.0)
        body_out   = rect_loop.call(298.1, 150.0,   0.0)
        body_in    = rect_loop.call(286.1, 144.0,  -3.0)
        bead_out   = rect_loop.call(310.1, 158.0,   0.0)
        mid_out    = rect_loop.call(305.0, 154.5,   0.0)
        fun_top    = rect_loop.call(200.7, 150.0,   0.0)
        fun_bot    = rect_loop.call(100.0, 125.0, -25.0)
        # Inner pyramid strictly offset inward by 6.0 mm (XY) & +6.5 mm (Z) -> 0% self-intersection!
        fun_top_in = rect_loop.call(188.7, 144.0,  -3.0)
        fun_bot_in = rect_loop.call( 88.0, 119.0, -31.0)

        rings = []
        # Outer upper box & cornice (razor-sharp architectural arrises)
        rings << ring_at_z(rim_out,    377.0)
        rings << ring_at_z(rim_out,    363.1)
        rings << ring_at_z(step_out,   349.1)
        rings << ring_at_z(body_out,   342.9)
        rings << ring_at_z(body_out,   260.0)
        rings << ring_at_z(mid_out,    255.7)
        rings << ring_at_z(bead_out,   252.5)
        rings << ring_at_z(bead_out,   246.5)
        rings << ring_at_z(mid_out,    243.4)
        rings << ring_at_z(body_out,   239.0)
        rings << ring_at_z(body_out,   227.0)
        # Outer pyramid funnel + flat horizontal underside at Z = 177.0
        rings << ring_at_z(fun_top,    226.4)
        rings << ring_at_z(fun_bot,    177.0)
        rings << circle_ring_from_ref(fun_bot, 0.0, pipe_cy, 38.1, 177.0)
        # Inner bore rising cleanly through flat cast floor (Z = 183.5) and parallel inner pyramid (Z = 183.5 -> 233.0)!
        rings << circle_ring_from_ref(fun_bot_in, 0.0, pipe_cy, 36.4, 177.0)
        rings << circle_ring_from_ref(fun_bot_in, 0.0, pipe_cy, 36.4, 183.5)
        rings << ring_at_z(fun_bot_in, 183.5)
        rings << ring_at_z(fun_top_in, 232.6)
        rings << ring_at_z(body_in,    233.2)
        rings << ring_at_z(body_in,    343.0)
        rings << ring_at_z(rim_in,     363.1)
        rings << ring_at_z(rim_in,     377.0)

        # Keep all 4 box corners [0, 8, 16, 24] crisp from top rim down to bottom plate (rings 0..12),
        # plus horizontal cornice & waist break lines crisp!
        crisp_merids_rect = [[[0, 8, 16, 24], (0..12)]]
        crisp_rings_rect  = [0, 1, 2, 3, 4, 6, 7, 9, 10, 11, 12]
        add_closed_ring_loft(ents, 'SUB__HopperBody__HollowShell', rings, body_mat, edge_mat, NA_SMOOTH_DEG, nil, crisp_merids_rect, crisp_rings_rect)

        add_curved_front_plaque(ents, 90.0, 40.0, 72.0, 22.0, 294.25, lambda { |_x| -150.0 }, body_mat, det_mat, 0.0)

        neck_and_collar = [
            [38.1,  0.0],
            [38.1,  101.5],
            [42.75, 101.5],
            [43.25, 102.0],
            [43.25, 111.0]
        ]
        (1...10).each do |k|
            ang = -Math::PI * 0.5 + Math::PI * k / 10.0
            neck_and_collar << [43.25 + 5.0 * Math.cos(ang), 116.0 + 5.0 * Math.sin(ang)]
        end
        neck_and_collar << [43.25, 121.0]
        neck_and_collar << [43.25, 147.5]
        (1...10).each do |k|
            ang = -Math::PI * 0.5 + Math::PI * k / 10.0
            neck_and_collar << [43.25 + 5.0 * Math.cos(ang), 152.5 + 5.0 * Math.sin(ang)]
        end
        neck_and_collar << [43.25, 157.5]
        neck_and_collar << [43.25, 166.5]
        neck_and_collar << [42.75, 167.0]
        neck_and_collar << [38.1,  167.0]
        neck_and_collar << [38.1,  177.0]
        neck_and_collar << [36.4,  177.0]
        neck_and_collar << [36.4,  0.0]

        add_revolved_solid(ents, 'SUB__OutletCollarAndSpigot__3in', neck_and_collar, 0.0, pipe_cy, 32, body_mat, edge_mat)
        add_origin_marker(ents)
        defn
    end

    # =========================================================================
    # 52_1002 & 52_1003 | Vale Signature Serpentine / Bellied Cast Hopper (3")
    # =========================================================================
    def self.build_hopper_vale_serpentine_3in(model, mats, def_name, depth_ext_mm)
        defn = fresh_definition(model, def_name)
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        edge_mat = mats[NA_EDGE_MAT]
        det_mat  = mats[NA_EDGE_DET_MAT]

        ext     = depth_ext_mm.to_f
        pipe_cy = -(89.0 + ext)

        r_rim_out = sample_exact_loop([
            [-114.47, 0.0,             0.0,    6],
            [-112.50, -(202.0 + ext),  0.0,    4],
            [-57.24,  -(202.0 + ext),  0.1535, 8],
            [0.0,     -(220.0 + ext),  0.1535, 8],
            [57.24,   -(202.0 + ext),  0.0,    4],
            [112.50,  -(202.0 + ext),  0.0,    6],
            [114.47,  0.0,             0.0,    4]
        ])

        r_rim_in = sample_exact_loop([
            [-108.45, -3.0,            0.0,    6],
            [-106.56, -(196.0 + ext),  0.0,    4],
            [-55.32,  -(196.0 + ext),  0.1586, 8],
            [0.0,     -(214.0 + ext),  0.1586, 8],
            [55.32,   -(196.0 + ext),  0.0,    4],
            [106.56,  -(196.0 + ext),  0.0,    6],
            [108.45,  -3.0,            0.0,    4]
        ])

        r_belly_out = sample_exact_loop([
            [-104.44, 0.0,             0.0,    6],
            [-102.60, -(192.0 + ext),  0.0,    4],
            [-54.00,  -(192.0 + ext),  0.1623, 8],
            [0.0,     -(210.0 + ext),  0.1623, 8],
            [54.00,   -(192.0 + ext),  0.0,    4],
            [102.60,  -(192.0 + ext),  0.0,    6],
            [104.44,  0.0,             0.0,    4]
        ])

        r_belly_in = sample_exact_loop([
            [-98.44,  -3.0,            0.0,    6],
            [-96.66,  -(186.0 + ext),  0.0,    4],
            [-51.96,  -(186.0 + ext),  0.1683, 8],
            [0.0,     -(204.0 + ext),  0.1683, 8],
            [51.96,   -(186.0 + ext),  0.0,    4],
            [96.66,   -(186.0 + ext),  0.0,    6],
            [98.44,   -3.0,            0.0,    4]
        ])

        r_bead_out = sample_exact_loop([
            [-109.72, 0.0,             0.0,    6],
            [-107.88, -(197.2 + ext),  0.0,    4],
            [-55.80,  -(197.2 + ext),  0.1560, 8],
            [0.0,     -(215.5 + ext),  0.1560, 8],
            [55.80,   -(197.2 + ext),  0.0,    4],
            [107.88,  -(197.2 + ext),  0.0,    6],
            [109.72,  0.0,             0.0,    4]
        ])

        r_chute_bot = sample_exact_loop([
            [-51.75,  0.0,             0.0,    6],
            [-50.00,  -(139.0 + ext),  0.0,    4],
            [-26.50,  -(139.0 + ext),  0.05,   8],
            [0.0,     -(142.0 + ext),  0.05,   8],
            [26.50,   -(139.0 + ext),  0.0,    4],
            [50.00,   -(139.0 + ext),  0.0,    6],
            [51.75,   0.0,             0.0,    4]
        ])

        # Exact parallel inner chute bottom strictly 6 mm inside r_chute_bot (and still >= 6 mm outside Ø72.8 bore!)
        r_chute_in = sample_exact_loop([
            [-45.50,  -3.0,            0.0,    6],
            [-44.00,  -(133.0 + ext),  0.0,    4],
            [-23.50,  -(133.0 + ext),  0.05,   8],
            [0.0,     -(136.0 + ext),  0.05,   8],
            [23.50,   -(133.0 + ext),  0.0,    4],
            [44.00,   -(133.0 + ext),  0.0,    6],
            [45.50,   -3.0,            0.0,    4]
        ])

        rings = []
        soft_idxs = []

        # 1. Top cornice vertical fascia (Z = 345.5 -> 322.7)
        rings << ring_at_z(r_rim_out, 345.5)
        rings << ring_at_z(r_rim_out, 322.7)
        # 2. Concave cornice cove transition (Z = 322.7 -> 310.7)
        [0.25, 0.60, 0.88].each_with_index do |t, k|
            soft_idxs << rings.length
            z_k = 322.7 - 12.0 * ((k + 1) / 4.0)
            rings << lerp_rings(r_rim_out, r_belly_out, t, z_k)
        end
        rings << ring_at_z(r_belly_out, 310.7)
        # 3. Vertical serpentine belly wall (Z = 310.7 -> 165.5)
        belly_bot_idx = rings.length
        rings << ring_at_z(r_belly_out, 165.5)
        # 4. Lower moulded torus waist belt (Z = 165.5 -> 145.5, 6 smooth semicircle steps -> zero nose creases!)
        (1..5).each do |k|
            ang = Math::PI * 0.5 - Math::PI * k / 6.0
            t_b = Math.cos(ang)
            z_b = 155.5 + 10.0 * Math.sin(ang)
            soft_idxs << rings.length
            rings << lerp_rings(r_belly_out, r_bead_out, t_b, z_b)
        end
        bead_bot_idx = rings.length
        rings << ring_at_z(r_belly_out, 145.5)
        # 5. Outer 10-step concave quarter-round ogee funnel (Z = 145.5 -> 75.5)
        cove_start_idx = bead_bot_idx
        10.times do |k|
            frac_ang = (k + 1).to_f / 10.0
            ang = frac_ang * Math::PI * 0.5
            t_horiz = Math.sin(ang)
            z_k     = 145.5 - 70.0 * (1.0 - Math.cos(ang))
            soft_idxs << rings.length if k < 9
            rings << lerp_rings(r_belly_out, r_chute_bot, t_horiz, z_k)
        end
        cove_end_idx = rings.length - 2
        # 6. Completely FLAT horizontal underside at Z = 75.5 straight into Ø76.2 neck!
        rings << circle_ring_from_ref(r_chute_bot, 0.0, pipe_cy, 38.1, 75.5)
        # 7. Inner bore rising cleanly to flat inner floor at Z = 82.0 (+6.5 mm cast base thickness),
        #    then ascending along the EXACT matching concave ogee curve offset +6.5 mm ABOVE & 6.0 mm INSIDE outer cove!
        rings << circle_ring_from_ref(r_chute_in, 0.0, pipe_cy, 36.4, 75.5)
        rings << circle_ring_from_ref(r_chute_in, 0.0, pipe_cy, 36.4, 82.0)
        rings << ring_at_z(r_chute_in, 82.0)
        # Ascending k = 9 down to 1 mirrors outer cove identically (+6.5 mm Z, -6.0 mm XY -> ZERO self-intersection!)
        9.downto(1) do |k|
            frac_ang = k.to_f / 10.0
            ang = frac_ang * Math::PI * 0.5
            t_horiz = Math.sin(ang)
            z_k     = 152.0 - 70.0 * (1.0 - Math.cos(ang))
            soft_idxs << rings.length
            rings << lerp_rings(r_belly_in, r_chute_in, t_horiz, z_k)
        end
        rings << ring_at_z(r_belly_in, 152.0)
        rings << ring_at_z(r_belly_in, 310.7)
        rings << ring_at_z(r_rim_in,   322.7)
        rings << ring_at_z(r_rim_in,   345.5)

        # Strategic crisp creases matching CAD elevations (H2_FRONT & H2_SIDE):
        #   - All 6 box corners + serpentine shoulders [0, 6, 10, 26, 30, 36] crisp across top cornice cove, belly & waist bead
        #   - All 4 box corners [0, 6, 30, 36] crisp & continuous down the outer ogee funnel
        #   - Horizontal architectural break lines: top rim (0), fascia bottom (1), cornice cove bottom (5),
        #     waist bead top (belly_bot_idx), waist bead bottom (bead_bot_idx), and flat bottom plate (cove_end_idx + 1)
        crisp_merids_serp = [
            [[0, 6, 10, 26, 30, 36], (0...(bead_bot_idx))],
            [[0, 6, 30, 36], (cove_start_idx..cove_end_idx)]
        ]
        crisp_rings_serp = [0, 1, 5, belly_bot_idx, bead_bot_idx, cove_end_idx + 1]
        add_closed_ring_loft(ents, 'SUB__HopperBody__SerpentineShell', rings, body_mat, edge_mat, NA_SMOOTH_DEG, soft_idxs, crisp_merids_serp, crisp_rings_serp)

        y_wall_fn = lambda { |x| eval_front_y_on_loop(r_belly_out, x) }
        add_curved_front_plaque(ents, 90.0, 40.0, 72.0, 22.0, 232.95, y_wall_fn, body_mat, det_mat, 0.0)

        collar_prof = astragal_collar_profile(36.4, 43.25, 5.0, 65.5, 14.5, 51.0, 0.0, 10)
        neck_collar = collar_prof[0..-3] + [[38.1, 65.5], [38.1, 75.5], [36.4, 75.5], [36.4, 0.0]]
        add_revolved_solid(ents, 'SUB__OutletSocket__3in', neck_collar, 0.0, pipe_cy, 36, body_mat, edge_mat)
        add_origin_marker(ents)
        defn
    end

    # =========================================================================
    # 52_1004 | Vale 45-Deg External-Corner Serpentine Cast Hopper (3")
    # =========================================================================
    def self.build_hopper_vale_corner45_3in(model, mats)
        defn = fresh_definition(model, '52_1004__Hopper__ValeCorner45__3in')
        ents = defn.entities
        body_mat = mats[NA_BODY_MAT]
        edge_mat = mats[NA_EDGE_MAT]
        det_mat  = mats[NA_EDGE_DET_MAT]

        pipe_cx = -88.89
        pipe_cy = -88.89

        r_rim_out = sample_exact_loop([
            [0.0,     0.0,     0.0,    4],
            [-160.82, 0.0,     0.0,    4],
            [-248.35, -89.24,  0.0,    4],
            [-209.27, -128.32, 0.1535, 8],
            [-181.52, -181.52, 0.1535, 8],
            [-128.32, -209.26, 0.0,    4],
            [-89.25,  -248.34, 0.0,    4],
            [0.0,     -160.82, 0.0,    4]
        ])

        r_rim_in = sample_exact_loop([
            [-3.0,    -3.0,    0.0,    4],
            [-155.38, -3.0,    0.0,    4],
            [-239.92, -89.20,  0.0,    4],
            [-203.68, -125.44, 0.1586, 8],
            [-177.29, -177.29, 0.1586, 8],
            [-125.44, -203.68, 0.0,    4],
            [-89.21,  -239.91, 0.0,    4],
            [-3.0,    -155.37, 0.0,    4]
        ])

        r_belly_out = sample_exact_loop([
            [0.0,     0.0,     0.0,    4],
            [-149.76, 0.0,     0.0,    4],
            [-234.27, -89.17,  0.0,    4],
            [-199.91, -123.54, 0.1623, 8],
            [-174.45, -174.45, 0.1623, 8],
            [-123.54, -199.90, 0.0,    4],
            [-89.18,  -234.27, 0.0,    4],
            [0.0,     -149.75, 0.0,    4]
        ])

        r_belly_in = sample_exact_loop([
            [-3.0,    -3.0,    0.0,    4],
            [-141.35, -3.0,    0.0,    4],
            [-225.83, -89.13,  0.0,    4],
            [-194.22, -120.74, 0.1683, 8],
            [-170.21, -170.21, 0.1683, 8],
            [-120.74, -194.22, 0.0,    4],
            [-89.14,  -225.82, 0.0,    4],
            [-3.0,    -141.35, 0.0,    4]
        ])

        r_bead_out = sample_exact_loop([
            [0.0,     0.0,     0.0,    4],
            [-155.00, 0.0,     0.0,    4],
            [-241.00, -89.20,  0.0,    4],
            [-204.50, -126.00, 0.1560, 8],
            [-178.50, -178.50, 0.1560, 8],
            [-126.00, -204.50, 0.0,    4],
            [-89.20,  -241.00, 0.0,    4],
            [0.0,     -155.00, 0.0,    4]
        ])

        r_chute_bot = sample_exact_loop([
            [0.0,     0.0,     0.0,  4],
            [-75.37,  0.0,     0.0,  4],
            [-159.53, -88.81,  0.0,  4],
            [-141.85, -106.49, 0.05, 8],
            [-126.50, -126.50, 0.05, 8],
            [-106.49, -141.84, 0.0,  4],
            [-88.81,  -159.52, 0.0,  4],
            [0.0,     -75.36,  0.0,  4]
        ])

        # Exact parallel inner chute bottom strictly 6 mm inside r_chute_bot (and >= 7 mm outside Ø72.8 bore!)
        r_chute_in = sample_exact_loop([
            [-3.0,    -3.0,    0.0,  4],
            [-69.00,  -3.0,    0.0,  4],
            [-151.00, -88.80,  0.0,  4],
            [-135.00, -104.80, 0.05, 8],
            [-120.50, -120.50, 0.05, 8],
            [-104.80, -135.00, 0.0,  4],
            [-88.80,  -151.00, 0.0,  4],
            [-3.0,    -69.00,  0.0,  4]
        ])

        rings = []
        soft_idxs = []

        rings << ring_at_z(r_rim_out,   331.0)
        rings << ring_at_z(r_rim_out,   308.2)
        [0.25, 0.60, 0.88].each_with_index do |t, k|
            soft_idxs << rings.length
            z_k = 308.2 - 12.0 * ((k + 1) / 4.0)
            rings << lerp_rings(r_rim_out, r_belly_out, t, z_k)
        end
        rings << ring_at_z(r_belly_out, 296.2)
        belly_bot_idx = rings.length
        rings << ring_at_z(r_belly_out, 151.0)
        (1..5).each do |k|
            ang = Math::PI * 0.5 - Math::PI * k / 6.0
            t_b = Math.cos(ang)
            z_b = 141.0 + 10.0 * Math.sin(ang)
            soft_idxs << rings.length
            rings << lerp_rings(r_belly_out, r_bead_out, t_b, z_b)
        end
        bead_bot_idx = rings.length
        rings << ring_at_z(r_belly_out, 131.0)
        # Outer 10-step concave ogee funnel down to flat underside at Z = 61.0
        cove_start_idx = bead_bot_idx
        10.times do |k|
            frac_ang = (k + 1).to_f / 10.0
            ang = frac_ang * Math::PI * 0.5
            t_horiz = Math.sin(ang)
            z_k     = 131.0 - 70.0 * (1.0 - Math.cos(ang))
            soft_idxs << rings.length if k < 9
            rings << lerp_rings(r_belly_out, r_chute_bot, t_horiz, z_k)
        end
        cove_end_idx = rings.length - 2
        rings << circle_ring_from_ref(r_chute_bot, pipe_cx, pipe_cy, 38.1, 61.0)
        # Inner bore -> flat inner floor at Z = 67.5 -> exact parallel concave inner ogee (+6.5 mm Z, -6.0 mm XY)!
        rings << circle_ring_from_ref(r_chute_in,  pipe_cx, pipe_cy, 36.4, 61.0)
        rings << circle_ring_from_ref(r_chute_in,  pipe_cx, pipe_cy, 36.4, 67.5)
        rings << ring_at_z(r_chute_in,  67.5)
        9.downto(1) do |k|
            frac_ang = k.to_f / 10.0
            ang = frac_ang * Math::PI * 0.5
            t_horiz = Math.sin(ang)
            z_k     = 137.5 - 70.0 * (1.0 - Math.cos(ang))
            soft_idxs << rings.length
            rings << lerp_rings(r_belly_in, r_chute_in, t_horiz, z_k)
        end
        rings << ring_at_z(r_belly_in, 137.5)
        rings << ring_at_z(r_belly_in, 296.2)
        rings << ring_at_z(r_rim_in,   308.2)
        rings << ring_at_z(r_rim_in,   331.0)

        # Strategic crisp creases matching CAD corner elevation (H3_CORNER_ELEV):
        crisp_merids_c45 = [
            [[0, 4, 8, 12, 28, 32, 36], (0...(bead_bot_idx))],
            [[0, 4, 8, 32, 36], (cove_start_idx..cove_end_idx)]
        ]
        crisp_rings_c45 = [0, 1, 5, belly_bot_idx, bead_bot_idx, cove_end_idx + 1]
        add_closed_ring_loft(ents, 'SUB__HopperBody__Corner45Shell', rings, body_mat, edge_mat, NA_SMOOTH_DEG, soft_idxs, crisp_merids_c45, crisp_rings_c45)

        c45 = Math.cos(Math::PI * 0.25)
        s45 = Math.sin(Math::PI * 0.25)
        belly_rot45 = r_belly_out.map { |p| [p[0] * c45 - p[1] * s45, p[0] * s45 + p[1] * c45] }
        y_wall_c45  = lambda { |x| eval_front_y_on_loop(belly_rot45, x) }
        add_curved_front_plaque(ents, 61.0, 40.0, 48.0, 22.0, 218.4, y_wall_c45, body_mat, det_mat, -45.0)

        collar_prof = astragal_collar_profile(36.4, 43.25, 5.0, 55.5, 14.0, 45.5, 0.0, 10)
        neck_collar = collar_prof[0..-3] + [[38.1, 55.5], [38.1, 61.0], [36.4, 61.0], [36.4, 0.0]]
        add_revolved_solid(ents, 'SUB__OutletSocket__3in', neck_collar, pipe_cx, pipe_cy, 36, body_mat, edge_mat)
        add_origin_marker(ents)
        defn
    end

    def self.build_all_hoppers(model, mats)
        [
            build_hopper_standard_rect_3in(model, mats),
            build_hopper_vale_serpentine_3in(model, mats, '52_1002__Hopper__ValeSerpentine__3in__Std220',  0.0),
            build_hopper_vale_serpentine_3in(model, mats, '52_1003__Hopper__ValeSerpentine__3in__Deep275', 55.0),
            build_hopper_vale_corner45_3in(model, mats)
        ]
    end
end
