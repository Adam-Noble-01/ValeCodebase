# =============================================================================
# VALE LANTERN DESIGNER MCP - DEMONSTRATION - THE SKETCHUP STAGE
# =============================================================================
#
# FILE       : Na__LanternDesignerMcp__Demo__SketchUpStage__.rb
# PURPOSE    : The SketchUp half of the directors' lantern demonstration: find and
#              measure a builders upstand drawn in the open model, caption every
#              step in the viewport, then lift the imported Vale lantern onto the
#              upstand a move at a time and prove the fit
# CREATED    : 17-Dec-2026 (the directors' lantern demonstration)
#
# DESCRIPTION:
# - Loaded into SketchUp by Na__LanternDesignerMcp__Demo__UpstandToLantern__.py
#   through the Na SketchUp MCP bridge. Nothing here runs on its own.
# - THE CAPTIONS ARE AN OVERLAY (SketchUp 2023+): drawn over the viewport every
#   frame, never geometry, never saved, never pickable. Removed at the end.
# - THE ANIMATION MOVES WITH move!: no undo step per frame. The finished place is
#   then set once in a named operation, so Adam's undo stack reads one step.
# - WORLD COORDINATES THROUGHOUT. Every open edit context is closed first, so the
#   walk from the model root with each instance's transformation is world.
# - THE UPSTAND IS FOUND, NOT NAMED. Any upward horizontal face set whose outline
#   is a rectangle with one rectangular hole, centred, of an even wall between
#   30 and 400 mm. The highest wins. Its base is found by a ray straight down
#   just outside its outer face; height is top less base.
#
# =============================================================================

require 'json'

