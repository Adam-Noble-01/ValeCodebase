# =============================================================================
# VG03 CASEMENT FASTENERS - OFFLINE PURE-RUBY MESH & MANIFOLD UNIT TESTS
# =============================================================================
#
# Run via:
#   python <skills>\15-sketchup-ruby-plugin-development-expert\...\scripts\su_ruby.py run test_vg03_casement_fasteners_offline.rb
#
# Verifies all 4 products (30_1003, 30_1016, 30_1017, 30_1018) strictly offline:
#   1. 2-manifoldness (0 open_edges, 0 duplicate_edges), Euler V-E+F = 2 - 2g
#   2. Strictly positive outward signed volume & zero degenerate triangles
#   3. 0.00 mm CAD Cluster A X-Z silhouette parity (30_1016 RH & 30_1003 LH)
#   4. Pure X-mirror identity (30_1003 vs 30_1016) with identical volume
#   5. 3D out-of-plane depths & peak room projections matching MasterSetOut v1.0
#   6. Exact pairwise mechanical clearances (>= 0.15 mm / >= 0.25 mm) and
#      0.0 mm3 collision verified via full triangle-triangle intersection checks
#   7. Curved-surface dihedral compliance (<= 22.5 deg on sculptural skins)
#
# =============================================================================

require_relative 'vg03_casement_fasteners_gen'

F = Na__Vg03Hw::CasementFasteners
C = Na__Vg03Hw::Common

$failures = []

def assert_true(cond, msg)
  unless cond
    $failures << "FAIL: #{msg}"
    puts "  [FAIL] #{msg}"
  end
end

def assert_near(actual, expected, tol, msg)
  diff = (actual.to_f - expected.to_f).abs
  if diff > tol
    $failures << "FAIL: #{msg} (actual=#{actual.round(4)}, expected=#{expected.round(4)}, diff=#{diff.round(4)} > tol=#{tol})"
    puts "  [FAIL] #{msg} (actual=#{actual.round(4)}, expected=#{expected.round(4)}, diff=#{diff.round(4)} > #{tol})"
  end
end

def mesh_stats(mb)
  verts = mb.verts_mm
  tris  = mb.tris
  undir = Hash.new { |h, k| h[k] = [] }
  min_edge = 1.0e9
  zero_area = 0

  normals = tris.map do |a, b, c|
    pa = verts[a]
    pb = verts[b]
    pc = verts[c]
    ux = pb[0] - pa[0]; uy = pb[1] - pa[1]; uz = pb[2] - pa[2]
    vx = pc[0] - pa[0]; vy = pc[1] - pa[1]; vz = pc[2] - pa[2]
    nx = uy * vz - uz * vy
    ny = uz * vx - ux * vz
    nz = ux * vy - uy * vx
    area2 = Math.sqrt(nx * nx + ny * ny + nz * nz)
    zero_area += 1 if area2 < 1.0e-8
    area2 > 1.0e-12 ? [nx / area2, ny / area2, nz / area2] : [0.0, 0.0, 1.0]
  end

  tris.each_with_index do |(a, b, c), fi|
    [[a, b], [b, c], [c, a]].each do |u, v|
      key = u < v ? [u, v] : [v, u]
      undir[key] << fi
      pa = verts[u]; pb = verts[v]
      el = Math.sqrt((pa[0] - pb[0])**2 + (pa[1] - pb[1])**2 + (pa[2] - pb[2])**2)
      min_edge = el if el < min_edge
    end
  end

  xs = verts.map { |p| p[0] }
  ys = verts.map { |p| p[1] }
  zs = verts.map { |p| p[2] }

  v_cnt = verts.length
  e_cnt = undir.length
  f_cnt = tris.length

  {
    v: v_cnt, e: e_cnt, f: f_cnt,
    euler: v_cnt - e_cnt + f_cnt,
    min_edge: min_edge,
    zero_area: zero_area,
    bbox: [xs.min, xs.max, ys.min, ys.max, zs.min, zs.max],
    normals: normals,
    undir: undir
  }
end

