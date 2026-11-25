# =============================================================================
# VALE LANTERN DESIGNER MCP - TOOLS - GEOMETRY, SKETCHUP EXPORT AND IMPORT
# =============================================================================
#
# FILE       : Na__LanternDesignerMcp__Tools__GeometryAndExport__.py
# PURPOSE    : Solve lantern geometry without saving, export the v1.2.0
#              SketchUp build payload JSON using the real app modules, and
#              import the exported JSON into SketchUp 2027 through Adam's
#              Na__ValeLantern importer plugin.
# CREATED    : 25-Nov-2026
#
# =============================================================================

import json
from pathlib import Path

import Na__LanternDesignerMcp__Server__Core__ as Na__Core


# -----------------------------------------------------------------------------
# REGION | Geometry Solve (Read-Only)
# -----------------------------------------------------------------------------

@Na__Core.Na__Tool(
    name='vgh_lantern_solve',
    title='Solve Lantern Geometry',
    description='Run the real Lantern Designer geometry brain (SkeletonSolver, GlazeBarLayout, GlazingPanelLayout, SettingOutModel, QuantityTakeoff) on either a saved project lantern or ad-hoc dimensions without writing any file.',
    properties={
        'project': {'type': 'string', 'description': 'Optional library project id. Omit to solve ad-hoc parameters.'},
        'target': {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Which library to read when project is given (default: sandbox).'},
        'sandbox_port': {'type': 'integer', 'description': 'Sandbox port folder when target is sandbox (default: 8039).'},
        'lantern_index': {'type': 'integer', 'description': 'Zero-based lantern index in the project schedule (default: 0).'},
        'roof_form': {'type': 'string', 'enum': ['Hipped Ridge', 'Pyramid', 'Gable', 'Mono Pitch']},
        'width_mm': {'type': 'number', 'description': 'Ad-hoc external builders upstand width (+X) in mm.'},
        'depth_mm': {'type': 'number', 'description': 'Ad-hoc external builders upstand depth (+Y) in mm.'},
        'pitch_degrees': {'type': 'number', 'description': 'Ad-hoc roof pitch in degrees.'},
        'upstand_height_mm': {'type': 'number', 'description': 'Ad-hoc builders upstand height in mm (default: 150).'},
        'upstand_thickness_mm': {'type': 'number', 'description': 'Ad-hoc builders upstand wall thickness in mm (default: 110).'},
        'target_spacing_mm': {'type': 'number', 'description': 'Ad-hoc target glaze bar spacing in mm (default: 390).'},
        'set_out_mode': {'type': 'string', 'enum': ['Mode01', 'Mode02']},
    },
    required=[],
    read_only=True,
)
def Na__Tool__Solve(args):
    if args.get('project'):
        target, lib_root = Na__Core.Na__Target__Resolve(args)
        folder = Na__Core.Na__Project__FindIn(lib_root, args['project'])
        design_path = Na__Core.Na__Design__Path(folder)
        if not design_path.is_file():
            raise Na__Core.Na__ToolError('%s has no Lantern design file.' % folder.name)
        project_data = json.loads(design_path.read_text(encoding='utf-8'))
        reply = Na__Core.Na__Node__Run({
            'action': 'solve',
            'projectData': project_data,
            'lanternIndex': int(args.get('lantern_index') or 0),
        })
        return Na__Core.Na__Result__Data({
            'source': '%s:%s' % (target, folder.name),
            'lanternIndex': reply['lanternIndex'],
            'lanternCount': reply['lanternCount'],
            'solve': reply['summary'],
        })

    # Ad-hoc solve from numeric parameters
    lantern = {
        'Lantern__Form__Config': {
            'Lantern__Form__Config__RoofForm': str(args.get('roof_form') or 'Hipped Ridge'),
        },
        'Lantern__Dimensions__Config': {
            'Lantern__Dimensions__Config__WidthMm': float(args.get('width_mm') or 3000),
            'Lantern__Dimensions__Config__DepthMm': float(args.get('depth_mm') or 2000),
        },
        'Lantern__RoofPitch__Config': {
            'Lantern__RoofPitch__Config__PitchDegrees': float(args.get('pitch_degrees') or 25.0),
        },
        'Lantern__BuildersUpstandAndBase__Config': {
            'Lantern__BuildersUpstandAndBase__Config__UpstandHeightMm': float(args.get('upstand_height_mm') or 150),
            'Lantern__BuildersUpstandAndBase__Config__UpstandThicknessMm': float(args.get('upstand_thickness_mm') or 110),
        },
        'Lantern__GlazingBars__Config': {
            'Lantern__GlazingBars__Config__TargetSpacingMm': float(args.get('target_spacing_mm') or 390),
            'Lantern__GlazingBars__Config__SetOutMode': str(args.get('set_out_mode') or 'Mode01'),
        },
    }
    reply = Na__Core.Na__Node__Run({'action': 'solve', 'lantern': lantern})
    return Na__Core.Na__Result__Data({
        'source': 'ad-hoc',
        'solve': reply['summary'],
    })

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | SketchUp Payload Export (v1.2.0 JSON)
# -----------------------------------------------------------------------------

@Na__Core.Na__Tool(
    name='vgh_lantern_export_sketchup',
    title='Export Lantern SketchUp Build JSON',
    description='Run VghLantern__SketchUpExport__PayloadBuilder__Build() on a project lantern using the real shipped JavaScript encoders and write the v1.2.0 SketchUp build JSON to disk, ready for Na__ValeLantern.na_import.',
    properties={
        'project': {'type': 'string', 'description': 'Library project id (e.g. 64481__Telfer-Smith).'},
        'target': {'type': 'string', 'enum': ['sandbox', 'real'], 'description': 'Which library to read the project from (default: sandbox).'},
        'sandbox_port': {'type': 'integer', 'description': 'Sandbox port folder when target is sandbox (default: 8039).'},
        'lantern_index': {'type': 'integer', 'description': 'Zero-based lantern index to export (default: 0).'},
        'output_dir': {'type': 'string', 'description': 'Directory to write the suggested {ProjectCode}__{LanternTitle}__SketchUpBuild__.json filename into.'},
        'output_path': {'type': 'string', 'description': 'Explicit full file path for the exported JSON (overrides output_dir).'},
        'exported_by': {'type': 'string', 'description': 'Optional name stamped in Meta.ExportedBy.'},
    },
    required=['project'],
    read_only=False,
)
def Na__Tool__ExportSketchUp(args):
    target, lib_root = Na__Core.Na__Target__Resolve(args)
    folder = Na__Core.Na__Project__FindIn(lib_root, args['project'])
    design_path = Na__Core.Na__Design__Path(folder)
    if not design_path.is_file():
        raise Na__Core.Na__ToolError('%s has no Lantern design file.' % folder.name)

    project_data = json.loads(design_path.read_text(encoding='utf-8'))
    lantern_index = int(args.get('lantern_index') or 0)

    # First compute without writing if only output_dir is given so we honour PayloadBuilder's exact filename template.
    explicit_path = args.get('output_path')
    output_dir = args.get('output_dir')
    if explicit_path:
        dest = Path(str(explicit_path)).resolve()
    else:
        probe = Na__Core.Na__Node__Run({
            'action': 'export_sketchup',
            'projectData': project_data,
            'lanternIndex': lantern_index,
            'exportedBy': args.get('exported_by') or Na__Core.NA_WRITER_NAME,
            'returnPayload': False,
        })
        filename = probe.get('filename') or ('%s__SketchUpBuild__.json' % folder.name)
        if output_dir:
            dest = Path(str(output_dir)).resolve() / filename
        else:
            dest = folder / 'LanternDesigner' / 'UserData__LanternDesign' / 'SketchUpExports' / filename

    reply = Na__Core.Na__Node__Run({
        'action': 'export_sketchup',
        'projectData': project_data,
        'lanternIndex': lantern_index,
        'outputPath': str(dest),
        'exportedBy': args.get('exported_by') or Na__Core.NA_WRITER_NAME,
        'returnPayload': False,
    })

    return Na__Core.Na__Result__Data({
        'target': target,
        'libraryId': folder.name,
        'lanternIndex': lantern_index,
        'filename': reply.get('filename'),
        'outputPath': reply.get('outputPath'),
        'bytesWritten': reply.get('bytesWritten'),
        'schemaVersion': reply.get('schemaVersion'),
        'appVersion': reply.get('appVersion'),
        'rootGroupName': reply.get('rootGroupName'),
        'tagCount': reply.get('tagCount'),
        'materialCount': reply.get('materialCount'),
        'definitionCount': reply.get('definitionCount'),
        'assemblies': reply.get('assemblies'),
        'payloadSummary': reply.get('payloadSummary'),
        'solveSummary': reply.get('solveSummary'),
    })

# endregion -------------------------------------------------------------------


# -----------------------------------------------------------------------------
# REGION | SketchUp 2027 Live Import (via Na__ValeLantern Importer Plugin)
# -----------------------------------------------------------------------------

@Na__Core.Na__Tool(
    name='vgh_lantern_sketchup_import',
    title='Import Lantern JSON into SketchUp 2027',
    description='Call Adam\'s Na__ValeLantern.na_import(json_path) in an open SketchUp 2027 model via the SketchUp MCP bridge. Always imports at model root (closes any open edit context first), optionally places and copies shared instances at specified [x_mm, y_mm, z_mm, rot_z_deg] stations, assigns the target tag (default 23__ProposedBuilding__Roofs), and reports exact local/world bounds and sub-assembly Z envelopes. Never saves the SketchUp model.',
    properties={
        'json_path': {'type': 'string', 'description': 'Full path to the exported *__SketchUpBuild__.json file.'},
        'pid': {'type': 'integer', 'description': 'Optional SketchUp 2027 process PID when multiple SketchUp windows are open.'},
        'include_setting_out': {'type': 'boolean', 'description': 'Also build 07__SettingOut construction linework (default: false).'},
        'paint_edges': {'type': 'boolean', 'description': 'Paint unpainted visible prism edges to SSOT line colours (L20 on 01__BaseAssembly, L40 on roof/bars/glazing/joinery) without overwriting authored mesh edges (default: true).'},
        'tag': {'type': 'string', 'description': 'SketchUp tag to assign to the root lantern instance(s) (default: "23__ProposedBuilding__Roofs").'},
        'placements': {
            'type': 'array',
            'description': 'Optional array of stations to move/copy the imported lantern component to. Each entry: {"name": "...", "x_mm": 0, "y_mm": 0, "z_mm": 0, "rot_z_deg": 0}.',
            'items': {
                'type': 'object',
                'properties': {
                    'name': {'type': 'string'},
                    'x_mm': {'type': 'number'},
                    'y_mm': {'type': 'number'},
                    'z_mm': {'type': 'number'},
                    'rot_z_deg': {'type': 'number'},
                },
                'required': ['x_mm', 'y_mm', 'z_mm'],
            },
        },
    },
    required=['json_path'],
    read_only=False,
)
def Na__Tool__SketchUpImport(args):
    json_path = Path(str(args['json_path'])).resolve()
    if not json_path.is_file():
        raise Na__Core.Na__ToolError('SketchUp build JSON not found: %s' % json_path)

    bridge = Na__Core.Na__SketchUpBridge__Load()
    pid = args.get('pid')
    info = bridge.na_pick(int(pid) if pid is not None else None)

    include_setout = args.get('include_setting_out') is True
    paint_edges = args.get('paint_edges', True) is not False
    target_tag = str(args.get('tag') or '23__ProposedBuilding__Roofs')
    placements = args.get('placements') or []

    # Encode arguments safely as JSON inside the Ruby snippet so no escaping bugs can occur.
    ruby_cfg = json.dumps({
        'json_path': str(json_path).replace('\\', '/'),
        'include_setting_out': include_setout,
        'paint_edges': paint_edges,
        'tag': target_tag,
        'placements': placements,
    })

    ruby = r'''
require "json"
cfg = JSON.parse(%s)
m = Sketchup.active_model
mm = 25.4
raise "No active SketchUp model." unless m
raise "Na__ValeLantern plugin is not loaded in this SketchUp session." unless defined?(Na__ValeLantern)

# Always close any open edit context so Na__ValeLantern builds at true model root.
while m.active_path && !m.active_path.empty?
  m.close_active
end

# Snapshot existing top-level persistent_ids before import.
before_ids = {}
m.entities.each { |e| before_ids[e.persistent_id] = true }

# Save current camera so importing does not unexpectedly disrupt the user's framing if placements move it.
choices = { :BuildModel => true, :BuildSettingOut => cfg["include_setting_out"] == true }
ok = Na__ValeLantern.na_import(cfg["json_path"], choices)
raise "Na__ValeLantern.na_import returned false for #{cfg['json_path']}" unless ok

created = m.entities.select { |e| !before_ids[e.persistent_id] }
root = created.find { |e| e.respond_to?(:get_attribute) && e.get_attribute("VghLantern", "RecordType") == "ValeLanternRoot" } || created.last
raise "Imported lantern root container could not be located." unless root

defn = root.respond_to?(:definition) ? root.definition : nil

# Inspect local assembly envelopes before placing/copying.
local_bb = defn ? defn.bounds : root.bounds
assemblies = []
if defn
  defn.entities.each do |sub|
    next unless sub.is_a?(Sketchup::ComponentInstance) || sub.is_a?(Sketchup::Group)
    sbb = sub.bounds
    assemblies << {
      name: sub.name,
      def_name: sub.respond_to?(:definition) ? sub.definition.name : "",
      min_mm: [sbb.min.x * mm, sbb.min.y * mm, sbb.min.z * mm].map { |v| v.round(2) },
      max_mm: [sbb.max.x * mm, sbb.max.y * mm, sbb.max.z * mm].map { |v| v.round(2) },
      sub_count: (sub.respond_to?(:definition) ? sub.definition.entities.length : sub.entities.length)
    }
  end
end

# Collect materials referenced inside the imported lantern definition.
mats = {}
walk_mats = lambda do |ents|
  ents.each do |e|
    if e.respond_to?(:material) && e.material
      mats[e.material.name] = (mats[e.material.name] || 0) + 1
    end
    if e.is_a?(Sketchup::ComponentInstance)
      walk_mats.call(e.definition.entities)
    elsif e.is_a?(Sketchup::Group)
      walk_mats.call(e.entities)
    end
  end
end
walk_mats.call(defn.entities) if defn

# Optional placement, cloning, edge-colour painting, and tagging in one clean undoable operation.
placed_instances = [root]
tag_name = cfg["tag"].to_s
placements = cfg["placements"]
paint_edges = cfg["paint_edges"] != false
edges_painted = { l20: 0, l40: 0 }

if (!tag_name.empty?) || (placements.is_a?(Array) && !placements.empty?) || paint_edges
  m.start_operation("Place Imported Vale Lantern", true)
  begin
    if paint_edges && defn
      l20 = m.materials["MTE102__LineColour__SoftBlack__L20"]
      l40 = m.materials["MTE103__LineColour__DarkGrey__L40"]
      if l20 && l40
        visited_defs = {}
        paint_rec = lambda do |ents, mat, bucket|
          ents.each do |e|
            if e.is_a?(Sketchup::Edge)
              if !e.soft? && !e.hidden? && e.material.nil?
                e.material = mat
                edges_painted[bucket] += 1
              end
            elsif e.is_a?(Sketchup::ComponentInstance)
              next if visited_defs[e.definition.object_id]
              visited_defs[e.definition.object_id] = true
              paint_rec.call(e.definition.entities, mat, bucket)
            elsif e.is_a?(Sketchup::Group)
              paint_rec.call(e.entities, mat, bucket)
            end
          end
        end
        defn.entities.each do |asm|
          next unless asm.is_a?(Sketchup::ComponentInstance) || asm.is_a?(Sketchup::Group)
          mat, bucket = asm.name.to_s.start_with?("01__") ? [l20, :l20] : [l40, :l40]
          sub_ents = asm.is_a?(Sketchup::ComponentInstance) ? asm.definition.entities : asm.entities
          paint_rec.call(sub_ents, mat, bucket)
        end
      end
    end

    layer = nil
    unless tag_name.empty?
      layer = m.layers[tag_name] || m.layers.add(tag_name)
    end

    if placements.is_a?(Array) && !placements.empty?
      placed_instances = []
      placements.each_with_index do |st, idx|
        inst = (idx == 0) ? root : m.entities.add_instance(defn, Geom::Transformation.new)
        x_in = st["x_mm"].to_f / mm
        y_in = st["y_mm"].to_f / mm
        z_in = st["z_mm"].to_f / mm
        rot_rad = (st["rot_z_deg"].to_f) * Math::PI / 180.0
        tr = Geom::Transformation.translation(Geom::Vector3d.new(x_in, y_in, z_in)) *
             Geom::Transformation.rotation(ORIGIN, Z_AXIS, rot_rad)
        inst.transformation = tr
        inst.name = st["name"].to_s if st["name"] && !st["name"].to_s.empty?
        inst.layer = layer if layer
        placed_instances << inst
      end
    else
      root.layer = layer if layer
    end
    m.commit_operation
  rescue StandardError => err
    m.abort_operation
    raise err
  end
end

instances_out = placed_instances.map do |inst|
  bb = inst.bounds
  {
    name: inst.name,
    persistent_id: inst.persistent_id,
    tag: inst.layer ? inst.layer.name : "",
    world_min_mm: [bb.min.x * mm, bb.min.y * mm, bb.min.z * mm].map { |v| v.round(2) },
    world_max_mm: [bb.max.x * mm, bb.max.y * mm, bb.max.z * mm].map { |v| v.round(2) },
    size_mm: [(bb.max.x - bb.min.x) * mm, (bb.max.y - bb.min.y) * mm, (bb.max.z - bb.min.z) * mm].map { |v| v.round(2) }
  }
end

{
  ok: true,
  definition_name: defn ? defn.name : root.name,
  instance_count: placed_instances.length,
  local_bounds_mm: {
    min: [local_bb.min.x * mm, local_bb.min.y * mm, local_bb.min.z * mm].map { |v| v.round(2) },
    max: [local_bb.max.x * mm, local_bb.max.y * mm, local_bb.max.z * mm].map { |v| v.round(2) }
  },
  assemblies: assemblies,
  materials: mats,
  has_mat101_glass: mats.keys.any? { |k| k.start_with?("MAT101__") },
  edges_painted: edges_painted,
  instances: instances_out
}.to_json
''' % json.dumps(ruby_cfg)

    reply = bridge.na_send(info, 'ruby_eval', {'code': ruby, 'transaction': False})
    if not reply.get('ok'):
        raise Na__Core.Na__ToolError(
            'SketchUp import failed: %s' % (reply.get('error') or 'unknown error'),
            'Check that SketchUp 2027 is open, Na__ValeLantern is loaded, and the JSON file is a valid v1.2.0 payload.',
        )
    data = json.loads(reply['result']['value'])
    data['sketchUpPid'] = info.get('pid')
    data['jsonPath'] = str(json_path)
    return Na__Core.Na__Result__Data(data)


@Na__Core.Na__Tool(
    name='vgh_lantern_sketchup_reload',
    title='Reload an existing Vale roof lantern in SketchUp 2027 in place',
    description=(
        'Hot-reloads an existing ValeLanternRoot definition inside a live SketchUp 2027 session '
        'using Na__ValeLantern.na_reload_lantern. Closes open edit contexts first, rebuilds the shared '
        'ComponentDefinition in place so every placed bay instance keeps its exact position, rotation, '
        'name, and tag, and returns updated bounds, material checks, unpainted edge count, and manifold check.'
    ),
    properties={
        'json_path': {
            'type': 'string',
            'description': 'Full Windows path to the updated *__SketchUpBuild__.json v1.2.0 file.',
        },
        'pid': {
            'type': 'integer',
            'description': 'Optional SketchUp 2027 PID (use when multiple SketchUp windows are open).',
        },
        'target_persistent_id': {
            'type': 'integer',
            'description': 'Optional persistent_id of an existing ValeLanternRoot component instance.',
        },
        'target_name': {
            'type': 'string',
            'description': 'Optional instance name or ComponentDefinition name of the existing lantern.',
        },
        'paint_edges': {
            'type': 'boolean',
            'description': 'If true (default), paint any remaining unpainted hard visible edges L20 (base) / L40 (roof). Pass false to verify native importer edge painting.',
        },
    },
    required=['json_path'],
    read_only=False,
)
def Na__Tool__SketchUpReload(args):
    json_path = Path(str(args['json_path'])).resolve()
    if not json_path.is_file():
        raise Na__Core.Na__ToolError('SketchUp build JSON not found: %s' % json_path)

    bridge = Na__Core.Na__SketchUpBridge__Load()
    pid = args.get('pid')
    info = bridge.na_pick(int(pid) if pid is not None else None)

    ruby_cfg = json.dumps({
        'json_path': str(json_path).replace('\\', '/'),
        'target_persistent_id': args.get('target_persistent_id'),
        'target_name': str(args.get('target_name') or ''),
        'paint_edges': args.get('paint_edges', True) is not False,
    })

    ruby = r'''
require "json"
cfg = JSON.parse(%s)
m = Sketchup.active_model
mm = 25.4
raise "No active SketchUp model." unless m
raise "Na__ValeLantern plugin is not loaded in this SketchUp session." unless defined?(Na__ValeLantern)

# Close any open edit context before clearing and rebuilding a ComponentDefinition.
while m.active_path && !m.active_path.empty?
  m.close_active
end

# Collect all existing ValeLanternRoot instances in the model.
candidates = []
m.entities.each do |e|
  next unless e.is_a?(Sketchup::ComponentInstance)
  rec = e.get_attribute("VghLantern", "RecordType")
  drec = e.definition ? e.definition.get_attribute("VghLantern", "RecordType") : nil
  if rec == "ValeLanternRoot" || drec == "ValeLanternRoot"
    candidates << e
  end
end

raise "No existing ValeLanternRoot component instances found at model root." if candidates.empty?

target = nil
if cfg["target_persistent_id"]
  want_id = cfg["target_persistent_id"].to_i
  target = candidates.find { |e| e.persistent_id == want_id }
  raise "No ValeLanternRoot instance with persistent_id=#{want_id}." unless target
elsif !cfg["target_name"].to_s.empty?
  want_name = cfg["target_name"].to_s
  target = candidates.find { |e| e.name == want_name || (e.definition && e.definition.name == want_name) }
  raise "No ValeLanternRoot instance or definition named '#{want_name}'." unless target
else
  unique_defs = candidates.map(&:definition).uniq
  if unique_defs.length > 1
    names = unique_defs.map(&:name).join(", ")
    raise "Multiple ValeLanternRoot definitions exist (#{names}); pass target_persistent_id or target_name."
  end
  target = candidates.first
end

ok = Na__ValeLantern.na_reload_lantern(cfg["json_path"], target)
raise "Na__ValeLantern.na_reload_lantern returned false for #{cfg['json_path']}" unless ok

defn = target.definition
edges_painted = { l20: 0, l40: 0 }
if cfg["paint_edges"] && defn
  l20 = m.materials["MTE102__LineColour__SoftBlack__L20"]
  l40 = m.materials["MTE103__LineColour__DarkGrey__L40"]
  if l20 && l40
    m.start_operation("Paint Reloaded Lantern Edges", true)
    begin
      visited_defs = {}
      paint_rec = lambda do |ents, mat, bucket|
        ents.each do |e|
          if e.is_a?(Sketchup::Edge)
            if !e.soft? && !e.hidden? && e.material.nil?
              e.material = mat
              edges_painted[bucket] += 1
            end
          elsif e.is_a?(Sketchup::ComponentInstance)
            next if visited_defs[e.definition.object_id]
            visited_defs[e.definition.object_id] = true
            paint_rec.call(e.definition.entities, mat, bucket)
          elsif e.is_a?(Sketchup::Group)
            paint_rec.call(e.entities, mat, bucket)
          end
        end
      end
      defn.entities.each do |asm|
        next unless asm.is_a?(Sketchup::ComponentInstance) || asm.is_a?(Sketchup::Group)
        mat, bucket = asm.name.to_s.start_with?("01__") ? [l20, :l20] : [l40, :l40]
        sub_ents = asm.is_a?(Sketchup::ComponentInstance) ? asm.definition.entities : asm.entities
        paint_rec.call(sub_ents, mat, bucket)
      end
      m.commit_operation
    rescue StandardError => err
      m.abort_operation
      raise err
    end
  end
end

# Audit materials, unpainted hard visible edges, and leaf manifoldness across the reloaded definition.
mats = {}
unpainted_hard = 0
non_manifold = []
visited_audit = {}
audit_rec = lambda do |ents, path|
  has_child_containers = ents.any? { |e| e.is_a?(Sketchup::ComponentInstance) || e.is_a?(Sketchup::Group) }
  ents.each do |e|
    if e.is_a?(Sketchup::Edge)
      unpainted_hard += 1 if !e.soft? && !e.hidden? && e.material.nil?
      mats[e.material.name] = (mats[e.material.name] || 0) + 1 if e.material
    elsif e.is_a?(Sketchup::Face)
      mats[e.material.name] = (mats[e.material.name] || 0) + 1 if e.material
    elsif e.is_a?(Sketchup::ComponentInstance)
      mats[e.material.name] = (mats[e.material.name] || 0) + 1 if e.material
      child_ents = e.definition.entities
      is_leaf = !child_ents.any? { |c| c.is_a?(Sketchup::ComponentInstance) || c.is_a?(Sketchup::Group) }
      if is_leaf && child_ents.grep(Sketchup::Face).any? && !e.manifold?
        non_manifold << { path: "#{path}/#{e.name.empty? ? e.definition.name : e.name}", def_name: e.definition.name }
      end
      next if visited_audit[e.definition.object_id]
      visited_audit[e.definition.object_id] = true
      audit_rec.call(child_ents, "#{path}/#{e.name.empty? ? e.definition.name : e.name}")
    elsif e.is_a?(Sketchup::Group)
      mats[e.material.name] = (mats[e.material.name] || 0) + 1 if e.material
      child_ents = e.entities
      is_leaf = !child_ents.any? { |c| c.is_a?(Sketchup::ComponentInstance) || c.is_a?(Sketchup::Group) }
      if is_leaf && child_ents.grep(Sketchup::Face).any? && !e.manifold?
        non_manifold << { path: "#{path}/#{e.name}", def_name: e.name }
      end
      audit_rec.call(child_ents, "#{path}/#{e.name}")
    end
  end
end
audit_rec.call(defn.entities, defn.name)

sibling_instances = defn.instances.map do |inst|
  bb = inst.bounds
  {
    name: inst.name,
    persistent_id: inst.persistent_id,
    tag: inst.layer ? inst.layer.name : "",
    world_min_mm: [bb.min.x * mm, bb.min.y * mm, bb.min.z * mm].map { |v| v.round(2) },
    world_max_mm: [bb.max.x * mm, bb.max.y * mm, bb.max.z * mm].map { |v| v.round(2) },
    size_mm: [(bb.max.x - bb.min.x) * mm, (bb.max.y - bb.min.y) * mm, (bb.max.z - bb.min.z) * mm].map { |v| v.round(2) }
  }
end

{
  ok: true,
  definition_name: defn.name,
  instance_count: sibling_instances.length,
  materials: mats,
  has_mat101_glass: mats.keys.any? { |k| k.start_with?("MAT101__") },
  edges_painted: edges_painted,
  unpainted_hard_edges: unpainted_hard,
  non_manifold_leaves_count: non_manifold.length,
  non_manifold_leaves: non_manifold,
  instances: sibling_instances
}.to_json
''' % json.dumps(ruby_cfg)

    reply = bridge.na_send(info, 'ruby_eval', {'code': ruby, 'transaction': False})
    if not reply.get('ok'):
        raise Na__Core.Na__ToolError(
            'SketchUp reload failed: %s' % (reply.get('error') or 'unknown error'),
            'Check that SketchUp 2027 is open, Na__ValeLantern is loaded, and target exists.',
        )
    data = json.loads(reply['result']['value'])
    data['sketchUpPid'] = info.get('pid')
    data['jsonPath'] = str(json_path)
    return Na__Core.Na__Result__Data(data)

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