module Na__LanternAgentDemo

  unless defined?(NA_OVERLAY_ID)                                               # <-- Loaded afresh by every run: set once, no warnings
    NA_OVERLAY_ID  = 'noble.vale.lantern_agent_demo'
    NA_DICT        = 'NaLanternAgentDemo'
    NA_MM          = 25.4
    NA_NAVY        = Sketchup::Color.new(23, 43, 58)
    NA_ORANGE      = Sketchup::Color.new(232, 136, 26)
    NA_GREEN       = Sketchup::Color.new(34, 150, 70)
    NA_WHITE       = Sketchup::Color.new(255, 255, 255)
    NA_SOFT        = Sketchup::Color.new(200, 214, 224)
  end

  @na_state  = { caption: nil, agent: 'Vale Lantern Agent', where: 'working in SketchUp', box: nil, ring: nil, dims: [], reveal: 0.0, fit: nil, pulse: 0.0 }
  @na_timers = []
  @na_overlay = nil

  # ---------------------------------------------------------------------------
  # REGION | The Overlay
  # ---------------------------------------------------------------------------

  class NaOverlay < Sketchup::Overlay
    def initialize
      super(NA_OVERLAY_ID, 'Vale Lantern Agent', description: 'Captions and measurements of the lantern demonstration')
    end

    def draw(view)
      Na__LanternAgentDemo.na_draw(view)
    rescue StandardError
      nil
    end
  end

  def self.na_state
    @na_state
  end

  def self.na_overlay_on(agent_name)
    model = Sketchup.active_model
    old = model.overlays.find { |overlay| overlay.overlay_id == NA_OVERLAY_ID }
    model.overlays.remove(old) if old
    @na_overlay = NaOverlay.new
    model.overlays.add(@na_overlay)
    @na_overlay.enabled = true
    @na_state = { caption: nil, agent: agent_name.to_s, where: 'working in SketchUp', box: nil, ring: nil, dims: [], reveal: 0.0, fit: nil, pulse: 0.0 }
    model.active_view.invalidate
    true
  end

  def self.na_overlay_off
    na_stop_timers
    model = Sketchup.active_model
    old = model.overlays.find { |overlay| overlay.overlay_id == NA_OVERLAY_ID }
    model.overlays.remove(old) if old
    @na_overlay = nil
    model.active_view.invalidate
    true
  end

  def self.na_caption(step, total, title, note)
    @na_state[:caption] = { step: step.to_i, total: total.to_i, title: title.to_s, note: note.to_s }
    Sketchup.active_model.active_view.invalidate
    true
  end

  def self.na_set(key, value)
    @na_state[key.to_sym] = value
    Sketchup.active_model.active_view.invalidate
    true
  end

  # endregion -----------------------------------------------------------------

  # ---------------------------------------------------------------------------
  # REGION | Drawing
  # ---------------------------------------------------------------------------

  def self.na_pt(xyz_mm)
    Geom::Point3d.new(xyz_mm[0] / NA_MM, xyz_mm[1] / NA_MM, xyz_mm[2] / NA_MM)
  end

  def self.na_quad(view, x, y, w, h, color)
    view.drawing_color = color
    view.draw2d(GL_QUADS, [Geom::Point3d.new(x, y, 0), Geom::Point3d.new(x + w, y, 0), Geom::Point3d.new(x + w, y + h, 0), Geom::Point3d.new(x, y + h, 0)])
  end

  def self.na_text_width(view, text, options)
    bounds = view.text_bounds(Geom::Point3d.new(0, 0, 0), text, options)
    bounds.width
  rescue StandardError
    text.length * (options[:pixel_size] || 16) * 0.55
  end

  def self.na_label(view, point3d, text, background)
    screen = view.screen_coords(point3d)
    options = { font: 'Segoe UI', pixel_size: 17, bold: true, color: NA_WHITE, align: TextAlignCenter }
    width = na_text_width(view, text, options) + 18
    na_quad(view, screen.x - width / 2.0, screen.y - 13, width, 26, background)
    view.draw_text(Geom::Point3d.new(screen.x, screen.y - 11, 0), text, options)
  end

  def self.na_draw(view)
    state = @na_state
    view.line_stipple = ''
    pulse = 1.0 + 0.5 * Math.sin(state[:pulse].to_f * Math::PI * 2.0)

    # THE UPSTAND | its top ring, its base and four corners, in orange
    if state[:box]
      box = state[:box]
      view.line_width = (3.0 * pulse).round.clamp(2, 6)
      view.drawing_color = NA_ORANGE
      top = box[:outer].map { |p| na_pt([p[0], p[1], box[:top]]) }
      base = box[:outer].map { |p| na_pt([p[0], p[1], box[:base]]) }
      inner = box[:inner].map { |p| na_pt([p[0], p[1], box[:top]]) }
      view.draw(GL_LINE_LOOP, top)
      view.draw(GL_LINE_LOOP, inner)
      view.draw(GL_LINE_LOOP, base)
      lines = []
      top.each_with_index { |p, i| lines << p << base[i] }
      view.draw(GL_LINES, lines)
    end

    # THE DIMENSIONS | each grows in turn as reveal passes its number
    (state[:dims] || []).each_with_index do |dim, index|
      share = (state[:reveal].to_f - index).clamp(0.0, 1.0)
      next if share <= 0.0
      a = na_pt(dim[:a])
      b = na_pt(dim[:b])
      off = Geom::Vector3d.new(dim[:off][0] / NA_MM, dim[:off][1] / NA_MM, dim[:off][2] / NA_MM)
      a2 = a.offset(off)
      b2 = b.offset(off)
      tip = Geom::Point3d.linear_combination(1.0 - share, a2, share, b2)
      view.line_width = 2
      view.drawing_color = NA_NAVY
      view.draw(GL_LINES, [a, a2, b, b2]) if off.length > 0
      view.line_width = 3
      view.draw(GL_LINES, [a2, tip])
      if share >= 1.0
        mid = Geom::Point3d.linear_combination(0.5, a2, 0.5, b2)
        na_label(view, mid, dim[:label], NA_NAVY)
      end
    end

    # THE FIT | the lantern's own upstand outline in green, and the proof
    if state[:fit]
      fit = state[:fit]
      view.line_width = 4
      view.drawing_color = NA_GREEN
      view.draw(GL_LINE_LOOP, fit[:outline].map { |p| na_pt(p) })
      na_label(view, na_pt(fit[:label_at]), fit[:label], NA_GREEN)
    end

    na_draw_caption(view, state)
    na_draw_chip(view, state)
  end

  def self.na_draw_chip(view, state)
    options = { font: 'Segoe UI', pixel_size: 17, bold: true, color: NA_WHITE, align: TextAlignLeft }
    small = { font: 'Segoe UI', pixel_size: 13, bold: false, color: NA_WHITE, align: TextAlignLeft }
    text = state[:agent].to_s
    width = [na_text_width(view, text, options), na_text_width(view, state[:where].to_s, small)].max + 46
    x = view.vpwidth - width - 24
    y = 20
    na_quad(view, x, y, width, 50, NA_ORANGE)
    view.drawing_color = NA_WHITE
    view.draw2d(GL_POLYGON, (0...16).map { |i| a = i * Math::PI / 8.0; Geom::Point3d.new(x + 20 + 6 * Math.cos(a), y + 25 + 6 * Math.sin(a), 0) })
    view.draw_text(Geom::Point3d.new(x + 34, y + 6, 0), text, options)
    view.draw_text(Geom::Point3d.new(x + 34, y + 28, 0), state[:where].to_s, small)
  end

  def self.na_draw_caption(view, state)
    caption = state[:caption]
    return unless caption
    head = { font: 'Segoe UI', pixel_size: 14, bold: true, color: NA_ORANGE, align: TextAlignLeft }
    title = { font: 'Segoe UI', pixel_size: 26, bold: true, color: NA_WHITE, align: TextAlignLeft }
    note = { font: 'Segoe UI', pixel_size: 18, bold: false, color: NA_SOFT, align: TextAlignLeft }
    step_text = caption[:total] > 0 ? "STEP #{caption[:step]} OF #{caption[:total]}" : 'VALE LANTERN AGENT'
    width = [na_text_width(view, step_text, head), na_text_width(view, caption[:title], title), na_text_width(view, caption[:note], note)].max + 52
    height = caption[:note].empty? ? 78 : 106
    x = 28
    y = view.vpheight - height - 28
    na_quad(view, x, y, width, height, NA_NAVY)
    na_quad(view, x, y, 7, height, NA_ORANGE)
    view.draw_text(Geom::Point3d.new(x + 26, y + 12, 0), step_text, head)
    view.draw_text(Geom::Point3d.new(x + 26, y + 30, 0), caption[:title], title)
    view.draw_text(Geom::Point3d.new(x + 26, y + 70, 0), caption[:note], note) unless caption[:note].empty?
  end

  # endregion -----------------------------------------------------------------

  # ---------------------------------------------------------------------------
  # REGION | Timers and the Camera
  # ---------------------------------------------------------------------------

  def self.na_stop_timers
    @na_timers.each { |id| UI.stop_timer(id) }
    @na_timers = []
  end

  # Runs block(t) for t from 0 to 1 over seconds, about 40 frames a second, then once at exactly 1.
  def self.na_animate(seconds, &block)
    started = Time.now
    timer = nil
    timer = UI.start_timer(0.025, true) do
      t = seconds.to_f <= 0 ? 1.0 : ((Time.now - started) / seconds.to_f).clamp(0.0, 1.0)
      begin
        block.call(t)
      rescue StandardError
        t = 1.0
      end
      Sketchup.active_model.active_view.invalidate
      if t >= 1.0
        UI.stop_timer(timer)
        @na_timers.delete(timer)
      end
    end
    @na_timers << timer
    true
  end

  def self.na_ease(t)
    t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2)**3) / 2.0
  end

  def self.na_pulse(seconds)
    na_animate(seconds) { |t| @na_state[:pulse] = t * (seconds.to_f / 0.9) }
  end

  def self.na_reveal(to_value, seconds)
    from = @na_state[:reveal].to_f
    na_animate(seconds) { |t| @na_state[:reveal] = from + (to_value.to_f - from) * t }
  end

  # The camera sent to frame these world points (mm) from a direction, as a smooth transition.
  def self.na_frame(points_mm, direction, seconds, margin = 1.18)
    view = Sketchup.active_model.active_view
    xs = points_mm.map { |p| p[0] }
    ys = points_mm.map { |p| p[1] }
    zs = points_mm.map { |p| p[2] }
    centre = [(xs.min + xs.max) / 2.0, (ys.min + ys.max) / 2.0, (zs.min + zs.max) / 2.0]
    radius = 0.5 * Math.sqrt((xs.max - xs.min)**2 + (ys.max - ys.min)**2 + (zs.max - zs.min)**2)
    radius = 1500.0 if radius < 1500.0
    fov = 35.0
    aspect = view.vpwidth.to_f / [view.vpheight.to_f, 1.0].max
    half = Math.tan(fov * Math::PI / 360.0)
    half = [half, half * aspect].min
    distance = radius * margin / half
    dir = Geom::Vector3d.new(*direction)
    dir.normalize!
    eye = [centre[0] + dir.x * distance, centre[1] + dir.y * distance, centre[2] + dir.z * distance]
    na_camera(eye, centre, seconds, fov)
    { eye: eye, target: centre, distance: distance.round(1) }
  end

  def self.na_camera(eye_mm, target_mm, seconds, fov = 35.0)
    view = Sketchup.active_model.active_view
    camera = Sketchup::Camera.new(na_pt(eye_mm), na_pt(target_mm), Z_AXIS)
    camera.perspective = true
    camera.fov = fov
    if seconds.to_f > 0
      view.camera = [camera, seconds.to_f]
    else
      view.camera = camera
    end
    true
  end

  # A slow turn round a point: start and sweep in degrees, about Z, at the given height and plan distance.
  def self.na_orbit(target_mm, distance_mm, height_mm, start_deg, sweep_deg, seconds)
    na_animate(seconds) do |t|
      angle = (start_deg + sweep_deg * na_ease(t)) * Math::PI / 180.0
      eye = [target_mm[0] + distance_mm * Math.cos(angle), target_mm[1] + distance_mm * Math.sin(angle), target_mm[2] + height_mm]
      na_camera(eye, target_mm, 0)
    end
  end

  # endregion -----------------------------------------------------------------

  # ---------------------------------------------------------------------------
  # REGION | Finding and Measuring the Upstand
  # ---------------------------------------------------------------------------

  def self.na_prepare
    model = Sketchup.active_model
    model.close_active while model.active_path && !model.active_path.empty?
    model.selection.clear
    Sketchup.active_model.select_tool(nil)
    true
  end

  def self.na_skip?(entity)
    return true if entity.get_attribute('VghLantern', 'RecordType') == 'ValeLanternRoot'
    return true if entity.get_attribute(NA_DICT, 'Run')
    name = entity.respond_to?(:definition) ? "#{entity.name} #{entity.definition.name}" : entity.name.to_s
    name.start_with?('ValeLantern__') || name.include?(' ValeLantern__')
  end

  def self.na_collect(entities, transformation, out)
    entities.each do |entity|
      next if entity.respond_to?(:hidden?) && entity.hidden?
      if entity.is_a?(Sketchup::Face)
        out << [entity, transformation]
      elsif entity.is_a?(Sketchup::Group) || entity.is_a?(Sketchup::ComponentInstance)
        next unless entity.layer.visible?
        next if na_skip?(entity)
        inner = entity.is_a?(Sketchup::Group) ? entity.entities : entity.definition.entities
        na_collect(inner, transformation * entity.transformation, out)
      end
    end
  end

  def self.na_mm(point, transformation)
    p = point.transform(transformation)
    [p.x * NA_MM, p.y * NA_MM, p.z * NA_MM]
  end

  # Loops of edges that only one face of the set uses: the outline of a set of faces.
  def self.na_outline_loops(faces)
    use = Hash.new(0)
    faces.each { |face| face.edges.each { |edge| use[edge] += 1 } }
    boundary = use.select { |_edge, count| count == 1 }.keys
    by_vertex = Hash.new { |h, k| h[k] = [] }
    boundary.each { |edge| by_vertex[edge.start] << edge; by_vertex[edge.end] << edge }
    left = boundary.dup
    loops = []
    until left.empty?
      first = left.shift
      chain = [first.start, first.end]
      current = first.end
      guard = 0
      while current != chain.first && guard < 5000
        guard += 1
        nxt = by_vertex[current].find { |edge| left.include?(edge) }
        break unless nxt
        left.delete(nxt)
        current = nxt.other_vertex(current)
        chain << current
      end
      chain.pop if chain.last == chain.first
      loops << chain if chain.length >= 3
    end
    loops
  end

  def self.na_simplify(points)
    pts = points.dup
    changed = true
    while changed && pts.length > 3
      changed = false
      pts.each_index do |i|
        a = pts[i - 1]
        b = pts[i]
        c = pts[(i + 1) % pts.length]
        u = [b[0] - a[0], b[1] - a[1]]
        v = [c[0] - b[0], c[1] - b[1]]
        lu = Math.hypot(*u)
        lv = Math.hypot(*v)
        if lu < 0.5 || lv < 0.5 || ((u[0] * v[1] - u[1] * v[0]).abs / (lu * lv)) < 0.001
          pts.delete_at(i)
          changed = true
          break
        end
      end
    end
    pts
  end

  def self.na_rectangle(points)
    pts = na_simplify(points)
    return nil unless pts.length == 4
    4.times do |i|
      a = pts[i - 1]
      b = pts[i]
      c = pts[(i + 1) % 4]
      u = [a[0] - b[0], a[1] - b[1]]
      v = [c[0] - b[0], c[1] - b[1]]
      cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(*u) * Math.hypot(*v))
      return nil if cos.abs > 0.002
    end
    s1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])
    s2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1])
    long_from, long_to = s1 >= s2 ? [pts[0], pts[1]] : [pts[1], pts[2]]
    angle = Math.atan2(long_to[1] - long_from[1], long_to[0] - long_from[0]) * 180.0 / Math::PI
    angle -= 180.0 while angle > 90.0
    angle += 180.0 while angle <= -90.0
    centre = [pts.map { |p| p[0] }.sum / 4.0, pts.map { |p| p[1] }.sum / 4.0]
    { points: pts, length: [s1, s2].max, width: [s1, s2].min, angle: angle, centre: centre, area: s1 * s2 }
  end

  def self.na_find_upstand
    na_prepare
    model = Sketchup.active_model
    faces = []
    na_collect(model.entities, Geom::Transformation.new, faces)
    sets = Hash.new { |h, k| h[k] = [] }
    faces.each do |face, transformation|
      normal = face.normal.transform(transformation)
      next if normal.length == 0
      normal.normalize!
      next unless normal.z > 0.999
      z = na_mm(face.vertices.first.position, transformation)[2]
      sets[[face.parent.object_id, transformation.to_a.map { |v| v.round(6) }, (z * 2).round]] << [face, transformation, z]
    end
    candidates = []
    sets.each_value do |rows|
      transformation = rows.first[1]
      z = rows.map { |row| row[2] }.sum / rows.length
      rects = na_outline_loops(rows.map(&:first)).map { |loop| na_rectangle(loop.map { |v| na_mm(v.position, transformation) }) }.compact
      rects.each do |outer|
        rects.each do |inner|
          next if inner.equal?(outer) || inner[:area] >= outer[:area]
          next if Math.hypot(outer[:centre][0] - inner[:centre][0], outer[:centre][1] - inner[:centre][1]) > 2.0
          turn = (outer[:angle] - inner[:angle]).abs % 180.0
          next unless turn < 0.5 || turn > 179.5
          wall_a = (outer[:length] - inner[:length]) / 2.0
          wall_b = (outer[:width] - inner[:width]) / 2.0
          next unless [wall_a, wall_b].min >= 30.0 && [wall_a, wall_b].max <= 400.0
          candidates << { outer: outer, inner: inner, top: z, wall: (wall_a + wall_b) / 2.0, walls: [wall_a, wall_b], rows: rows, transformation: transformation }
        end
      end
    end
    return { found: false, why: 'No upstand in the model: no level ring of an even wall between 30 and 400 mm round a rectangular opening.' } if candidates.empty?
    best = candidates.max_by { |c| [c[:top].round(1), c[:outer][:area]] }
    others = candidates.reject { |c| c.equal?(best) }.map { |c| { centre: c[:outer][:centre].map { |v| v.round(1) }, top: c[:top].round(1) } }
    outer = best[:outer]
    # THE BASE | a ray straight down just outside the middle of a long side
    p0 = outer[:points][0]
    p1 = outer[:points][1]
    p2 = outer[:points][2]
    long_a, long_b = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) >= Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) ? [p0, p1] : [p1, p2]
    mid = [(long_a[0] + long_b[0]) / 2.0, (long_a[1] + long_b[1]) / 2.0]
    away = [mid[0] - outer[:centre][0], mid[1] - outer[:centre][1]]
    away_len = Math.hypot(*away)
    start = [mid[0] + away[0] / away_len * 6.0, mid[1] + away[1] / away_len * 6.0, best[:top] - 1.0]
    hit = model.raytest([na_pt(start), Geom::Vector3d.new(0, 0, -1)])
    base = hit ? hit[0].z * NA_MM : nil
    base_from = 'a ray down beside the upstand to the deck'
    unless base && best[:top] - base >= 30.0 && best[:top] - base <= 1200.0
      base = na_side_bottom(best)
      base_from = 'the foot of its own outside faces: no deck beside it'
    end
    unless base && best[:top] - base >= 30.0 && best[:top] - base <= 1200.0
      base = best[:top] - 150.0
      base_from = 'no deck and no sides found: the standard 150 mm assumed'
    end
    uneven = (best[:walls][0] - best[:walls][1]).abs > 2.0
    {
      found: true,
      top: best[:top].round(1), base: base.round(1), height: (best[:top] - base).round(1), wall: best[:wall].round(1),
      walls: best[:walls].map { |v| v.round(1) }, wall_uneven: uneven,
      length: outer[:length].round(1), width: outer[:width].round(1), angle: outer[:angle].round(3),
      centre: outer[:centre].map { |v| v.round(2) }, outer: outer[:points].map { |p| [p[0].round(2), p[1].round(2)] },
      inner: best[:inner][:points].map { |p| [p[0].round(2), p[1].round(2)] }, base_from: base_from, others: others,
      model_title: model.title, model_path: model.path
    }
  end

  # The lowest point of the upstand's outside faces: the vertical faces on the outer edges of its top ring.
  def self.na_side_bottom(best)
    outer = best[:outer]
    transformation = best[:transformation]
    angle = outer[:angle] * Math::PI / 180.0
    cx, cy = outer[:centre]
    lowest = nil
    best[:rows].each do |face, _t, _z|
      face.edges.each do |edge|
        a = na_mm(edge.start.position, transformation)
        b = na_mm(edge.end.position, transformation)
        mx = (a[0] + b[0]) / 2.0 - cx
        my = (a[1] + b[1]) / 2.0 - cy
        u = (mx * Math.cos(angle) + my * Math.sin(angle)).abs
        v = (-mx * Math.sin(angle) + my * Math.cos(angle)).abs
        next unless u > outer[:length] / 2.0 - 1.0 || v > outer[:width] / 2.0 - 1.0
        edge.faces.each do |side|
          normal = side.normal.transform(transformation)
          next if normal.length == 0 || normal.normalize.z.abs > 0.01
          side.vertices.each { |vertex| z = na_mm(vertex.position, transformation)[2]; lowest = z if lowest.nil? || z < lowest }
        end
      end
    end
    lowest
  end

  # The highlight and the four dimensions of a measured upstand (the hash na_find_upstand returned).
  def self.na_show_upstand(up)
    outer = up['outer']
    inner = up['inner']
    top = up['top'].to_f
    base = up['base'].to_f
    @na_state[:box] = { outer: outer, inner: inner, top: top, base: base }
    centre = up['centre']
    # Corners in order round the rectangle; pick the long side and the short side that share corner 1
    sides = (0...4).map { |i| [outer[i], outer[(i + 1) % 4]] }
    long_side = sides.max_by { |a, b| Math.hypot(b[0] - a[0], b[1] - a[1]) }
    short_side = sides.find { |a, _b| a == long_side[1] }
    out = lambda do |a, b, distance, lift|
      mid = [(a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0]
      v = [mid[0] - centre[0], mid[1] - centre[1]]
      l = Math.hypot(*v)
      [v[0] / l * distance, v[1] / l * distance, lift]
    end
    corner = long_side[1]
    inner_near = inner.min_by { |p| Math.hypot(p[0] - (long_side[0][0] + long_side[1][0]) / 2.0, p[1] - (long_side[0][1] + long_side[1][1]) / 2.0) }
    wall_mid = [(long_side[0][0] + long_side[1][0]) / 2.0, (long_side[0][1] + long_side[1][1]) / 2.0]
    v_in = [centre[0] - wall_mid[0], centre[1] - wall_mid[1]]
    l_in = Math.hypot(*v_in)
    side_wall = (up['walls'] || [up['wall'], up['wall']])[1].to_f                       # <-- The wall along the long sides
    wall_in = [wall_mid[0] + v_in[0] / l_in * side_wall, wall_mid[1] + v_in[1] / l_in * side_wall]
    _ = inner_near
    @na_state[:dims] = [
      { a: [long_side[0][0], long_side[0][1], top], b: [long_side[1][0], long_side[1][1], top], off: out.call(long_side[0], long_side[1], 450.0, 0.0), label: "#{up['length'].round} mm long" },
      { a: [short_side[0][0], short_side[0][1], top], b: [short_side[1][0], short_side[1][1], top], off: out.call(short_side[0], short_side[1], 450.0, 0.0), label: "#{up['width'].round} mm wide" },
      { a: [corner[0], corner[1], base], b: [corner[0], corner[1], top], off: [(corner[0] - centre[0]) / Math.hypot(corner[0] - centre[0], corner[1] - centre[1]) * 350.0, (corner[1] - centre[1]) / Math.hypot(corner[0] - centre[0], corner[1] - centre[1]) * 350.0, 0.0], label: "#{up['height'].round} mm high" },
      { a: [wall_mid[0], wall_mid[1], top], b: [wall_in[0], wall_in[1], top], off: [0.0, 0.0, 260.0], label: "#{side_wall.round} mm wall" }
    ]
    @na_state[:reveal] = 0.0
    Sketchup.active_model.active_view.invalidate
    true
  end

  # endregion -----------------------------------------------------------------

  # ---------------------------------------------------------------------------
  # REGION | The Lantern: Clearing an Earlier Run, Moving It, Proving the Fit
  # ---------------------------------------------------------------------------

  # Erases only what an earlier run of this demonstration placed (marked with this dictionary), then the
  # definitions left unused that carry the demonstration's lantern name or its mark (the parts its own import
  # made). Never a definition the model had before a run. Repeats, as a removed parent frees its children.
  def self.na_clear_previous(name_prefix)
    model = Sketchup.active_model
    marked = model.entities.select { |e| e.respond_to?(:get_attribute) && e.get_attribute(NA_DICT, 'Run') }
    removed_defs = 0
    model.start_operation('Clear the earlier lantern demonstration', true)
    marked.each { |e| e.erase! if e.valid? }
    8.times do
      removed_now = 0
      model.definitions.to_a.each do |definition|
        next unless definition.valid? && definition.instances.empty?
        next unless definition.name.start_with?(name_prefix.to_s) || definition.get_attribute(NA_DICT, 'Run')
        removed_now += 1 if model.definitions.remove(definition)
      end
      removed_defs += removed_now
      break if removed_now.zero?
    end
    model.commit_operation
    { erased: marked.length, definitions_removed: removed_defs }
  end

  # The definitions in the model before the import, so na_mark can tell which ones the import made.
  def self.na_defs_snapshot
    @na_defs_before = {}
    Sketchup.active_model.definitions.each { |d| @na_defs_before[d.guid] = true }
    @na_defs_before.length
  end

  def self.na_instance(pid)
    entity = Sketchup.active_model.find_entity_by_persistent_id(pid.to_i)
    raise "No entity with persistent id #{pid}" unless entity
    entity
  end

  def self.na_transform(x, y, z, rot_deg)
    Geom::Transformation.translation(Geom::Vector3d.new(x / NA_MM, y / NA_MM, z / NA_MM)) *
      Geom::Transformation.rotation(ORIGIN, Z_AXIS, rot_deg * Math::PI / 180.0)
  end

  def self.na_mark(pid, run_stamp, name)
    entity = na_instance(pid)
    model = Sketchup.active_model
    model.start_operation('Name the demonstration lantern', true)
    entity.set_attribute(NA_DICT, 'Run', run_stamp.to_s)
    entity.definition.set_attribute(NA_DICT, 'Run', run_stamp.to_s) if entity.respond_to?(:definition)
    fresh = 0
    if @na_defs_before                                                           # <-- Only the parts this run's import made
      model.definitions.each do |d|
        next if @na_defs_before[d.guid]
        d.set_attribute(NA_DICT, 'Run', run_stamp.to_s)
        fresh += 1
      end
      @na_defs_before = nil
    end
    entity.name = name.to_s unless name.to_s.empty?
    model.commit_operation
    model.selection.clear                                                        # <-- The import leaves it selected: no blue box while it moves
    origin = entity.transformation.origin
    { name: entity.name, origin: [origin.x * NA_MM, origin.y * NA_MM, origin.z * NA_MM].map { |v| v.round(2) }, parts_marked: fresh }
  end

  # Moves the instance through keyframes [x, y, z, rot_deg] over seconds, eased, frame by frame with move! (no undo).
  def self.na_fly(pid, keys, seconds)
    entity = na_instance(pid)
    keys = keys.map { |k| k.map(&:to_f) }
    spans = (1...keys.length).map { |i| Math.sqrt((keys[i][0] - keys[i - 1][0])**2 + (keys[i][1] - keys[i - 1][1])**2 + (keys[i][2] - keys[i - 1][2])**2) + (keys[i][3] - keys[i - 1][3]).abs * 20.0 + 1.0 }
    total = spans.sum
    na_animate(seconds) do |t|
      s = na_ease(t) * total
      i = 0
      while i < spans.length - 1 && s > spans[i]
        s -= spans[i]
        i += 1
      end
      f = (s / spans[i]).clamp(0.0, 1.0)
      a = keys[i]
      b = keys[i + 1]
      entity.move!(na_transform(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f))
    end
  end

  # The place set once more as one named undo step, after the flight has ended.
  def self.na_settle(pid, x, y, z, rot_deg)
    entity = na_instance(pid)
    model = Sketchup.active_model
    model.start_operation('Place the lantern on the upstand', true)
    entity.transformation = na_transform(x.to_f, y.to_f, z.to_f, rot_deg.to_f)
    model.commit_operation
    true
  end

  def self.na_find_named(entities, transformation, wanted)
    entities.each do |entity|
      next unless entity.is_a?(Sketchup::Group) || entity.is_a?(Sketchup::ComponentInstance)
      here = transformation * entity.transformation
      definition_name = entity.respond_to?(:definition) ? entity.definition.name : ''
      return [entity, here] if entity.name == wanted || definition_name == wanted || entity.name.start_with?(wanted)
      inner = entity.is_a?(Sketchup::Group) ? entity.entities : entity.definition.entities
      found = na_find_named(inner, here, wanted)
      return found if found
    end
    nil
  end

  # The lantern's own builders upstand, measured in the lantern's frame, against the measured upstand.
  def self.na_check_fit(pid, up)
    entity = na_instance(pid)
    definition = entity.definition
    found = na_find_named(definition.entities, Geom::Transformation.new, 'BuildersUpstand')
    raise 'The lantern has no BuildersUpstand inside it.' unless found
    part, local = found
    part_entities = part.is_a?(Sketchup::Group) ? part.entities : part.definition.entities
    points = []
    part_entities.grep(Sketchup::Edge).each { |edge| edge.vertices.each { |v| points << v.position.transform(local) } }
    xs = points.map(&:x)
    ys = points.map(&:y)
    zs = points.map(&:z)
    size = [(xs.max - xs.min) * NA_MM, (ys.max - ys.min) * NA_MM, (zs.max - zs.min) * NA_MM]
    centre_local = Geom::Point3d.new((xs.max + xs.min) / 2.0, (ys.max + ys.min) / 2.0, zs.min)
    world = entity.transformation
    centre = centre_local.transform(world)
    xaxis = world.xaxis
    turn = Math.atan2(xaxis.y, xaxis.x) * 180.0 / Math::PI
    turn_off = ((turn - up['angle'].to_f + 90.0) % 180.0 - 90.0).abs
    off = {
      'plan' => Math.hypot(centre.x * NA_MM - up['centre'][0].to_f, centre.y * NA_MM - up['centre'][1].to_f).round(2),
      'level' => (centre.z * NA_MM - up['base'].to_f).abs.round(2),
      'length' => (size[0] - up['length'].to_f).abs.round(2),
      'width' => (size[1] - up['width'].to_f).abs.round(2),
      'height' => (size[2] - up['height'].to_f).abs.round(2),
      'turnDeg' => turn_off.round(3)
    }
    worst = [off['plan'], off['level'], off['length'], off['width'], off['height']].max
    corners = [[xs.min, ys.min], [xs.max, ys.min], [xs.max, ys.max], [xs.min, ys.max]].map do |x, y|
      p = Geom::Point3d.new(x, y, zs.max).transform(world)
      [p.x * NA_MM, p.y * NA_MM, p.z * NA_MM + 4.0]
    end
    label_at = [up['centre'][0].to_f, up['centre'][1].to_f, up['top'].to_f + 2200.0]
    @na_state[:box] = nil
    @na_state[:dims] = []
    @na_state[:fit] = { outline: corners, label_at: label_at, label: worst <= 1.0 && turn_off <= 0.05 ? "Sits on the upstand: within #{format('%.1f', worst)} mm" : "Out by #{format('%.1f', worst)} mm" }
    Sketchup.active_model.active_view.invalidate
    { 'worstMm' => worst.round(2), 'off' => off, 'lanternUpstandMm' => size.map { |v| v.round(1) }, 'ok' => worst <= 1.0 && turn_off <= 0.05 }
  end

  def self.na_picture(path, width = 1920, height = 1080)
    view = Sketchup.active_model.active_view
    view.write_image(filename: path.to_s, width: width, height: height, antialias: true, transparent: false)
  end

  # endregion -----------------------------------------------------------------

end

# =============================================================================
# END OF FILE
# =============================================================================