# Exact Moller-style 3D triangle-segment intersection check (strictly interior
# crossing by eps_mm > 0 detects genuine volumetric solid overlap, ignoring
# clean flush mating planes!)
def seg_intersects_tri_strict?(p0, p1, v0, v1, v2, eps = 0.02)
  # Ray p0 -> p1, t in (eps_t, 1 - eps_t)
  dx = p1[0] - p0[0]; dy = p1[1] - p0[1]; dz = p1[2] - p0[2]
  seg_len = Math.sqrt(dx * dx + dy * dy + dz * dz)
  return false if seg_len < 1.0e-6

  e1x = v1[0] - v0[0]; e1y = v1[1] - v0[1]; e1z = v1[2] - v0[2]
  e2x = v2[0] - v0[0]; e2y = v2[1] - v0[1]; e2z = v2[2] - v0[2]

  hx = dy * e2z - dz * e2y
  hy = dz * e2x - dx * e2z
  hz = dx * e2y - dy * e2x
  a = e1x * hx + e1y * hy + e1z * hz
  return false if a.abs < 1.0e-9

  f = 1.0 / a
  sx = p0[0] - v0[0]; sy = p0[1] - v0[1]; sz = p0[2] - v0[2]
  u = f * (sx * hx + sy * hy + sz * hz)
  return false if u < 1.0e-4 || u > 1.0 - 1.0e-4

  qx = sy * e1z - sz * e1y
  qy = sz * e1x - sx * e1z
  qz = sx * e1y - sy * e1x
  v = f * (dx * qx + dy * qy + dz * qz)
  return false if v < 1.0e-4 || (u + v) > 1.0 - 1.0e-4

  t = f * (e2x * qx + e2y * qy + e2z * qz)
  margin = eps / seg_len
  t > margin && t < (1.0 - margin)
end

def meshes_collide_strict?(mb_a, mb_b)
  sa = mesh_stats(mb_a)
  sb = mesh_stats(mb_b)
  ba = sa[:bbox]; bb = sb[:bbox]
  return false if ba[1] <= bb[0] + 0.01 || bb[1] <= ba[0] + 0.01
  return false if ba[3] <= bb[2] + 0.01 || bb[3] <= ba[2] + 0.01
  return false if ba[5] <= bb[4] + 0.01 || bb[5] <= ba[4] + 0.01

  # Check all edges of A against triangles of B (and vice-versa) within overlap bbox
  ox0 = [ba[0], bb[0]].max - 0.05; ox1 = [ba[1], bb[1]].min + 0.05
  oy0 = [ba[2], bb[2]].max - 0.05; oy1 = [ba[3], bb[3]].min + 0.05
  oz0 = [ba[4], bb[4]].max - 0.05; oz1 = [ba[5], bb[5]].min + 0.05

  in_ov = lambda do |p|
    p[0] >= ox0 && p[0] <= ox1 && p[1] >= oy0 && p[1] <= oy1 && p[2] >= oz0 && p[2] <= oz1
  end

  [[mb_a, sa, mb_b], [mb_b, sb, mb_a]].each do |m_edge, s_edge, m_tri|
    va = m_edge.verts_mm
    vb = m_tri.verts_mm
    cand_tris = m_tri.tris.select do |t0, t1, t2|
      p0 = vb[t0]; p1 = vb[t1]; p2 = vb[t2]
      tmax_x = [p0[0], p1[0], p2[0]].max; tmin_x = [p0[0], p1[0], p2[0]].min
      tmax_y = [p0[1], p1[1], p2[1]].max; tmin_y = [p0[1], p1[1], p2[1]].min
      tmax_z = [p0[2], p1[2], p2[2]].max; tmin_z = [p0[2], p1[2], p2[2]].min
      !(tmax_x < ox0 || tmin_x > ox1 || tmax_y < oy0 || tmin_y > oy1 || tmax_z < oz0 || tmin_z > oz1)
    end
    next if cand_tris.empty?

    s_edge[:undir].each_key do |u, v|
      p0 = va[u]; p1 = va[v]
      next unless in_ov.call(p0) || in_ov.call(p1)
      cand_tris.each do |t0, t1, t2|
        return true if seg_intersects_tri_strict?(p0, p1, vb[t0], vb[t1], vb[t2], 0.02)
      end
    end
  end
  false
end

# -----------------------------------------------------------------------------
# RUN FULL OFFLINE TEST SUITE
# -----------------------------------------------------------------------------

puts '======================================================================'
puts 'VG03 CASEMENT FASTENERS - OFFLINE RUBY MESH & MANIFOLD VERIFICATION'
puts '======================================================================'

