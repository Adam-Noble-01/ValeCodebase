# =============================================================================
# VG03 VALEVISION DETAIL LIBRARY - SHARED RUBY 3D GENERATOR HELPERS
# =============================================================================
#
# FILE       : vg03_su_common.rb
# MODULE     : Na__Vg03Generators::Common
# AUTHOR     : WORKER__ValeDetailAssets__3dModeller
# CREATED    : 01-Dec-2026
# PURPOSE    : Zero-root-write idempotent SketchUp 2027 geometry primitives,
#              exact DXF bulge-polyline tessellation (0.2 mm curve rule),
#              DataLib SSOT MAT### / MTE### material loader, 00__OriginPoint
#              and ROT### axis helpers, analytical lathe & extruded solid
#              builders, 22.5-deg smoothing, coplanar seam cleanup, and
#              pre-export manifold/edge auditing.
#
# RULES      :
#   - Never save the active SketchUp model.
#   - Never mutate pid 671564 (Telfer-Smith) or pid 621120.
#   - All dimensions read directly from VG03__MasterSetOut__v3.0__.json,
#     CasementWindowHinge__SurveyCalibration__.json, and
#     DxfExtract__CadFilesDump__.json (zero hardcoded geometry magic numbers).
#
# =============================================================================

require 'json'
require 'fileutils'

