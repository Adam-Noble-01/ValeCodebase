# =============================================================================
# VG03 VALEVISION DETAIL LIBRARY - SHARED IRONMONGERY RUBY 3D HELPERS
# =============================================================================
#
# FILE       : vg03_hw_common.rb
# MODULE     : Na__Vg03Hw::Common
# AUTHOR     : WORKER__CasementStays__3dModeller
# CREATED    : 01-Dec-2026
# PURPOSE    : Reusable SketchUp 2027 3D ironmongery geometry engine extending
#              vg03_su_common.rb idioms for Casement Stays and Casement
#              Fasteners:
#                - Zero-root-write idempotent definition & showcase helpers
#                - DataLib v1.15.0 SSOT MAT### / MTE### material loader
#                - 00__OriginPoint, ROT### axis helpers & Na__DetailLibrary tags
#                - Exact DXF bulge-polyline tessellation (0.2 mm min curve rule)
#                - 10x build-and-scale manifold solid builders:
#                    * add_extruded_solid & add_box_solid
#                    * add_chamfered_extruded_solid
#                    * add_holed_plate_solid (arbitrary 2D contour, perimeter
#                      bevel, 0..N 90-deg CSK or straight holes, through-cutouts)
#                    * add_revolved_solid (X, Y, or Z axis + local origin)
#                    * add_revolved_threaded_stem (turned brass thread grooves)
#                    * add_lofted_solid (3D swept-section sculptural lofts)
#                    * MeshBuilder (in-memory shared-vertex manifold builder
#                      with pre-flight half-edge manifold & volume verification,
#                      O-grid curved-surface hole bays, and monolithic stitching)
#                - 22.5-deg smoothing, coplanar split cleanup, and pre-export
#                  manifold / edge / material self-audit.
#
# RULES      :
#   - Never save the active SketchUp model.
#   - Never mutate unrelated definitions or showcase groups.
#   - Leave model.active_path empty and zero loose root geometry.
#   - All dimensions read from VG03__MasterSetOut__v1.0__.json and DXF extract.
#
# =============================================================================

require 'json'
require 'fileutils'