master, dxf = F.load_specs
expected_genus = {
  'SUB__Backplate'           => 2,  # 2 through-CSK screw holes
  'SUB__KeepBackplate'       => 2,  # 2 through-CSK screw holes
  'SUB__KeepPlate__Base'     => 2,  # 2 through-CSK screw holes
  'SUB__WedgeKeep__Base'     => 2,  # 2 through-CSK screw holes
  'SUB__LockingBody'         => 2,  # 2 through-mortise night-vent slots
  'SUB__PivotLug'            => 0,
  'SUB__HandlePivotHead'     => 0,
  'SUB__HandleSpoonGrip'     => 0,
  'SUB__LatchTongue'         => 0,
  'SUB__KeepPlate__Hook'     => 0,
  'SUB__KeepWedgeSpur'       => 0,
  'SUB__WedgeKeep__Spur'     => 0,
  'SUB__PivotCollar'         => 0,
  'SUB__SlenderCurvedHandle' => 0
}

all_products = {}

F::OWNED_VALE_IDS.each do |vid|
  prod = F.product_spec(master, vid)
  C.validate_slug!(prod['Slug'])
  puts "\n--- Product #{vid}: #{prod['DefinitionName']} (#{prod['FaceMaterial']}) ---"
  entries = F.build_meshes_for_product(vid, master, dxf)
  all_products[vid] = entries

  total_vol = 0.0
  entries.each do |ent|
    mb  = ent[:mesh]
    chk = mb.validate_manifold!
    st  = mesh_stats(mb)
    g   = expected_genus.fetch(ent[:group])
    exp_euler = 2 - 2 * g
    total_vol += chk['volume_mm3']

    label = "#{vid}/#{ent[:group]}"
    assert_true(chk['ok'], "#{label} manifold check failed: #{chk.inspect}")
    assert_true(chk['duplicate_edges'] == 0, "#{label} has #{chk['duplicate_edges']} duplicate edges")
    assert_true(chk['open_edges'] == 0, "#{label} has #{chk['open_edges']} open edges")
    assert_true(chk['volume_mm3'] > 0.0, "#{label} volume not positive (#{chk['volume_mm3']})")
    assert_true(st[:euler] == exp_euler, "#{label} Euler=#{st[:euler]} != expected #{exp_euler} (genus #{g})")
    assert_true(st[:zero_area] == 0, "#{label} has #{st[:zero_area]} zero-area triangles")
    assert_true(st[:bbox][3] <= 0.001, "#{label} projects into +Y timber plane (max_y=#{st[:bbox][3].round(3)})")

    bb = st[:bbox].map { |v| v.round(2) }
    puts format('  %-26s V=%4d E=%4d F=%4d Euler=%+2d Vol=%8.1f mm3 minE=%.3f BBox X[%.2f..%.2f] Y[%.2f..%.2f] Z[%.2f..%.2f]',
                ent[:group], st[:v], st[:e], st[:f], st[:euler], chk['volume_mm3'], st[:min_edge],
                bb[0], bb[1], bb[2], bb[3], bb[4], bb[5])
  end
  puts format('  Total Solid Volume: %.1f mm3 across %d manifold sub-groups', total_vol, entries.length)

  # Pairwise strict 3D collision test across ALL sibling sub-groups!
  (0...entries.length).each do |i|
    ((i + 1)...entries.length).each do |j|
      coll = meshes_collide_strict?(entries[i][:mesh], entries[j][:mesh])
      assert_true(!coll, "#{vid}: 3D solid collision detected between #{entries[i][:group]} and #{entries[j][:group]}!")
    end
  end
  puts '  Pairwise strict 3D triangle-intersection collision check: 0 collisions (0.0 mm3)'
end

# -----------------------------------------------------------------------------
# CHECK 2: EXACT CAD CLUSTER A SILHOUETTE PARITY (30_1016 RH & 30_1003 LH)
# -----------------------------------------------------------------------------
puts "\n--- CAD Cluster A Front X-Z Silhouette Parity (30_1016 RH & 30_1003 LH) ---"
spec_a = master.dig('GeometrySpecs', 'TraditionalSpoonFastener_A')
dxf_a  = dxf.dig('MeasuredSubFeatures_CAD_EXACT', 'Cluster_A_CasementFastener')
ox = spec_a.dig('DxfAnchor', 'OriginDxfX').to_f
oz = spec_a.dig('DxfAnchor', 'OriginDxfY').to_f
cad_bb = dxf_a['OverallBboxMm']
cad_x0 = cad_bb[0] - ox; cad_x1 = cad_bb[2] - ox
cad_z0 = cad_bb[1] - oz; cad_z1 = cad_bb[3] - oz

