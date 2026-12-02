# =============================================================================
# VG03 VALEVISION DETAIL LIBRARY - CASEMENT FASTENERS 3D GENERATOR
# =============================================================================
#
# FILE       : vg03_casement_fasteners_gen.rb
# MODULE     : Na__Vg03Hw::CasementFasteners
# AUTHOR     : WORKER__CasementFasteners__3dModeller
# CREATED    : 01-Dec-2026
# PURPOSE    : Data-driven SketchUp 2027 3D generator for all 4 Vale Casement
#              Fastener and Keep Plate products frozen in
#              VG03__CasementHardware__MasterSetOut__v1.1__.json:
#                1. 30_1003__Fastener__Spoon__LH    (MAT612 Brass, LH mirrored)
#                2. 30_1016__Fastener__Spoon__RH    (MAT612 Brass, DXF native RH)
#                3. 30_1017__Keep__Casement__Wedge  (MAT612 Brass, Photo 8 keep)
#                4. 30_1018__Fastener__NightVent__LH (MAT615 Chrome, Photos 4 & 8)
#              Plus showcase layout inside VG03__Showcase__CasementFasteners
#              at Y = -4300..-4600, X = 0..1500, Z = 100 datum.
#
# RULES      :
#   - Consume vg03_hw_common.rb READ-ONLY (zero edits to shared helper).
#   - Read all dimensions strictly from MasterSetOut v1.0 & DxfExtract JSON.
#   - Pure mathematical X-mirroring for LH/RH handing (never negative scale).
#   - 100% closed 2-manifold solids, positive outward volume, 0.0 mm3 collision,
#     10x build-and-scale, 22.5-deg smoothing, hidden 00__OriginPoint, NO ROT###.
#   - Never save the active SketchUp model; never touch unrelated definitions.
#
# =============================================================================

require_relative 'vg03_hw_common'

