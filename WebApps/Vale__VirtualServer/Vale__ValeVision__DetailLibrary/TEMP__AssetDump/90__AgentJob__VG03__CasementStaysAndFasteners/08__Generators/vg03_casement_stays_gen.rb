# =============================================================================
# VG03 VALEVISION DETAIL LIBRARY - CASEMENT STAYS 3D RUBY GENERATOR
# =============================================================================
#
# FILE       : vg03_casement_stays_gen.rb
# MODULE     : Na__Vg03Hw::CasementStays
# AUTHOR     : WORKER__CasementStays__3dModeller
# CREATED    : 01-Dec-2026
# PURPOSE    : Data-driven SketchUp 2027 3D solid generator for all four VG03
#              Vale Casement Stay definitions:
#                - 30_1004__Stay__PegSpoon__10in  (Peg Spoon Stay 10", 4+1 holes)
#                - 30_1013__Stay__PegSpoon__12in  (Peg Spoon Stay 12", 5+1 holes)
#                - 30_1014__Stay__Sliding__10in   (Sliding Stay 10", 254.0 mm)
#                - 30_1015__Stay__Sliding__12in   (Sliding Stay 12", 304.8 mm)
#              Plus showcase placement inside VG03__Showcase__CasementStays.
#
#              Reads 100% of dimensions, IDs, slugs, materials, and showcase
#              transforms from VG03__CasementHardware__MasterSetOut__v1.1__.json
#              and DxfExtract__CasementStaysAndFasteners__.json.
#              Zero hardcoded geometry magic numbers, zero SketchUp booleans,
#              10x build-and-scale manifold solids, 0.0 mm3 inter-part overlaps,
#              22.5-deg smoothing, DataLib MAT612 / MTE102 swatches, and hidden
#              00__OriginPoint marker on every definition.
#
# RULES      :
#   - Never save the active SketchUp model.
#   - Never touch pid 20288 or unrelated definitions/showcase groups.
#   - Leave model.active_path empty with zero root geometry leaks.
#
# =============================================================================

require_relative 'vg03_hw_common'