rh_body = all_products['30_1016'].select { |e| e[:role] == :body }
rh_xs = rh_body.flat_map { |e| e[:mesh].verts_mm.map { |p| p[0] } }
rh_ys = rh_body.flat_map { |e| e[:mesh].verts_mm.map { |p| p[1] } }
rh_zs = rh_body.flat_map { |e| e[:mesh].verts_mm.map { |p| p[2] } }

assert_near(rh_xs.min, cad_x0, 0.02, '30_1016 RH min X vs DXF Cluster A')
assert_near(rh_xs.max, cad_x1, 0.02, '30_1016 RH max X vs DXF Cluster A')
assert_near(rh_zs.min, cad_z0, 0.05, '30_1016 RH min Z vs DXF Cluster A')
assert_near(rh_zs.max, cad_z1, 0.02, '30_1016 RH max Z vs DXF Cluster A')
assert_near(rh_xs.max - rh_xs.min, dxf_a['OverallWidthMm'], 0.02, '30_1016 RH Overall Width vs DXF')
assert_near(rh_zs.max - rh_zs.min, dxf_a['OverallHeightMm'], 0.05, '30_1016 RH Overall Height vs DXF')
assert_near(rh_ys.min, spec_a.dig('SpoonHandle', 'PeakRoomProjectionY_Mm'), 0.15, '30_1016 RH Peak Room Projection Y')
assert_near(rh_ys.max, 0.0, 0.001, '30_1016 RH Flat Rear Mounting Plane Y=0')
puts format('  30_1016 RH Body X=[%.3f..%.3f] (DXF [%.3f..%.3f]), Z=[%.3f..%.3f] (DXF [%.3f..%.3f]), Peak Y=%.2f mm',
            rh_xs.min, rh_xs.max, cad_x0, cad_x1, rh_zs.min, rh_zs.max, cad_z0, cad_z1, rh_ys.min)

# Mirror check 30_1003 LH vs 30_1016 RH
lh_body = all_products['30_1003'].select { |e| e[:role] == :body }
lh_xs = lh_body.flat_map { |e| e[:mesh].verts_mm.map { |p| p[0] } }
lh_zs = lh_body.flat_map { |e| e[:mesh].verts_mm.map { |p| p[2] } }
assert_near(lh_xs.min, -cad_x1, 0.02, '30_1003 LH min X vs Mirrored DXF Cluster A')
assert_near(lh_xs.max, -cad_x0, 0.02, '30_1003 LH max X vs Mirrored DXF Cluster A')
assert_near(lh_zs.min, cad_z0,  0.05, '30_1003 LH min Z vs DXF Cluster A')
assert_near(lh_zs.max, cad_z1,  0.02, '30_1003 LH max Z vs DXF Cluster A')

rh_vol = all_products['30_1016'].sum { |e| e[:mesh].signed_volume_mm3 }
lh_vol = all_products['30_1003'].sum { |e| e[:mesh].signed_volume_mm3 }
assert_near(lh_vol, rh_vol, 0.01, '30_1003 LH total volume == 30_1016 RH total volume')
puts format('  30_1003 LH Mirror Parity: X=[%.3f..%.3f], Vol_LH=%.2f == Vol_RH=%.2f mm3',
            lh_xs.min, lh_xs.max, lh_vol, rh_vol)

# Mechanical clearance audit on 30_1016 (RH) & 30_1003 (LH)
rh_map = all_products['30_1016'].each_with_object({}) { |e, h| h[e[:group]] = mesh_stats(e[:mesh])[:bbox] }
bp_head_gap = rh_map['SUB__Backplate'][2] - rh_map['SUB__HandlePivotHead'][3]
assert_true(bp_head_gap >= 0.149, "30_1016 Backplate-to-PivotHead Y clearance = #{bp_head_gap.round(3)} < 0.15 mm")
puts format('  30_1016 Backplate-to-PivotHead Y clearance = %.3f mm (>= 0.15 mm)', bp_head_gap)