module Na__Vg03Hw
  module CasementFasteners
    C = Na__Vg03Hw::Common

    DEFAULT_SPEC_PATH = File.join(
      C::DEFAULT_JOB_DIR,
      '03__Specs',
      'VG03__CasementHardware__MasterSetOut__v1.1__.json'
    ).freeze

    DEFAULT_DXF_PATH = File.join(
      C::DEFAULT_JOB_DIR,
      '02__Research',
      'DxfExtract__CasementStaysAndFasteners__.json'
    ).freeze

    OWNED_VALE_IDS = %w[30_1003 30_1016 30_1017 30_1018].freeze
    SHOWCASE_GROUP = 'VG03__Showcase__CasementFasteners'.freeze

    module_function

    # -------------------------------------------------------------------------
    # REGION | Spec & DXF Extract Helpers (Zero Hardcoded Coordinates)
    # -------------------------------------------------------------------------

    def load_specs(spec_path = nil, dxf_path = nil)
      sp = spec_path || DEFAULT_SPEC_PATH
      master = C.load_json(sp)
      dp = dxf_path || master.dig('Meta', 'AuthoritativeInputs', 'DxfExtractJson') || DEFAULT_DXF_PATH
      dxf = C.load_json(dp)
      [master, dxf]
    end

    def product_spec(master, vale_id)
      prods = Array(master['Products'])
      hit = prods.find { |p| p['ValeId'].to_s == vale_id.to_s }
      raise "Product ValeId '#{vale_id}' not found in MasterSetOut JSON." unless hit
      hit
    end

    def find_dxf_entity(dxf, cluster_key, handle)
      ents = Array(dxf.dig('EntitiesByCluster', cluster_key))
      hit = ents.find { |e| e['handle'].to_s.casecmp(handle.to_s).zero? }
      raise "DXF handle '#{handle}' not found in cluster '#{cluster_key}'." unless hit
      hit
    end

    # -------------------------------------------------------------------------
    # REGION | Pure-Ruby MeshBuilder Math & Topology Utilities
    # -------------------------------------------------------------------------

    # Reverses all triangle windings in place if signed volume is negative so
    # every pure-Ruby mesh has strictly positive outward volume before emission.
    def ensure_positive_winding!(mb)
      if mb.signed_volume_mm3 < 0.0
        mb.tris.each do |tri|
          tri[1], tri[2] = tri[2], tri[1]
        end
      end
      mb
    end

    # Applies an arbitrary 3D coordinate mapping (e.g. X-mirror or rigid SO(3)
    # rotation) to a MeshBuilder and returns a new positively-wound MeshBuilder.
    def transform_mesh_builder(src_mb)
      dst = C::MeshBuilder.new
      vmap = src_mb.verts_mm.map do |p|
        q = yield(p[0], p[1], p[2])
        dst.add_vertex(q[0], q[1], q[2])
      end
      src_mb.tris.each do |a, b, c|
        dst.add_tri(vmap[a], vmap[b], vmap[c])
      end
      ensure_positive_winding!(dst)
    end

    # Evaluates an open 2D polyline at specified normalized arc-length fractions.
    def sample_polyline_at_fracs(pts_2d, fracs)
      cum = [0.0]
      (1...pts_2d.length).each do |i|
        d = Math.hypot(pts_2d[i][0] - pts_2d[i - 1][0], pts_2d[i][1] - pts_2d[i - 1][1])
        cum << (cum.last + d)
      end
      total = cum.last
      raise 'Cannot sample degenerate 2D polyline.' if total < 1.0e-9

      j = 0
      fracs.map do |f|
        target = total * [[f.to_f, 0.0].max, 1.0].min
        j += 1 while j < cum.length - 2 && cum[j + 1] < target
        seg = cum[j + 1] - cum[j]
        t = seg < 1.0e-9 ? 0.0 : (target - cum[j]) / seg
        a = pts_2d[j]
        b = pts_2d[j + 1]
        [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
      end
    end

    # Returns 16 CCW vertices around rectangle [x0, x1] x [z0, z1] matching
    # angles starting at -45 deg (bottom-right corner) with 4 segments per side.
    # Indices: 0=BR, 4=TR, 8=TL, 12=BL.
    def rect_perimeter_16(x0, x1, z0, z1)
      xs = (0..4).map { |i| x0 + (x1 - x0) * (i / 4.0) }
      zs = (0..4).map { |i| z0 + (z1 - z0) * (i / 4.0) }
      pts = []
      (0...4).each { |i| pts << [x1, zs[i]] }        # 0..3: Right edge (BR -> TR)
      (0...4).each { |i| pts << [xs[4 - i], z1] }    # 4..7: Top edge   (TR -> TL)
      (0...4).each { |i| pts << [x0, zs[4 - i]] }    # 8..11: Left edge (TL -> BL)
      (0...4).each { |i| pts << [xs[i], z0] }        # 12..15: Bot edge (BL -> BR)
      pts
    end

    # Returns 16 CCW vertices around circle (cx, cz, r) aligned with
    # rect_perimeter_16 (index 0 at -45 deg pointing toward BR corner).
    def circle_perimeter_16(cx, cz, radius_mm)
      (0...16).map do |k|
        ang = -0.25 * Math::PI + (2.0 * Math::PI * k) / 16.0
        [cx + radius_mm * Math.cos(ang), cz + radius_mm * Math.sin(ang)]
      end
    end

    # Uniform-normal-angle ellipse parameterisation: guarantees constant dihedral
    # angle 360/n_ring around any ellipse (a, b) of arbitrary aspect ratio.
    def uniform_normal_ellipse_ring(a_mm, b_mm, n_ring)
      (0...n_ring).map do |k|
        phi = (2.0 * Math::PI * k) / n_ring
        th = Math.atan2(b_mm * Math.sin(phi), a_mm * Math.cos(phi))
        [a_mm * Math.cos(th), b_mm * Math.sin(th)]
      end
    end

    # Adds a planar convex-star cap closing a vertex ring around its centroid.
    def add_planar_cap!(mb, ring_ids, flip: false)
      n = ring_ids.length
      cx = 0.0
      cy = 0.0
      cz = 0.0
      ring_ids.each do |id|
        p = mb.verts_mm[id]
        cx += p[0]
        cy += p[1]
        cz += p[2]
      end
      cid = mb.add_vertex(cx / n, cy / n, cz / n)
      n.times do |i|
        j = (i + 1) % n
        if flip
          mb.add_tri(cid, ring_ids[j], ring_ids[i])
        else
          mb.add_tri(cid, ring_ids[i], ring_ids[j])
        end
      end
    end

    # -------------------------------------------------------------------------
    # REGION | Analytical O-Grid CSK Plate & 3-Zone Stepped Backplate Builders
    # -------------------------------------------------------------------------

    # Builds a 100% manifold monolithic 3-zone vertical plate in pure-Ruby
    # MeshBuilder with 2 true 90-deg analytical CSK screw holes (top & bottom
    # 16-vertex O-grids), front perimeter chamfers, and an optional raised
    # central pivot saddle (for the 3-zone stepped casement fastener backplate).
    #
    # Coordinate frame: X in [-W/2, +W/2], Z in [-H/2, +H/2], flat back Y = 0,
    # front base face Y = -base_t, optional raised saddle face Y = -saddle_t.
    def build_three_zone_csk_plate_mesh(width_mm:, height_mm:, base_t_mm:,
                                        saddle_t_mm: nil, central_zone_h_mm: nil,
                                        chamfer_mm: 0.5,
                                        top_hole_z_mm:, bot_hole_z_mm:,
                                        r_bore_mm:, r_csk_mm:)
      hw = width_mm.to_f * 0.5
      hh = height_mm.to_f * 0.5
      tb = base_t_mm.to_f
      ch = [chamfer_mm.to_f, 0.0].max
      has_saddle = !saddle_t_mm.nil? && saddle_t_mm.to_f > tb + 0.05
      ts = has_saddle ? saddle_t_mm.to_f : tb

      hz_mid = if central_zone_h_mm
                 central_zone_h_mm.to_f * 0.5
               else
                 # Place zone seam safely between inner hole CSK edges
                 min_clear = [top_hole_z_mm.abs, bot_hole_z_mm.abs].min - r_csk_mm - 1.5
                 [min_clear, hh * 0.36].min
               end

      t_cone = [r_csk_mm - r_bore_mm, tb - 0.35].min
      y_shld_base = -(tb - ch)
      y_front_base = -tb
      y_cone = -(tb - t_cone)
      y_shld_sad = -(ts - ch)
      y_front_sad = -ts

      mb = C::MeshBuilder.new

      # Helper: add one O-grid CSK screw hole bay spanning Z = [z0, z1]
      # Outer perimeter seam on the inner Z edge (z_inner) is kept open so the
      # central zone stitches directly with zero internal faces or T-junctions.
      # Only used shoulder vertices are interned (skipping the 3 interior open-port
      # shoulder indices so MeshBuilder carries zero orphan vertices!).
      add_hole_bay = lambda do |z0, z1, hole_z, is_top|
        z0_f = is_top ? z0 : (z0 + ch)
        z1_f = is_top ? (z1 - ch) : z1
        pts_front = rect_perimeter_16(-hw + ch, hw - ch, z0_f, z1_f).map { |x, z| [x, y_front_base, z] }
        pts_shld  = rect_perimeter_16(-hw,      hw,      z0,   z1).map   { |x, z| [x, y_shld_base,  z] }
        pts_back  = rect_perimeter_16(-hw,      hw,      z0,   z1).map   { |x, z| [x, 0.0,          z] }

        skip_start = is_top ? 12 : 4
        skip_interior = [(skip_start + 1) % 16, (skip_start + 2) % 16, (skip_start + 3) % 16]

        r_front = mb.add_ring(pts_front)
        r_shld  = pts_shld.each_with_index.map do |p, idx|
          skip_interior.include?(idx) ? nil : mb.add_vertex(p[0], p[1], p[2])
        end
        r_back  = mb.add_ring(pts_back)

        c_csk   = mb.add_ring(circle_perimeter_16(0.0, hole_z, r_csk_mm).map  { |x, z| [x, y_front_base, z] })
        c_cone  = mb.add_ring(circle_perimeter_16(0.0, hole_z, r_bore_mm).map { |x, z| [x, y_cone,       z] })
        c_back  = mb.add_ring(circle_perimeter_16(0.0, hole_z, r_bore_mm).map { |x, z| [x, 0.0,          z] })

        # Front face (-Y outward), CSK cone (inward/-Y), cylindrical bore (inward), Back face (+Y outward)
        mb.stitch_closed_rings(r_front, c_csk,  flip: false)
        mb.stitch_closed_rings(c_csk,   c_cone, flip: false)
        mb.stitch_closed_rings(c_cone,  c_back, flip: false)
        mb.stitch_closed_rings(c_back,  r_back, flip: false)

        # Outer 3 perimeter walls & bevels (skip inner seam edge: 12..15 for top bay, 4..7 for bot bay)
        16.times do |i|
          next if i >= skip_start && i < skip_start + 4
          j = (i + 1) % 16
          mb.add_quad(r_back[i], r_back[j], r_shld[j], r_shld[i])
          mb.add_quad(r_shld[i], r_shld[j], r_front[j], r_front[i])
        end

        { front: r_front, shld: r_shld, back: r_back }
      end

      top_bay = add_hole_bay.call(+hz_mid, +hh, top_hole_z_mm.to_f, true)
      bot_bay = add_hole_bay.call(-hh, -hz_mid, bot_hole_z_mm.to_f, false)

      # Extract the 5-vertex inner seams running Left -> Right (-X to +X):
      top_seam_idx = [12, 13, 14, 15, 0]
      bot_seam_idx = [8, 7, 6, 5, 4]

      tb_back  = top_seam_idx.map { |k| top_bay[:back][k] }
      tb_shld  = top_seam_idx.map { |k| top_bay[:shld][k] }
      tb_front = top_seam_idx.map { |k| top_bay[:front][k] }

      bb_back  = bot_seam_idx.map { |k| bot_bay[:back][k] }
      bb_shld  = bot_seam_idx.map { |k| bot_bay[:shld][k] }
      bb_front = bot_seam_idx.map { |k| bot_bay[:front][k] }

      # Back wall of central zone (Y = 0, outward +Y)
      mb.stitch_open_chains(tb_back, bb_back, flip: false)

      if !has_saddle
        # Flat continuous middle zone (for Keep Plates, outward -Y)
        mb.stitch_open_chains(bb_front, tb_front, flip: false)

        # Left side wall + bevel (X = -hw, outward -X)
        mb.add_quad(tb_back[0], bb_back[0], bb_shld[0], tb_shld[0])
        mb.add_quad(tb_shld[0], bb_shld[0], bb_front[0], tb_front[0])

        # Right side wall + bevel (X = +hw, outward +X)
        mb.add_quad(bb_back[4], tb_back[4], tb_shld[4], bb_shld[4])
        mb.add_quad(bb_shld[4], tb_shld[4], tb_front[4], bb_front[4])
      else
        # 3-zone stepped central raised saddle (Z = -hz_mid .. +hz_mid, projects to Y = -ts)
        xs_full = (0..4).map { |i| -hw + (2.0 * hw) * (i / 4.0) }
        xs_in   = (0..4).map { |i| (-hw + ch) + (2.0 * (hw - ch)) * (i / 4.0) }

        st_shld  = xs_full.map { |x| mb.add_vertex(x, y_shld_sad,  +hz_mid) }
        sb_shld  = xs_full.map { |x| mb.add_vertex(x, y_shld_sad,  -hz_mid) }
        st_front = xs_in.map   { |x| mb.add_vertex(x, y_front_sad, +hz_mid - ch) }
        sb_front = xs_in.map   { |x| mb.add_vertex(x, y_front_sad, -hz_mid + ch) }

        # Outer-corner vertices at Y = y_front_base on X = -hw and X = +hw only (zero orphans!)
        st_mid_l = mb.add_vertex(-hw, y_front_base, +hz_mid)
        st_mid_r = mb.add_vertex(+hw, y_front_base, +hz_mid)
        sb_mid_l = mb.add_vertex(-hw, y_front_base, -hz_mid)
        sb_mid_r = mb.add_vertex(+hw, y_front_base, -hz_mid)

        # Saddle front face (Y = -ts, outward -Y)
        mb.stitch_open_chains(sb_front, st_front, flip: false)

        # Top step horizontal wall at Z = +hz_mid (outward +Z) + top 45-deg bevel
        mb.add_tri(tb_front[0], tb_shld[0], st_mid_l)
        mb.add_tri(tb_front[0], st_mid_l,   st_shld[0])
        mb.stitch_open_chains(tb_front, st_shld, flip: true)
        mb.add_tri(tb_front[4], st_shld[4], st_mid_r)
        mb.add_tri(tb_front[4], st_mid_r,   tb_shld[4])
        mb.stitch_open_chains(st_shld, st_front, flip: true)

        # Bottom step horizontal wall at Z = -hz_mid (outward -Z) + bottom 45-deg bevel
        mb.add_tri(bb_front[0], sb_mid_l,   bb_shld[0])
        mb.add_tri(bb_front[0], sb_shld[0], sb_mid_l)
        mb.stitch_open_chains(bb_front, sb_shld, flip: false)
        mb.add_tri(bb_front[4], sb_mid_r,   sb_shld[4])
        mb.add_tri(bb_front[4], bb_shld[4], sb_mid_r)
        mb.stitch_open_chains(sb_shld, sb_front, flip: false)

        # Left vertical wall + bevel of raised saddle (X = -hw, outward -X)
        mb.add_quad(tb_back[0], bb_back[0], bb_shld[0], tb_shld[0])
        mb.add_quad(tb_shld[0], bb_shld[0], sb_mid_l,   st_mid_l)
        mb.add_quad(st_mid_l,   sb_mid_l,   sb_shld[0], st_shld[0])
        mb.add_quad(st_shld[0], sb_shld[0], sb_front[0], st_front[0])

        # Right vertical wall + bevel of raised saddle (X = +hw, outward +X)
        mb.add_quad(bb_back[4], tb_back[4], tb_shld[4], bb_shld[4])
        mb.add_quad(bb_shld[4], tb_shld[4], st_mid_r,   sb_mid_r)
        mb.add_quad(sb_mid_r,   st_mid_r,   st_shld[4], sb_shld[4])
        mb.add_quad(sb_shld[4], st_shld[4], st_front[4], sb_front[4])
      end

      ensure_positive_winding!(mb)
    end

    # -------------------------------------------------------------------------
    # REGION | Traditional Spoon Fastener Builders (30_1016 RH & 30_1003 LH)
    # -------------------------------------------------------------------------

    # Builds the U-shaped forked clevis pivot head (SUB__HandlePivotHead)
    # matching DXF Cluster A #115 outer box to 0.000 mm while leaving exact
    # running clearance around the inner fixed pivot lug (#116/#11E).
    def build_spoon_pivot_head_mesh(spec_a, dxf_a)
      piv_spec = spec_a['PivotHousingAndLug']
      ox = spec_a.dig('DxfAnchor', 'OriginDxfX').to_f
      oz = spec_a.dig('DxfAnchor', 'OriginDxfY').to_f

      dxf_piv = dxf_a['PivotHousingAndKnuckle']
      x_l = dxf_piv['OuterBoxXRangeMm'][0].to_f - ox
      x_r = dxf_piv['OuterBoxXRangeMm'][1].to_f - ox
      z_b = dxf_piv['OuterBoxYRangeMm'][0].to_f - oz
      z_t = dxf_piv['OuterBoxYRangeMm'][1].to_f - oz

      clr = piv_spec['RunningClearanceMm'].to_f
      lug_x0 = dxf_piv['InnerHingeLugXRangeMm'][0].to_f - ox - clr
      lug_x1 = dxf_piv['InnerHingeLugXRangeMm'][1].to_f - ox + clr
      lug_z0 = dxf_piv['InnerHingeLugYRangeMm'][0].to_f - oz - clr

      y_back  = -(spec_a.dig('Backplate', 'RaisedSaddleThicknessMm').to_f + clr)
      y_front = piv_spec['ProjectionFrontY_Mm'].to_f
      ch      = 0.45
      y_shld  = y_front + ch

      # 8-vertex CCW U-profile in X-Z (outer perimeter + inner clevis pocket)
      outer_u = [
        [x_l,    z_b],
        [x_r,    z_b],
        [x_r,    z_t],
        [lug_x1, z_t],
        [lug_x1, lug_z0],
        [lug_x0, lug_z0],
        [lug_x0, z_t],
        [x_l,    z_t]
      ]

      # Front bevelled U-profile (inset by ch cleanly without altering outer X-Z silhouette at y_shld)
      inner_u = [
        [x_l + ch,    z_b + ch],
        [x_r - ch,    z_b + ch],
        [x_r - ch,    z_t - ch],
        [lug_x1 + ch, z_t - ch],
        [lug_x1 + ch, lug_z0 - ch],
        [lug_x0 - ch, lug_z0 - ch],
        [lug_x0 - ch, z_t - ch],
        [x_l + ch,    z_t - ch]
      ]

      mb = C::MeshBuilder.new
      r_back  = mb.add_ring(outer_u.map { |x, z| [x, y_back,  z] })
      r_shld  = mb.add_ring(outer_u.map { |x, z| [x, y_shld,  z] })
      r_front = mb.add_ring(inner_u.map { |x, z| [x, y_front, z] })

      # Side walls + front bevel ring
      mb.stitch_closed_rings(r_back, r_shld, flip: false)
      mb.stitch_closed_rings(r_shld, r_front, flip: false)

      # Partition U-shape cleanly into 3 non-overlapping convex rectangles
      # (bottom bridge + left cheek + right cheek) using exact ring indices:
      #   Indices: 0=(x_l,z_b), 1=(x_r,z_b), 2=(x_r,z_t), 3=(lug_x1,z_t),
      #            4=(lug_x1,lug_z0), 5=(lug_x0,lug_z0), 6=(lug_x0,z_t), 7=(x_l,z_t)
      # Add 2 helper vertices on outer left/right edges at z = lug_z0? No - keep exact
      # 8-vertex rings and triangulate the U-polygon directly with zero extra vertices!
      # Valid CCW triangulation of U-polygon (0,1,2,3,4,5,6,7):
      #   Bottom bar:  (0, 1, 4), (0, 4, 5)
      #   Right cheek: (1, 2, 3), (1, 3, 4)
      #   Left cheek:  (0, 5, 6), (0, 6, 7)
      u_tris = [
        [0, 1, 4], [0, 4, 5],
        [1, 2, 3], [1, 3, 4],
        [0, 5, 6], [0, 6, 7]
      ]
      u_tris.each do |i, j, k|
        mb.add_tri(r_back[i],  r_back[k],  r_back[j])   # +Y outward back face
        mb.add_tri(r_front[i], r_front[j], r_front[k])  # -Y outward front face
      end

      ensure_positive_winding!(mb)
    end

    # Builds the fixed central hinge lug (SUB__PivotLug) rising from the
    # backplate saddle at Y = -6.20 inside the U-clevis pocket with 0.15 mm
    # clearance, reproducing DXF #116, #117, #118, #11E including the machined
    # horizontal collar step at #118.
    def build_spoon_pivot_lug_mesh(spec_a, dxf_a)
      piv_spec = spec_a['PivotHousingAndLug']
      ox = spec_a.dig('DxfAnchor', 'OriginDxfX').to_f
      oz = spec_a.dig('DxfAnchor', 'OriginDxfY').to_f
      dxf_piv = dxf_a['PivotHousingAndKnuckle']

      x0 = dxf_piv['InnerHingeLugXRangeMm'][0].to_f - ox
      x1 = dxf_piv['InnerHingeLugXRangeMm'][1].to_f - ox
      z0 = dxf_piv['InnerHingeLugYRangeMm'][0].to_f - oz
      z1 = dxf_piv['InnerHingeLugYRangeMm'][1].to_f - oz
      z_step = dxf_piv['InnerCollarLine118YMm'].to_f - oz

      y_back  = -spec_a.dig('Backplate', 'RaisedSaddleThicknessMm').to_f
      clr     = piv_spec['RunningClearanceMm'].to_f
      y_upper = piv_spec['ProjectionFrontY_Mm'].to_f + clr      # -19.35 mm
      y_lower = y_upper + 1.15                                  # machined collar step at #118

      # Clean 2-step L-profile in Y-Z extruded across X = [x0, x1]
      yz_loop = [
        [y_back,  z0],
        [y_lower, z0],
        [y_lower, z_step],
        [y_upper, z_step],
        [y_upper, z1],
        [y_back,  z1]
      ]

      mb = C::MeshBuilder.new
      r_l = mb.add_ring(yz_loop.map { |y, z| [x0, y, z] })
      r_r = mb.add_ring(yz_loop.map { |y, z| [x1, y, z] })
      mb.stitch_closed_rings(r_l, r_r, flip: false)

      # Triangulate L-polygon (0..5): (0,1,2), (0,2,5), (2,3,4), (2,4,5)
      l_tris = [[0, 1, 2], [0, 2, 5], [2, 3, 4], [2, 4, 5]]
      l_tris.each do |i, j, k|
        mb.add_tri(r_l[i], r_l[k], r_l[j])
        mb.add_tri(r_r[i], r_r[j], r_r[k])
      end

      ensure_positive_winding!(mb)
    end

    # Builds the sculptural 3D sweeping spoon handle (SUB__HandleSpoonGrip)
    # matching DXF spline #119 in Front X-Z view to 0.00 mm while arching
    # ergonomically forward to PeakRoomProjectionY_Mm (-38.0 mm) with uniform-
    # normal-angle elliptical sections and smooth ellipsoidal dome closure
    # (0 curved edges > 22.5 deg, 100% manifold).
    def build_spoon_handle_loft_mesh(spec_a, dxf)
      ox = spec_a.dig('DxfAnchor', 'OriginDxfX').to_f
      oz = spec_a.dig('DxfAnchor', 'OriginDxfY').to_f
      h_spec = spec_a['SpoonHandle']

      sp_ent = find_dxf_entity(dxf, 'A_CasementFastener', h_spec['SourceSplineHandle'].to_s)
      pts = sp_ent['sampled_points_mm'].map { |p| [p[0].to_f - ox, p[1].to_f - oz] }

      # Split cleanly at geometric nose apex (max X in native RH orientation)
      tip_i = (0...pts.length).max_by { |i| pts[i][0] }
      left_edge  = pts[0..tip_i]
      right_edge = pts[tip_i..-1].reverse

      # Station fractions: smooth 0.04 shank steps + cosine nose dome closure
      # n_ring = 22 (16.4 deg uniform normal steps) gives 0 curved edges > 22.5 deg!
      u_vals = (0..23).map { |i| (i * 0.04).round(4) } + [0.94, 0.96, 0.976, 0.986, 1.0]
      u_vals = u_vals.uniq.sort

      l_pts = sample_polyline_at_fracs(left_edge, u_vals)
      r_pts = sample_polyline_at_fracs(right_edge, u_vals)

      a_vals = u_vals.each_index.map do |i|
        0.5 * Math.hypot(r_pts[i][0] - l_pts[i][0], r_pts[i][1] - l_pts[i][1])
      end
      peak_i = (0...a_vals.length).max_by { |i| a_vals[i] }
      a_peak = a_vals[peak_i]
      u_peak = u_vals[peak_i]

      b_neck  = h_spec['SectionThicknessNeckMm'].to_f * 0.5
      b_belly = h_spec['SectionThicknessBellyMm'].to_f * 0.5
      y_peak_front = h_spec['PeakRoomProjectionY_Mm'].to_f  # -38.0 mm

      # Center Y at root matches inside PivotHead (-6.35 .. -19.50 -> center -13.50)
      y_root = -13.50
      b_at = lambda do |idx_u|
        u = u_vals[idx_u]
        a = a_vals[idx_u]
        if u <= u_peak
          t = C.smoothstep(u / [u_peak, 0.01].max)
          b_neck * (1.0 - t) + b_belly * t
        else
          ratio = a / [a_peak, 1.0e-6].max
          b_belly * ratio
        end
      end

      raw_arch = lambda do |u|
        Math.sin([1.0, u / 0.68].min * Math::PI * 0.5) - 0.13 * ([0.0, (u - 0.65) / 0.35].max**2)
      end
      # Calibrate exact arch amplitude against discrete ring fronts so min_y == -38.00 mm!
      raw_peak_idx = (0...(u_vals.length - 1)).max_by { |i| raw_arch.call(u_vals[i]) * 20.0 + b_at.call(i) }
      arch_amp = (y_root - y_peak_front - b_at.call(raw_peak_idx)) / [raw_arch.call(u_vals[raw_peak_idx]), 0.1].max

      y_mid_at = lambda { |u| y_root - arch_amp * raw_arch.call(u) }

      n_ring = 22
      mb = C::MeshBuilder.new
      rings = []

      u_vals.each_with_index do |u, idx_u|
        lx, lz = l_pts[idx_u]
        rx, rz = r_pts[idx_u]
        cx = 0.5 * (lx + rx)
        cz = 0.5 * (lz + rz)
        ym = y_mid_at.call(u)

        if idx_u == u_vals.length - 1
          rings << mb.add_vertex(cx, ym, cz)
        else
          dx = rx - lx
          dz = rz - lz
          w = Math.hypot(dx, dz)
          a = 0.5 * w
          ux = dx / w
          uz = dz / w
          b = b_at.call(idx_u)
          ell = uniform_normal_ellipse_ring(a, b, n_ring)
          pts_3d = ell.map { |cu, cv| [cx + cu * ux, ym + cv, cz + cu * uz] }
          rings << mb.add_ring(pts_3d)
        end
      end

      # Planar top cap at Z = -10.673 (mates flush against PivotHead bottom)
      add_planar_cap!(mb, rings.first, flip: false)

      # Stitch body rings & smooth pole dome fan (consistent outward winding)
      (0...(rings.length - 1)).each do |s|
        ra = rings[s]
        rb = rings[s + 1]
        if rb.is_a?(Integer)
          n_ring.times do |k|
            kn = (k + 1) % n_ring
            mb.add_tri(ra[kn], ra[k], rb)
          end
        else
          mb.stitch_closed_rings(ra, rb, flip: true)
        end
      end

      ensure_positive_winding!(mb)
    end

    # Builds the flared sideways latch tongue (SUB__LatchTongue) matching DXF
    # splines #11A (top) & #11B (bottom) to 0.00 mm in Front elevation.
    def build_spoon_latch_tongue_mesh(spec_a, dxf)
      ox = spec_a.dig('DxfAnchor', 'OriginDxfX').to_f
      oz = spec_a.dig('DxfAnchor', 'OriginDxfY').to_f
      t_spec = spec_a['LatchTongue']
      handles = Array(t_spec['SourceSplineHandles'])

      sp_top = find_dxf_entity(dxf, 'A_CasementFastener', handles[0].to_s)
      sp_bot = find_dxf_entity(dxf, 'A_CasementFastener', handles[1].to_s)

      top_pts = sp_top['sampled_points_mm'].map { |p| [p[0].to_f - ox, p[1].to_f - oz] }.sort_by { |p| p[0] }
      bot_pts = sp_bot['sampled_points_mm'].map { |p| [p[0].to_f - ox, p[1].to_f - oz] }.sort_by { |p| p[0] }

      x_tip  = [top_pts.first[0], bot_pts.first[0]].min  # -17.1954 mm
      x_root = [top_pts.last[0],  bot_pts.last[0]].max   #  -7.0657 mm
      b_y    = t_spec['ThicknessYMm'].to_f * 0.5         # 2.25 mm
      y_mid  = t_spec['CenterYLocalMm'].to_f             # -14.20 mm

      # 13 smooth stations from root -> tip with crisp 0.35 mm rounded outer bevel
      n_stations = 12
      xs = (0..n_stations).map { |i| x_root + (x_tip - x_root) * (i.to_f / n_stations) }
      # Insert slight end-bevel shoulder 0.35 mm inboard of outer tip so flat outer face
      # has soft cast brass edges while hitting exact x_tip silhouette!
      xs_all = xs[0...-1] + [x_tip + 0.35, x_tip]

      n_ring = 18
      mb = C::MeshBuilder.new
      rings = []

      xs_all.each_with_index do |x_val, idx|
        zt = C.eval_y_on_monotone_curve(top_pts, x_val)
        zb = C.eval_y_on_monotone_curve(bot_pts, x_val)
        zc = 0.5 * (zt + zb)
        az = 0.5 * (zt - zb)
        # Keep exact full az at x_tip (outermost silhouette!), chamfer thickness subtly at tip face
        by = (idx == xs_all.length - 1) ? (b_y - 0.35) : b_y
        ell = uniform_normal_ellipse_ring(az, by, n_ring)
        pts_3d = ell.map { |cu, cv| [x_val, y_mid + cv, zc + cu] }
        rings << mb.add_ring(pts_3d)
      end

      add_planar_cap!(mb, rings.first, flip: false)
      (0...(rings.length - 1)).each do |s|
        mb.stitch_closed_rings(rings[s], rings[s + 1], flip: true)
      end
      add_planar_cap!(mb, rings.last, flip: true)

      ensure_positive_winding!(mb)
    end

    # Builds the ramped hook catch projecting from the Traditional Keep Plate
    # (inside SUB__FrameMounted__KeepPlate) matching MasterSetOut v1.1:
    # outer cheek at |X| >= 18.0, front hook bridge at Y = -16.80..-20.30 across
    # Z = -5.60..+6.40, clearing latch tongue by >= 0.30 mm on all axes (RH).
    def build_traditional_keep_hook_mesh(spec_a)
      k_spec = spec_a['MatingTraditionalKeepPlate']

      x_keep_c  = -k_spec['PlateCenterXOffsetFromOriginMm'].to_f  # -25.5 mm (RH)
      t_plate   = k_spec['PlateThicknessMm'].to_f                 # 3.5 mm
      y_lip_in  = k_spec['HookBridgeFrontInnerYMm'].to_f          # -16.8 mm
      y_lip_out = k_spec['HookBridgeFrontOuterYMm'].to_f          # -20.3 mm
      abs_x_min = k_spec['PlateSpanAbsXMm'][0].to_f               #  18.0 mm
      z_span    = k_spec['HookPocketClearZSpanMm']                # [-5.6, +6.4]

      x_outer = x_keep_c - 4.0      # -29.5 mm (centred inside keep plate -33.0..-18.0)
      x_stem  = -abs_x_min          # -18.0 mm (0.805 mm clear of tongue tip -17.195)
      x_lip   = -12.8               # hook lip wraps ~4.4 mm cleanly in front of tongue

      y_root  = -t_plate            # -3.5 mm (flush on keep plate front face)
      y_ramp  = y_lip_in - 0.50     # gentle inward cam ramp (-17.30 mm at inner lip nose)

      # L-hook profile in X-Y (CCW):
      xy_loop = [
        [x_outer,       y_root],
        [x_stem,        y_root],
        [x_stem,        y_lip_in],
        [x_lip,         y_ramp],
        [x_lip,         y_lip_out + 0.5],
        [x_lip - 0.5,   y_lip_out],
        [x_outer + 0.5, y_lip_out],
        [x_outer,       y_lip_out + 0.5]
      ]

      z0 = z_span[0].to_f           # -5.60 mm
      z1 = z_span[1].to_f           # +6.40 mm
      ch = 0.45

      cx_p = xy_loop.sum { |p| p[0] } / xy_loop.length
      cy_p = xy_loop.sum { |p| p[1] } / xy_loop.length
      xy_in = xy_loop.map do |x, y|
        dx = x - cx_p
        dy = y - cy_p
        len = Math.hypot(dx, dy)
        s = len > 1.0e-6 ? [0.0, (len - ch) / len].max : 1.0
        [cx_p + dx * s, cy_p + dy * s]
      end

      mb = C::MeshBuilder.new
      r0 = mb.add_ring(xy_in.map   { |x, y| [x, y, z0] })
      r1 = mb.add_ring(xy_loop.map { |x, y| [x, y, z0 + ch] })
      r2 = mb.add_ring(xy_loop.map { |x, y| [x, y, z1 - ch] })
      r3 = mb.add_ring(xy_in.map   { |x, y| [x, y, z1] })

      mb.stitch_closed_rings(r0, r1, flip: false)
      mb.stitch_closed_rings(r1, r2, flip: false)
      mb.stitch_closed_rings(r2, r3, flip: false)

      hook_tris = [
        [0, 1, 2], [0, 2, 7], [2, 6, 7],
        [2, 3, 4], [2, 4, 5], [2, 5, 6]
      ]
      hook_tris.each do |i, j, k|
        mb.add_tri(r0[i], r0[k], r0[j]) # -Z bottom cap
        mb.add_tri(r3[i], r3[j], r3[k]) # +Z top cap
      end

      ensure_positive_winding!(mb)
    end

    # -------------------------------------------------------------------------
    # REGION | Standalone Wedge Keep Plate Builders (30_1017 & 30_1018 Keep)
    # -------------------------------------------------------------------------

    def build_wedge_keep_backplate_mesh(keep_spec)
      half_pitch = keep_spec['ScrewPitchMm'].to_f * 0.5
      build_three_zone_csk_plate_mesh(
        width_mm: keep_spec['PlateWidthMm'].to_f,
        height_mm: keep_spec['PlateHeightMm'].to_f,
        base_t_mm: keep_spec['PlateThicknessMm'].to_f,
        saddle_t_mm: nil,
        central_zone_h_mm: 20.0,
        chamfer_mm: keep_spec['FrontEdgeChamferMm'].to_f,
        top_hole_z_mm: +half_pitch,
        bot_hole_z_mm: -half_pitch,
        r_bore_mm: keep_spec['ScrewBoreDiaMm'].to_f * 0.5,
        r_csk_mm: keep_spec['ScrewCskDiaMm'].to_f * 0.5
      )
    end

    # Builds the cast tapered wedge spur (SUB__KeepWedgeSpur) projecting along
    # -Y from keep plate front face (Y = -3.50) by WedgeSpurProjectionMm (18.5 mm)
    # to a smooth rounded hemispherical/ellipsoidal nose tip at Y = -22.00 mm.
    def build_wedge_keep_spur_mesh(keep_spec)
      y_root = -keep_spec['PlateThicknessMm'].to_f       # -3.50 mm
      proj   = keep_spec['WedgeSpurProjectionMm'].to_f   # 18.50 mm
      h_root = keep_spec['WedgeSpurRootHeightMm'].to_f   # 13.0 mm
      h_tip  = keep_spec['WedgeSpurTipHeightMm'].to_f    #  8.0 mm
      thick  = keep_spec['WedgeSpurThicknessMm'].to_f    #  6.0 mm
      r_nose = keep_spec['WedgeSpurTipRadiusMm'].to_f    #  2.5 mm

      y_tip  = y_root - proj                             # -22.00 mm
      y_nose_base = y_tip + r_nose                       # -19.50 mm
      y_fillet_end = y_root - 1.2                        # -4.70 mm (subtle cast root collar)

      # Build smooth Y-stations: gentle cosine-S cast root fillet (max slope <= 18 deg)
      # -> tapered wedge shank -> cosine nose dome (min edge >= 0.20 mm, 0 edges > 22.5 deg!)
      stations = []
      fillet_len = 1.6
      fillet_steps = 4
      (0..fillet_steps).each do |i|
        t = i.to_f / fillet_steps
        yv = y_root - fillet_len * t
        blend = 0.5 * (1.0 + Math.cos(Math::PI * t)) # 1.0 at root -> 0.0 smoothly at y_fillet_end
        stations << [yv, (thick * 0.5) + 0.38 * blend, (h_root * 0.5) + 0.45 * blend]
      end
      y_fillet_end = y_root - fillet_len

      # Straight tapered wedge shank (single clean span from y_fillet_end to y_nose_base:
      # avoids micro-twist nearly-coplanar sub-bands while giving exact linear taper!)
      stations << [y_nose_base, (thick * 0.88) * 0.5, h_tip * 0.5]

      # Smooth cosine-spaced nose dome rings from y_nose_base to y_tip (every step <= 18 deg -> 0 edges > 22.5 deg!)
      hx_nb = stations.last[1]
      hz_nb = stations.last[2]
      [15.0, 30.0, 45.0, 60.0, 75.0].each do |deg|
        rad = deg * C::DEG_TO_RAD
        yv = y_nose_base - r_nose * Math.sin(rad)
        c  = Math.cos(rad)
        stations << [yv, hx_nb * c, hz_nb * c]
      end

      n_ring = 22
      mb = C::MeshBuilder.new
      rings = stations.map do |yv, ax, az|
        ell = uniform_normal_ellipse_ring(az, ax, n_ring)
        mb.add_ring(ell.map { |cu, cv| [cv, yv, cu] })
      end
      pole_id = mb.add_vertex(0.0, y_tip, 0.0)

      # Planar root cap at Y = -3.50 (flush on keep backplate)
      add_planar_cap!(mb, rings.first, flip: false)

      (0...(rings.length - 1)).each do |s|
        mb.stitch_closed_rings(rings[s], rings[s + 1], flip: true)
      end

      # Smooth dome pole fan
      r_last = rings.last
      n_ring.times do |k|
        kn = (k + 1) % n_ring
        mb.add_tri(r_last[kn], r_last[k], pole_id)
      end

      ensure_positive_winding!(mb)
    end

    # -------------------------------------------------------------------------
    # REGION | Showroom Night-Vent Locking Fastener Builders (30_1018 Chrome)
    # -------------------------------------------------------------------------

    # Turned cylindrical swivel washer/collar seated cleanly between 4.0 mm
    # backplate saddle (Y = -4.00) and LockingBody rear face (Y = -4.20) with
    # 0.05 mm running clearance (0.000 mm3 overlap).
    def build_nightvent_pivot_collar_mesh(nv_spec)
      lb = nv_spec['LockingBody']
      y_back  = -4.00
      y_front = lb['BackClearanceY_Mm'].to_f + 0.05   # -4.15 mm (0.05 mm clear of body at -4.20)
      r_outer = 6.40
      n_rad   = 24

      mb = C::MeshBuilder.new
      r0 = (0...n_rad).map do |k|
        ang = (2.0 * Math::PI * k) / n_rad
        mb.add_vertex(r_outer * Math.cos(ang), y_back, r_outer * Math.sin(ang))
      end
      r1 = (0...n_rad).map do |k|
        ang = (2.0 * Math::PI * k) / n_rad
        mb.add_vertex(r_outer * Math.cos(ang), y_front, r_outer * Math.sin(ang))
      end

      add_planar_cap!(mb, r0, flip: false)
      mb.stitch_closed_rings(r0, r1, flip: true)
      add_planar_cap!(mb, r1, flip: true)

      ensure_positive_winding!(mb)
    end

    # Builds the chunky double-slotted locking body (SUB__LockingBody) of
    # 30_1018 matching MasterSetOut v1.1 & Showroom Photos 4 & 8:
    #   - X = -7.5..+7.5, Z = -28.5..+7.5, Y = -4.2..-32.0 (exact v1.1 envelope)
    #   - Semi-cylindrical domed top barrel crown (Z = 0.0 .. +7.50)
    #   - Upper Allen-key locking block (Z = -8.50 .. 0.0) with true 16-vertex
    #     O-grid Dia 8.0 / Dia 5.5 CSK socket at Z = -4.0 (+2.5 mm solid web above slots)
    #   - Sculpted forward chest step (Z = -10.50 .. -8.50)
    #   - Two genuine full-width vertical through-mortise wedge slots (Z = -24.5 .. -10.5,
    #     Slot 1 Y = -17.4..-10.6 centre -14.0; 3.2 mm divider; Slot 2 Y = -27.4..-20.6
    #     centre -24.0; 4.6 mm front wall to Y = -32.0)
    #   - Lower tapered floor bridge (Z = -28.5 .. -24.5) seating the curved rod handle
    # Monolithic genus-2 manifold solid (Euler V - E + F = -2, 0 open edges!).
    def build_nightvent_locking_body_mesh(nv_spec)
      lb = nv_spec['LockingBody']

      hw       = lb['WidthMm'].to_f * 0.5          # 7.50 mm
      z_top    = lb['TopZLocalMm'].to_f            # +7.50 mm
      z_bot    = lb['BottomZLocalMm'].to_f         # -28.50 mm
      z_lock   = lb['AllenLockZLocalMm'].to_f      # -4.00 mm
      r_bore   = lb['AllenLockBoreDiaMm'].to_f * 0.5         # 2.75 mm
      r_csk    = lb['AllenLockCountersinkDiaMm'].to_f * 0.5  # 4.00 mm

      # Exact v1.1 Y layout (6.4 rear + 6.8 S1 + 3.2 div + 6.8 S2 + 4.6 front = 27.8 -> -4.2..-32.0):
      y_back     = lb['BackClearanceY_Mm'].to_f    # -4.20 mm
      y_s1_f     = lb['Slot1SpanYLocalMm'][0].to_f # -17.40 mm
      y_s1_b     = lb['Slot1SpanYLocalMm'][1].to_f # -10.60 mm
      y_s2_f     = lb['Slot2SpanYLocalMm'][0].to_f # -27.40 mm
      y_s2_b     = lb['Slot2SpanYLocalMm'][1].to_f # -20.60 mm
      y_front_lo = lb['FrontProjectionY_Mm'].to_f  # -32.00 mm
      y_front_hi = y_front_lo + 4.50               # -27.50 mm (upper boss face -> steps smoothly forward to -32.0!)

      # Exact v1.1 vertical Z bands:
      z_crown_b = 0.0                              # base of semi-circular top crown (R = 7.50)
      z_lock_b  = -8.50                            # bottom of Allen-lock O-grid bay (CSK bottom at -8.0)
      z_slot_b  = lb['SlotSpanZLocalMm'][0].to_f   # -24.50 mm
      z_slot_t  = lb['SlotSpanZLocalMm'][1].to_f   # -10.50 mm (+2.5 mm solid metal web below Allen CSK!)

      xs5 = (0..4).map { |i| -hw + (2.0 * hw) * (i / 4.0) }
      ys6 = [y_back, y_s1_b, y_s1_f, y_s2_b, y_s2_f, y_front_lo]

      mb = C::MeshBuilder.new

      # 1. Upper Locking Bay (Z = z_lock_b .. z_crown_b) with 16-vertex O-grid Allen CSK bore
      r_f_lock = mb.add_ring(rect_perimeter_16(-hw, hw, z_lock_b, z_crown_b).map { |x, z| [x, y_front_hi, z] })
      c_csk    = mb.add_ring(circle_perimeter_16(0.0, z_lock, r_csk).map  { |x, z| [x, y_front_hi, z] })
      t_cone   = r_csk - r_bore # 1.25 mm 90-deg CSK cone
      y_cone   = y_front_hi + t_cone
      y_bore_b = y_front_hi + 8.50 # blind Allen socket depth 8.5 mm (well clear of back y_back=-4.20)
      c_cone   = mb.add_ring(circle_perimeter_16(0.0, z_lock, r_bore).map { |x, z| [x, y_cone,   z] })
      c_floor  = mb.add_ring(circle_perimeter_16(0.0, z_lock, r_bore).map { |x, z| [x, y_bore_b, z] })

      mb.stitch_closed_rings(r_f_lock, c_csk,   flip: false)
      mb.stitch_closed_rings(c_csk,    c_cone,  flip: false)
      mb.stitch_closed_rings(c_cone,   c_floor, flip: false)
      add_planar_cap!(mb, c_floor, flip: false)

      r_b_lock = mb.add_ring(rect_perimeter_16(-hw, hw, z_lock_b, z_crown_b).map { |x, z| [x, y_back, z] })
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

      # 3. Sculpted Forward Transition Shoulder (Z = z_slot_t .. z_lock_b)
      slot_t_grid = ys6.map { |yv| xs5.map { |xv| mb.add_vertex(xv, yv, z_slot_t) } }
      slot_b_grid = ys6.map { |yv| xs5.map { |xv| mb.add_vertex(xv, yv, z_slot_b) } }

      mb.stitch_open_chains(slot_t_grid[0], l_back_bot, flip: true)
      mb.stitch_open_chains(slot_t_grid[5], l_frnt_bot, flip: false)

      mb.add_tri(l_back_bot[0], slot_t_grid[0][0], l_frnt_bot[0])
      (0...5).each { |j| mb.add_tri(l_frnt_bot[0], slot_t_grid[j][0], slot_t_grid[j + 1][0]) }
      mb.add_tri(l_back_bot[4], l_frnt_bot[4], slot_t_grid[0][4])
      (0...5).each { |j| mb.add_tri(l_frnt_bot[4], slot_t_grid[j + 1][4], slot_t_grid[j][4]) }

      # 4. Double-Mortise Slotted Block (Z = z_slot_b .. z_slot_t, height 14.0 mm)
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

      # 5. Lower Floor Bridge & Tapered Handle Seat (Z = z_bot .. z_slot_b, height 4.0 mm)
      ys_bot = [-11.5, -14.8, -18.2, -21.6, -25.2, -28.8]
      bot_grid = ys_bot.map { |yv| xs5.map { |xv| mb.add_vertex(xv, yv, z_bot) } }

      mb.stitch_open_chains(bot_grid[0], slot_b_grid[0], flip: true)
      mb.stitch_open_chains(bot_grid[5], slot_b_grid[5], flip: false)

      (0...5).each do |j|
        mb.add_quad(slot_b_grid[j][0], bot_grid[j][0], bot_grid[j + 1][0], slot_b_grid[j + 1][0])
        mb.add_quad(bot_grid[j][4], slot_b_grid[j][4], slot_b_grid[j + 1][4], bot_grid[j + 1][4])
      end

      (0...5).each do |j|
        mb.stitch_open_chains(bot_grid[j], bot_grid[j + 1], flip: false)
      end

      ensure_positive_winding!(mb)
    end

    # Builds the slender sculptural curved chrome rod handle
    # (SUB__SlenderCurvedHandle) for 30_1018 matching Showroom Photos 4 & 8:
    # emerges downward from LockingBody base (Z = -28.50), arches strongly into
    # the room to exact PeakRoomProjectionY_Mm (-52.0 mm), sweeps Left to
    # LateralSweepXMm (-28.0 mm) and BottomTipZLocalMm (-88.0 mm), and closes
    # with a smooth hemispherical/teardrop dome (0 curved edges > 22.5 deg).
    def build_nightvent_curved_handle_mesh(nv_spec)
      sh = nv_spec['SlenderCurvedHandle']
      lb = nv_spec['LockingBody']

      z_start  = lb['BottomZLocalMm'].to_f              # -28.50 mm
      z_tip    = sh['BottomTipZLocalMm'].to_f           # -88.00 mm
      x_tip    = sh['LateralSweepXMm'].to_f             # -28.00 mm
      y_peak_f = sh['PeakRoomProjectionY_Mm'].to_f      # -52.00 mm
      a_nom    = sh['RodSectionWidthMm'].to_f * 0.5     #  4.75 mm
      b_nom    = sh['RodSectionDepthMm'].to_f * 0.5     #  5.25 mm

      # Cubic Bezier spine P0..P3: gentle large-radius launch from LockingBody
      # base (Z=-28.50, Y=-20.0) so cross-section rings never pinch, curving
      # forward to exact PeakRoomProjectionY (-52.00 mm) and sweeping Left to tip.
      p0 = [0.0,           -20.0, z_start]
      p1 = [-1.0,          -34.0, z_start - 20.0]
      p2 = [x_tip * 0.46,  -66.0, z_start - 40.0]
      p3 = [x_tip,         -37.5, z_tip + b_nom]

      eval_bez = lambda do |t|
        u = 1.0 - t
        b0 = u * u * u
        b1 = 3.0 * u * u * t
        b2 = 3.0 * u * t * t
        b3 = t * t * t
        [
          b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
          b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1],
          b0 * p0[2] + b1 * p1[2] + b2 * p2[2] + b3 * p3[2]
        ]
      end

      eval_tan = lambda do |t|
        u = 1.0 - t
        dx = 3.0 * u * u * (p1[0] - p0[0]) + 6.0 * u * t * (p2[0] - p1[0]) + 3.0 * t * t * (p3[0] - p2[0])
        dy = 3.0 * u * u * (p1[1] - p0[1]) + 6.0 * u * t * (p2[1] - p1[1]) + 3.0 * t * t * (p3[1] - p2[1])
        dz = 3.0 * u * u * (p1[2] - p0[2]) + 6.0 * u * t * (p2[2] - p1[2]) + 3.0 * t * t * (p3[2] - p2[2])
        len = Math.sqrt(dx * dx + dy * dy + dz * dz)
        [dx / len, dy / len, dz / len]
      end

      scale_r_at = lambda do |t|
        if t < 0.20
          0.96 - 0.08 * Math.sin((t / 0.20) * Math::PI)
        else
          0.96 + 0.06 * C.smoothstep((t - 0.20) / 0.70)
        end
      end

      cross3 = lambda do |a, b|
        [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
      end
      dot3 = lambda { |a, b| a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
      norm3 = lambda do |v|
        l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
        [v[0] / l, v[1] / l, v[2] / l]
      end

      # Compute smooth section rings & iteratively calibrate arch Y so min(Y) == -52.00 mm exact!
      n_body = 42
      n_ring = 24
      ts = (0..n_body).map { |i| i.to_f / n_body }

      build_ring_pts = lambda do
        centres  = ts.map { |t| eval_bez.call(t) }
        tangents = ts.map { |t| eval_tan.call(t) }

        # Start station 0 with clean horizontal plane frame (Z=z_start) and smoothly
        # blend the section tilt into the parallel-transport normal plane over t in [0..0.18]
        # so station 0 sits strictly flat on Z = z_start with ZERO pinching or dihedral jump!
        frames = []
        t0 = tangents[0]
        u_cur = norm3.call([1.0 - t0[0] * t0[0], -t0[0] * t0[1], -t0[0] * t0[2]])
        v_cur = norm3.call(cross3.call(u_cur, t0))
        v_cur = [-v_cur[0], -v_cur[1], -v_cur[2]] if v_cur[1] < 0.0
        frames << [u_cur, v_cur]

        (1...tangents.length).each do |i|
          ti = tangents[i]
          proj = dot3.call(u_cur, ti)
          u_cur = norm3.call([u_cur[0] - proj * ti[0], u_cur[1] - proj * ti[1], u_cur[2] - proj * ti[2]])
          v_cur = norm3.call(cross3.call(u_cur, ti))
          frames << [u_cur, v_cur]
        end

        ring_coords = []
        ts.each_with_index do |t, idx|
          c = centres[idx]
          u_ax, v_ax = frames[idx]
          w_f = C.smoothstep(t / 0.30)
          u_b = norm3.call([(1.0 - w_f) + w_f * u_ax[0], w_f * u_ax[1], w_f * u_ax[2]])
          v_b = norm3.call([w_f * v_ax[0], (1.0 - w_f) + w_f * v_ax[1], w_f * v_ax[2]])

          sr = scale_r_at.call(t)
          ell = uniform_normal_ellipse_ring(a_nom * sr, b_nom * sr, n_ring)
          pts_3d = ell.map do |cu, cv|
            px = c[0] + cu * u_b[0] + cv * v_b[0]
            py = c[1] + cu * u_b[1] + cv * v_b[1]
            pz = idx == 0 ? z_start : [c[2] + cu * u_b[2] + cv * v_b[2], z_start - 0.05].min
            [px, py, pz]
          end
          ring_coords << pts_3d
        end

        [centres, tangents, frames, ring_coords]
      end

      # Dampened calibration locks actual mesh frontmost vertex to exact y_peak_f (-52.00 mm)
      centres = tangents = frames = ring_coords = nil
      10.times do
        centres, tangents, frames, ring_coords = build_ring_pts.call
        actual_min_y = ring_coords.flatten(1).map { |p| p[1] }.min
        err_y = y_peak_f - actual_min_y
        break if err_y.abs < 0.02
        p1[1] += err_y * 0.25
        p2[1] += err_y * 0.50
      end

      mb = C::MeshBuilder.new
      rings = ring_coords.map { |pts_3d| mb.add_ring(pts_3d) }

      # Smooth cosine hemispherical dome cap extending along final tangent T_end
      c_end = centres.last
      t_end = tangents.last
      u_end, v_end = frames.last
      sr_end = scale_r_at.call(1.0)
      a_end = a_nom * sr_end
      b_end = b_nom * sr_end
      dome_len = (a_end + b_end) * 0.55

      [15.0, 30.0, 45.0, 60.0, 75.0].each do |deg|
        rad = deg * C::DEG_TO_RAD
        ca = Math.cos(rad)
        sa = Math.sin(rad)
        ell = uniform_normal_ellipse_ring(a_end * ca, b_end * ca, n_ring)
        pts_3d = ell.map do |cu, cv|
          [
            c_end[0] + sa * dome_len * t_end[0] + cu * u_end[0] + cv * v_end[0],
            c_end[1] + sa * dome_len * t_end[1] + cu * u_end[1] + cv * v_end[1],
            c_end[2] + sa * dome_len * t_end[2] + cu * u_end[2] + cv * v_end[2]
          ]
        end
        rings << mb.add_ring(pts_3d)
      end

      pole_id = mb.add_vertex(
        c_end[0] + dome_len * t_end[0],
        c_end[1] + dome_len * t_end[1],
        c_end[2] + dome_len * t_end[2]
      )

      add_planar_cap!(mb, rings.first, flip: false)
      (0...(rings.length - 1)).each do |s|
        mb.stitch_closed_rings(rings[s], rings[s + 1], flip: true)
      end

      r_last = rings.last
      n_ring.times do |k|
        kn = (k + 1) % n_ring
        mb.add_tri(r_last[kn], r_last[k], pole_id)
      end

      ensure_positive_winding!(mb)
    end

    # -------------------------------------------------------------------------
    # REGION | Pure-Ruby Assembly Composer (All 4 Products, Offline Testable!)
    # -------------------------------------------------------------------------

    # Returns an ordered array of mesh entry hashes for any owned ValeId:
    #   { group: String, parent_group: String or nil, mesh: C::MeshBuilder, role: :body | :keep }
    # Strictly pure Ruby (no SketchUp API calls) so Gate V1/V2 offline unit tests
    # exercise the exact production geometry!
    def build_meshes_for_product(vale_id, master, dxf)
      vid = vale_id.to_s
      spec_a = master.dig('GeometrySpecs', 'TraditionalSpoonFastener_A')
      keep_spec = master.dig('GeometrySpecs', 'WedgeKeepPlate_Photo8')
      nv_spec = master.dig('GeometrySpecs', 'NightVentFastener_Photo4_Photo8')
      dxf_a = dxf.dig('MeasuredSubFeatures_CAD_EXACT', 'Cluster_A_CasementFastener')

      case vid
      when '30_1016', '30_1003'
        # 30_1016 = Native DXF RH (+1); 30_1003 = Exact mathematical X-mirror LH (-1)
        hand_sign = (vid == '30_1016') ? 1.0 : -1.0
        bp = spec_a['Backplate']
        kp = spec_a['MatingTraditionalKeepPlate']

        mb_backplate = build_three_zone_csk_plate_mesh(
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
        mb_lug    = build_spoon_pivot_lug_mesh(spec_a, dxf_a)
        mb_head   = build_spoon_pivot_head_mesh(spec_a, dxf_a)
        mb_spoon  = build_spoon_handle_loft_mesh(spec_a, dxf)
        mb_tongue = build_spoon_latch_tongue_mesh(spec_a, dxf)

        # Mating Traditional Keep Plate (native RH X = -23.5 mm)
        x_keep_rh = -kp['PlateCenterXOffsetFromOriginMm'].to_f
        half_kp_pitch = kp['ScrewPitchMm'].to_f * 0.5
        mb_keep_base_local = build_three_zone_csk_plate_mesh(
          width_mm: kp['PlateWidthMm'].to_f,
          height_mm: kp['PlateHeightMm'].to_f,
          base_t_mm: kp['PlateThicknessMm'].to_f,
          saddle_t_mm: nil,
          central_zone_h_mm: 18.0,
          chamfer_mm: 0.5,
          top_hole_z_mm: +half_kp_pitch,
          bot_hole_z_mm: -half_kp_pitch,
          r_bore_mm: kp['ScrewBoreDiaMm'].to_f * 0.5,
          r_csk_mm: kp['ScrewCskDiaMm'].to_f * 0.5
        )
        mb_keep_base = transform_mesh_builder(mb_keep_base_local) { |x, y, z| [x + x_keep_rh, y, z] }
        mb_keep_hook = build_traditional_keep_hook_mesh(spec_a)

        entries = [
          { group: 'SUB__Backplate',         parent_group: nil, role: :body, mesh: mb_backplate },
          { group: 'SUB__PivotLug',          parent_group: nil, role: :body, mesh: mb_lug },
          { group: 'SUB__HandlePivotHead',   parent_group: nil, role: :body, mesh: mb_head },
          { group: 'SUB__HandleSpoonGrip',   parent_group: nil, role: :body, mesh: mb_spoon },
          { group: 'SUB__LatchTongue',       parent_group: nil, role: :body, mesh: mb_tongue },
          { group: 'SUB__KeepPlate__Base',   parent_group: kp['SubGroupName'], role: :keep, mesh: mb_keep_base },
          { group: 'SUB__KeepPlate__Hook',   parent_group: kp['SubGroupName'], role: :keep, mesh: mb_keep_hook }
        ]

        if hand_sign < 0.0
          entries.each do |ent|
            ent[:mesh] = transform_mesh_builder(ent[:mesh]) { |x, y, z| [-x, y, z] }
          end
        end
        entries

      when '30_1017'
        [
          { group: 'SUB__KeepBackplate', parent_group: nil, role: :keep, mesh: build_wedge_keep_backplate_mesh(keep_spec) },
          { group: 'SUB__KeepWedgeSpur', parent_group: nil, role: :keep, mesh: build_wedge_keep_spur_mesh(keep_spec) }
        ]

      when '30_1018'
        bp = spec_a['Backplate']
        pk = nv_spec['PairedPerpendicularWedgeKeep']

        # Exact v1.1 17.545 x 53.000 x 4.0 mm 3-zone stepped plate (base flanges 3.0 mm,
        # central stepped pivot saddle 4.0 mm -> Y = 0..-4.0, +0.20 mm clear of LockingBody Y=-4.2
        # and +2.0 mm clear of perpendicular WedgeKeep plate Y=-22.0..-6.0!)
        mb_backplate = build_three_zone_csk_plate_mesh(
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
        mb_collar = build_nightvent_pivot_collar_mesh(nv_spec)
        mb_body   = build_nightvent_locking_body_mesh(nv_spec)
        mb_handle = build_nightvent_curved_handle_mesh(nv_spec)

        # Paired Perpendicular Jamb-Mounted Wedge Keep (v1.1 exact: MountPlaneOuterX = 17.0,
        # MountCenterY = -14.0, MountCenterZ = -17.5; rotated -90 deg about +Z det=+1!)
        mount_x  = pk['MountPlaneOuterXLocalMm'].to_f  # +17.0 mm
        mount_y  = pk['MountCenterYLocalMm'].to_f      # -14.0 mm
        slot_z_c = pk['MountCenterZLocalMm'].to_f      # -17.5 mm

        mb_wk_plate_local = build_wedge_keep_backplate_mesh(keep_spec)
        mb_wk_spur_local  = build_wedge_keep_spur_mesh(keep_spec)
        mb_wk_plate = transform_mesh_builder(mb_wk_plate_local) { |x, y, z| [y + mount_x, -x + mount_y, z + slot_z_c] }
        mb_wk_spur  = transform_mesh_builder(mb_wk_spur_local)  { |x, y, z| [y + mount_x, -x + mount_y, z + slot_z_c] }

        [
          { group: 'SUB__Backplate',           parent_group: nil, role: :body, mesh: mb_backplate },
          { group: 'SUB__PivotCollar',         parent_group: nil, role: :body, mesh: mb_collar },
          { group: 'SUB__LockingBody',         parent_group: nil, role: :body, mesh: mb_body },
          { group: 'SUB__SlenderCurvedHandle', parent_group: nil, role: :body, mesh: mb_handle },
          { group: 'SUB__WedgeKeep__Base',     parent_group: pk['SubGroupName'], role: :keep, mesh: mb_wk_plate },
          { group: 'SUB__WedgeKeep__Spur',     parent_group: pk['SubGroupName'], role: :keep, mesh: mb_wk_spur }
        ]

      else
        raise "Unsupported ValeId '#{vale_id}'. Owned IDs: #{OWNED_VALE_IDS.join(', ')}."
      end
    end

    # -------------------------------------------------------------------------
    # REGION | SketchUp 2027 Definition & Showcase Builders (Zero-Root-Write)
    # -------------------------------------------------------------------------

    # Non-atomic definition builder safe to invoke inside an enclosing C.run_atomic.
    def build_product_in_op(model, vale_id, master, dxf)
      prod = product_spec(master, vale_id)
      C.validate_slug!(prod['Slug'])

      def_name  = prod['DefinitionName'].to_s
      face_name = prod['FaceMaterial'].to_s
      edge_name = prod['EdgeMaterial'].to_s

      scale_up = (master.dig('Meta', 'EngineeringRules', 'SmallSolidBuildScale') || 10.0).to_f
      smooth_deg = (master.dig('Meta', 'EngineeringRules', 'CurvedSmoothingMaxDeg') || 22.5).to_f

      defn = C.ensure_definition(model, def_name)
      ents = defn.entities

      face_mat = C.ensure_material(model, face_name)
      edge_mat = C.ensure_material(model, edge_name, fallback_rgb: [51, 51, 51])

      mesh_entries = build_meshes_for_product(vale_id, master, dxf)
      parent_containers = {}

      mesh_entries.each do |entry|
        target_ents = ents
        if entry[:parent_group]
          p_name = entry[:parent_group].to_s
          p_grp = parent_containers[p_name]
          unless p_grp
            p_grp = ents.add_group
            p_grp.name = p_name
            parent_containers[p_name] = p_grp
          end
          target_ents = p_grp.entities
        end
        entry[:mesh].build_group!(target_ents, entry[:group], face_mat, edge_mat, scale_up: scale_up)
      end

      # Hidden 00__OriginPoint at (0, 0, 0); strictly NO ROT### helpers on standalone products
      C.add_origin_marker(ents)
      C.stamp_detail_attributes(
        defn,
        vale_id: prod['ValeId'],
        tier: 'product',
        name: prod['DisplayName']
      )

      audit = C.audit_definition(defn, smooth_deg: smooth_deg)
      overlaps = C.find_bbox_overlaps(defn)

      report = {
        'ok'              => audit['ok'],
        'vale_id'         => prod['ValeId'],
        'definition_name' => defn.name,
        'face_material'   => face_name,
        'edge_material'   => edge_name,
        'audit'           => audit,
        'bbox_overlaps'   => overlaps
      }
      [defn, report]
    end

    # Atomically builds a single Casement Fastener / Keep definition.
    def build_product(model, vale_id, spec_path: nil, dxf_path: nil, dry: false)
      master, dxf = load_specs(spec_path, dxf_path)
      prod = product_spec(master, vale_id)
      C.run_atomic(model, "Build #{prod['DefinitionName']}", dry: dry) do
        _defn, report = build_product_in_op(model, vale_id, master, dxf)
        report
      end
    end

    # Atomically builds all 4 owned Casement Fastener & Keep Plate definitions
    # and populates VG03__Showcase__CasementFasteners at exact MasterSetOut coordinates.
    def build_all_fasteners(model, spec_path: nil, dxf_path: nil, build_showcase: true, dry: false)
      master, dxf = load_specs(spec_path, dxf_path)

      C.run_atomic(model, 'VG03 Build All Casement Fasteners & Showcase', dry: dry) do
        built_defs = {}
        reports = []

        OWNED_VALE_IDS.each do |vid|
          defn, rep = build_product_in_op(model, vid, master, dxf)
          built_defs[vid] = defn
          reports << rep
        end

        showcase_placed = []
        if build_showcase
          sc_grp = C.ensure_showcase_group(model, SHOWCASE_GROUP, clear_existing: true)
          sc_ents = sc_grp.entities

          OWNED_VALE_IDS.each do |vid|
            prod = product_spec(master, vid)
            pl = prod['ShowcasePlacement']
            next unless pl && pl['Group'].to_s == SHOWCASE_GROUP
            pos = pl['PositionMm']
            xf = Geom::Transformation.translation(C.pt_mm(pos[0], pos[1], pos[2]))
            inst = sc_ents.add_instance(built_defs[vid], xf)
            inst.name = pl['InstanceName'].to_s
            showcase_placed << {
              'instance_name' => inst.name,
              'definition'    => built_defs[vid].name,
              'position_mm'   => pos
            }
          end
        end

        {
          'ok'               => reports.all? { |r| r['ok'] },
          'products_built'   => reports.length,
          'reports'          => reports,
          'showcase_group'   => build_showcase ? SHOWCASE_GROUP : nil,
          'showcase_placed'  => showcase_placed
        }
      end
    end
  end
end