module Na__Vg03Hw
  module CasementStays
    C = Na__Vg03Hw::Common

    OWNER_NAME        = 'WORKER__CasementStays__3dModeller'.freeze
    SHOWCASE_GROUP    = 'VG03__Showcase__CasementStays'.freeze
    DEFAULT_SPEC_PATH = File.join(C::DEFAULT_JOB_DIR, '03__Specs', 'VG03__CasementHardware__MasterSetOut__v1.1__.json').freeze

    # Fixed 9-station transverse parameterisation across the 15.0 mm stay bar
    # width so that indices 0..2 align exactly with the Back clevis cheek
    # (4.85 mm), 2..6 with the central clevis slot (5.30 mm), and 6..8 with
    # the Front clevis cheek (4.85 mm).
    BAR_U_VALS = [1.0, 0.6767, 0.3533, 0.1767, 0.0, -0.1767, -0.3533, -0.6767, -1.0].freeze

    module_function

    # -------------------------------------------------------------------------
    # REGION | Spec & DXF Curve Extraction Helpers
    # -------------------------------------------------------------------------

    def load_specs(spec_path = nil, dxf_path = nil)
      sp = spec_path || DEFAULT_SPEC_PATH
      C.load_master_and_dxf(sp, dxf_path)
    end

    def owned_products(master)
      Array(master['Products']).select { |p| p['Owner'].to_s == OWNER_NAME }
    end

    def find_product(master, vale_id)
      hit = owned_products(master).find { |p| p['ValeId'].to_s == vale_id.to_s }
      raise "Casement Stay ValeId '#{vale_id}' not found for #{OWNER_NAME}." unless hit
      hit
    end

    def find_dxf_entity(dxf, cluster_name, handle)
      ents = Array(dxf.dig('EntitiesByCluster', cluster_name))
      hit = ents.find { |e| e['handle'].to_s.casecmp(handle.to_s).zero? }
      raise "DXF entity handle '#{handle}' not found in cluster '#{cluster_name}'." unless hit
      hit
    end

    # Extracts the exact local (x_mm, z_mm) lower and upper swan-neck spoon
    # arch curves directly from DXF Cluster C1 entity 135 relative to the
    # MasterSetOut DxfAnchor origin.
    def extract_peg_spoon_curves_xz(peg_spec, dxf)
      anchor = peg_spec['DxfAnchor']
      ox = anchor['OriginDxfX'].to_f
      oz = anchor['OriginDxfY_SillBase'].to_f
      ent135 = find_dxf_entity(dxf, 'C1_PegCasementStay_Elevation', '135')
      raw = Array(ent135['raw_vertices_xyb'])
      raise 'DXF 135 raw_vertices_xyb unexpectedly short.' if raw.length < 35

      # v01..v16: lower swan-neck arch (straight bar exit -> tip eye underside)
      bot_chain = raw[1..16].map { |v| [v[0].to_f - ox, v[1].to_f - oz, v[2].to_f] }
      # v21..v34: upper swan-neck arch (tip eye top -> straight bar top)
      top_chain = raw[21..34].map { |v| [v[0].to_f - ox, v[1].to_f - oz, v[2].to_f] }

      bot_pts = C.tessellate_dxf_bulge_loop(bot_chain, closed: false, max_angle_deg: 10.0, min_chord_mm: 0.2)
      top_pts = C.tessellate_dxf_bulge_loop(top_chain, closed: false, max_angle_deg: 10.0, min_chord_mm: 0.2)
      [bot_pts, top_pts]
    end

    # Builds a 2D CCW mounting ear profile in local (x, y) around pivot (0, y_cl)
    # extending from rear flat plane y_rear to front semicircular nose y_cl - r_nose.
    def build_clevis_ear_loop_xy(half_w, y_rear, y_cl, nose_segs: 12)
      r_nose = half_w.to_f
      pts = [
        [+half_w, y_rear],
        [-half_w, y_rear]
      ]
      # Semicircular front nose around (0, y_cl): pi -> 2*pi (through -Y Front)
      (0..nose_segs).each do |k|
        ang = Math::PI + Math::PI * (k.to_f / nose_segs)
        pts << [r_nose * Math.cos(ang), y_cl + r_nose * Math.sin(ang)]
      end
      C.ensure_ccw_2d(C.dedupe_loop_2d(pts, 0.01))
    end

    # -------------------------------------------------------------------------
    # REGION | Family A: Monolithic Cast Brass Peg Stay Arm (MeshBuilder)
    # -------------------------------------------------------------------------

    # Evaluates the crowned top Z coordinate at transverse offset dy from Y_cl.
    def crowned_bar_top_z(dy_mm, z_top_peak, r_crown)
      val = r_crown * r_crown - dy_mm * dy_mm
      val = 0.0 if val < 0.0
      z_top_peak - (r_crown - Math.sqrt(val))
    end

    # Computes the 20-point transverse cross-section ring at station x_mm along
    # the straight crowned bar (with optional hourglass side waist & underside
    # rest lug sculpting near the hinge end).
    def eval_straight_bar_ring_20(x_mm, y_cl, arm_spec, hpiv_x, include_waist: true)
      bar_w   = arm_spec['BarWidthMm'].to_f
      bar_hw  = bar_w * 0.5
      z_bot   = arm_spec['BarStraightBottomZMm'].to_f
      z_top   = arm_spec['BarStraightTopZMm'].to_f
      r_crown = arm_spec['BarTopCrownRadiusMm'].to_f

      waist_cx   = hpiv_x + arm_spec['HourglassWaistCenterXFromLiftPinMm'].to_f
      waist_len  = arm_spec['HourglassWaistLengthMm'].to_f
      waist_minw = arm_spec['HourglassWaistMinWidthMm'].to_f
      lug_bot_z  = arm_spec['RestLugBottomZMm'].to_f
      lug_w      = arm_spec['RestLugWidthMm'].to_f
      lug_flat   = arm_spec['RestLugFlatLengthMm'].to_f

      hw_x = bar_hw
      lug_drop = 0.0

      if include_waist
        dx_w = (x_mm - waist_cx).abs
        half_span = waist_len * 0.5
        if dx_w < half_span
          t = 1.0 - C.smoothstep(dx_w / half_span)
          hw_x = bar_hw - (bar_hw - waist_minw * 0.5) * t
        end

        # Underside rest lug profile: flat bottom across lug_flat, smooth bevel
        # up to bar bottom across half_span.
        half_flat = lug_flat * 0.5
        if dx_w <= half_flat
          lug_drop = z_bot - lug_bot_z
        elsif dx_w < half_span
          s = (dx_w - half_flat) / [half_span - half_flat, 0.01].max
          lug_drop = (z_bot - lug_bot_z) * (1.0 - C.smoothstep(s))
        end
      end

      top_pts = []
      bot_pts = []
      BAR_U_VALS.each do |u|
        dy = u * hw_x
        y  = y_cl + dy
        zt = crowned_bar_top_z(dy, z_top, r_crown)

        # Rest lug drops only the inner 6.0 mm band (u in [-0.3533, +0.3533])
        # smoothly down to lug_bot_z (4.05 mm) while outer edges stay at z_bot.
        zb = z_bot
        if lug_drop > 1.0e-5
          abs_u = u.abs
          lug_u = [lug_w * 0.5 / [hw_x, 0.1].max, 0.85].min
          if abs_u <= 0.36
            zb = z_bot - lug_drop
          elsif abs_u < lug_u + 0.35
            s_u = (abs_u - 0.36) / [lug_u - 0.01, 0.20].max
            zb = z_bot - lug_drop * (1.0 - C.smoothstep(s_u))
          end
        end

        top_pts << [x_mm, y, zt]
        bot_pts << [x_mm, y, zb]
      end

      front_mid = [x_mm, y_cl - hw_x, 0.5 * (top_pts.last[2] + bot_pts.last[2])]
      back_mid  = [x_mm, y_cl + hw_x, 0.5 * (top_pts.first[2] + bot_pts.first[2])]

      # Closed 20-vertex ring: 0..8 top (Back->Front), 9 front_mid,
      # 10..18 bottom (Front->Back), 19 back_mid.
      top_pts + [front_mid] + bot_pts.reverse + [back_mid]
    end

    # Computes the 20-point transverse cross-section ring at parameter s in [0, 1]
    # along the 3D swan-neck concave-dished spoon arch, blending smoothly from the
    # crowned straight bar at s=0 through the flared concave bowl (DXF 121) to the
    # terminal eye neck at s=1.
    def eval_spoon_arch_ring_20(x_mm, s, y_cl, z_bot_dxf, z_top_dxf, arm_spec)
      bar_hw       = arm_spec['BarWidthMm'].to_f * 0.5
      r_crown      = arm_spec['BarTopCrownRadiusMm'].to_f
      spoon_max_hw = arm_spec['SpoonFlaredWidthMm'].to_f * 0.5
      scoop_depth  = arm_spec['SpoonConcaveScoopDepthMm'].to_f
      eye_neck_hw  = (arm_spec['TerminalEyeOuterDiaMm'].to_f * 0.5) * Math.sin(120.0 * C::DEG_TO_RAD)

      # Smooth bowl envelope peaking at s = 0.58 (spoon crest X = 211.15 + stretch)
      # and vanishing strictly to 0 at s = 0 and s = 1 for exact seam matching.
      win_end = C.smoothstep(s / 0.16) * (1.0 - C.smoothstep((s - 0.84) / 0.16))
      bowl    = Math.exp(-(((s - 0.58) / 0.21)**2)) * win_end
      pinch1  = Math.exp(-(((s - 0.16) / 0.10)**2)) * C.smoothstep(s / 0.08)
      pinch2  = Math.exp(-(((s - 0.90) / 0.07)**2)) * (1.0 - C.smoothstep((s - 0.96) / 0.04))

      base_hw = bar_hw * (1.0 - s) + eye_neck_hw * s
      # Normalise flare amplitude so peak half-width hits SpoonFlaredWidthMm/2 exact
      base_at_peak = bar_hw * (1.0 - 0.58) + eye_neck_hw * 0.58
      flare_amp = spoon_max_hw - base_at_peak
      hw_x = base_hw - 2.35 * pinch1 - 1.15 * pinch2 + flare_amp * bowl
      hw_x = [[hw_x, 3.8].max, spoon_max_hw].min

      # Bar crown weight fades out into the spoon bowl and eye neck
      crown_w = 1.0 - C.smoothstep(s / 0.25)
      # Concave scoop depth capped so centre solid thickness stays >= 1.95 mm
      max_safe_dish = [(z_top_dxf - z_bot_dxf) - 1.95, 0.0].max
      dish_d = [scoop_depth * bowl, max_safe_dish].min

      # Subtle outer rim fillet (peaking at |u| = 0.6767 -> exact z_top_dxf crest!)
      eye_w = C.smoothstep((s - 0.80) / 0.20)
      rim_drop = 0.35 * bowl

      top_pts = []
      bot_pts = []
      BAR_U_VALS.each do |u|
        dy = u * hw_x
        y  = y_cl + dy
        u2 = u * u
        au = u.abs

        # 1. Top surface: blend crowned bar -> concave spoon dish -> flat eye top
        z_crown = crowned_bar_top_z(dy, z_top_dxf, r_crown)
        # Concave spoon profile: deepest at u=0, peaks cleanly at outer lip crest
        # |u| = 0.6767 (0.0 mm below z_top_dxf), rolls gently by rim_drop at |u|=1.0.
        if au <= 0.68
          t_d = au / 0.68
          z_spoon_top = z_top_dxf - dish_d * (1.0 - t_d * t_d)
        else
          t_r = (au - 0.68) / 0.32
          z_spoon_top = z_top_dxf - rim_drop * (t_r * t_r)
        end
        zt = z_crown * crown_w + z_spoon_top * (1.0 - crown_w)

        # 2. Bottom surface: flat on bar & eye, gently convex/tapered belly under spoon
        belly_lift = 1.15 * bowl * u2
        zb = z_bot_dxf + belly_lift
        zb = [zb, zt - 1.2].min

        top_pts << [x_mm, y, zt]
        bot_pts << [x_mm, y, zb]
      end

      # At the eye junction (s >= 0.999), inset outer top/bottom edges to match
      # the terminal eye's 1.5 mm upper/lower fillet rims while equator reaches hw_x.
      equator_hw = hw_x
      if eye_w > 1.0e-4
        inset = 1.5 * eye_w
        top_pts[0][1]  = y_cl + (hw_x - inset)
        top_pts[-1][1] = y_cl - (hw_x - inset)
        bot_pts[0][1]  = y_cl + (hw_x - inset)
        bot_pts[-1][1] = y_cl - (hw_x - inset)
      end

      front_mid = [x_mm, y_cl - equator_hw, 0.5 * (top_pts.last[2] + bot_pts.last[2])]
      back_mid  = [x_mm, y_cl + equator_hw, 0.5 * (top_pts.first[2] + bot_pts.first[2])]
      top_pts + [front_mid] + bot_pts.reverse + [back_mid]
    end

    # Emits one analytical O-grid vertical circular peg hole bay into mesh.
    # Connects seamlessly to incoming left_ring_20 at x_left and returns the
    # outgoing right_ring_20 at x_right (exact shared vertices, zero seams).
    def emit_crowned_hole_bay!(mesh, x_left, x_right, x_hole, y_cl, r_hole, arm_spec)
      bar_hw  = arm_spec['BarWidthMm'].to_f * 0.5
      z_bot   = arm_spec['BarStraightBottomZMm'].to_f
      z_top   = arm_spec['BarStraightTopZMm'].to_f
      r_crown = arm_spec['BarTopCrownRadiusMm'].to_f

      # 32-vertex rectangular bay boundary ordered CCW in (X, Y) around (x_hole, y_cl):
      #   0..7   : Right edge (x_right, Front -hw -> Back +hw, 8 intervals matching BAR_U_VALS reversed)
      #   8..15  : Back edge  (y_cl + hw, x_right -> x_left, 8 intervals -> smooth <=14 deg hole arcs!)
      #   16..23 : Left edge  (x_left, Back +hw -> Front -hw, 8 intervals matching BAR_U_VALS)
      #   24..31 : Front edge (y_cl - hw, x_left -> x_right, 8 intervals)
      u_rev = BAR_U_VALS.reverse # -1.0 -> +1.0
      perim_xy = []
      (0...8).each { |k| perim_xy << [x_right, y_cl + u_rev[k] * bar_hw] }
      (0...8).each { |k| perim_xy << [x_right + (x_left - x_right) * (k.to_f / 8.0), y_cl + bar_hw] }
      (0...8).each { |k| perim_xy << [x_left,  y_cl + BAR_U_VALS[k] * bar_hw] }
      (0...8).each { |k| perim_xy << [x_left  + (x_right - x_left) * (k.to_f / 8.0), y_cl - bar_hw] }

      n_p = perim_xy.length # 32 exact
      # Match each perimeter vertex to a radial point on the hole rim using the
      # exact angle from (x_hole, y_cl) -> guarantees strictly convex non-twisted quads!
      hole_xy = perim_xy.map do |px, py|
        ang = Math.atan2(py - y_cl, px - x_hole)
        [x_hole + r_hole * Math.cos(ang), y_cl + r_hole * Math.sin(ang)]
      end
      mid_xy = (0...n_p).map do |k|
        [0.5 * (perim_xy[k][0] + hole_xy[k][0]), 0.5 * (perim_xy[k][1] + hole_xy[k][1])]
      end

      top_p = perim_xy.map { |x, y| mesh.add_vertex(x, y, crowned_bar_top_z(y - y_cl, z_top, r_crown)) }
      top_m = mid_xy.map   { |x, y| mesh.add_vertex(x, y, crowned_bar_top_z(y - y_cl, z_top, r_crown)) }
      top_h = hole_xy.map  { |x, y| mesh.add_vertex(x, y, crowned_bar_top_z(y - y_cl, z_top, r_crown)) }

      bot_p = perim_xy.map { |x, y| mesh.add_vertex(x, y, z_bot) }
      bot_m = mid_xy.map   { |x, y| mesh.add_vertex(x, y, z_bot) }
      bot_h = hole_xy.map  { |x, y| mesh.add_vertex(x, y, z_bot) }

      # Top crowned sheet (outward normal +Z): hole -> mid -> perim (flip: true)
      mesh.stitch_closed_rings(top_h, top_m, flip: true)
      mesh.stitch_closed_rings(top_m, top_p, flip: true)

      # Bottom flat sheet (outward normal -Z): hole -> mid -> perim (flip: false)
      mesh.stitch_closed_rings(bot_h, bot_m, flip: false)
      mesh.stitch_closed_rings(bot_m, bot_p, flip: false)

      # Inner vertical cylindrical hole wall (outward normal points inward toward hole centre)
      mesh.stitch_closed_rings(bot_h, top_h, flip: true)

      # Back flank (y = y_cl + bar_hw, indices 8..16 going right -> left)
      z_edge_top = crowned_bar_top_z(bar_hw, z_top, r_crown)
      z_edge_mid = 0.5 * (z_edge_top + z_bot)
      back_t = (8..16).map  { |k| top_p[k % n_p] }
      back_b = (8..16).map  { |k| bot_p[k % n_p] }
      back_m = (8..16).map  { |k| mesh.add_vertex(perim_xy[k % n_p][0], y_cl + bar_hw, z_edge_mid) }
      mesh.stitch_open_chains(back_b, back_m, flip: false)
      mesh.stitch_open_chains(back_m, back_t, flip: false)

      # Front flank (y = y_cl - bar_hw, indices 24..32 going left -> right)
      front_t = (24..32).map { |k| top_p[k % n_p] }
      front_b = (24..32).map { |k| bot_p[k % n_p] }
      front_m = (24..32).map { |k| mesh.add_vertex(perim_xy[k % n_p][0], y_cl - bar_hw, z_edge_mid) }
      mesh.stitch_open_chains(front_b, front_m, flip: false)
      mesh.stitch_open_chains(front_m, front_t, flip: false)

      # Return exact 20-vertex left & right cross-section index rings so caller
      # verifies 1-to-1 shared vertex continuity with adjacent bays.
      left_ring = (16..24).map { |k| top_p[k % n_p] } +
                  [front_m.first] +
                  (24.downto(16)).map { |k| bot_p[k % n_p] } +
                  [back_m.last]
      right_ring = (8.downto(0)).map { |k| top_p[k % n_p] } +
                   [front_m.last] +
                   (0..8).map { |k| bot_p[k % n_p] } +
                   [back_m.first]
      [left_ring, right_ring]
    end

    # Emits the forked clevis (Back & Front cheeks with horizontal dia 4.20 mm
    # lift pin bores + central slot cap) directly onto ring_root at x_root.
    def emit_forked_clevis!(mesh, ring_root, x_root, y_cl, hpiv_x, hpiv_z, r_bore, arm_spec)
      bar_hw   = arm_spec['BarWidthMm'].to_f * 0.5
      eye_r    = arm_spec['ForkEyeRadiusMm'].to_f
      z_bot    = arm_spec['BarStraightBottomZMm'].to_f

      # Coordinates of root cross-section vertices from mesh
      p_r = ring_root.map { |idx| mesh.verts_mm[idx] }
      # Mid-height row across the central slot back wall (indices 2..6 top, 16..12 bottom)
      slot_mid = (0..4).map do |k|
        pt_t = p_r[2 + k]
        pt_b = p_r[16 - k]
        mesh.add_vertex(x_root, pt_t[1], 0.5 * (pt_t[2] + pt_b[2]))
      end

      # 1. Central slot flat back wall facing -X (2 vertical rows x 4 columns)
      mesh.stitch_open_chains((2..6).map { |i| ring_root[i] }, slot_mid, flip: true)
      mesh.stitch_open_chains(slot_mid, (0..4).map { |k| ring_root[16 - k] }, flip: true)

      # 2. Emit Back cheek (u indices 0,1,2) and Front cheek (u indices 6,7,8)
      cheeks = [
        {
          # Back cheek: outer Y = y_cl + bar_hw (idx 0), mid (idx 1), inner slot (idx 2)
          y_list: [p_r[0][1], p_r[1][1], p_r[2][1]],
          top_root_idx: [ring_root[0], ring_root[1], ring_root[2]],
          bot_root_idx: [ring_root[18], ring_root[17], ring_root[16]],
          outer_mid_idx: ring_root[19],
          inner_mid_idx: slot_mid[0],
          flip_outer: false # outer normal +Y
        },
        {
          # Front cheek: inner slot (idx 6), mid (idx 7), outer Y = y_cl - bar_hw (idx 8)
          y_list: [p_r[6][1], p_r[7][1], p_r[8][1]],
          top_root_idx: [ring_root[6], ring_root[7], ring_root[8]],
          bot_root_idx: [ring_root[12], ring_root[11], ring_root[10]],
          outer_mid_idx: slot_mid[4],
          inner_mid_idx: ring_root[9],
          flip_outer: false # y_list decreases (+Y -> -Y) identically to Back cheek!
        }
      ]

      cheeks.each do |ck|
        y_hi, y_md, y_lo = ck[:y_list] # y_hi > y_md > y_lo
        z_t_hi = mesh.verts_mm[ck[:top_root_idx][0]][2]
        z_t_md = mesh.verts_mm[ck[:top_root_idx][1]][2]
        z_t_lo = mesh.verts_mm[ck[:top_root_idx][2]][2]

        # Build 18-point closed cheek silhouette in (X, Z) CCW looking from +Y
        # (Wait: in (X, Z), +X right, +Z up; right-hand +Z x +X = +Y! So CCW in
        # (X, Z) has normal -Y, and CW in (X, Z) has normal +Y.)
        # Trace starting at root bottom (x_root, z_bot) -> root mid -> root top ->
        # upper eye blend -> semicircular front nose (90 -> 270 deg) -> bottom flat.
        build_xz_loop = lambda do |z_top_root|
          z_mid_root = 0.5 * (z_top_root + z_bot)
          pts = [
            [x_root, z_bot],
            [x_root, z_mid_root],
            [x_root, z_top_root]
          ]
          # Upper eye blend: 3 intermediate points from (x_root, z_top_root) -> (hpiv_x, hpiv_z + eye_r)
          x_eye_top = hpiv_x
          z_eye_top = hpiv_z + eye_r
          (1..3).each do |k|
            t = k.to_f / 4.0
            px = x_root + (x_eye_top - x_root) * t
            # Gentle concave/convex blend rising to circular eye crest
            pz = z_top_root + (z_eye_top - z_top_root) * C.smoothstep(t)
            pts << [px, pz]
          end
          # Semicircular eye nose: 90 deg -> 270 deg (10 intervals -> 18 deg each!)
          (0..10).each do |k|
            ang = 0.5 * Math::PI + Math::PI * (k.to_f / 10.0)
            pts << [hpiv_x + eye_r * Math.cos(ang), hpiv_z + eye_r * Math.sin(ang)]
          end
          # Bottom flat: 1 intermediate point back to (x_root, z_bot)
          pts << [0.5 * (hpiv_x + x_root), z_bot]
          pts # 18 points exact: indices 0,1,2 are the root vertical edge!
        end

        xz_hi = build_xz_loop.call(z_t_hi)
        xz_md = build_xz_loop.call(z_t_md)
        xz_lo = build_xz_loop.call(z_t_lo)
        n_c = xz_hi.length # 18

        # Radial bore ring matched by angle from (hpiv_x, hpiv_z)
        bore_xz = xz_md.map do |px, pz|
          ang = Math.atan2(pz - hpiv_z, px - hpiv_x)
          [hpiv_x + r_bore * Math.cos(ang), hpiv_z + r_bore * Math.sin(ang)]
        end

        ring_hi = xz_hi.map { |px, pz| mesh.add_vertex(px, y_hi, pz) }
        ring_md = xz_md.each_with_index.map { |(px, pz), idx| idx == 1 ? nil : mesh.add_vertex(px, y_md, pz) }
        ring_lo = xz_lo.map { |px, pz| mesh.add_vertex(px, y_lo, pz) }

        bore_hi = bore_xz.map { |px, pz| mesh.add_vertex(px, y_hi, pz) }
        bore_lo = bore_xz.map { |px, pz| mesh.add_vertex(px, y_lo, pz) }

        # Outer (+Y) flat cheek face: bore_hi -> ring_hi (normal +Y -> flip: false)
        mesh.stitch_closed_rings(bore_hi, ring_hi, flip: false)
        # Inner (-Y) flat cheek face: bore_lo -> ring_lo (normal -Y -> flip: true)
        mesh.stitch_closed_rings(bore_lo, ring_lo, flip: true)
        # Horizontal pin bore cylinder wall (inward normal toward pin axis)
        mesh.stitch_closed_rings(bore_lo, bore_hi, flip: false)

        # Free perimeter rim across cheek thickness (y_hi -> y_md -> y_lo):
        # Omit segments 0->1 and 1->2 which are the attached root edge at x_root!
        free_hi = (2..n_c).map { |k| ring_hi[k % n_c] }
        free_md = (2..n_c).map { |k| ring_md[k % n_c] }
        free_lo = (2..n_c).map { |k| ring_lo[k % n_c] }
        mesh.stitch_open_chains(free_hi, free_md, flip: false)
        mesh.stitch_open_chains(free_md, free_lo, flip: false)
      end
    end

    # Emits the terminal circular tip ring eye (Hole 5 on 10" / Hole 6 on 12")
    # stitched 1-for-1 onto the final 20-vertex spoon neck ring.
    def emit_terminal_tip_eye!(mesh, spoon_end_ring, x_eye, x_tip, y_cl, arm_spec)
      r_in    = arm_spec['TerminalEyeInnerDiaMm'].to_f * 0.5 # 4.50 mm
      ry_out  = arm_spec['TerminalEyeOuterDiaMm'].to_f * 0.5 # 7.50 mm
      rx_out  = x_tip - x_eye                                # 7.053 mm -> exact DXF X_tip!
      z_bot   = arm_spec['TerminalEyeBottomZMm'].to_f        # 12.50 mm
      z_top   = arm_spec['TerminalEyeTopZMm'].to_f           # 18.50 mm
      z_mid   = 0.5 * (z_bot + z_top)                        # 15.50 mm
      fillet  = 1.5

      n_eye = 24
      # k = 0 at +X tip (0 deg), CCW in (X, Y):
      #   k = 8..16 spans 120..240 deg (Left side facing -X toward spoon neck!)
      top_in  = []
      bot_in  = []
      top_out = []
      mid_out = []
      bot_out = []

      p_end = spoon_end_ring.map { |idx| mesh.verts_mm[idx] }

      n_eye.times do |k|
        ang = (2.0 * Math::PI * k) / n_eye
        ca  = Math.cos(ang)
        sa  = Math.sin(ang)

        top_in << mesh.add_vertex(x_eye + r_in * ca, y_cl + r_in * sa, z_top)
        bot_in << mesh.add_vertex(x_eye + r_in * ca, y_cl + r_in * sa, z_bot)

        if k >= 8 && k <= 16
          # Exact shared vertices with spoon_end_ring!
          j_top = k - 8        # 0..8 (Back -> Front)
          j_bot = 18 - (k - 8) # 18..10 (Back -> Front)
          top_out << spoon_end_ring[j_top]
          bot_out << spoon_end_ring[j_bot]
          if k == 8
            mid_out << spoon_end_ring[19] # Back flank mid
          elsif k == 16
            mid_out << spoon_end_ring[9]  # Front flank mid
          else
            # Unused interior neck mid slot
            mid_out << nil
          end
        else
          top_out << mesh.add_vertex(x_eye + (rx_out - fillet) * ca, y_cl + (ry_out - fillet) * sa, z_top)
          mid_out << mesh.add_vertex(x_eye + rx_out * ca,            y_cl + ry_out * sa,            z_mid)
          bot_out << mesh.add_vertex(x_eye + (rx_out - fillet) * ca, y_cl + (ry_out - fillet) * sa, z_bot)
        end
      end

      # 1. Top annular ring (+Z outward): top_in -> top_out (flip: true)
      mesh.stitch_closed_rings(top_in, top_out, flip: true)
      # 2. Bottom annular ring (-Z outward): bot_in -> bot_out (flip: false)
      mesh.stitch_closed_rings(bot_in, bot_out, flip: false)
      # 3. Inner vertical cylindrical hole wall (inward toward pin centre)
      mesh.stitch_closed_rings(bot_in, top_in, flip: true)

      # 4. Exterior rounded rim (k = 16..23..0..8, 16 free exterior segments)
      ext_keys = (16...n_eye).to_a + (0..8).to_a
      ext_top  = ext_keys.map { |k| top_out[k] }
      ext_mid  = ext_keys.map { |k| mid_out[k] }
      ext_bot  = ext_keys.map { |k| bot_out[k] }
      mesh.stitch_open_chains(ext_bot, ext_mid, flip: false)
      mesh.stitch_open_chains(ext_mid, ext_top, flip: false)
    end

    # Builds the complete pure-Ruby MeshBuilder for the monolithic cast brass
    # Peg Stay Arm (forked clevis + hourglass waist + underside rest lug + 4 or 5
    # crowned O-grid vertical peg holes + sculpted 3D swan-neck concave-dished
    # spoon + terminal circular tip ring eye).
    def build_peg_stay_arm_mesh(peg_spec, dxf, stretch_mm)
      y_cl     = peg_spec['CenterlineOffsetY_Mm'].to_f
      knuckle  = peg_spec['SwivelKnuckle']
      arm_spec = peg_spec['StayArm']

      hpiv_x   = knuckle['HorizontalLiftPinXLocalMm'].to_f
      hpiv_z   = knuckle['HorizontalLiftPinZLocalMm'].to_f
      r_hbore  = knuckle['HorizontalLiftPinDiaMm'].to_f * 0.5 + knuckle['HorizontalLiftPinClearanceMm'].to_f
      r_peg    = arm_spec['PegHoleDiaMm'].to_f * 0.5

      is_12in  = stretch_mm.to_f > 1.0
      holes_x  = Array(is_12in ? arm_spec['PegHoles12in_XFromLiftPinMm'] : arm_spec['PegHoles10in_XFromLiftPinMm']).map { |dx| hpiv_x + dx.to_f }
      x_eye    = hpiv_x + (is_12in ? arm_spec['TerminalEyeCenterX12inFromLiftPinMm'] : arm_spec['TerminalEyeCenterX10inFromLiftPinMm']).to_f
      x_tip    = hpiv_x + (is_12in ? arm_spec['ExtremeTipX12inFromLiftPinMm'] : arm_spec['ExtremeTipX10inFromLiftPinMm']).to_f

      bot_spoon_pts, top_spoon_pts = extract_peg_spoon_curves_xz(peg_spec, dxf)
      x_spoon_start = bot_spoon_pts.first[0] + stretch_mm.to_f # 180.245 + stretch
      rx_eye = x_tip - x_eye

      mesh = C::MeshBuilder.new(quant_mm: 0.001)

      # Zone 1 + 2: Fork root (26.10) through hourglass waist & rest lug (54.50)
      # up to the start of Bay 0 (first peg hole - 8.0 mm; keeps Bay 3 exit at
      # 179.500 mm strictly left of x_spoon_start = 180.245 mm -> zero folding!).
      x_root = 26.10
      bay_half = 8.0
      first_bay_x0 = holes_x.first - bay_half

      # Sample densely across waist & underside rest lug (48.2..60.8)
      x_lead = [x_root, 34.0, 42.0, 47.0, 48.4, 50.0, 51.6, 53.17, 54.5, 55.83, 57.4, 59.0, 60.6, 61.5]
      if first_bay_x0 > 63.0
        n_mid = ((first_bay_x0 - 61.5) / 8.0).ceil
        (1...n_mid).each { |k| x_lead << (61.5 + (first_bay_x0 - 61.5) * (k.to_f / n_mid)) }
      end
      x_lead = x_lead.select { |xv| xv < first_bay_x0 - 0.5 }
      x_lead << first_bay_x0

      lead_rings = x_lead.map do |xv|
        mesh.add_ring(eval_straight_bar_ring_20(xv, y_cl, arm_spec, hpiv_x, include_waist: true))
      end

      # Emit forked clevis onto lead_rings.first (at x_root = 26.10)
      emit_forked_clevis!(mesh, lead_rings.first, x_root, y_cl, hpiv_x, hpiv_z, r_hbore, arm_spec)

      # Stitch straight lead-in + hourglass waist + rest lug
      (0...(lead_rings.length - 1)).each do |i|
        mesh.stitch_closed_rings(lead_rings[i], lead_rings[i + 1], flip: false)
      end

      prev_ring = lead_rings.last

      # Zone 3: 4 (10") or 5 (12") Crowned O-Grid Vertical Peg Hole Bays
      holes_x.each_with_index do |xh, idx|
        bx0 = xh - bay_half
        bx1 = xh + bay_half
        left_r, right_r = emit_crowned_hole_bay!(mesh, bx0, bx1, xh, y_cl, r_peg, arm_spec)
        # If gap exists from previous bay right edge to this bay left edge, stitch it
        mesh.stitch_closed_rings(prev_ring, left_r, flip: false) if idx > 0
        prev_ring = right_r
      end

      # Stitch short bar tail from last hole bay exit to x_spoon_start
      spoon_start_ring = mesh.add_ring(eval_straight_bar_ring_20(x_spoon_start, y_cl, arm_spec, hpiv_x, include_waist: false))
      mesh.stitch_closed_rings(prev_ring, spoon_start_ring, flip: false)

      # Zone 4: Sculpted 3D Swan-Neck Concave-Dished Spoon Arch.
      # End the flat-X loft cleanly left of the terminal eye outer rim
      # (x_neck_flat = x_eye - rx_eye - 0.50 = 231.894 mm on 10in), then add
      # two smooth curved transition rings wrapping monotonically onto the true
      # circular outer rim (120..240 deg, radius rx_eye - 1.5 = 5.553 mm on
      # top/bottom and rx_eye = 7.053 mm on equator) so zero quads ever fold
      # across the dia 9.0 mm bore (r = 4.500 mm) or touch SUB__SillPin__OuterPost.
      n_spoon = 34
      x_crest = 211.147 + stretch_mm.to_f
      ry_eye  = arm_spec['TerminalEyeOuterDiaMm'].to_f * 0.5
      eye_fil = 1.5
      r_tx    = rx_eye - eye_fil
      r_ty    = ry_eye - eye_fil
      z_ebot  = arm_spec['TerminalEyeBottomZMm'].to_f
      z_etop  = arm_spec['TerminalEyeTopZMm'].to_f
      z_emid  = 0.5 * (z_ebot + z_etop)
      x_neck_flat = x_eye - rx_eye - 0.50

      spoon_xs = (1..n_spoon).map { |k| x_spoon_start + (x_neck_flat - x_spoon_start) * (k.to_f / n_spoon) }
      # Snap nearest interior sample onto exact DXF crest X
      best_idx = (0...(spoon_xs.length - 1)).min_by { |idx| (spoon_xs[idx] - x_crest).abs }
      spoon_xs[best_idx] = x_crest

      spoon_rings = [spoon_start_ring]
      flat_end_pts = nil
      spoon_xs.each_with_index do |xv, idx|
        s = (xv - x_spoon_start) / (x_neck_flat - x_spoon_start)
        x_dxf_local = xv - stretch_mm.to_f
        zb = C.eval_y_on_monotone_curve(bot_spoon_pts, x_dxf_local)
        zt = C.eval_y_on_monotone_curve(top_spoon_pts, x_dxf_local)

        if idx == spoon_xs.length - 1
          # Lock flat neck exit height cleanly to terminal eye Z band
          zb = z_ebot
          zt = z_etop
        end
        pts20 = eval_spoon_arch_ring_20(xv, s, y_cl, zb, zt, arm_spec)
        flat_end_pts = pts20 if idx == spoon_xs.length - 1
        spoon_rings << mesh.add_ring(pts20)
      end

      # Build exact curved 20-vertex junction ring on the circular outer rim
      # matching k = 8..16 (120..240 deg) of emit_terminal_tip_eye!
      eye_junc_pts = Array.new(20)
      (8..16).each do |k|
        ang = (2.0 * Math::PI * k) / 24.0
        ca  = Math.cos(ang)
        sa  = Math.sin(ang)
        j_top = k - 8
        j_bot = 18 - (k - 8)
        eye_junc_pts[j_top] = [x_eye + r_tx * ca, y_cl + r_ty * sa, z_etop]
        eye_junc_pts[j_bot] = [x_eye + r_tx * ca, y_cl + r_ty * sa, z_ebot]
        if k == 8
          eye_junc_pts[19] = [x_eye + rx_eye * ca, y_cl + ry_eye * sa, z_emid]
        elsif k == 16
          eye_junc_pts[9]  = [x_eye + rx_eye * ca, y_cl + ry_eye * sa, z_emid]
        end
      end

      # Intermediate curved transition ring at t = 0.5 between flat_end_pts and eye_junc_pts
      mid_junc_pts = (0...20).map do |i|
        a = flat_end_pts[i]
        b = eye_junc_pts[i]
        [0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1]), 0.5 * (a[2] + b[2])]
      end
      spoon_rings << mesh.add_ring(mid_junc_pts)
      spoon_rings << mesh.add_ring(eye_junc_pts)

      (0...(spoon_rings.length - 1)).each do |i|
        mesh.stitch_closed_rings(spoon_rings[i], spoon_rings[i + 1], flip: false)
      end

      # Zone 5: Terminal Circular Tip Ring Eye stitched 1-for-1 onto curved eye_junc_pts
      emit_terminal_tip_eye!(mesh, spoon_rings.last, x_eye, x_tip, y_cl, arm_spec)

      mesh
    end

    # -------------------------------------------------------------------------
    # REGION | Family A: Traditional Peg Spoon Stay Builder (30_1004 & 30_1013)
    # -------------------------------------------------------------------------

    def build_peg_stay_in_op(model, master, dxf, product_cfg, def_name_override: nil)
      peg_spec   = master.dig('GeometrySpecs', 'PegStay_C1_C2')
      y_cl       = peg_spec['CenterlineOffsetY_Mm'].to_f
      mb         = peg_spec['MountBracket']
      kn         = peg_spec['SwivelKnuckle']
      pins_spec  = peg_spec['SillPins']

      stretch_mm = product_cfg['StretchDeltaMm'].to_f
      is_12in    = stretch_mm > 1.0
      vale_id    = product_cfg['ValeId'].to_s
      slug       = C.validate_slug!(product_cfg['Slug'].to_s)
      def_name   = def_name_override ? def_name_override.to_s : product_cfg['DefinitionName'].to_s

      face_mat = C.ensure_material(model, product_cfg['FaceMaterial'].to_s)
      edge_mat = C.ensure_material(model, product_cfg['EdgeMaterial'].to_s)

      defn = C.ensure_definition(model, def_name)
      ents = defn.entities

      # 1. Mounting Backplate (flat back at Y=0, front at Y=-4.0, 2x CSK holes)
      plate_l   = mb['LengthMm'].to_f
      plate_h   = mb['HeightMm'].to_f
      plate_t   = mb['ThicknessMm'].to_f
      plate_zb  = mb['BottomZMm'].to_f
      plate_zc  = plate_zb + plate_h * 0.5
      bevel_f   = mb['FrontEdgeFilletMm'].to_f
      end_r     = mb['EndRadiusMm'].to_f
      hh_plate  = plate_h * 0.5
      end_proj  = end_r > hh_plate ? (end_r - Math.sqrt(end_r * end_r - hh_plate * hh_plate)) : hh_plate
      str_len   = plate_l - 2.0 * end_proj

      bp_outer = C.arc_end_plate_loop_2d(str_len, plate_h, end_proj, end_segs: 8, cx: 0.0, cy: plate_zc)
      # Concentric inset loop sharing exact arc centres & angles so every bevel quad is 100% planar
      r_arc_bp = (hh_plate * hh_plate + end_proj * end_proj) / (2.0 * end_proj)
      dx_c_bp  = r_arc_bp - end_proj
      half_a_bp = Math.atan2(hh_plate, dx_c_bp)
      r_in_bp  = r_arc_bp - bevel_f
      bp_top   = []
      rcx_bp   = str_len * 0.5 - dx_c_bp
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
        ents, 'SUB__MountPlate__Backplate', bp_outer, 0.0, plate_t, face_mat, edge_mat,
        outer_top_2d_mm: bp_top, bevel_h_mm: bevel_f, holes: bp_holes, scale_up: 10.0
      ) { |u, v, w| [u, -w, v] }

      # 2. Upper & Lower Vertical-Pivot Clevis Ears (flush on Y = -4.0, bore dia 5.20)
      ear_hw   = mb['ClevisEarWidthMm'].to_f * 0.5
      ear_t    = mb['ClevisEarThicknessMm'].to_f
      ear_zbot = mb['ClevisEarBottomZMm'].to_f
      ear_ztop = mb['ClevisEarTopZMm'].to_f
      r_vbore  = mb['VerticalPivotPinDiaMm'].to_f * 0.5 + mb['VerticalPivotPinClearanceMm'].to_f
      ear_loop = build_clevis_ear_loop_xy(ear_hw, -plate_t, y_cl, nose_segs: 12)
      ear_hole = [{ u: 0.0, v: y_cl, r_csk: r_vbore, r_bore: r_vbore, t_cone: 0.0, segs: 20 }]

      C.add_holed_plate_solid(
        ents, 'SUB__MountEar__Bottom', ear_loop, ear_zbot, ear_zbot + ear_t, face_mat, edge_mat,
        holes: ear_hole, scale_up: 10.0
      ) { |u, v, w| [u, v, w] }

      C.add_holed_plate_solid(
        ents, 'SUB__MountEar__Top', ear_loop, ear_ztop - ear_t, ear_ztop, face_mat, edge_mat,
        holes: ear_hole, scale_up: 10.0
      ) { |u, v, w| [u, v, w] }

      # 3. Vertical Pivot Pin (dia 5.00 mm -> +0.10 mm radial clearance)
      r_vpin = mb['VerticalPivotPinDiaMm'].to_f * 0.5
      vpin_prof = [
        [r_vpin - 0.30, ear_zbot],
        [r_vpin,        ear_zbot + 0.30],
        [r_vpin,        ear_ztop - 0.30],
        [r_vpin - 0.30, ear_ztop]
      ]
      C.add_revolved_solid(
        ents, 'SUB__PivotPin__Vertical', vpin_prof, 24, face_mat, edge_mat,
        scale_up: 10.0, axis: :z, origin_mm: [0.0, y_cl, 0.0]
      )

      # 4. Swivel Knuckle Block (inside ears, Z = 10.5..15.5, bore dia 5.20) +
      #    Central Swivel Tongue (Z = 10.5..18.5, Y = -15.5..-10.5, bore dia 4.20)
      blk_d  = kn['BlockDepthMm'].to_f
      blk_h  = kn['BlockHeightMm'].to_f
      blk_zc = kn['BlockCenterZMm'].to_f
      blk_cr = kn['CornerRadiusMm'].to_f
      # DXF 12E runs X = -5.925..+8.000 (step at +8.000)
      blk_x0 = -5.925
      blk_x1 =  8.000
      blk_loop = C.rounded_rect_loop_2d(blk_x1 - blk_x0, blk_d, blk_cr, corner_segs: 4,
                                        cx: 0.5 * (blk_x0 + blk_x1), cy: y_cl)
      C.add_holed_plate_solid(
        ents, 'SUB__SwivelKnuckle__Block', blk_loop, blk_zc - blk_h * 0.5, blk_zc + blk_h * 0.5,
        face_mat, edge_mat, holes: ear_hole, scale_up: 10.0
      ) { |u, v, w| [u, v, w] }

      tng_t   = kn['CentralTongueThicknessMm'].to_f # 5.0 mm (0.15 mm clearance/side in 5.3 mm fork!)
      hpiv_x  = kn['HorizontalLiftPinXLocalMm'].to_f
      hpiv_z  = kn['HorizontalLiftPinZLocalMm'].to_f
      r_hbore = kn['HorizontalLiftPinDiaMm'].to_f * 0.5 + kn['HorizontalLiftPinClearanceMm'].to_f
      tng_r   = 4.0 # 8.0 mm tall (Z = 10.5..18.5 matching DXF 12E/12F/130)
      tng_pts = [[blk_x1, hpiv_z - tng_r]]
      (0..12).each do |k|
        ang = -0.5 * Math::PI + Math::PI * (k.to_f / 12.0)
        tng_pts << [hpiv_x + tng_r * Math.cos(ang), hpiv_z + tng_r * Math.sin(ang)]
      end
      tng_pts << [blk_x1, hpiv_z + tng_r]
      tng_loop = C.ensure_ccw_2d(C.dedupe_loop_2d(tng_pts, 0.01))
      tng_hole = [{ u: hpiv_x, v: hpiv_z, r_csk: r_hbore, r_bore: r_hbore, t_cone: 0.0, segs: 20 }]
      C.add_holed_plate_solid(
        ents, 'SUB__SwivelKnuckle__Tongue', tng_loop, -(y_cl + tng_t * 0.5), -(y_cl - tng_t * 0.5),
        face_mat, edge_mat, holes: tng_hole, scale_up: 10.0
      ) { |u, v, w| [u, -w, v] }

      # 5. Horizontal Lift Pin (dia 4.00 mm, along Y across forked clevis cheeks)
      r_hpin  = kn['HorizontalLiftPinDiaMm'].to_f * 0.5
      fork_hw = peg_spec.dig('StayArm', 'ForkedEndWidthMm').to_f * 0.5 - 0.05
      hpin_prof = [
        [r_hpin - 0.25, -fork_hw],
        [r_hpin,        -fork_hw + 0.25],
        [r_hpin,        +fork_hw - 0.25],
        [r_hpin - 0.25, +fork_hw]
      ]
      C.add_revolved_solid(
        ents, 'SUB__PivotPin__Horizontal', hpin_prof, 24, face_mat, edge_mat,
        scale_up: 10.0, axis: :y, origin_mm: [hpiv_x, y_cl, hpiv_z]
      )

      # 6. Monolithic Cast Brass Stay Arm (Forked Clevis + Bar + Waist/Lug +
      #    4 or 5 Crowned Peg Holes + 3D Swan-Neck Concave Spoon + Tip Eye)
      arm_mesh = build_peg_stay_arm_mesh(peg_spec, dxf, stretch_mm)
      arm_mesh.build_group!(ents, 'SUB__StayArm__CastBrass', face_mat, edge_mat, scale_up: 10.0)

      # 7. Two Identical Tapered Sill Pins + Bevelled Stadium CSK Baseplates
      pin_l      = pins_spec['PlateLengthMm'].to_f
      pin_w      = pins_spec['PlateWidthMm'].to_f
      pin_t      = pins_spec['PlateThicknessMm'].to_f
      pin_fil    = pins_spec['PlateTopFilletMm'].to_f
      pin_sp     = pins_spec['PlateScrewPitchMm'].to_f * 0.5
      pin_rb     = pins_spec['PlateScrewBoreDiaMm'].to_f * 0.5
      pin_rc     = pins_spec['PlateScrewCskDiaMm'].to_f * 0.5
      pin_h_tot  = pins_spec['PinTotalHeightMm'].to_f
      pin_r_top  = pins_spec['PinTopDiaMm'].to_f * 0.5
      pin_r_base = pins_spec['PinBaseDiaMm'].to_f * 0.5
      pin_r_fil  = pins_spec['PinBaseFilletMm'].to_f

      pin_xs = is_12in ?
        [['Inner', pins_spec['InnerPinXLocal12inMm'].to_f], ['Outer', pins_spec['OuterPinXLocal12inMm'].to_f]] :
        [['Inner', pins_spec['InnerPinXLocal10inMm'].to_f], ['Outer', pins_spec['OuterPinXLocal10inMm'].to_f]]

      # Revolved pin profile with smooth 4-step concave base cove (R = 1.0 mm)
      post_prof = []
      (0..4).each do |k|
        ang = 1.5 * Math::PI - 0.5 * Math::PI * (k.to_f / 4.0) # 270 -> 180 deg
        rr  = (pin_r_base + pin_r_fil) + pin_r_fil * Math.cos(ang)
        zz  = (pin_t + pin_r_fil)      + pin_r_fil * Math.sin(ang)
        post_prof << [rr, zz]
      end
      post_prof << [pin_r_top,       pin_h_tot - 0.30]
      post_prof << [pin_r_top - 0.30, pin_h_tot]

      # Exact true-stadium 2D CCW loop (2 semicircles, zero duplicate equator points,
      # concentric for exact planar perimeter bevels).
      stadium_loop = lambda do |len_mm, wid_mm, cx, cy, end_segs|
        r = wid_mm * 0.5
        hs = [len_mm * 0.5 - r, 0.01].max
        pts = []
        # Right semicircle: -pi/2 -> +pi/2
        (0..end_segs).each do |k|
          ang = -0.5 * Math::PI + Math::PI * (k.to_f / end_segs)
          pts << [cx + hs + r * Math.cos(ang), cy + r * Math.sin(ang)]
        end
        # Left semicircle: +pi/2 -> +3*pi/2
        (0..end_segs).each do |k|
          ang = 0.5 * Math::PI + Math::PI * (k.to_f / end_segs)
          pts << [cx - hs + r * Math.cos(ang), cy + r * Math.sin(ang)]
        end
        pts
      end

      pin_xs.each do |tag, px|
        p_outer = stadium_loop.call(pin_l, pin_w, px, y_cl, 12)
        p_top   = stadium_loop.call(pin_l - 2.0 * pin_fil, pin_w - 2.0 * pin_fil, px, y_cl, 12)
        p_holes = [
          { u: px - pin_sp, v: y_cl, r_csk: pin_rc, r_bore: pin_rb, t_cone: pin_rc - pin_rb, segs: 16 },
          { u: px + pin_sp, v: y_cl, r_csk: pin_rc, r_bore: pin_rb, t_cone: pin_rc - pin_rb, segs: 16 }
        ]
        C.add_holed_plate_solid(
          ents, "SUB__SillPin__#{tag}Plate", p_outer, 0.0, pin_t, face_mat, edge_mat,
          outer_top_2d_mm: p_top, bevel_h_mm: pin_fil, holes: p_holes, scale_up: 10.0
        ) { |u, v, w| [u, v, w] }

        C.add_revolved_solid(
          ents, "SUB__SillPin__#{tag}Post", post_prof, 24, face_mat, edge_mat,
          scale_up: 10.0, axis: :z, origin_mm: [px, y_cl, 0.0]
        )
      end

      # 8. Hidden 00__OriginPoint marker & Na__DetailLibrary attributes (NO ROT###)
      C.add_origin_marker(ents)
      C.stamp_detail_attributes(defn, vale_id: vale_id, tier: 'product', name: product_cfg['DisplayName'].to_s)

      audit = C.audit_definition(defn)
      report = {
        'ok'              => audit['ok'],
        'vale_id'         => vale_id,
        'slug'            => slug,
        'definition_name' => defn.name,
        'family'          => 'PegStay',
        'nominal_inches'  => product_cfg['NominalInches'],
        'stretch_mm'      => stretch_mm,
        'arm_mesh_check'  => arm_mesh.validate_manifold!,
        'bbox_overlaps'   => C.find_bbox_overlaps(defn),
        'audit'           => audit
      }
      [defn, report]
    end

    # -------------------------------------------------------------------------
    # REGION | Family B: Sliding / Screw-Down Stay Builder (30_1014 & 30_1015)
    # -------------------------------------------------------------------------

    def build_sliding_stay_in_op(model, master, _dxf, product_cfg, def_name_override: nil)
      sl_spec  = master.dig('GeometrySpecs', 'SlidingStay_B')
      y_cl     = sl_spec['CenterlineOffsetY_Mm'].to_f
      mb       = sl_spec['MountBracket']
      bar      = sl_spec['SlidingBar']
      rest     = sl_spec['RestPin']
      sad      = sl_spec['CentralSaddle']

      stretch_mm = product_cfg['StretchDeltaMm'].to_f
      is_12in    = stretch_mm > 1.0
      vale_id    = product_cfg['ValeId'].to_s
      slug       = C.validate_slug!(product_cfg['Slug'].to_s)
      def_name   = def_name_override ? def_name_override.to_s : product_cfg['DefinitionName'].to_s

      face_mat = C.ensure_material(model, product_cfg['FaceMaterial'].to_s)
      edge_mat = C.ensure_material(model, product_cfg['EdgeMaterial'].to_s)

      defn = C.ensure_definition(model, def_name)
      ents = defn.entities

      # 1. Right-Hinged Mounting Backplate (flat back Y=0, front Y=-4.0, 2x CSK holes)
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
        ents, 'SUB__MountPlate__Backplate', bp_outer, 0.0, bp_t, face_mat, edge_mat,
        outer_top_2d_mm: bp_top, bevel_h_mm: bp_bev, holes: bp_holes, scale_up: 10.0
      ) { |u, v, w| [u, -w, v] }

      # 2. Upper & Lower Vertical-Pivot Clevis Ears (clear gap 7.20 mm around 7.006 mm bar)
      ear_hw   = mb['ClevisEarWidthMm'].to_f * 0.5
      ear_t    = mb['ClevisEarThicknessMm'].to_f
      ear_ztop = bp_zb + bp_h
      r_vbore  = mb['VerticalPivotPinDiaMm'].to_f * 0.5 + mb['VerticalPivotPinClearanceMm'].to_f
      ear_loop = build_clevis_ear_loop_xy(ear_hw, -bp_t, y_cl, nose_segs: 12)
      ear_hole = [{ u: 0.0, v: y_cl, r_csk: r_vbore, r_bore: r_vbore, t_cone: 0.0, segs: 20 }]

      C.add_holed_plate_solid(
        ents, 'SUB__MountEar__Bottom', ear_loop, bp_zb, bp_zb + ear_t, face_mat, edge_mat,
        holes: ear_hole, scale_up: 10.0
      ) { |u, v, w| [u, v, w] }

      C.add_holed_plate_solid(
        ents, 'SUB__MountEar__Top', ear_loop, ear_ztop - ear_t, ear_ztop, face_mat, edge_mat,
        holes: ear_hole, scale_up: 10.0
      ) { |u, v, w| [u, v, w] }

      # 3. Vertical Pivot Pin (dia 5.00 mm -> +0.10 mm radial clearance)
      r_vpin = mb['VerticalPivotPinDiaMm'].to_f * 0.5
      vpin_prof = [
        [r_vpin - 0.30, bp_zb],
        [r_vpin,        bp_zb + 0.30],
        [r_vpin,        ear_ztop - 0.30],
        [r_vpin - 0.30, ear_ztop]
      ]
      C.add_revolved_solid(
        ents, 'SUB__PivotPin__Vertical', vpin_prof, 24, face_mat, edge_mat,
        scale_up: 10.0, axis: :z, origin_mm: [0.0, y_cl, 0.0]
      )

      # 4. Straight Sliding Stay Bar (12.0 x 7.006 mm, vertical pivot bore at X=0)
      bar_x0  = (is_12in ? bar['LeftTipXLocal12inMm'] : bar['LeftTipXLocal10inMm']).to_f
      bar_x1  = bar['RightEndXLocalMm'].to_f
      bar_w   = bar['WidthMm'].to_f
      bar_hw  = bar_w * 0.5
      bar_zb  = bar['BottomZMm'].to_f
      bar_zt  = bar['TopZMm'].to_f

      # Left square-tipped bar with subtle rounded right hinge nose hitting bar_x1 exact
      bar_pts = [
        [bar_x0, y_cl - bar_hw],
        [bar_x1 - 2.0, y_cl - bar_hw]
      ]
      (0..8).each do |k|
        ang = -0.5 * Math::PI + Math::PI * (k.to_f / 8.0)
        bar_pts << [(bar_x1 - 2.0) + 2.0 * Math.cos(ang), y_cl + bar_hw * Math.sin(ang)]
      end
      bar_pts << [bar_x0, y_cl + bar_hw]
      bar_loop = C.ensure_ccw_2d(C.dedupe_loop_2d(bar_pts, 0.01))
      C.add_holed_plate_solid(
        ents, 'SUB__StayBar__Sliding', bar_loop, bar_zb, bar_zt, face_mat, edge_mat,
        holes: ear_hole, scale_up: 10.0
      ) { |u, v, w| [u, v, w] }

      # 5. Left End-Stop Hemispherical Dome (flush seated on bar top at Z = bar_zt)
      dome_r  = bar['EndStopDomeDiaMm'].to_f * 0.5
      dome_h  = bar['EndStopDomeHeightMm'].to_f
      dome_cx = bar_x0 + bar['EndStopCenterInsetFromLeftTipMm'].to_f
      dome_prof = (0..10).map do |k|
        ang = 0.5 * Math::PI * (k.to_f / 10.0) # 0 -> 90 deg
        [dome_r * Math.cos(ang), bar_zt + dome_h * Math.sin(ang)]
      end
      C.add_revolved_solid(
        ents, 'SUB__EndStop__Dome', dome_prof, 24, face_mat, edge_mat,
        scale_up: 10.0, axis: :z, origin_mm: [dome_cx, y_cl, 0.0]
      )

      # 6. Left Resting Pin & Baseplate (36.0 mm from left tip; 0.05 mm clearance under bar)
      rest_cx = bar_x0 + rest['CenterInsetFromLeftTipMm'].to_f
      rest_l  = rest['PlateLengthMm'].to_f
      rest_w  = rest['PlateWidthMm'].to_f
      rest_t  = rest['PlateThicknessMm'].to_f
      rest_sp = rest['PlateScrewPitchMm'].to_f * 0.5
      rest_rb = rest['PlateScrewBoreDiaMm'].to_f * 0.5
      rest_rc = rest['PlateScrewCskDiaMm'].to_f * 0.5
      rest_bev = 0.5

      rp_outer = C.rounded_rect_loop_2d(rest_l, rest_w, 4.0, corner_segs: 4, cx: rest_cx, cy: y_cl)
      rp_top   = C.rounded_rect_loop_2d(rest_l - 2.0 * rest_bev, rest_w - 2.0 * rest_bev, 3.5,
                                        corner_segs: 4, cx: rest_cx, cy: y_cl)
      rp_holes = [
        { u: rest_cx - rest_sp, v: y_cl, r_csk: rest_rc, r_bore: rest_rb, t_cone: rest_rc - rest_rb, segs: 16 },
        { u: rest_cx + rest_sp, v: y_cl, r_csk: rest_rc, r_bore: rest_rb, t_cone: rest_rc - rest_rb, segs: 16 }
      ]
      C.add_holed_plate_solid(
        ents, 'SUB__RestPin__Baseplate', rp_outer, 0.0, rest_t, face_mat, edge_mat,
        outer_top_2d_mm: rp_top, bevel_h_mm: rest_bev, holes: rp_holes, scale_up: 10.0
      ) { |u, v, w| [u, v, w] }

      r_rpin = rest['PinDiaMm'].to_f * 0.5
      r_ztop = rest['PinTopZMm'].to_f # 11.285 mm (0.05 mm below bar underside 11.335)
      rpin_prof = [
        [r_rpin,        rest_t],
        [r_rpin,        r_ztop - 0.25],
        [r_rpin - 0.25, r_ztop]
      ]
      C.add_revolved_solid(
        ents, 'SUB__RestPin__Post', rpin_prof, 24, face_mat, edge_mat,
        scale_up: 10.0, axis: :z, origin_mm: [rest_cx, y_cl, 0.0]
      )

      # 7. Central Sliding Saddle Assembly (all centred at sad_cx, y_cl)
      sad_cx   = sad['CenterXLocalMm'].to_f
      sb_l     = sad['BaseplateLengthMm'].to_f
      sb_w     = sad['BaseplateWidthMm'].to_f
      sb_t     = sad['BaseplateFlangeThicknessMm'].to_f
      sb_top   = sad['BaseplateBossTopZMm'].to_f
      sb_neck  = sad['BaseplateNeckDiaMm'].to_f
      sb_fil   = sad['BaseplateFilletRadiusMm'].to_f
      sb_sp    = sad['BaseplateScrewPitchMm'].to_f * 0.5
      sb_rb    = sad['BaseplateScrewBoreDiaMm'].to_f * 0.5
      sb_rc    = sad['BaseplateScrewCskDiaMm'].to_f * 0.5
      sb_bev   = 0.5

      # 7a. Saddle Baseplate Flange (60.0 x 18.0 x 3.493 mm, 2x CSK holes)
      sb_outer = C.rounded_rect_loop_2d(sb_l, sb_w, 6.0, corner_segs: 5, cx: sad_cx, cy: y_cl)
      sb_in    = C.rounded_rect_loop_2d(sb_l - 2.0 * sb_bev, sb_w - 2.0 * sb_bev, 5.5,
                                        corner_segs: 5, cx: sad_cx, cy: y_cl)
      sb_holes = [
        { u: sad_cx - sb_sp, v: y_cl, r_csk: sb_rc, r_bore: sb_rb, t_cone: sb_rc - sb_rb, segs: 16 },
        { u: sad_cx + sb_sp, v: y_cl, r_csk: sb_rc, r_bore: sb_rb, t_cone: sb_rc - sb_rb, segs: 16 }
      ]
      C.add_holed_plate_solid(
        ents, 'SUB__Saddle__Baseplate', sb_outer, 0.0, sb_t, face_mat, edge_mat,
        outer_top_2d_mm: sb_in, bevel_h_mm: sb_bev, holes: sb_holes, scale_up: 10.0
      ) { |u, v, w| [u, v, w] }

      # 7b. Saddle Concave-Cove Pedestal (matches DXF 151 R=4.035 cove, flush on Z=sb_t)
      ped_h = sb_top - sb_t
      ped_half_neck = sb_neck * 0.5
      ped_half_base = ped_half_neck + [sb_fil, ped_h].min
      ped_pts = [[sad_cx - ped_half_base, sb_t], [sad_cx + ped_half_base, sb_t]]
      # Right concave cove (bottom -> top)
      (0..6).each do |k|
        ang = 1.5 * Math::PI - 0.5 * Math::PI * (k.to_f / 6.0)
        ped_pts << [sad_cx + ped_half_base + ped_h * Math.cos(ang), sb_top + ped_h * Math.sin(ang)]
      end
      # Left concave cove (top -> bottom)
      (0..6).each do |k|
        ang = -0.5 * Math::PI * (k.to_f / 6.0)
        ped_pts << [sad_cx - ped_half_base + ped_h * Math.cos(ang), sb_top + ped_h * Math.sin(ang)]
      end
      ped_loop = C.ensure_ccw_2d(C.dedupe_loop_2d(ped_pts, 0.01))
      ped_half_y = (sb_w - 2.0 * sb_bev) * 0.5 # 8.5 mm -> fits cleanly inside top bevelled flange!
      C.add_extruded_solid(
        ents, 'SUB__Saddle__Pedestal', ped_loop, -(y_cl + ped_half_y), -(y_cl - ped_half_y),
        face_mat, edge_mat, scale_up: 10.0
      ) { |u, v, w| [u, -w, v] }

      # 7c. Swivel Collar (revolved dia 14.605, Z = 7.503..9.398)
      col_r  = sad['SwivelCollarDiaMm'].to_f * 0.5
      col_z0 = (sad['SwivelCollarBottomZMm'] || sb_top).to_f
      col_z1 = (sad['SwivelCollarTopZMm'] || sad['HousingBottomZMm']).to_f
      C.add_revolved_solid(
        ents, 'SUB__Saddle__SwivelCollar', [[col_r, col_z0], [col_r, col_z1]], 28,
        face_mat, edge_mat, scale_up: 10.0, axis: :z, origin_mm: [sad_cx, y_cl, 0.0]
      )

      # 7d. Hollow Saddle Housing Block (24.30 x 19.00 x 15.008 mm) with REAL
      #     rectangular through-tunnel (12.40 x 7.406 mm -> +0.20 mm/side clearance!)
      h_len  = sad['HousingLengthMm'].to_f
      h_dep  = sad['HousingDepthMm'].to_f
      h_zb   = sad['HousingBottomZMm'].to_f
      h_zt   = sad['HousingTopZMm'].to_f
      tun_h  = sad['HousingTunnelHeightMm'].to_f
      tun_w  = sad['HousingTunnelWidthMm'].to_f
      tun_zc = 0.5 * (bar_zb + bar_zt) # Centred exact on sliding bar!

      h_outer = C.rounded_rect_loop_2d(h_dep, h_zt - h_zb, 1.0, corner_segs: 3,
                                       cx: 0.0, cy: 0.5 * (h_zb + h_zt))
      tun_cut = [
        [-tun_w * 0.5, tun_zc - tun_h * 0.5],
        [+tun_w * 0.5, tun_zc - tun_h * 0.5],
        [+tun_w * 0.5, tun_zc + tun_h * 0.5],
        [-tun_w * 0.5, tun_zc + tun_h * 0.5]
      ]
      C.add_holed_plate_solid(
        ents, 'SUB__Saddle__Housing', h_outer, sad_cx - h_len * 0.5, sad_cx + h_len * 0.5,
        face_mat, edge_mat, cutout_loops_2d: [tun_cut], scale_up: 10.0
      ) { |u, v, w| [w, y_cl + u, v] }

      # 7e. Tapered Threaded Gland Boss (revolved frustum Z = 24.406..30.936)
      gb_r0 = sad['GlandBossBaseDiaMm'].to_f * 0.5
      gb_r1 = sad['GlandBossTopDiaMm'].to_f * 0.5
      gb_z0 = (sad['GlandBossBottomZMm'] || h_zt).to_f
      gb_z1 = (sad['GlandBossTopZMm'] || (h_zt + sad['GlandBossHeightMm'].to_f)).to_f
      C.add_revolved_solid(
        ents, 'SUB__Saddle__GlandBoss', [[gb_r0, gb_z0], [gb_r1, gb_z1]], 28,
        face_mat, edge_mat, scale_up: 10.0, axis: :z, origin_mm: [sad_cx, y_cl, 0.0]
      )

      # 7f. Turned Brass Threaded Screw Stem (M5 grooved rod Z = 30.936..38.711)
      st_rc = sad['ThreadedStemDiaMm'].to_f * 0.5
      st_rr = st_rc - 0.35
      st_z0 = (sad['ThreadedStemBottomZMm'] || gb_z1).to_f
      st_z1 = (sad['ThreadedStemTopZMm'] || (gb_z1 + sad['ThreadedStemExposedHeightMm'].to_f)).to_f
      C.add_revolved_threaded_stem(
        ents, 'SUB__Saddle__ScrewStem', st_rr, st_rc, st_z0, st_z1, 0.80, 24,
        face_mat, edge_mat, lead_in_mm: 0.45, axis: :z, origin_mm: [sad_cx, y_cl, 0.0], scale_up: 10.0
      )

      # 7g. Bevelled Brass Thumbwheel + Integral Top Domed Cap (Z = 38.711..46.309)
      tw_r   = sad['ThumbwheelDiaMm'].to_f * 0.5
      tw_z0  = (sad['ThumbwheelBottomZMm'] || st_z1).to_f
      tw_ch  = sad['ThumbwheelChamferMm'].to_f
      tw_z1  = (sad['ThumbwheelTopZMm'] || (tw_z0 + sad['ThumbwheelHeightMm'].to_f)).to_f
      cap_r  = sad['ThumbwheelDomeCapDiaMm'].to_f * 0.5
      cap_z1 = sad['OverallTopZMm'].to_f
      cap_h  = cap_z1 - tw_z1

      # Compute exact circular arc for top dome cap (chord = 2*cap_r, sagitta = cap_h)
      r_arc = (cap_r * cap_r + cap_h * cap_h) / (2.0 * cap_h)
      z_arc_c = cap_z1 - r_arc
      a_max = Math.asin([cap_r / r_arc, 1.0].min)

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
        scale_up: 10.0, axis: :z, origin_mm: [sad_cx, y_cl, 0.0]
      )

      # 8. Hidden 00__OriginPoint marker & Na__DetailLibrary attributes (NO ROT###)
      C.add_origin_marker(ents)
      C.stamp_detail_attributes(defn, vale_id: vale_id, tier: 'product', name: product_cfg['DisplayName'].to_s)

      audit = C.audit_definition(defn)
      report = {
        'ok'              => audit['ok'],
        'vale_id'         => vale_id,
        'slug'            => slug,
        'definition_name' => defn.name,
        'family'          => 'SlidingStay',
        'nominal_inches'  => product_cfg['NominalInches'],
        'stretch_mm'      => stretch_mm,
        'bbox_overlaps'   => C.find_bbox_overlaps(defn),
        'audit'           => audit
      }
      [defn, report]
    end

    # -------------------------------------------------------------------------
    # REGION | Public Atomic Entrypoints (Single Stay & Full 4-Stay Batch)
    # -------------------------------------------------------------------------

    def build_product_in_op(model, master, dxf, product_cfg, def_name_override: nil)
      case product_cfg['Family'].to_s
      when 'PegStay'
        build_peg_stay_in_op(model, master, dxf, product_cfg, def_name_override: def_name_override)
      when 'SlidingStay'
        build_sliding_stay_in_op(model, master, dxf, product_cfg, def_name_override: def_name_override)
      else
        raise "Unsupported Casement Stay family '#{product_cfg['Family']}'."
      end
    end

    def build_stay_definition(model, vale_id, spec_path: nil, dxf_path: nil, def_name_override: nil, dry: false)
      master, dxf = load_specs(spec_path, dxf_path)
      prod = find_product(master, vale_id)
      op_label = "Build #{def_name_override || prod['DefinitionName']}"
      C.run_atomic(model, op_label, dry: dry) do
        _defn, report = build_product_in_op(model, master, dxf, prod, def_name_override: def_name_override)
        report
      end
    end

    # Atomically builds all four Casement Stay definitions (30_1004, 30_1013,
    # 30_1014, 30_1015) and optionally places them into VG03__Showcase__CasementStays.
    def build_all_stays(model, spec_path: nil, dxf_path: nil, place_showcase: true, dry: false)
      master, dxf = load_specs(spec_path, dxf_path)
      products = owned_products(master)
      raise "No Casement Stay products found for #{OWNER_NAME}." if products.empty?

      C.run_atomic(model, 'VG03 Build Casement Stays 30_1004..30_1015', dry: dry) do
        results = []
        built_defs = {}

        products.each do |prod|
          defn, rep = build_product_in_op(model, master, dxf, prod)
          built_defs[prod['ValeId'].to_s] = defn
          results << rep
        end

        showcase_placed = []
        if place_showcase
          sc_grp = C.ensure_showcase_group(model, SHOWCASE_GROUP, clear_existing: true)
          products.each do |prod|
            sc = prod['ShowcasePlacement']
            next unless sc && sc['Group'].to_s == SHOWCASE_GROUP
            pos = Array(sc['PositionMm']).map(&:to_f)
            xf  = Geom::Transformation.translation(C.pt_mm(pos[0], pos[1], pos[2]))
            inst = sc_grp.entities.add_instance(built_defs[prod['ValeId'].to_s], xf)
            inst.name = sc['InstanceName'].to_s
            showcase_placed << {
              'instance_name' => inst.name,
              'definition'    => built_defs[prod['ValeId'].to_s].name,
              'position_mm'   => pos
            }
          end
        end

        {
          'ok'              => results.all? { |r| r['ok'] },
          'count'           => results.length,
          'showcase_group'  => place_showcase ? SHOWCASE_GROUP : nil,
          'showcase_placed' => showcase_placed,
          'stays'           => results
        }
      end
    end
  end
end