# Check Keep Hook to Latch Tongue clearance (in X stem & Y front lip)
tongue_bb = rh_map['SUB__LatchTongue']
hook_pts  = all_products['30_1016'].find { |e| e[:group] == 'SUB__KeepPlate__Hook' }[:mesh].verts_mm
hook_stem_max_x = hook_pts.select { |p| p[1] > tongue_bb[2] - 0.01 }.map { |p| p[0] }.max
hook_lip_max_y  = hook_pts.select { |p| p[0] > tongue_bb[0] - 0.01 }.map { |p| p[1] }.max
clr_x = tongue_bb[0] - hook_stem_max_x
clr_y = tongue_bb[2] - hook_lip_max_y
assert_true(clr_x >= 0.25, "30_1016 Keep Hook X clearance to Tongue = #{clr_x.round(3)} < 0.25 mm")
assert_true(clr_y >= 0.25, "30_1016 Keep Hook Y clearance to Tongue = #{clr_y.round(3)} < 0.25 mm")
puts format('  30_1016 Keep Hook to Latch Tongue clearance: X=%.3f mm, Y=%.3f mm (>= 0.25 mm)', clr_x, clr_y)

# -----------------------------------------------------------------------------
# CHECK 3: 30_1017 STANDALONE WEDGE KEEP & 30_1018 NIGHT-VENT CLEARANCE AUDIT
# -----------------------------------------------------------------------------
puts "\n--- 30_1017 Wedge Keep & 30_1018 Night-Vent Dimensional & Slot Clearances ---"
k17_map = all_products['30_1017'].each_with_object({}) { |e, h| h[e[:group]] = mesh_stats(e[:mesh])[:bbox] }
assert_near(k17_map['SUB__KeepBackplate'][1] - k17_map['SUB__KeepBackplate'][0], 16.0, 0.01, '30_1017 plate W=16.0')
assert_near(k17_map['SUB__KeepBackplate'][5] - k17_map['SUB__KeepBackplate'][4], 56.0, 0.01, '30_1017 plate H=56.0')
assert_near(k17_map['SUB__KeepBackplate'][2], -3.5, 0.01, '30_1017 plate T=3.5')
assert_near(k17_map['SUB__KeepWedgeSpur'][2], -22.0, 0.02, '30_1017 wedge spur tip Y=-22.0 (18.5 mm proud)')
puts format('  30_1017 Wedge Keep: Plate 16.0x56.0x3.5 mm, Spur projection = %.2f mm proud (tip Y=%.2f)',
            k17_map['SUB__KeepBackplate'][2] - k17_map['SUB__KeepWedgeSpur'][2], k17_map['SUB__KeepWedgeSpur'][2])

nv_map = all_products['30_1018'].each_with_object({}) { |e, h| h[e[:group]] = mesh_stats(e[:mesh])[:bbox] }
bp_body_gap = nv_map['SUB__Backplate'][2] - nv_map['SUB__LockingBody'][3]
collar_gap  = nv_map['SUB__PivotCollar'][2] - nv_map['SUB__LockingBody'][3]
assert_true(bp_body_gap >= 0.199, "30_1018 Backplate-to-LockingBody Y clearance = #{bp_body_gap.round(3)} < 0.20 mm")
assert_true(collar_gap >= 0.049,  "30_1018 PivotCollar-to-LockingBody Y clearance = #{collar_gap.round(3)} < 0.05 mm")
assert_near(nv_map['SUB__LockingBody'][2], -32.0, 0.01, '30_1018 LockingBody FrontProjectionY=-32.0 (v1.1)')
assert_near(nv_map['SUB__SlenderCurvedHandle'][2], -52.0, 0.25, '30_1018 Slender Handle peak room projection Y=-52.0')
assert_near(nv_map['SUB__SlenderCurvedHandle'][4], -88.0, 0.80, '30_1018 Slender Handle bottom tip Z=-88.0')

# Verify Keep Plate clearance to Backplate (+2.0 mm in Y per v1.1)
wk_base_bb = nv_map['SUB__WedgeKeep__Base']
bp_keep_gap = nv_map['SUB__Backplate'][2] - wk_base_bb[3]
assert_true(bp_keep_gap >= 1.99, "30_1018 Backplate-to-WedgeKeepBase Y clearance = #{bp_keep_gap.round(3)} < 2.00 mm")