module Na__Vg03Generators
  module Common
    MM_TO_IN         = 1.0 / 25.4
    IN_TO_MM         = 25.4
    DEG_TO_RAD       = Math::PI / 180.0
    RAD_TO_DEG       = 180.0 / Math::PI
    ORIGIN_NAME      = '00__OriginPoint'.freeze
    DETAIL_ATTR_DICT = 'Na__DetailLibrary'.freeze
    DEFAULT_JOB_DIR  = 'D:/10_CoreLib__ValeCodebase/WebApps/Vale__VirtualServer/Vale__ValeVision__DetailLibrary/TEMP__AssetDump/90__AgentJob__VG03__HingesAndWindow'.freeze

    module_function

    # -------------------------------------------------------------------------
    # REGION | JSON Loading & Unit Conversion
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
      File.join(job_dir.to_s.tr('\\', '/'), '03__Specs', 'VG03__MasterSetOut__v3.0__.json')
    end

    def load_master_and_dxf(spec_path = nil, dxf_path = nil)
      sp = spec_path || default_master_spec_path
      master = load_json(sp)
      dp = dxf_path || master.dig('Meta', 'AuthoritativeInputs', 'DxfExtractCadDumpJson')
      raise 'DxfExtractCadDumpJson path missing in MasterSetOut JSON' if dp.to_s.empty?
      dxf = load_json(dp)
      [master, dxf]
    end

    def load_master_and_casement_survey(spec_path = nil, survey_path = nil)
      sp = spec_path || default_master_spec_path
      master = load_json(sp)
      sv_path = survey_path || master.dig('Meta', 'AuthoritativeInputs', 'CasementHingeSurveyJson')
      raise 'CasementHingeSurveyJson path missing in MasterSetOut JSON' if sv_path.to_s.empty?
      survey = load_json(sv_path)
      [master, survey]
    end

    # -------------------------------------------------------------------------
    # REGION | Zero-Root-Write Definition & Atomic Operation Helpers
    # -------------------------------------------------------------------------

    # Idempotent definition factory: never creates #1/#2 duplicate definitions
    # and never drops loose geometry onto model.entities.
    def ensure_definition(model, def_name)
      defn = model.definitions[def_name]
      if defn
        defn.entities.clear!
      else
        defn = model.definitions.add(def_name)
      end
      defn
    end

    # Single-undo execution wrapper with dry-run zero-trace rollback support.
    def run_atomic(model, op_name, dry: false)
      raise 'No active SketchUp model.' unless model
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
    # REGION | DataLib SSOT Material Loader (MAT### & MTE###)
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
      ensure_material(model, 'MTE102__LineColour__SoftBlack__L20', fallback_rgb: [51, 51, 51])
    end

    # -------------------------------------------------------------------------
    # REGION | Detail Library Helper Containers (00__OriginPoint & ROT###)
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

    # Single guide edge from p1_mm -> p2_mm defines Joint__PivotPointSuMm (p1)
    # and Joint__AxisSuVector (unit vector p2 - p1).
    def add_rot_axis_group(entities, rot_name, p1_mm, p2_mm, edge_mat = nil)
      grp = entities.add_group
      grp.name = rot_name
      ed = grp.entities.add_line(pt_mm(p1_mm[0], p1_mm[1], p1_mm[2]), pt_mm(p2_mm[0], p2_mm[1], p2_mm[2]))
      ed.material = edge_mat if ed && edge_mat
      grp
    end

    def stamp_detail_attributes(defn, vale_id:, tier:, name:)
      defn.set_attribute(DETAIL_ATTR_DICT, 'ValeId', vale_id.to_s)
      defn.set_attribute(DETAIL_ATTR_DICT, 'Tier', tier.to_s)
      defn.set_attribute(DETAIL_ATTR_DICT, 'Name', name.to_s)
    end

    # -------------------------------------------------------------------------
    # REGION | Exact DXF Bulge-Polyline Tessellation (0.2 mm Min Curve Rule)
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

    # Convert DXF vertices_xyb_mm ([x, y, bulge]) into a clean closed 2D loop.
    # Clamps arc chords to >= min_chord_mm (0.2 mm VG03 rule) and dihedral <= max_angle_deg (15 deg).
    def tessellate_dxf_bulge_loop(vertices_xyb, closed: true, max_angle_deg: 15.0, min_chord_mm: 0.2)
      raw = Array(vertices_xyb).map { |v| [v[0].to_f, v[1].to_f, (v[2] || 0.0).to_f] }
      return [] if raw.length < 2

      # If open-flagged polyline explicitly repeats start vertex at end, strip duplicate tail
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
        # Signed perpendicular offset from chord midpoint along left normal (-dy/chord, dx/chord)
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

      dedupe_loop_2d(pts, 0.01)
    end

    # -------------------------------------------------------------------------
    # REGION | Face Orientation, Smoothing (22.5 deg) & Coplanar Cleanup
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

      # 2. Apply 22.5-deg smoothing rule and paint every displayed hard edge
      entities.grep(Sketchup::Edge).each do |ed|
        next unless ed.valid?
        if ed.faces.length == 2
          f0, f1 = ed.faces
          dot = [[f0.normal % f1.normal, -1.0].max, 1.0].min
          dihedral_deg = Math.acos(dot) * RAD_TO_DEG
          if dihedral_deg <= smooth_deg + 1.0e-4
            ed.soft = true
            ed.smooth = true
            ed.material = edge_mat if edge_mat
          else
            ed.soft = false
            ed.smooth = false
            ed.material = edge_mat if edge_mat
          end
        else
          ed.soft = false
          ed.smooth = false
          ed.material = edge_mat if edge_mat
        end
      end
    end

    # -------------------------------------------------------------------------
    # REGION | Analytical Manifold Solid Builders (Extrusion, Box & Lathe)
    # -------------------------------------------------------------------------

    # Build a closed manifold extruded solid directly from a 2D CCW loop.
    # plane_map maps [u_mm, v_mm, w_mm] -> [x_mm, y_mm, z_mm] where w runs w0..w1 (w1 > w0).
    # Automatically verifies positive volume & outward winding via right-hand rule.
    def add_extruded_solid(parent_ents, group_name, loop_2d_mm, w0_mm, w1_mm, face_mat, edge_mat, scale_up: 1.0, &plane_map)
      pts_2d = ensure_ccw_2d(dedupe_loop_2d(loop_2d_mm, 0.01))
      raise "#{group_name}: profile has fewer than 3 vertices." if pts_2d.length < 3
      raise "#{group_name}: extrusion length must be positive." unless w1_mm > w0_mm

      # Check handedness of plane_map at origin
      o0 = plane_map.call(0.0, 0.0, 0.0)
      eu = plane_map.call(1.0, 0.0, 0.0)
      ev = plane_map.call(0.0, 1.0, 0.0)
      ew = plane_map.call(0.0, 0.0, 1.0)
      vu = Geom::Vector3d.new(eu[0] - o0[0], eu[1] - o0[1], eu[2] - o0[2])
      vv = Geom::Vector3d.new(ev[0] - o0[0], ev[1] - o0[1], ev[2] - o0[2])
      vw = Geom::Vector3d.new(ew[0] - o0[0], ew[1] - o0[1], ew[2] - o0[2])
      det_pos = ((vu * vv) % vw) > 0.0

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

      w_dir = vw.normalize
      n0 = w_dir.reverse
      n1 = w_dir

      # End caps (CCW in (u,v) points along +w when det_pos, so cap0 reverses)
      add_oriented_face(ents, det_pos ? cap0_pts.reverse : cap0_pts, n0, face_mat)
      add_oriented_face(ents, det_pos ? cap1_pts : cap1_pts.reverse, n1, face_mat)

      # Side quads
      n = pts_2d.length
      n.times do |i|
        j = (i + 1) % n
        quad = det_pos ? [cap0_pts[i], cap0_pts[j], cap1_pts[j], cap1_pts[i]] : [cap0_pts[j], cap0_pts[i], cap1_pts[i], cap1_pts[j]]
        f = ents.add_face(quad)
        paint_face(f, face_mat) if f && f.valid?
      end

      if sc != 1.0
        xf_down = Geom::Transformation.scaling(Geom::Point3d.new(0, 0, 0), 1.0 / sc)
        ents.transform_entities(xf_down, ents.to_a)
      end

      cleanup_and_smooth_edges!(ents, edge_mat)
      verify_solid_group!(grp, group_name)
      grp
    end

    def add_box_solid(parent_ents, group_name, x0, x1, y0, y1, z0, z1, face_mat, edge_mat)
      loop_xy = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
      add_extruded_solid(parent_ents, group_name, loop_xy, z0, z1, face_mat, edge_mat) do |u, v, w|
        [u, v, w]
      end
    end

    # Compute 3D Newell polygon normal of an array of Geom::Point3d
    def newell_normal_3d(pts)
      nx = 0.0; ny = 0.0; nz = 0.0
      n = pts.length
      n.times do |i|
        a = pts[i]
        b = pts[(i + 1) % n]
        nx += (a.y - b.y) * (a.z + b.z)
        ny += (a.z - b.z) * (a.x + b.x)
        nz += (a.x - b.x) * (a.y + b.y)
      end
      Geom::Vector3d.new(nx, ny, nz).normalize
    end

    # Analytical 45-deg mitred moulding leg solid (zero booleans, exact vertex-matched
    # diagonal mitre caps, planar trapezoid side quads, 100% manifold).
    # Block yields [p0_xyz_mm, p1_xyz_mm] for each [s_mm, d_mm] profile vertex.
    def add_mitred_frame_leg(parent_ents, group_name, prof_sd_mm, face_mat, edge_mat, scale_up: 1.0)
      pts_sd = ensure_ccw_2d(dedupe_loop_2d(prof_sd_mm, 0.01))
      raise "#{group_name}: mitred profile has fewer than 3 vertices." if pts_sd.length < 3

      grp = parent_ents.add_group
      grp.name = group_name
      ents = grp.entities
      sc = scale_up.to_f

      cap0_pts = []
      cap1_pts = []
      pts_sd.each do |s_mm, d_mm|
        p0, p1 = yield(s_mm, d_mm)
        cap0_pts << pt_mm(p0[0] * sc, p0[1] * sc, p0[2] * sc)
        cap1_pts << pt_mm(p1[0] * sc, p1[1] * sc, p1[2] * sc)
      end

      v_sweep = cap1_pts[0] - cap0_pts[0]
      n_cap0  = newell_normal_3d(cap0_pts)
      n_cap1  = newell_normal_3d(cap1_pts)
      fwd_pos = (n_cap0 % v_sweep) > 0.0

      add_oriented_face(ents, fwd_pos ? cap0_pts.reverse : cap0_pts, fwd_pos ? n_cap0.reverse : n_cap0, face_mat)
      add_oriented_face(ents, fwd_pos ? cap1_pts : cap1_pts.reverse, fwd_pos ? n_cap1 : n_cap1.reverse, face_mat)

      n = pts_sd.length
      n.times do |i|
        j = (i + 1) % n
        quad = fwd_pos ? [cap0_pts[i], cap0_pts[j], cap1_pts[j], cap1_pts[i]] : [cap0_pts[j], cap0_pts[i], cap1_pts[i], cap1_pts[j]]
        f = ents.add_face(quad)
        paint_face(f, face_mat) if f && f.valid?
      end

      if sc != 1.0
        xf_down = Geom::Transformation.scaling(Geom::Point3d.new(0, 0, 0), 1.0 / sc)
        ents.transform_entities(xf_down, ents.to_a)
      end

      cleanup_and_smooth_edges!(ents, edge_mat)
      verify_solid_group!(grp, group_name)
      grp
    end

    # Analytical revolved solid around local Z axis (X=0, Y=0).
    # profile_rz_mm is an ordered array of [radius_mm, z_mm] from bottom z to top z.
    # Supports zero-radius pole tips (triangle fans) and sharp horizontal steps (consecutive same z).
    # Builds at scale_up (10x default) then scales down 0.1x to avoid SketchUp 0.0254 mm vertex merge.
    def add_revolved_solid(parent_ents, group_name, profile_rz_mm, radial_segs, face_mat, edge_mat, scale_up: 10.0)
      raw = profile_rz_mm.map { |rz| [rz[0].to_f, rz[1].to_f] }
      # Remove consecutive identical (r, z) duplicates
      prof = []
      raw.each do |rz|
        if prof.empty? || (rz[0] - prof.last[0]).abs > 1.0e-4 || (rz[1] - prof.last[1]).abs > 1.0e-4
          prof << rz
        end
      end
      raise "#{group_name}: lathe profile needs at least 2 distinct points." if prof.length < 2

      grp = parent_ents.add_group
      grp.name = group_name
      ents = grp.entities
      sc = scale_up.to_f
      n_rad = radial_segs.to_i

      angles = (0...n_rad).map { |k| (2.0 * Math::PI * k) / n_rad }
      cos_a = angles.map { |a| Math.cos(a) }
      sin_a = angles.map { |a| Math.sin(a) }

      # Precompute ring vertex points (or single pole Point3d if r <= 1e-4)
      rings = prof.map do |r_mm, z_mm|
        if r_mm <= 1.0e-4
          pt_mm(0.0, 0.0, z_mm * sc)
        else
          (0...n_rad).map { |k| pt_mm(r_mm * cos_a[k] * sc, r_mm * sin_a[k] * sc, z_mm * sc) }
        end
      end

      # Bottom cap if first point has radius > 0
      if prof.first[0] > 1.0e-4
        add_oriented_face(ents, rings.first.reverse, Geom::Vector3d.new(0, 0, -1), face_mat)
      end

      # Revolve bands between consecutive rings
      (0...(rings.length - 1)).each do |i|
        r0 = rings[i]
        r1 = rings[i + 1]
        z0 = prof[i][1]
        z1 = prof[i + 1][1]

        if r0.is_a?(Geom::Point3d) && r1.is_a?(Array)
          # Bottom apex pole fan (outward normal points downward/outward)
          n_rad.times do |k|
            kn = (k + 1) % n_rad
            f = ents.add_face([r0, r1[kn], r1[k]])
            paint_face(f, face_mat) if f && f.valid?
          end
        elsif r0.is_a?(Array) && r1.is_a?(Geom::Point3d)
          # Top apex pole fan (outward normal points upward/outward)
          n_rad.times do |k|
            kn = (k + 1) % n_rad
            f = ents.add_face([r0[k], r0[kn], r1])
            paint_face(f, face_mat) if f && f.valid?
          end
        elsif r0.is_a?(Array) && r1.is_a?(Array)
          # Annular flat step or conical/cylindrical quad band
          if (z1 - z0).abs < 1.0e-4
            # Horizontal step ring (outward normal is +Z if radius shrinks upward, -Z if radius grows upward)
            step_n = prof[i + 1][0] < prof[i][0] ? Geom::Vector3d.new(0, 0, 1) : Geom::Vector3d.new(0, 0, -1)
            n_rad.times do |k|
              kn = (k + 1) % n_rad
              add_oriented_face(ents, [r0[k], r0[kn], r1[kn], r1[k]], step_n, face_mat)
            end
          else
            n_rad.times do |k|
              kn = (k + 1) % n_rad
              pts_q = z1 > z0 ? [r0[k], r0[kn], r1[kn], r1[k]] : [r0[kn], r0[k], r1[k], r1[kn]]
              f = ents.add_face(pts_q)
              paint_face(f, face_mat) if f && f.valid?
            end
          end
        end
      end

      # Top cap if last point has radius > 0
      if prof.last[0] > 1.0e-4
        add_oriented_face(ents, rings.last, Geom::Vector3d.new(0, 0, 1), face_mat)
      end

      if sc != 1.0
        xf_down = Geom::Transformation.scaling(Geom::Point3d.new(0, 0, 0), 1.0 / sc)
        ents.transform_entities(xf_down, ents.to_a)
      end

      cleanup_and_smooth_edges!(ents, edge_mat)
      verify_solid_group!(grp, group_name)
      grp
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
  end
end