module Na__Vg03Hw
  module Common
    MM_TO_IN         = 1.0 / 25.4
    IN_TO_MM         = 25.4
    DEG_TO_RAD       = Math::PI / 180.0
    RAD_TO_DEG       = 180.0 / Math::PI
    ORIGIN_NAME      = '00__OriginPoint'.freeze
    DETAIL_ATTR_DICT = 'Na__DetailLibrary'.freeze
    DEFAULT_EDGE_MAT = 'MTE102__LineColour__SoftBlack__L20'.freeze
    MAX_SLUG_LEN     = 24
    DEFAULT_JOB_DIR  = 'D:/10_CoreLib__ValeCodebase/WebApps/Vale__VirtualServer/Vale__ValeVision__DetailLibrary/TEMP__AssetDump/90__AgentJob__VG03__CasementStaysAndFasteners'.freeze

    module_function

    # -------------------------------------------------------------------------
    # REGION | Unit Conversion & JSON Spec Loading
    # -------------------------------------------------------------------------

    def mm(val)
      val.to_f * MM_TO_IN
    end

    def to_mm(val_in)
      val_in.to_f * IN_TO_MM
    end

    def pt_mm(x_mm, y_mm, z_mm)
      Geom::Point3d.new(mm(x_mm), mm(y_mm), mm(z_mm))
    end

    def vec_mm(dx_mm, dy_mm, dz_mm)
      Geom::Vector3d.new(mm(dx_mm), mm(dy_mm), mm(dz_mm))
    end

    def load_json(path)
      norm = path.to_s.tr('\\', '/')
      raise "JSON file not found: #{norm}" unless File.file?(norm)
      JSON.parse(File.read(norm, encoding: 'UTF-8'))
    end

    def default_master_spec_path(job_dir = DEFAULT_JOB_DIR)
      File.join(job_dir.to_s.tr('\\', '/'), '03__Specs', 'VG03__MasterSetOut__v1.0__.json')
    end

    def load_master_and_dxf(spec_path = nil, dxf_path = nil)
      sp = spec_path || default_master_spec_path
      master = load_json(sp)
      dp = dxf_path ||
           master.dig('Meta', 'AuthoritativeInputs', 'DxfExtractJson') ||
           master.dig('Meta', 'AuthoritativeInputs', 'DxfExtractCadDumpJson')
      dxf = dp && File.file?(dp.to_s.tr('\\', '/')) ? load_json(dp) : nil
      [master, dxf]
    end

    def resolve_finish_mat_name(master, finish_key, fallback_mat: 'MAT613__Metal__Ironmongery__Bronze')
      key = finish_key.to_s.strip
      return key if key.start_with?('MAT')
      candidates = []
      candidates.concat(Array(master['Finishes'])) if master.is_a?(Hash)
      candidates.concat(Array(master.dig('Materials', 'Finishes'))) if master.is_a?(Hash)
      candidates.concat(Array(master.dig('CasementStays', 'Finishes'))) if master.is_a?(Hash)
      hit = candidates.find do |f|
        next false unless f.is_a?(Hash)
        f['ValeSpecName'].to_s.casecmp(key).zero? || f['Name'].to_s.casecmp(key).zero?
      end
      hit ? (hit['MatCode'] || hit['Material'] || fallback_mat).to_s : fallback_mat
    end

    # -------------------------------------------------------------------------
    # REGION | Zero-Root-Write Definition, Showcase & Atomic Helpers
    # -------------------------------------------------------------------------

    # Idempotent definition factory: never creates #1/#2 duplicates and never
    # writes loose geometry onto model.entities.
    def ensure_definition(model, def_name)
      defn = model.definitions[def_name]
      if defn
        defn.entities.clear!
      else
        defn = model.definitions.add(def_name)
      end
      defn
    end

    # Idempotent showcase container lookup/creation on model.entities.
    # Call ONLY for the agent's own assigned showcase group.
    def ensure_showcase_group(model, group_name, clear_existing: false)
      grp = model.entities.grep(Sketchup::Group).find { |g| g.name == group_name }
      if grp
        grp.entities.clear! if clear_existing
      else
        grp = model.entities.add_group
        grp.name = group_name
      end
      grp
    end

    # Single-undo transaction wrapper with dry-run zero-trace rollback.
    # Verifies model.active_path is empty on entry and exit.
    def run_atomic(model, op_name, dry: false)
      raise 'No active SketchUp model.' unless model
      unless model.active_path.nil? || model.active_path.empty?
        raise "Model active_path must be empty before #{op_name}."
      end

      op_started = false
      result = nil
      begin
        model.start_operation(op_name, true)
        op_started = true
        result = yield
        raise 'VG03_DRY_RUN_ROLLBACK' if dry
        model.commit_operation
        op_started = false
        result
      rescue StandardError => err
        model.abort_operation if op_started
        if err.message == 'VG03_DRY_RUN_ROLLBACK'
          return result.is_a?(Hash) ? result.merge('dry_run' => true, 'rolled_back' => true) : { 'dry_run' => true, 'rolled_back' => true, 'result' => result }
        end
        raise
      end
    end

    # -------------------------------------------------------------------------
    # REGION | DataLib v1.15.0 SSOT Material Loader (MAT### & MTE###)
    # -------------------------------------------------------------------------

    def datalib_dir
      appdata = ENV['APPDATA'].to_s.tr('\\', '/')
      File.join(appdata, 'SketchUp', 'SketchUp 2027', 'SketchUp', 'Plugins', 'Na__Common__DataLib__CoreSuEntityStandards')
    end

    def parse_rgb(val)
      return [val[0].to_i, val[1].to_i, val[2].to_i] if val.is_a?(Array) && val.length >= 3
      m = val.to_s.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)
      m ? [m[1].to_i, m[2].to_i, m[3].to_i] : nil
    end

    def load_datalib_palette
      @datalib_palette ||= begin
        palette = {}
        dir = datalib_dir
        [
          File.join(dir, 'Na__DataLib__CoreIndex__Materials__.json'),
          File.join(dir, 'Na__DataLib__CoreIndex__EdgeMaterials__.json')
        ].each do |fpath|
          next unless File.file?(fpath)
          doc = JSON.parse(File.read(fpath, encoding: 'UTF-8'))
          roots = [
            doc['Na__DataLib__CoreIndex__Materials'],
            doc['Na__DataLib__CoreIndex__EdgeMaterials']
          ].compact
          roots.each do |lib|
            lib.each_value do |series|
              next unless series.is_a?(Hash)
              series.each do |mat_key, cfg|
                next unless cfg.is_a?(Hash)
                rgb = parse_rgb(cfg['RgbValue'] || cfg['SketchUpRgb'] || cfg['Rgb'] || cfg['BaseColor'] || cfg['BaseColorRgb'])
                hex = cfg['HexValue'].to_s
                if rgb.nil? && hex =~ /\A#([0-9a-fA-F]{6})\z/
                  h = Regexp.last_match(1)
                  rgb = [h[0, 2].to_i(16), h[2, 2].to_i(16), h[4, 2].to_i(16)]
                end
                entry = {
                  rgb: rgb || [220, 220, 220],
                  opacity: (cfg['Opacity'] || 1.0).to_f,
                  roughness: cfg['PbrRoughness'],
                  metallic: cfg['PbrMetallic']
                }
                palette[mat_key] = entry
                su_name = cfg['SketchUpName'].to_s.strip
                palette[su_name] = entry unless su_name.empty? || su_name == '__SKETCHUP_DEFAULT__'
              end
            end
          end
        end
        palette
      end
    end

    def ensure_material(model, mat_name, fallback_rgb: nil, fallback_alpha: 1.0)
      clean = mat_name.to_s.strip
      raise 'Material name cannot be empty.' if clean.empty?
      existing = model.materials[clean]
      return existing if existing

      spec = load_datalib_palette[clean]
      mat = model.materials.add(clean)
      rgb = (spec && spec[:rgb]) || fallback_rgb || [220, 220, 220]
      alpha = (spec && spec[:opacity]) || fallback_alpha
      mat.color = Sketchup::Color.new(rgb[0].to_i, rgb[1].to_i, rgb[2].to_i)
      mat.alpha = alpha.to_f if alpha.to_f < 1.0
      mat
    end

    def ensure_default_edge_mat(model)
      ensure_material(model, DEFAULT_EDGE_MAT, fallback_rgb: [51, 51, 51])
    end

    # -------------------------------------------------------------------------
    # REGION | Detail Library Metadata, 00__OriginPoint & ROT### Helpers
    # -------------------------------------------------------------------------

    def add_origin_marker(entities)
      grp = entities.add_group
      grp.name = ORIGIN_NAME
      d = mm(5.0)
      grp.entities.add_line(Geom::Point3d.new(-d, 0, 0), Geom::Point3d.new(d, 0, 0))
      grp.entities.add_line(Geom::Point3d.new(0, -d, 0), Geom::Point3d.new(0, d, 0))
      grp.entities.add_line(Geom::Point3d.new(0, 0, -d), Geom::Point3d.new(0, 0, d))
      grp.hidden = true
      grp
    end

    def add_rot_axis_group(entities, rot_name, p1_mm, p2_mm, edge_mat = nil)
      grp = entities.add_group
      grp.name = rot_name
      ed = grp.entities.add_line(pt_mm(p1_mm[0], p1_mm[1], p1_mm[2]), pt_mm(p2_mm[0], p2_mm[1], p2_mm[2]))
      ed.material = edge_mat if ed && edge_mat
      grp
    end

    def validate_slug!(slug)
      s = slug.to_s
      if s.length > MAX_SLUG_LEN
        raise "VG03 slug '#{s}' is #{s.length} chars (exceeds #{MAX_SLUG_LEN}-char limit)."
      end
      s
    end

    def stamp_detail_attributes(defn, vale_id:, tier:, name:)
      defn.set_attribute(DETAIL_ATTR_DICT, 'ValeId', vale_id.to_s)
      defn.set_attribute(DETAIL_ATTR_DICT, 'Tier', tier.to_s)
      defn.set_attribute(DETAIL_ATTR_DICT, 'Name', name.to_s)
    end

    # -------------------------------------------------------------------------
    # REGION | 2D Profile Math, DXF Bulge Tessellation & Curve Sampling
    # -------------------------------------------------------------------------

    def signed_area_2d(pts)
      area = 0.0
      n = pts.length
      return 0.0 if n < 3
      n.times do |i|
        a = pts[i]
        b = pts[(i + 1) % n]
        area += (a[0] * b[1] - b[0] * a[1])
      end
      0.5 * area
    end

    def ensure_ccw_2d(pts)
      signed_area_2d(pts) < 0.0 ? pts.reverse : pts.dup
    end

    def dedupe_loop_2d(pts, tol_mm = 0.01)
      out = []
      pts.each do |p|
        if out.empty? || Math.hypot(p[0] - out.last[0], p[1] - out.last[1]) > tol_mm
          out << [p[0].to_f, p[1].to_f]
        end
      end
      if out.length > 2 && Math.hypot(out.first[0] - out.last[0], out.first[1] - out.last[1]) <= tol_mm
        out.pop
      end
      out
    end

    # Tessellates DXF vertices_xyb_mm ([x, y, bulge]) into a 2D point chain.
    # Enforces min_chord_mm >= 0.2 mm (VG03 curve rule) and dihedral <= max_angle_deg.
    def tessellate_dxf_bulge_loop(vertices_xyb, closed: true, max_angle_deg: 15.0, min_chord_mm: 0.2)
      raw = Array(vertices_xyb).map { |v| [v[0].to_f, v[1].to_f, (v[2] || 0.0).to_f] }
      return [] if raw.length < 2

      explicit_closed = closed
      if raw.length >= 3 && Math.hypot(raw.first[0] - raw.last[0], raw.first[1] - raw.last[1]) < 0.01
        raw.pop
        explicit_closed = true
      end

      pts = []
      n = raw.length
      seg_count = explicit_closed ? n : (n - 1)

      seg_count.times do |i|
        p1 = raw[i]
        p2 = raw[(i + 1) % n]
        pts << [p1[0], p1[1]]
        bulge = p1[2]
        next if bulge.abs < 1.0e-6

        dx = p2[0] - p1[0]
        dy = p2[1] - p1[1]
        chord = Math.hypot(dx, dy)
        next if chord < 1.0e-6

        theta = 4.0 * Math.atan(bulge)
        half_sin = Math.sin(theta.abs * 0.5)
        next if half_sin < 1.0e-7

        radius = chord / (2.0 * half_sin)
        cot_half = (1.0 - bulge * bulge) / (2.0 * bulge)
        offset_h = 0.5 * chord * cot_half
        mx = 0.5 * (p1[0] + p2[0])
        my = 0.5 * (p1[1] + p2[1])
        cx = mx + offset_h * (-dy / chord)
        cy = my + offset_h * (dx / chord)

        arc_len = radius * theta.abs
        n_by_angle = (theta.abs * RAD_TO_DEG / max_angle_deg).ceil
        n_max_by_chord = [(arc_len / min_chord_mm).floor, 1].max
        n_seg = [[n_by_angle, 2].max, n_max_by_chord].min
        next if n_seg < 2

        a1 = Math.atan2(p1[1] - cy, p1[0] - cx)
        (1...n_seg).each do |step_i|
          ang = a1 + theta * (step_i.to_f / n_seg)
          pts << [cx + radius * Math.cos(ang), cy + radius * Math.sin(ang)]
        end
      end

      pts << [raw.last[0], raw.last[1]] unless explicit_closed
      explicit_closed ? dedupe_loop_2d(pts, 0.01) : pts
    end

    # Evaluates y(x) on a monotonically increasing-x 2D curve via linear interpolation.
    def eval_y_on_monotone_curve(pts_xy, x_query)
      sorted = pts_xy.sort_by { |p| p[0] }
      return sorted.first[1] if x_query <= sorted.first[0]
      return sorted.last[1] if x_query >= sorted.last[0]

      (0...(sorted.length - 1)).each do |i|
        a = sorted[i]
        b = sorted[i + 1]
        if x_query >= a[0] && x_query <= b[0]
          dx = b[0] - a[0]
          return a[1] if dx.abs < 1.0e-9
          t = (x_query - a[0]) / dx
          return a[1] + t * (b[1] - a[1])
        end
      end
      sorted.last[1]
    end

    # Uniformly resamples an open 2D polyline to n_samples points by arc length.
    def resample_polyline_2d(pts_xy, n_samples)
      raise 'n_samples must be >= 2' if n_samples < 2
      return pts_xy.dup if pts_xy.length < 2

      cum = [0.0]
      (1...pts_xy.length).each do |i|
        d = Math.hypot(pts_xy[i][0] - pts_xy[i - 1][0], pts_xy[i][1] - pts_xy[i - 1][1])
        cum << (cum.last + d)
      end
      total = cum.last
      return Array.new(n_samples) { pts_xy.first.dup } if total < 1.0e-9

      out = []
      j = 0
      n_samples.times do |k|
        target = total * (k.to_f / (n_samples - 1))
        j += 1 while j < cum.length - 2 && cum[j + 1] < target
        seg_len = cum[j + 1] - cum[j]
        t = seg_len < 1.0e-9 ? 0.0 : (target - cum[j]) / seg_len
        a = pts_xy[j]
        b = pts_xy[j + 1]
        out << [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
      end
      out
    end

    def circle_loop_2d(cx, cy, radius_mm, segs: 24)
      (0...segs).map do |k|
        ang = (2.0 * Math::PI * k) / segs
        [cx + radius_mm * Math.cos(ang), cy + radius_mm * Math.sin(ang)]
      end
    end

    # CCW rounded-rectangle / stadium-pill 2D loop with fixed deterministic vertex
    # count (4 * (corner_segs + 1)), allowing 1-to-1 matched perimeter bevels.
    # For a pure stadium/pill shape, set corner_r_mm = width_mm * 0.5.
    def rounded_rect_loop_2d(length_mm, width_mm, corner_r_mm, corner_segs: 4, cx: 0.0, cy: 0.0)
      hl = length_mm.to_f * 0.5
      hw = width_mm.to_f * 0.5
      r  = [[corner_r_mm.to_f, 0.0].max, [hl, hw].min - 0.001].min
      r  = 0.0 if corner_r_mm.to_f <= 1.0e-4

      if r <= 1.0e-4
        return [[cx - hl, cy - hw], [cx + hl, cy - hw], [cx + hl, cy + hw], [cx - hl, cy + hw]]
      end

      corners = [
        [cx + hl - r, cy - hw + r, -0.5 * Math::PI, 0.0],
        [cx + hl - r, cy + hw - r,  0.0,            0.5 * Math::PI],
        [cx - hl + r, cy + hw - r,  0.5 * Math::PI, Math::PI],
        [cx - hl + r, cy - hw + r,  Math::PI,       1.5 * Math::PI]
      ]
      pts = []
      corners.each do |ccx, ccy, a0, a1|
        (0..corner_segs).each do |k|
          ang = a0 + (a1 - a0) * (k.to_f / corner_segs)
          pts << [ccx + r * Math.cos(ang), ccy + r * Math.sin(ang)]
        end
      end
      pts
    end

    # CCW arc-ended plate 2D loop (matches CAD Family A mounting plate with
    # straight top/bottom span straight_len_mm, height width_mm, and convex end
    # arcs specified by positive end_projection_mm beyond each straight end).
    # Fixed deterministic vertex count: 2 * (end_segs + 1) for matched bevels.
    def arc_end_plate_loop_2d(straight_len_mm, height_mm, end_proj_mm, end_segs: 8, cx: 0.0, cy: 0.0)
      hs = straight_len_mm.to_f * 0.5
      hh = height_mm.to_f * 0.5
      p  = end_proj_mm.to_f
      raise 'end_proj_mm must be > 0 and <= height_mm * 0.5' unless p > 1.0e-4 && p <= hh + 1.0e-4

      radius = (hh * hh + p * p) / (2.0 * p)
      dx_c   = radius - p
      half_a = Math.atan2(hh, dx_c)

      pts = []
      # Right convex arc: -half_a -> +half_a
      rcx = cx + hs - dx_c
      (0..end_segs).each do |k|
        ang = -half_a + (2.0 * half_a) * (k.to_f / end_segs)
        pts << [rcx + radius * Math.cos(ang), cy + radius * Math.sin(ang)]
      end
      # Left convex arc: (pi - half_a) -> (pi + half_a)
      lcx = cx - hs + dx_c
      (0..end_segs).each do |k|
        ang = (Math::PI - half_a) + (2.0 * half_a) * (k.to_f / end_segs)
        pts << [lcx + radius * Math.cos(ang), cy + radius * Math.sin(ang)]
      end
      pts
    end

    # Smooth Hermite cubic step (0 for t <= 0, 1 for t >= 1).
    def smoothstep(t)
      c = [[t.to_f, 0.0].max, 1.0].min
      c * c * (3.0 - 2.0 * c)
    end

    # -------------------------------------------------------------------------
    # REGION | Face Orientation, 22.5-deg Smoothing & Solid Verification
    # -------------------------------------------------------------------------

    def paint_face(face, mat)
      return unless face && face.valid? && mat
      face.material = mat
      face.back_material = mat
    end

    def add_oriented_face(entities, pts_in, outward_normal, mat)
      face = entities.add_face(pts_in)
      return nil unless face && face.valid?
      if outward_normal && face.normal.dot(outward_normal) < 0.0
        face.reverse!
      end
      paint_face(face, mat)
      face
    end

    def newell_normal_3d(pts)
      nx = 0.0
      ny = 0.0
      nz = 0.0
      n = pts.length
      n.times do |i|
        a = pts[i]
        b = pts[(i + 1) % n]
        nx += (a.y - b.y) * (a.z + b.z)
        ny += (a.z - b.z) * (a.x + b.x)
        nz += (a.x - b.x) * (a.y + b.y)
      end
      vec = Geom::Vector3d.new(nx, ny, nz)
      vec.length > 1.0e-12 ? vec.normalize : Geom::Vector3d.new(0, 0, 1)
    end

    def plane_map_handedness(plane_map)
      o0 = plane_map.call(0.0, 0.0, 0.0)
      eu = plane_map.call(1.0, 0.0, 0.0)
      ev = plane_map.call(0.0, 1.0, 0.0)
      ew = plane_map.call(0.0, 0.0, 1.0)
      vu = Geom::Vector3d.new(eu[0] - o0[0], eu[1] - o0[1], eu[2] - o0[2])
      vv = Geom::Vector3d.new(ev[0] - o0[0], ev[1] - o0[1], ev[2] - o0[2])
      vw = Geom::Vector3d.new(ew[0] - o0[0], ew[1] - o0[1], ew[2] - o0[2])
      det_pos = ((vu * vv) % vw) > 0.0
      [det_pos, vu.normalize, vv.normalize, vw.normalize]
    end

    def scale_group_entities!(grp, factor)
      return if (factor.to_f - 1.0).abs < 1.0e-9
      xf = Geom::Transformation.scaling(Geom::Point3d.new(0, 0, 0), factor.to_f)
      grp.entities.transform_entities(xf, grp.entities.to_a)
    end

    def cleanup_and_smooth_edges!(entities, edge_mat, smooth_deg: 22.5)
      # 1. Erase interior coplanar split edges sharing identical normal & material
      coplanar = entities.grep(Sketchup::Edge).select do |ed|
        next false unless ed.valid? && ed.faces.length == 2
        f0, f1 = ed.faces
        f0.normal.samedirection?(f1.normal) &&
          f0.material == f1.material &&
          f0.back_material == f1.back_material &&
          (f0.plane[3] - f1.plane[3]).abs < 1.0e-4
      end
      entities.erase_entities(coplanar) unless coplanar.empty?

      # 2. Apply 22.5-deg smoothing rule and paint every edge
      entities.grep(Sketchup::Edge).each do |ed|
        next unless ed.valid?
        if ed.faces.length == 2
          f0, f1 = ed.faces
          dot = [[f0.normal % f1.normal, -1.0].max, 1.0].min
          dihedral_deg = Math.acos(dot) * RAD_TO_DEG
          if dihedral_deg <= smooth_deg + 1.0e-4
            ed.soft = true
            ed.smooth = true
          else
            ed.soft = false
            ed.smooth = false
          end
        else
          ed.soft = false
          ed.smooth = false
        end
        ed.material = edge_mat if edge_mat
      end
    end

    def verify_solid_group!(grp, label)
      return unless grp.respond_to?(:manifold?)
      raise "#{label}: generated group is NOT manifold." unless grp.manifold?
      if grp.respond_to?(:volume) && grp.volume <= 0.0
        grp.entities.grep(Sketchup::Face).each(&:reverse!)
        raise "#{label}: solid volume still non-positive after normal flip." unless grp.volume > 0.0
      end
    end

    # -------------------------------------------------------------------------
    # REGION | Extruded, Chamfered & Countersunk Holed Plate Solid Builders
    # -------------------------------------------------------------------------

    def add_extruded_solid(parent_ents, group_name, loop_2d_mm, w0_mm, w1_mm, face_mat, edge_mat, scale_up: 10.0, &plane_map)
      pts_2d = ensure_ccw_2d(dedupe_loop_2d(loop_2d_mm, 0.01))
      raise "#{group_name}: profile has fewer than 3 vertices." if pts_2d.length < 3
      raise "#{group_name}: extrusion length must be positive." unless w1_mm > w0_mm

      det_pos, _vu, _vv, w_dir = plane_map_handedness(plane_map)
      grp = parent_ents.add_group
      grp.name = group_name
      ents = grp.entities
      sc = scale_up.to_f

      cap0_pts = pts_2d.map do |p|
        q = plane_map.call(p[0], p[1], w0_mm)
        pt_mm(q[0] * sc, q[1] * sc, q[2] * sc)
      end
      cap1_pts = pts_2d.map do |p|
        q = plane_map.call(p[0], p[1], w1_mm)
        pt_mm(q[0] * sc, q[1] * sc, q[2] * sc)
      end

      add_oriented_face(ents, det_pos ? cap0_pts.reverse : cap0_pts, w_dir.reverse, face_mat)
      add_oriented_face(ents, det_pos ? cap1_pts : cap1_pts.reverse, w_dir, face_mat)

      n = pts_2d.length
      n.times do |i|
        j = (i + 1) % n
        quad = det_pos ? [cap0_pts[i], cap0_pts[j], cap1_pts[j], cap1_pts[i]] : [cap0_pts[j], cap0_pts[i], cap1_pts[i], cap1_pts[j]]
        f = ents.add_face(quad)
        paint_face(f, face_mat) if f && f.valid?
      end

      scale_group_entities!(grp, 1.0 / sc)
      cleanup_and_smooth_edges!(ents, edge_mat)
      verify_solid_group!(grp, group_name)
      grp
    end

    def add_box_solid(parent_ents, group_name, x0, x1, y0, y1, z0, z1, face_mat, edge_mat)
      loop_xy = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
      add_extruded_solid(parent_ents, group_name, loop_xy, z0, z1, face_mat, edge_mat, scale_up: 1.0) do |u, v, w|
        [u, v, w]
      end
    end

    # Extruded solid with matched-vertex chamfers/bevels on bottom (w0) and/or top (w1).
    # inner_bot_2d / inner_top_2d must have identical vertex count and CCW ordering
    # as outer_2d (nil omits chamfer on that cap).
    def add_chamfered_extruded_solid(parent_ents, group_name, outer_2d_mm, w0_mm, w1_mm, face_mat, edge_mat,
                                     inner_bot_2d: nil, bot_bevel_h: 0.0,
                                     inner_top_2d: nil, top_bevel_h: 0.0,
                                     scale_up: 10.0, &plane_map)
      n = outer_2d_mm.length
      raise "#{group_name}: outer loop needs >= 3 vertices." if n < 3
      raise "#{group_name}: inner_bot_2d vertex mismatch." if inner_bot_2d && inner_bot_2d.length != n
      raise "#{group_name}: inner_top_2d vertex mismatch." if inner_top_2d && inner_top_2d.length != n

      rings_w = []
      if inner_bot_2d && bot_bevel_h > 1.0e-4
        rings_w << [inner_bot_2d, w0_mm]
        rings_w << [outer_2d_mm, w0_mm + bot_bevel_h]
      else
        rings_w << [outer_2d_mm, w0_mm]
      end

      if inner_top_2d && top_bevel_h > 1.0e-4
        rings_w << [outer_2d_mm, w1_mm - top_bevel_h]
        rings_w << [inner_top_2d, w1_mm]
      else
        rings_w << [outer_2d_mm, w1_mm]
      end

      sections = rings_w.map do |loop_2d, w_val|
        loop_2d.map { |p| plane_map.call(p[0], p[1], w_val) }
      end

      add_lofted_solid(parent_ents, group_name, sections, face_mat, edge_mat,
                       cap_start: true, cap_end: true, triangulate: false, scale_up: scale_up)
    end

    # Analytical 100% manifold plate solid with optional top-face perimeter bevel,
    # 0..N countersunk or straight circular through-holes, and 0..N polygonal
    # through-cutouts (e.g., hollow sliding-saddle bar tunnel).
    #
    # holes: array of hashes:
    #   { u: Float, v: Float, r_csk: Float, r_bore: Float, t_cone: Float (default 0.0), segs: Integer (default 16) }
    #   Countersink cone opens on the w = w1 (top/front) face and tapers down to w1 - t_cone.
    # cutout_loops_2d: array of 2D CCW loops punched straight through from w0 to w1.
    def add_holed_plate_solid(parent_ents, group_name, outer_base_2d_mm, w0_mm, w1_mm, face_mat, edge_mat,
                              outer_top_2d_mm: nil, bevel_h_mm: 0.0,
                              holes: [], cutout_loops_2d: [],
                              scale_up: 10.0, &plane_map)
      flip_outer = signed_area_2d(outer_base_2d_mm) < 0.0
      base_2d = flip_outer ? outer_base_2d_mm.reverse : outer_base_2d_mm.dup
      n = base_2d.length
      raise "#{group_name}: outer_base_2d_mm needs >= 3 vertices." if n < 3
      raise "#{group_name}: w1_mm must exceed w0_mm." unless w1_mm > w0_mm

      has_bevel = !outer_top_2d_mm.nil? && bevel_h_mm.to_f > 1.0e-4
      top_2d = has_bevel ? (flip_outer ? outer_top_2d_mm.reverse : outer_top_2d_mm.dup) : base_2d
      raise "#{group_name}: outer_top_2d_mm vertex count must match outer_base_2d_mm." if has_bevel && top_2d.length != n

      det_pos, vu, vv, w_dir = plane_map_handedness(plane_map)
      sc = scale_up.to_f
      map_pt = lambda do |u_mm, v_mm, w_mm|
        q = plane_map.call(u_mm, v_mm, w_mm)
        pt_mm(q[0] * sc, q[1] * sc, q[2] * sc)
      end

      grp = parent_ents.add_group
      grp.name = group_name
      ents = grp.entities

      w_shld = has_bevel ? (w1_mm - bevel_h_mm.to_f) : w1_mm
      ring_w0   = base_2d.map { |p| map_pt.call(p[0], p[1], w0_mm) }
      ring_shld = base_2d.map { |p| map_pt.call(p[0], p[1], w_shld) }
      ring_w1   = top_2d.map  { |p| map_pt.call(p[0], p[1], w1_mm) }

      n_bot = w_dir.reverse
      n_top = w_dir

      # 1. Bottom (flat back w0) and Top (CSK front w1) outer faces
      f_bot = add_oriented_face(ents, det_pos ? ring_w0.reverse : ring_w0, n_bot, face_mat)
      f_top = add_oriented_face(ents, det_pos ? ring_w1 : ring_w1.reverse, n_top, face_mat)
      raise "#{group_name}: failed to create plate caps." unless f_bot && f_top

      # 2. Outer perimeter vertical walls + optional top perimeter bevel ring
      n.times do |i|
        j = (i + 1) % n
        quad_side = det_pos ? [ring_w0[i], ring_w0[j], ring_shld[j], ring_shld[i]] : [ring_w0[j], ring_w0[i], ring_shld[i], ring_shld[j]]
        fs = ents.add_face(quad_side)
        paint_face(fs, face_mat) if fs && fs.valid?

        if has_bevel
          quad_bev = det_pos ? [ring_shld[i], ring_shld[j], ring_w1[j], ring_w1[i]] : [ring_shld[j], ring_shld[i], ring_w1[i], ring_w1[j]]
          fb = ents.add_face(quad_bev)
          paint_face(fb, face_mat) if fb && fb.valid?
        end
      end

      # 3. Punch circular CSK / straight through-holes & stitch internal cones/bores
      Array(holes).each do |h|
        hu     = h[:u].to_f
        hv     = h[:v].to_f
        r_bore = h[:r_bore].to_f
        r_csk  = (h[:r_csk] || r_bore).to_f
        t_cone = (h[:t_cone] || 0.0).to_f
        segs   = (h[:segs] || 16).to_i
        is_csk = (r_csk > r_bore + 1.0e-4) && (t_cone > 1.0e-4)
        w_cone = w1_mm - [t_cone, (w1_mm - w0_mm) - 0.15].min

        angles = (0...segs).map { |k| (2.0 * Math::PI * k) / segs }
        c_top  = angles.map { |a| map_pt.call(hu + (is_csk ? r_csk : r_bore) * Math.cos(a), hv + (is_csk ? r_csk : r_bore) * Math.sin(a), w1_mm) }
        c_bot  = angles.map { |a| map_pt.call(hu + r_bore * Math.cos(a), hv + r_bore * Math.sin(a), w0_mm) }
        c_mid  = is_csk ? angles.map { |a| map_pt.call(hu + r_bore * Math.cos(a), hv + r_bore * Math.sin(a), w_cone) } : nil

        disc_top = ents.add_face(c_top)
        disc_top.erase! if disc_top && disc_top.valid? && disc_top != f_top

        disc_bot = ents.add_face(c_bot)
        disc_bot.erase! if disc_bot && disc_bot.valid? && disc_bot != f_bot

        segs.times do |k|
          kn = (k + 1) % segs
          ang_mid = angles[k] + (Math::PI / segs)
          radial_in = Geom::Vector3d.new(
            -(vu.x * Math.cos(ang_mid) + vv.x * Math.sin(ang_mid)),
            -(vu.y * Math.cos(ang_mid) + vv.y * Math.sin(ang_mid)),
            -(vu.z * Math.cos(ang_mid) + vv.z * Math.sin(ang_mid))
          ).normalize

          if is_csk
            # Cone face normal tilts towards +w (out of countersink opening)
            dr = r_csk - r_bore
            dh = w1_mm - w_cone
            cone_n = Geom::Vector3d.new(
              radial_in.x * dh + w_dir.x * dr,
              radial_in.y * dh + w_dir.y * dr,
              radial_in.z * dh + w_dir.z * dr
            ).normalize
            add_oriented_face(ents, [c_top[k], c_top[kn], c_mid[kn], c_mid[k]], cone_n, face_mat)
            add_oriented_face(ents, [c_mid[k], c_mid[kn], c_bot[kn], c_bot[k]], radial_in, face_mat)
          else
            add_oriented_face(ents, [c_top[k], c_top[kn], c_bot[kn], c_bot[k]], radial_in, face_mat)
          end
        end
      end

      # 4. Punch polygonal through-cutouts (e.g., sliding stay tunnel)
      Array(cutout_loops_2d).each do |cut_raw|
        cut_2d = ensure_ccw_2d(dedupe_loop_2d(cut_raw, 0.01))
        next if cut_2d.length < 3
        p_bot = cut_2d.map { |p| map_pt.call(p[0], p[1], w0_mm) }
        p_top = cut_2d.map { |p| map_pt.call(p[0], p[1], w1_mm) }

        d_top = ents.add_face(p_top)
        d_top.erase! if d_top && d_top.valid? && d_top != f_top
        d_bot = ents.add_face(p_bot)
        d_bot.erase! if d_bot && d_bot.valid? && d_bot != f_bot

        m = cut_2d.length
        m.times do |i|
          j = (i + 1) % m
          # Inward normal for CCW cutout points to the left of (i -> j) in (u, v)
          du = cut_2d[j][0] - cut_2d[i][0]
          dv = cut_2d[j][1] - cut_2d[i][1]
          len = Math.hypot(du, dv)
          next if len < 1.0e-6
          in_u = -dv / len
          in_v =  du / len
          in_n = Geom::Vector3d.new(
            vu.x * in_u + vv.x * in_v,
            vu.y * in_u + vv.y * in_v,
            vu.z * in_u + vv.z * in_v
          ).normalize
          add_oriented_face(ents, [p_bot[i], p_bot[j], p_top[j], p_top[i]], in_n, face_mat)
        end
      end

      # Re-confirm cap normals after hole punching
      if f_top && f_top.valid? && f_top.normal.dot(n_top) < 0.0
        f_top.reverse!
        paint_face(f_top, face_mat)
      end
      if f_bot && f_bot.valid? && f_bot.normal.dot(n_bot) < 0.0
        f_bot.reverse!
        paint_face(f_bot, face_mat)
      end

      scale_group_entities!(grp, 1.0 / sc)
      cleanup_and_smooth_edges!(ents, edge_mat)
      verify_solid_group!(grp, group_name)
      grp
    end

    # -------------------------------------------------------------------------
    # REGION | Revolved Solids & Turned Threaded Stems (X, Y, or Z Axis)
    # -------------------------------------------------------------------------

    # Analytical revolved solid around local :z, :x, or :y axis at origin_mm.
    # profile_ra_mm is an ordered array of [radius_mm, axial_mm] from low to high.
    def add_revolved_solid(parent_ents, group_name, profile_ra_mm, radial_segs, face_mat, edge_mat,
                           scale_up: 10.0, axis: :z, origin_mm: [0.0, 0.0, 0.0])
      raw = profile_ra_mm.map { |ra| [ra[0].to_f, ra[1].to_f] }
      prof = []
      raw.each do |ra|
        if prof.empty? || (ra[0] - prof.last[0]).abs > 1.0e-4 || (ra[1] - prof.last[1]).abs > 1.0e-4
          prof << ra
        end
      end
      raise "#{group_name}: lathe profile needs at least 2 distinct points." if prof.length < 2

      grp = parent_ents.add_group
      grp.name = group_name
      ents = grp.entities
      sc = scale_up.to_f
      n_rad = radial_segs.to_i
      ox, oy, oz = origin_mm.map(&:to_f)

      # Map local cylindrical (u, v, ax) to world (x, y, z) with det = +1
      map_cyl = case axis.to_sym
                when :z then lambda { |u, v, ax| pt_mm((ox + u) * sc, (oy + v) * sc, (oz + ax) * sc) }
                when :x then lambda { |u, v, ax| pt_mm((ox + ax) * sc, (oy + u) * sc, (oz + v) * sc) }
                when :y then lambda { |u, v, ax| pt_mm((ox + v) * sc, (oy + ax) * sc, (oz + u) * sc) }
                else raise "Unsupported axis '#{axis}'. Use :x, :y, or :z."
                end

      ax_vec = case axis.to_sym
               when :z then Geom::Vector3d.new(0, 0, 1)
               when :x then Geom::Vector3d.new(1, 0, 0)
               when :y then Geom::Vector3d.new(0, 1, 0)
               end

      angles = (0...n_rad).map { |k| (2.0 * Math::PI * k) / n_rad }
      cos_a  = angles.map { |a| Math.cos(a) }
      sin_a  = angles.map { |a| Math.sin(a) }

      rings = prof.map do |r_mm, a_mm|
        if r_mm <= 1.0e-4
          map_cyl.call(0.0, 0.0, a_mm)
        else
          (0...n_rad).map { |k| map_cyl.call(r_mm * cos_a[k], r_mm * sin_a[k], a_mm) }
        end
      end

      if prof.first[0] > 1.0e-4
        add_oriented_face(ents, rings.first.reverse, ax_vec.reverse, face_mat)
      end

      (0...(rings.length - 1)).each do |i|
        r0 = rings[i]
        r1 = rings[i + 1]
        a0 = prof[i][1]
        a1 = prof[i + 1][1]

        if r0.is_a?(Geom::Point3d) && r1.is_a?(Array)
          n_rad.times do |k|
            kn = (k + 1) % n_rad
            f = ents.add_face([r0, r1[kn], r1[k]])
            paint_face(f, face_mat) if f && f.valid?
          end
        elsif r0.is_a?(Array) && r1.is_a?(Geom::Point3d)
          n_rad.times do |k|
            kn = (k + 1) % n_rad
            f = ents.add_face([r0[k], r0[kn], r1])
            paint_face(f, face_mat) if f && f.valid?
          end
        elsif r0.is_a?(Array) && r1.is_a?(Array)
          if (a1 - a0).abs < 1.0e-4
            step_n = prof[i + 1][0] < prof[i][0] ? ax_vec : ax_vec.reverse
            n_rad.times do |k|
              kn = (k + 1) % n_rad
              add_oriented_face(ents, [r0[k], r0[kn], r1[kn], r1[k]], step_n, face_mat)
            end
          else
            n_rad.times do |k|
              kn = (k + 1) % n_rad
              pts_q = a1 > a0 ? [r0[k], r0[kn], r1[kn], r1[k]] : [r0[kn], r0[k], r1[k], r1[kn]]
              f = ents.add_face(pts_q)
              paint_face(f, face_mat) if f && f.valid?
            end
          end
        end
      end

      if prof.last[0] > 1.0e-4
        add_oriented_face(ents, rings.last, ax_vec, face_mat)
      end

      scale_group_entities!(grp, 1.0 / sc)
      cleanup_and_smooth_edges!(ents, edge_mat)
      verify_solid_group!(grp, group_name)
      grp
    end

    # Revolved turned brass threaded stem with crisp ISO-like trapezoidal grooves
    # (every groove flank >= 0.25 mm for strict compliance with 0.2 mm rule).
    def add_revolved_threaded_stem(parent_ents, group_name, r_root_mm, r_crest_mm, a0_mm, a1_mm, pitch_mm,
                                   radial_segs, face_mat, edge_mat,
                                   lead_in_mm: 0.4, axis: :z, origin_mm: [0.0, 0.0, 0.0], scale_up: 10.0)
      prof = [[r_root_mm, a0_mm]]
      a_start = a0_mm + lead_in_mm
      a_end   = a1_mm - lead_in_mm
      if a_end > a_start + pitch_mm
        n_turns = ((a_end - a_start) / pitch_mm).floor
        actual_p = (a_end - a_start) / n_turns
        n_turns.times do |t|
          base = a_start + t * actual_p
          prof << [r_root_mm,  base]
          prof << [r_crest_mm, base + actual_p * 0.30]
          prof << [r_crest_mm, base + actual_p * 0.55]
          prof << [r_root_mm,  base + actual_p * 0.85]
        end
      else
        prof << [r_crest_mm, a_start]
        prof << [r_crest_mm, a_end]
      end
      prof << [r_root_mm, a1_mm]

      add_revolved_solid(parent_ents, group_name, prof, radial_segs, face_mat, edge_mat,
                         scale_up: scale_up, axis: axis, origin_mm: origin_mm)
    end

    # -------------------------------------------------------------------------
    # REGION | Sculptural 3D Swept-Section Loft Builder
    # -------------------------------------------------------------------------

    # Builds a 100% manifold solid by lofting across K >= 2 closed 3D sections.
    # Each section is an array of N identical-count [x_mm, y_mm, z_mm] points
    # ordered consistently around the forward sweep direction.
    # triangulate: true splits every skin quad along its shorter diagonal so
    # twisting/flaring sculptural forms (such as swan-neck spoon handles) never
    # drop non-planar faces.
    def add_lofted_solid(parent_ents, group_name, sections_3d_mm, face_mat, edge_mat,
                         cap_start: true, cap_end: true, triangulate: true, scale_up: 10.0)
      k_sec = sections_3d_mm.length
      raise "#{group_name}: loft requires >= 2 sections." if k_sec < 2
      n_pts = sections_3d_mm.first.length
      raise "#{group_name}: loft section requires >= 3 points." if n_pts < 3
      sections_3d_mm.each_with_index do |sec, idx|
        raise "#{group_name}: section #{idx} has #{sec.length} pts (expected #{n_pts})." unless sec.length == n_pts
      end

      grp = parent_ents.add_group
      grp.name = group_name
      ents = grp.entities
      sc = scale_up.to_f

      rings = sections_3d_mm.map do |sec|
        sec.map { |p| pt_mm(p[0] * sc, p[1] * sc, p[2] * sc) }
      end

      # Determine sweep direction alignment against Newell normal of first ring
      c0 = Geom::Point3d.new(
        rings[0].sum(&:x) / n_pts,
        rings[0].sum(&:y) / n_pts,
        rings[0].sum(&:z) / n_pts
      )
      c1 = Geom::Point3d.new(
        rings[1].sum(&:x) / n_pts,
        rings[1].sum(&:y) / n_pts,
        rings[1].sum(&:z) / n_pts
      )
      v_fwd   = c1 - c0
      n0      = newell_normal_3d(rings[0])
      fwd_pos = (n0 % v_fwd) >= 0.0

      if cap_start
        add_oriented_face(ents, fwd_pos ? rings.first.reverse : rings.first, fwd_pos ? n0.reverse : n0, face_mat)
      end

      (0...(k_sec - 1)).each do |si|
        r0 = rings[si]
        r1 = rings[si + 1]
        n_pts.times do |i|
          j = (i + 1) % n_pts
          p00 = r0[i]
          p10 = r0[j]
          p11 = r1[j]
          p01 = r1[i]
          if triangulate
            d_a = p00.distance(p11)
            d_b = p10.distance(p01)
            if d_a <= d_b
              t1 = fwd_pos ? [p00, p10, p11] : [p10, p00, p11]
              t2 = fwd_pos ? [p00, p11, p01] : [p11, p00, p01]
            else
              t1 = fwd_pos ? [p00, p10, p01] : [p10, p00, p01]
              t2 = fwd_pos ? [p10, p11, p01] : [p11, p10, p01]
            end
            f1 = ents.add_face(t1)
            f2 = ents.add_face(t2)
            paint_face(f1, face_mat) if f1 && f1.valid?
            paint_face(f2, face_mat) if f2 && f2.valid?
          else
            quad = fwd_pos ? [p00, p10, p11, p01] : [p10, p00, p01, p11]
            f = ents.add_face(quad)
            paint_face(f, face_mat) if f && f.valid?
          end
        end
      end

      if cap_end
        n_end = newell_normal_3d(rings.last)
        add_oriented_face(ents, fwd_pos ? rings.last : rings.last.reverse, fwd_pos ? n_end : n_end.reverse, face_mat)
      end

      scale_group_entities!(grp, 1.0 / sc)
      cleanup_and_smooth_edges!(ents, edge_mat)
      verify_solid_group!(grp, group_name)
      grp
    end

    # -------------------------------------------------------------------------
    # REGION | In-Memory Shared-Vertex Manifold MeshBuilder (Monolithic Castings)
    # -------------------------------------------------------------------------

    # Accumulates vertices (in mm) and oriented triangles/quads in memory so
    # multi-zone cast parts (forked clevis + crowned holed stay bar + underside
    # lug + 3D swan-neck spoon + tip ring eye) share exact vertices with zero
    # T-junctions, validate 2-manifoldness & signed volume in pure Ruby BEFORE
    # emitting to SketchUp, and scale cleanly from 10x -> 1x.
    class MeshBuilder
      attr_reader :verts_mm, :tris

      def initialize(quant_mm: 0.001)
        @quant_mm = quant_mm.to_f
        @verts_mm = []
        @v_index  = {}
        @tris     = []
      end

      # Interns a 3D point in mm and returns its integer vertex index.
      def add_vertex(x_mm, y_mm, z_mm)
        key = [
          (x_mm.to_f / @quant_mm).round,
          (y_mm.to_f / @quant_mm).round,
          (z_mm.to_f / @quant_mm).round
        ]
        idx = @v_index[key]
        return idx if idx

        idx = @verts_mm.length
        @verts_mm << [x_mm.to_f, y_mm.to_f, z_mm.to_f]
        @v_index[key] = idx
        idx
      end

      def add_ring(pts_3d_mm)
        pts_3d_mm.map { |p| add_vertex(p[0], p[1], p[2]) }
      end

      def add_tri(a, b, c)
        return if a == b || b == c || c == a
        @tris << [a, b, c]
      end

      # Splits quad (a, b, c, d) along its shorter diagonal for clean curvature.
      def add_quad(a, b, c, d)
        pa = @verts_mm[a]
        pb = @verts_mm[b]
        pc = @verts_mm[c]
        pd = @verts_mm[d]
        da = (pa[0] - pc[0])**2 + (pa[1] - pc[1])**2 + (pa[2] - pc[2])**2
        db = (pb[0] - pd[0])**2 + (pb[1] - pd[1])**2 + (pb[2] - pd[2])**2
        if da <= db
          add_tri(a, b, c)
          add_tri(a, c, d)
        else
          add_tri(a, b, d)
          add_tri(b, c, d)
        end
      end

      # Stitches two equal-length closed vertex-index rings (r0 -> r1).
      def stitch_closed_rings(r0, r1, flip: false)
        n = r0.length
        raise "Ring length mismatch: #{n} vs #{r1.length}" unless r1.length == n
        n.times do |i|
          j = (i + 1) % n
          if flip
            add_quad(r0[j], r0[i], r1[i], r1[j])
          else
            add_quad(r0[i], r0[j], r1[j], r1[i])
          end
        end
      end

      # Stitches two equal-length open vertex-index chains (c0 -> c1).
      def stitch_open_chains(c0, c1, flip: false)
        n = c0.length
        raise "Chain length mismatch: #{n} vs #{c1.length}" unless c1.length == n
        (0...(n - 1)).each do |i|
          j = i + 1
          if flip
            add_quad(c0[j], c0[i], c1[i], c1[j])
          else
            add_quad(c0[i], c0[j], c1[j], c1[i])
          end
        end
      end

      # Computes signed volume in mm3 (positive = outward CCW winding).
      def signed_volume_mm3
        vol6 = 0.0
        @tris.each do |a, b, c|
          p0 = @verts_mm[a]
          p1 = @verts_mm[b]
          p2 = @verts_mm[c]
          vol6 += p0[0] * (p1[1] * p2[2] - p1[2] * p2[1]) -
                  p0[1] * (p1[0] * p2[2] - p1[2] * p2[0]) +
                  p0[2] * (p1[0] * p2[1] - p1[1] * p2[0])
        end
        vol6 / 6.0
      end

      # Pure-Ruby pre-flight 2-manifold check: every directed half-edge (u, v)
      # must appear exactly once and have a matching twin (v, u).
      def validate_manifold!
        half_edges = Hash.new(0)
        @tris.each do |a, b, c|
          [[a, b], [b, c], [c, a]].each { |u, v| half_edges[[u, v]] += 1 }
        end

        dup_edges = []
        open_edges = []
        half_edges.each do |(u, v), count|
          dup_edges << [u, v, count] if count > 1
          open_edges << [u, v] unless half_edges[[v, u]] == 1
        end

        vol = signed_volume_mm3
        {
          'ok'              => dup_edges.empty? && open_edges.empty? && vol.abs > 1.0e-3,
          'vertices'        => @verts_mm.length,
          'triangles'       => @tris.length,
          'duplicate_edges' => dup_edges.length,
          'open_edges'      => open_edges.length,
          'volume_mm3'      => vol.round(3)
        }
      end

      # Emits the validated mesh into a SketchUp manifold solid group at 10x scale.
      def build_group!(parent_ents, group_name, face_mat, edge_mat, scale_up: 10.0)
        chk = validate_manifold!
        unless chk['ok']
          raise "#{group_name}: MeshBuilder pre-flight failed: #{chk.inspect}"
        end

        flip_all = chk['volume_mm3'] < 0.0
        sc = scale_up.to_f
        pts_su = @verts_mm.map { |p| Common.pt_mm(p[0] * sc, p[1] * sc, p[2] * sc) }

        grp = parent_ents.add_group
        grp.name = group_name
        ents = grp.entities

        # PolygonMesh bulk fill is ~20x faster than individual add_face calls
        # and avoids incremental coplanar intersection checks during construction.
        pm = Geom::PolygonMesh.new(@verts_mm.length, @tris.length)
        idx_map = pts_su.map { |pt| pm.add_point(pt) }
        @tris.each do |a, b, c|
          ia = idx_map[a]
          ib = idx_map[b]
          ic = idx_map[c]
          next if ia == ib || ib == ic || ic == ia
          if flip_all
            pm.add_polygon(ia, ic, ib)
          else
            pm.add_polygon(ia, ib, ic)
          end
        end

        ents.fill_from_mesh(pm, true, Geom::PolygonMesh::NO_SMOOTH_OR_HIDE)
        ents.grep(Sketchup::Face).each { |f| Common.paint_face(f, face_mat) }

        Common.scale_group_entities!(grp, 1.0 / sc)
        Common.cleanup_and_smooth_edges!(ents, edge_mat)
        Common.verify_solid_group!(grp, group_name)
        grp
      end
    end

    # -------------------------------------------------------------------------
    # REGION | Pre-Export Self-Audit (Manifold, Edges, Materials, Smoothing)
    # -------------------------------------------------------------------------

    def audit_definition(defn, smooth_deg: 22.5)
      unpainted_faces = 0
      unpainted_edges = 0
      coplanar_splits = 0
      hard_curved     = 0
      non_manifold    = []
      solid_count     = 0
      total_vol_mm3   = 0.0
      has_origin      = false

      walk = lambda do |ents, depth|
        ents.each do |ent|
          if ent.is_a?(Sketchup::Group)
            if ent.name == ORIGIN_NAME
              has_origin = true if depth == 1
              next
            end
            next if ent.name.to_s.start_with?('ROT')
            has_faces = ent.entities.any? { |c| c.is_a?(Sketchup::Face) }
            if has_faces
              solid_count += 1
              if ent.respond_to?(:manifold?) && !ent.manifold?
                non_manifold << ent.name
              elsif ent.respond_to?(:volume)
                total_vol_mm3 += ent.volume * (IN_TO_MM**3)
              end
            end
            walk.call(ent.entities, depth + 1)
          elsif ent.is_a?(Sketchup::ComponentInstance)
            walk.call(ent.definition.entities, depth + 1)
          elsif ent.is_a?(Sketchup::Face)
            unpainted_faces += 1 if ent.material.nil? || ent.back_material.nil?
          elsif ent.is_a?(Sketchup::Edge)
            if !ent.soft? && !ent.hidden?
              unpainted_edges += 1 if ent.material.nil?
              if ent.faces.length == 2
                f0, f1 = ent.faces
                dot = [[f0.normal % f1.normal, -1.0].max, 1.0].min
                deg = Math.acos(dot) * RAD_TO_DEG
                if deg < 0.05 && f0.material == f1.material
                  coplanar_splits += 1
                elsif deg <= smooth_deg
                  hard_curved += 1
                end
              end
            end
          end
        end
      end

      walk.call(defn.entities, 1)
      {
        'definition'          => defn.name,
        'has_origin_marker'   => has_origin,
        'solid_count'         => solid_count,
        'non_manifold_groups' => non_manifold,
        'total_volume_mm3'    => total_vol_mm3.round(2),
        'unpainted_faces'     => unpainted_faces,
        'unpainted_edges'     => unpainted_edges,
        'coplanar_splits'     => coplanar_splits,
        'hard_curved_edges'   => hard_curved,
        'ok'                  => has_origin && non_manifold.empty? && unpainted_faces == 0 && unpainted_edges == 0 && coplanar_splits == 0 && hard_curved == 0
      }
    end

    # Reports any pairs of direct solid sub-groups whose 3D bounding boxes overlap
    # by more than tol_mm in all three axes (fast pre-filter for collision checks).
    def find_bbox_overlaps(defn, tol_mm: 0.05)
      solids = defn.entities.grep(Sketchup::Group).select do |g|
        g.name != ORIGIN_NAME && !g.name.to_s.start_with?('ROT') && g.entities.any? { |e| e.is_a?(Sketchup::Face) }
      end
      tol_in = mm(tol_mm)
      hits = []
      (0...solids.length).each do |i|
        bi = solids[i].bounds
        ((i + 1)...solids.length).each do |j|
          bj = solids[j].bounds
          ox = [bi.max.x, bj.max.x].min - [bi.min.x, bj.min.x].max
          oy = [bi.max.y, bj.max.y].min - [bi.min.y, bj.min.y].max
          oz = [bi.max.z, bj.max.z].min - [bi.min.z, bj.min.z].max
          if ox > tol_in && oy > tol_in && oz > tol_in
            hits << {
              'a' => solids[i].name,
              'b' => solids[j].name,
              'overlap_bbox_mm' => [to_mm(ox).round(2), to_mm(oy).round(2), to_mm(oz).round(2)]
            }
          end
        end
      end
      hits
    end
  end
end
