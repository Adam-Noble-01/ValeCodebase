# =============================================================================
# VG03 RAINWATER GOODS - SHARED MANIFOLD GEOMETRY & DATALIB KIT
# =============================================================================
#
# FILE       : vg03_rw_common.rb
# PURPOSE    : Pure-Ruby watertight manifold solid builders (revolved solids,
#              hollow swept tubes, closed contour lofts, extruded prisms,
#              DXF bulge arc expansion, 22.5-deg smoothing, DataLib materials,
#              and 00__OriginPoint helpers) for Vale Rainwater Goods.
# CREATED    : 02-Dec-2026
#
# =============================================================================

require 'sketchup.rb'

module Vg03Rainwater
    [:NA_MM, :NA_SMOOTH_DEG, :NA_BEAD_SMOOTH_DEG, :NA_FLAT_CAP_NZ, :NA_BODY_MAT, :NA_BOLT_MAT, :NA_EDGE_MAT, :NA_EDGE_DET_MAT, :NA_EDGE_BRK_MAT, :NA_EDGE_BRK_DET_MAT].each do |c|
        remove_const(c) if const_defined?(c, false)
    end
    NA_MM               = 1.0 / 25.4
    NA_SMOOTH_DEG       = 22.5
    NA_BEAD_SMOOTH_DEG  = 38.0
    NA_FLAT_CAP_NZ      = 0.995
    NA_BODY_MAT         = 'MAT310__Paint__ValeCard__ValeWhite'
    NA_BOLT_MAT         = 'MAT616__Metal__Ironmongery__BrushedSteel'
    NA_EDGE_MAT         = 'MTE103__LineColour__MediumDarkGrey__L45'
    NA_EDGE_DET_MAT     = 'MTE104__LineColour__MidGrey__L60'
    NA_EDGE_BRK_MAT     = 'MTE104__LineColour__MidGrey__L60'
    NA_EDGE_BRK_DET_MAT = 'MTE105__LineColour__LightMidGrey__L70'

    def self.pt_mm(x, y, z)
        Geom::Point3d.new(x.to_f * NA_MM, y.to_f * NA_MM, z.to_f * NA_MM)
    end

    def self.ensure_ssot_edge_mat(model, sketchup_name, json_key, fallback_rgb)
        if defined?(Na__EdgeUtil__PaintDeepNestedEdges) && Na__EdgeUtil__PaintDeepNestedEdges.respond_to?(:na_material_for_key)
            mat = Na__EdgeUtil__PaintDeepNestedEdges.na_material_for_key(model, json_key) rescue nil
            return mat if mat && mat.name == sketchup_name
            mat2 = Na__EdgeUtil__PaintDeepNestedEdges.na_material_for_key(model, sketchup_name) rescue nil
            return mat2 if mat2 && mat2.name == sketchup_name
        end
        mat = model.materials[sketchup_name]
        unless mat
            mat = model.materials.add(sketchup_name)
            mat.color = Sketchup::Color.new(fallback_rgb[0], fallback_rgb[1], fallback_rgb[2])
        end
        mat
    end

    def self.ensure_materials(model)
        mats = {}
        # Face materials (SSOT DataLib)
        face_specs = {
            NA_BODY_MAT => [244, 242, 236], # MAT310__Paint__ValeCard__ValeWhite
            NA_BOLT_MAT => [198, 202, 206]  # MAT616__Metal__Ironmongery__BrushedSteel
        }
        face_specs.each do |name, rgb|
            mat = model.materials[name]
            unless mat
                mat = model.materials.add(name)
                mat.color = Sketchup::Color.new(rgb[0], rgb[1], rgb[2])
            end
            mats[name] = mat
        end
        # Edge materials (SSOT hierarchy: L45 main RWP bodies, L60 bracket bodies & relief, L70 bracket fixings/relief)
        mats[NA_EDGE_MAT]         = ensure_ssot_edge_mat(model, NA_EDGE_MAT,         'MTE103__LineColour__MediumDarkGrey__L50', [115, 115, 115])
        mats[NA_EDGE_DET_MAT]     = ensure_ssot_edge_mat(model, NA_EDGE_DET_MAT,     'MTE104__LineColour__MidGrey__L60',        [153, 153, 153])
        mats[NA_EDGE_BRK_MAT]     = mats[NA_EDGE_DET_MAT]
        mats[NA_EDGE_BRK_DET_MAT] = ensure_ssot_edge_mat(model, NA_EDGE_BRK_DET_MAT, 'MTE105__LineColour__LightMidGrey__L70',   [180, 180, 180])
        mats
    end

    def self.add_origin_marker(entities)
        og = entities.add_group
        og.name = '00__OriginPoint'
        s = 5.0 * NA_MM
        og.entities.add_line(Geom::Point3d.new(-s, 0, 0), Geom::Point3d.new(s, 0, 0))
        og.entities.add_line(Geom::Point3d.new(0, -s, 0), Geom::Point3d.new(0, s, 0))
        og.entities.add_line(Geom::Point3d.new(0, 0, -s), Geom::Point3d.new(0, 0, s))
        og.hidden = true
        og
    end

    def self.fresh_definition(model, def_name)
        existing = model.definitions[def_name]
        if existing
            existing.entities.clear!
            return existing
        end
        model.definitions.add(def_name)
    end

    # Paint all faces & edges, enforce outward normals on manifold groups, and smooth <= 22.5 deg
    def self.finish_solid_group(grp, face_mat, edge_mat, smooth_deg = NA_SMOOTH_DEG)
        ents = grp.entities
        faces = ents.grep(Sketchup::Face)
        edges = ents.grep(Sketchup::Edge)

        # Ensure outward orientation using SketchUp signed volume when manifold
        if grp.manifold? && grp.volume < 0.0
            faces.each(&:reverse!)
        end

        faces.each do |f|
            f.material      = face_mat
            f.back_material = face_mat
        end

        cos_thresh = Math.cos(smooth_deg * Math::PI / 180.0)
        edges.each do |e|
            e.material = edge_mat
            adj = e.faces
            if adj.length == 2
                dot = adj[0].normal.dot(adj[1].normal)
                if dot >= cos_thresh
                    e.soft   = true
                    e.smooth = true
                else
                    e.soft   = false
                    e.smooth = false
                end
            else
                e.soft   = false
                e.smooth = false
            end
        end
        grp
    end

    # Expand a DXF LWPOLYLINE (array of [x, y, bulge]) into dense [x, y] points
    def self.expand_bulge_poly(pts_xyb, closed = true, arc_segs = 8)
        out = []
        n = pts_xyb.length
        seg_count = closed ? n : (n - 1)
        seg_count.times do |i|
            p1 = pts_xyb[i]
            p2 = pts_xyb[(i + 1) % n]
            x1, y1, b = p1[0].to_f, p1[1].to_f, (p1[2] || 0.0).to_f
            x2, y2    = p2[0].to_f, p2[1].to_f
            out << [x1, y1] if out.empty? || Math.hypot(out[-1][0] - x1, out[-1][1] - y1) > 1e-4
            next if Math.hypot(x2 - x1, y2 - y1) < 1e-4

            if b.abs > 1e-5
                dx = x2 - x1
                dy = y2 - y1
                chord = Math.hypot(dx, dy)
                theta = 4.0 * Math.atan(b)
                rad   = chord / (2.0 * Math.sin(theta.abs / 2.0))
                mx    = (x1 + x2) * 0.5
                my    = (y1 + y2) * 0.5
                h_sq  = [0.0, rad * rad - (chord * 0.5) ** 2].max
                h     = Math.sqrt(h_sq)
                nx    = -dy / chord
                ny    = dx / chord
                sign  = ((b > 0 && theta.abs < Math::PI) || (b < 0 && theta.abs > Math::PI)) ? 1.0 : -1.0
                cx    = mx + sign * h * nx
                cy    = my + sign * h * ny
                a1    = Math.atan2(y1 - cy, x1 - cx)
                steps = [3, (arc_segs * (theta.abs / (Math::PI * 0.5))).ceil].max
                (1...steps).each do |k|
                    ang = a1 + theta * (k.to_f / steps)
                    out << [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)]
                end
            end
            unless closed && i == seg_count - 1
                out << [x2, y2] if Math.hypot(out[-1][0] - x2, out[-1][1] - y2) > 1e-4
            end
        end
        out
    end

    # Build a closed manifold solid by revolving a closed 2D (r, z) polygon around vertical axis (cx, cy)
    # profile_rz: array of [r_mm, z_mm] in CCW or CW order (must stay r >= 0; r = 0 allowed at top/bottom poles)
    def self.add_revolved_solid(parent_ents, name, profile_rz, cx_mm, cy_mm, segs, face_mat, edge_mat)
        grp = parent_ents.add_group
        grp.name = name
        mesh = Geom::PolygonMesh.new

        m = profile_rz.length
        rings = Array.new(m) do |i|
            r = profile_rz[i][0].to_f
            z = profile_rz[i][1].to_f
            if r.abs < 1e-4
                [mesh.add_point(pt_mm(cx_mm, cy_mm, z))]
            else
                Array.new(segs) do |j|
                    ang = 2.0 * Math::PI * j / segs
                    mesh.add_point(pt_mm(cx_mm + r * Math.cos(ang), cy_mm + r * Math.sin(ang), z))
                end
            end
        end

        m.times do |i|
            r1 = rings[i]
            r2 = rings[(i + 1) % m]
            next if r1.length == 1 && r2.length == 1
            if r1.length == 1
                p0 = r1[0]
                segs.times do |j|
                    j2 = (j + 1) % segs
                    mesh.add_polygon(p0, r2[j], r2[j2])
                end
            elsif r2.length == 1
                p0 = r2[0]
                segs.times do |j|
                    j2 = (j + 1) % segs
                    mesh.add_polygon(r1[j], p0, r1[j2])
                end
            else
                segs.times do |j|
                    j2 = (j + 1) % segs
                    mesh.add_polygon(r1[j], r2[j], r2[j2], r1[j2])
                end
            end
        end

        grp.entities.fill_from_mesh(mesh, true, 0)
        finish_solid_group(grp, face_mat, edge_mat)
    end

    # Build a watertight hollow circular tube swept along a YZ centreline:
    # stations: array of { :y => y_mm, :z => z_mm, :ty => ty, :tz => tz, :r_out => r_out, :r_in => r_in }
    # Optional :x_off => x_mm for 3D paths, and optional :cut_y => y_plane_mm on the last station (for shoe discharge mouth)
    def self.add_swept_hollow_tube(parent_ents, name, stations, x_center_mm, segs, face_mat, edge_mat, cut_y_last = nil)
        grp = parent_ents.add_group
        grp.name = name
        mesh = Geom::PolygonMesh.new

        outer_rings = []
        inner_rings = []
        stations.each_with_index do |st, idx|
            yc    = st[:y].to_f
            zc    = st[:z].to_f
            xc    = (st[:x] || x_center_mm).to_f
            ty    = st[:ty].to_f
            tz    = st[:tz].to_f
            tlen  = Math.hypot(ty, tz)
            ty   /= tlen
            tz   /= tlen
            # Normal in YZ plane perpendicular to tangent
            ny    = -tz
            nz    = ty
            r_out = st[:r_out].to_f
            r_in  = st[:r_in].to_f

            o_ring = []
            i_ring = []
            segs.times do |j|
                ang = 2.0 * Math::PI * j / segs
                ca  = Math.cos(ang)
                sa  = Math.sin(ang)

                # Outer point
                ox = xc + r_out * ca
                oy = yc + r_out * sa * ny
                oz = zc + r_out * sa * nz
                # Inner point
                ix = xc + r_in * ca
                iy = yc + r_in * sa * ny
                iz = zc + r_in * sa * nz

                if cut_y_last && idx == stations.length - 1 && ty.abs > 1e-4
                    to = (cut_y_last - oy) / ty
                    oy = cut_y_last
                    oz += to * tz
                    ti = (cut_y_last - iy) / ty
                    iy = cut_y_last
                    iz += ti * tz
                end

                o_ring << mesh.add_point(pt_mm(ox, oy, oz))
                i_ring << mesh.add_point(pt_mm(ix, iy, iz))
            end
            outer_rings << o_ring
            inner_rings << i_ring
        end

        (stations.length - 1).times do |k|
            o1 = outer_rings[k]; o2 = outer_rings[k + 1]
            i1 = inner_rings[k]; i2 = inner_rings[k + 1]
            segs.times do |j|
                j2 = (j + 1) % segs
                mesh.add_polygon(o1[j], o2[j], o2[j2], o1[j2])
                mesh.add_polygon(i1[j], i1[j2], i2[j2], i2[j])
            end
        end

        # Close start and end annuli
        o_first = outer_rings[0]; i_first = inner_rings[0]
        o_last  = outer_rings[-1]; i_last = inner_rings[-1]
        segs.times do |j|
            j2 = (j + 1) % segs
            mesh.add_polygon(o_first[j], o_first[j2], i_first[j2], i_first[j])
            mesh.add_polygon(o_last[j], i_last[j], i_last[j2], o_last[j2])
        end

        grp.entities.fill_from_mesh(mesh, true, 0)
        finish_solid_group(grp, face_mat, edge_mat)
    end

    # Helper: add a triangle to PolygonMesh only when all 3 vertices are distinct and non-collinear
    def self.add_tri_safe(mesh, i1, i2, i3)
        return if i1 == i2 || i2 == i3 || i3 == i1
        p1 = mesh.point_at(i1)
        p2 = mesh.point_at(i2)
        p3 = mesh.point_at(i3)
        v1 = p2 - p1
        v2 = p3 - p1
        return if v1.cross(v2).length < 1e-9
        mesh.add_polygon(i1, i2, i3)
    end

    # Helper: quantised 3D point key (0.25 mm) for reliable lookup after fill_from_mesh
    def self.pt_key_mm(pt)
        [(pt.x * 25.4 * 4.0).round, (pt.y * 25.4 * 4.0).round, (pt.z * 25.4 * 4.0).round]
    end

    def self.edge_pair_key(p1, p2)
        k1 = pt_key_mm(p1)
        k2 = pt_key_mm(p2)
        (k1 <=> k2) <= 0 ? [k1, k2] : [k2, k1]
    end

    # Build a watertight closed loft across an ordered loop of 3D rings (each ring same length N).
    # Triangulates every quad cleanly so non-planar faces are NEVER dropped, and ALWAYS softens
    # every pure triangulation diagonal!
    # Options:
    #   soft_ring_indices    : rings whose curved/interior edges soften up to 85 deg (unless explicitly crisp)
    #   crisp_meridian_specs : array of [j_indices_array, ring_k_range] whose meridian edges ALWAYS stay crisp
    #   crisp_ring_indices   : array of ring indices k whose horizontal perimeter loop ALWAYS stays crisp
    def self.add_closed_ring_loft(parent_ents, name, rings_xyz, face_mat, edge_mat, smooth_deg = NA_SMOOTH_DEG, soft_ring_indices = nil, crisp_meridian_specs = nil, crisp_ring_indices = nil)
        grp = parent_ents.add_group
        grp.name = name
        mesh = Geom::PolygonMesh.new

        m = rings_xyz.length
        n = rings_xyz[0].length
        idx_rings = rings_xyz.map do |ring|
            ring.map { |p| mesh.add_point(pt_mm(p[0], p[1], p[2])) }
        end

        diag_keys      = {}
        soft_zone_keys = {}
        crisp_keys     = {}
        soft_set       = soft_ring_indices  ? soft_ring_indices.each_with_object({})  { |idx, h| h[idx] = true } : {}
        crisp_ring_set = crisp_ring_indices ? crisp_ring_indices.each_with_object({}) { |idx, h| h[idx] = true } : {}

        # Precompute crisp meridian lookup: { k => { j => true } }
        crisp_merid_map = {}
        if crisp_meridian_specs
            crisp_meridian_specs.each do |j_list, k_range|
                k_range.each do |kk|
                    crisp_merid_map[kk] ||= {}
                    j_list.each { |jj| crisp_merid_map[kk][jj] = true }
                end
            end
        end

        m.times do |k|
            r1 = idx_rings[k]
            r2 = idx_rings[(k + 1) % m]
            in_soft_zone = soft_set[k] || soft_set[(k + 1) % m]
            km_map = crisp_merid_map[k]
            n.times do |j|
                j2 = (j + 1) % n
                add_tri_safe(mesh, r1[j], r2[j],  r2[j2])
                add_tri_safe(mesh, r1[j], r2[j2], r1[j2])
                # Pure triangulation diagonal (r1[j] <-> r2[j2]) -> ALWAYS soft+smooth!
                if r1[j] != r2[j2]
                    diag_keys[edge_pair_key(mesh.point_at(r1[j]), mesh.point_at(r2[j2]))] = true
                end
                # Explicit crisp horizontal perimeter ring (e.g. cornice cove bottom, waist bead borders)
                if crisp_ring_set[k] && r1[j] != r1[j2]
                    crisp_keys[edge_pair_key(mesh.point_at(r1[j]), mesh.point_at(r1[j2]))] = true
                end
                # Explicit crisp vertical/swept corner or shoulder meridian
                if km_map && km_map[j] && r1[j] != r2[j]
                    crisp_keys[edge_pair_key(mesh.point_at(r1[j]), mesh.point_at(r2[j]))] = true
                elsif in_soft_zone
                    soft_zone_keys[edge_pair_key(mesh.point_at(r1[j]), mesh.point_at(r2[j]))] = true if r1[j] != r2[j]
                    if soft_set[k] && !crisp_ring_set[k]
                        soft_zone_keys[edge_pair_key(mesh.point_at(r1[j]), mesh.point_at(r1[j2]))] = true if r1[j] != r1[j2]
                    end
                end
            end
        end

        grp.entities.fill_from_mesh(mesh, true, 0)
        finish_solid_group(grp, face_mat, edge_mat, smooth_deg)

        cos_soft = Math.cos(85.0 * Math::PI / 180.0)
        # Collect exact Z values of soft intermediate rings (not in crisp_ring_set) so NO horizontal straggler can ever survive!
        soft_ring_zs = []
        soft_set.each_key do |rk|
            next if crisp_ring_set[rk]
            soft_ring_zs << rings_xyz[rk][0][2].to_f
        end
        grp.entities.grep(Sketchup::Edge).each do |e|
            next unless e.faces.length == 2
            ek = edge_pair_key(e.start.position, e.end.position)
            z1 = e.start.position.z * 25.4
            z2 = e.end.position.z * 25.4
            is_soft_horiz = (z1 - z2).abs < 0.25 && soft_ring_zs.any? { |sz| (z1 - sz).abs < 0.25 }
            if crisp_keys[ek]
                e.soft   = false
                e.smooth = false
            elsif diag_keys[ek] || is_soft_horiz
                e.soft   = true
                e.smooth = true
            elsif soft_zone_keys[ek]
                dot = e.faces[0].normal.dot(e.faces[1].normal)
                if dot >= cos_soft
                    e.soft   = true
                    e.smooth = true
                end
            end
        end
        grp
    end

    # Build a clean extruded manifold prism from a 2D XY polygon between z0_mm and z1_mm
    def self.add_extruded_xy_solid(parent_ents, name, poly_xy, z0_mm, z1_mm, face_mat, edge_mat)
        grp = parent_ents.add_group
        grp.name = name
        pts = poly_xy.map { |p| pt_mm(p[0], p[1], z0_mm) }
        face = grp.entities.add_face(pts)
        raise "Failed to create XY face for #{name}" unless face
        face.reverse! if face.normal.z < 0
        face.pushpull((z1_mm - z0_mm) * NA_MM)
        finish_solid_group(grp, face_mat, edge_mat)
    end

    # Build a clean extruded manifold prism from a 2D XZ polygon between y0_mm and y1_mm (y0 < y1)
    def self.add_extruded_xz_solid(parent_ents, name, poly_xz, y0_mm, y1_mm, face_mat, edge_mat)
        grp = parent_ents.add_group
        grp.name = name
        pts = poly_xz.map { |p| pt_mm(p[0], y0_mm, p[1]) }
        face = grp.entities.add_face(pts)
        raise "Failed to create XZ face for #{name}" unless face
        face.reverse! if face.normal.y < 0
        face.pushpull((y1_mm - y0_mm) * NA_MM)
        finish_solid_group(grp, face_mat, edge_mat)
    end

    # Build a clean manifold box [x0..x1, y0..y1, z0..z1]
    def self.add_box_solid(parent_ents, name, x0, x1, y0, y1, z0, z1, face_mat, edge_mat)
        poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
        add_extruded_xy_solid(parent_ents, name, poly, z0, z1, face_mat, edge_mat)
    end

    # Reusable profile generator for Vale double-astragal cast collar (3" or 2.5")
    # Returns closed [r, z] profile (hollow cylinder with two semicircular r=5mm astragal bead rings)
    def self.astragal_collar_profile(r_in, r_body, r_bead, h_tot, z_low_bead, z_high_bead, z_base = 0.0, bead_segs = 10)
        pts = []
        # Outer profile going UP from z_base to z_base + h_tot
        pts << [r_body - 0.5, z_base]
        pts << [r_body,       z_base + 0.5]
        pts << [r_body,       z_base + z_low_bead - r_bead]
        (1...bead_segs).each do |k|
            ang = -Math::PI * 0.5 + Math::PI * k / bead_segs
            pts << [r_body + r_bead * Math.cos(ang), z_base + z_low_bead + r_bead * Math.sin(ang)]
        end
        pts << [r_body,       z_base + z_low_bead + r_bead]
        pts << [r_body,       z_base + z_high_bead - r_bead]
        (1...bead_segs).each do |k|
            ang = -Math::PI * 0.5 + Math::PI * k / bead_segs
            pts << [r_body + r_bead * Math.cos(ang), z_base + z_high_bead + r_bead * Math.sin(ang)]
        end
        pts << [r_body,       z_base + z_high_bead + r_bead]
        pts << [r_body,       z_base + h_tot - 0.5]
        pts << [r_body - 0.5, z_base + h_tot]
        # Inner bore going DOWN
        pts << [r_in,         z_base + h_tot]
        pts << [r_in,         z_base]
        pts
    end

    # Reusable side clamping lug ear (rounded tab + smooth 24-seg M8 bolt cap) for eared pipe collars
    def self.add_collar_ear_pair(parent_ents, cx_mm, cy_mm, z_mid_mm, r_collar_mm, ear_cx_mm, ear_r_mm, thick_mm, body_mat, bolt_mat, edge_mat, bolt_edge_mat = edge_mat)
        [-1.0, 1.0].each do |side|
            tag = side < 0 ? 'Left' : 'Right'
            x_root = cx_mm + side * r_collar_mm
            x_tip  = cx_mm + side * ear_cx_mm
            # Rounded stadium ear in XZ plane: 16-seg semicircle (11.25 deg/step -> buttery smooth tangent!)
            ear_pts = []
            ear_pts << [x_root, z_mid_mm - ear_r_mm]
            ear_pts << [x_tip,  z_mid_mm - ear_r_mm]
            (1...16).each do |k|
                ang = side > 0 ? (-Math::PI * 0.5 + Math::PI * k / 16.0) : (-Math::PI * 0.5 - Math::PI * k / 16.0)
                ear_pts << [x_tip + ear_r_mm * Math.cos(ang), z_mid_mm + ear_r_mm * Math.sin(ang)]
            end
            ear_pts << [x_tip,  z_mid_mm + ear_r_mm]
            ear_pts << [x_root, z_mid_mm + ear_r_mm]

            add_extruded_xz_solid(
                parent_ents,
                "SUB__CollarEar__#{tag}",
                ear_pts,
                cy_mm - thick_mm * 0.5,
                cy_mm + thick_mm * 0.5,
                body_mat, edge_mat
            )

            # Smooth 24-segment M8 bolt head (15 deg/step < 22.5 deg -> ZERO cylindrical facet stripes!)
            bolt_r = 4.2
            bolt_h = 3.5
            bolt_pts = Array.new(24) do |k|
                ang = 2.0 * Math::PI * k / 24.0
                [x_tip + bolt_r * Math.cos(ang), z_mid_mm + bolt_r * Math.sin(ang)]
            end
            add_extruded_xz_solid(
                parent_ents,
                "SUB__CollarEarBolt__#{tag}",
                bolt_pts,
                cy_mm - thick_mm * 0.5 - bolt_h,
                cy_mm - thick_mm * 0.5,
                bolt_mat, bolt_edge_mat
            )
        end
    end
end