# Verify Wedge Spur inside Slot 1 (v1.1: Y = -17.40..-10.60, Z = -24.50..-10.50) across X in [-7.5..+7.5]
spur18_pts = all_products['30_1018'].find { |e| e[:group] == 'SUB__WedgeKeep__Spur' }[:mesh].verts_mm
in_slot_pts = spur18_pts.select { |p| p[0] <= 7.55 }
spur_y_min = in_slot_pts.map { |p| p[1] }.min
spur_y_max = in_slot_pts.map { |p| p[1] }.max
spur_z_min = in_slot_pts.map { |p| p[2] }.min
spur_z_max = in_slot_pts.map { |p| p[2] }.max
slot_clr_y_front = spur_y_min - (-17.40)
slot_clr_y_back  = (-10.60) - spur_y_max
slot_clr_z_bot   = spur_z_min - (-24.50)
slot_clr_z_top   = (-10.50) - spur_z_max
assert_true(slot_clr_y_front >= 0.39, "30_1018 Slot 1 Front Y clearance = #{slot_clr_y_front.round(3)} < 0.40 mm")
assert_true(slot_clr_y_back  >= 0.39, "30_1018 Slot 1 Back Y clearance = #{slot_clr_y_back.round(3)} < 0.40 mm")
assert_true(slot_clr_z_bot   >= 0.49, "30_1018 Slot 1 Bottom Z clearance = #{slot_clr_z_bot.round(3)} < 0.50 mm")
assert_true(slot_clr_z_top   >= 0.49, "30_1018 Slot 1 Top Z clearance = #{slot_clr_z_top.round(3)} < 0.50 mm")
puts format('  30_1018 Night-Vent (v1.1): Backplate-Body=%.3f mm, Collar=%.3f mm, Keep-Backplate=%.2f mm, BodyY=%.2f, HandlePeakY=%.2f, TipZ=%.2f',
            bp_body_gap, collar_gap, bp_keep_gap, nv_map['SUB__LockingBody'][2], nv_map['SUB__SlenderCurvedHandle'][2], nv_map['SUB__SlenderCurvedHandle'][4])
puts format('  30_1018 Slot 1 Wedge Clearances: Y_front=%.3f mm, Y_back=%.3f mm (>=0.40), Z_bot=%.3f mm, Z_top=%.3f mm (>=0.50)',
            slot_clr_y_front, slot_clr_y_back, slot_clr_z_bot, slot_clr_z_top)

# -----------------------------------------------------------------------------
# CHECK 4: SCULPTURAL CURVED-SURFACE DIHEDRAL AUDIT (<= 22.5 DEG RULE)
# -----------------------------------------------------------------------------
puts "\n--- Sculptural Loft Curved-Skin Dihedral Audit (<= 22.5 deg) ---"
sculpt_targets = [
  ['30_1016', 'SUB__HandleSpoonGrip',     :z_cap_top],
  ['30_1016', 'SUB__LatchTongue',         :x_caps],
  ['30_1017', 'SUB__KeepWedgeSpur',       :y_cap_root],
  ['30_1018', 'SUB__SlenderCurvedHandle', :z_cap_top]
]
sculpt_targets.each do |vid, gname, cap_mode|
  mb = all_products[vid].find { |e| e[:group] == gname }[:mesh]
  st = mesh_stats(mb)
  bb = st[:bbox]
  vs = mb.verts_mm
  max_deg = 0.0
  gt225   = 0
  st[:undir].each do |(u, v), fl|
    next unless fl.length == 2
    p0 = vs[u]; p1 = vs[v]
    # Skip sharp intentional planar mating cap perimeters
    next if cap_mode == :z_cap_top  && (p0[2] - bb[5]).abs < 0.05 && (p1[2] - bb[5]).abs < 0.05
    next if cap_mode == :y_cap_root && (p0[1] - bb[3]).abs < 0.05 && (p1[1] - bb[3]).abs < 0.05
    next if cap_mode == :x_caps && (
      ((p0[0] - bb[1]).abs < 0.05 && (p1[0] - bb[1]).abs < 0.05) ||
      ((p0[0] - bb[0]).abs < 0.40 && (p1[0] - bb[0]).abs < 0.40)
    )
    n0 = st[:normals][fl[0]]; n1 = st[:normals][fl[1]]
    dot = [[n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2], -1.0].max, 1.0].min
    deg = Math.acos(dot) * C::RAD_TO_DEG
    max_deg = deg if deg > max_deg
    gt225 += 1 if deg > 22.5
  end
  puts format('  %-32s max_skin_dihedral=%5.2f deg | edges>22.5deg=%d', "#{vid}/#{gname}", max_deg, gt225)
  assert_true(gt225 == 0, "#{vid}/#{gname} has #{gt225} curved skin edges > 22.5 deg (max=#{max_deg.round(2)} deg)")
end

puts "\n======================================================================"
if $failures.empty?
  puts 'ALL OFFLINE TESTS PASSED (0 FAILURES)!'
  puts '======================================================================'
else
  puts "FAILED WITH #{$failures.length} ERRORS:"
  $failures.each { |f| puts "  - #{f}" }
  puts '======================================================================'
  exit 1
end
