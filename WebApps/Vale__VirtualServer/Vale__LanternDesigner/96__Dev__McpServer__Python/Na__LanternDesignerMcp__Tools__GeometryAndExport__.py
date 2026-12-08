# =============================================================================
# VALE LANTERN DESIGNER MCP - TOOLS - GEOMETRY, SKETCHUP EXPORT AND IMPORT
# =============================================================================
#
# FILE       : Na__LanternDesignerMcp__Tools__GeometryAndExport__.py
# PURPOSE    : Solve lantern geometry without saving, export the v1.3.1
#              SketchUp build payload JSON using the real app modules,
#              import/reload/audit lanterns in SketchUp 2027 through Adam's
#              Na__ValeLantern importer plugin, and finish MaxModel lantern
#              opening reveals (join lines, PRF90003 trim, PRF90001 cornice).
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
# REGION | SketchUp Payload Export (v1.3.1 JSON)
# -----------------------------------------------------------------------------

@Na__Core.Na__Tool(
    name='vgh_lantern_export_sketchup',
    title='Export Lantern SketchUp Build JSON',
    description='Run VghLantern__SketchUpExport__PayloadBuilder__Build() on a project lantern using the real shipped JavaScript encoders and write the v1.3.1 SketchUp build JSON to disk, ready for Na__ValeLantern.na_import.',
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
    description='Call Adam\'s Na__ValeLantern.na_import(json_path) in an open SketchUp 2027 model via the SketchUp MCP bridge. Always imports at model root (closes any open edit context first), supports whitecard_materials:true (zero non-glass materials, MAT101__Glass__ClearDefault on front & back glass faces) and reload_plugin:true, optionally places shared copies at [x_mm, y_mm, z_mm, rot_z_deg] stations, assigns the target tag (default 23__ProposedBuilding__Roofs), and reports exact bounds, ridge-merge, material, edge, and manifold checks. Never saves the SketchUp model.',
    properties={
        'json_path': {'type': 'string', 'description': 'Full path to the exported *__SketchUpBuild__.json file.'},
        'pid': {'type': 'integer', 'description': 'Optional SketchUp 2027 process PID when multiple SketchUp windows are open.'},
        'include_setting_out': {'type': 'boolean', 'description': 'Also build 07__SettingOut construction linework (default: false).'},
        'whitecard_materials': {'type': 'boolean', 'description': 'Whitecard/MaxModel mode: skip non-glass colour swatches (all non-glass faces/instances nil) and paint only MAT101__Glass__ClearDefault on front and back faces of glazing (default: false).'},
        'reload_plugin': {'type': 'boolean', 'description': 'Reload Na__ValeLanternImporter__Loader.rb before importing so recent Ruby edits take effect immediately (default: false).'},
        'paint_edges': {'type': 'boolean', 'description': 'Paint unpainted visible prism/mesh edges to SSOT line colours (L20 on 01__BaseAssembly, L40 on roof/bars/glazing/joinery) without overwriting authored mesh edges (default: true).'},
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
    whitecard_materials = args.get('whitecard_materials') is True
    reload_plugin = args.get('reload_plugin') is True
    paint_edges = args.get('paint_edges', True) is not False
    target_tag = str(args.get('tag') or '23__ProposedBuilding__Roofs')
    placements = args.get('placements') or []

    # Encode arguments safely as JSON inside the Ruby snippet so no escaping bugs can occur.
    ruby_cfg = json.dumps({
        'json_path': str(json_path).replace('\\', '/'),
        'include_setting_out': include_setout,
        'whitecard_materials': whitecard_materials,
        'reload_plugin': reload_plugin,
        'paint_edges': paint_edges,
        'tag': target_tag,
        'placements': placements,
    })

    ruby = r'''
require "json"
cfg = JSON.parse(__NA_CFG_JSON__)
m = Sketchup.active_model
mm = 25.4
raise "No active SketchUp model." unless m

if cfg["reload_plugin"]
  loader = File.join(Sketchup.find_support_file("Plugins"), "Na__ValeLanternImporter__Loader.rb")
  load loader if File.exist?(loader)
end

raise "Na__ValeLantern plugin is not loaded in this SketchUp session." unless defined?(Na__ValeLantern)

# Always close any open edit context so Na__ValeLantern builds at true model root.
while m.active_path && !m.active_path.empty?
  m.close_active
end

# Snapshot existing top-level persistent_ids before import.
before_ids = {}
m.entities.each { |e| before_ids[e.persistent_id] = true }

t0 = Time.now
choices = {
  :BuildModel => true,
  :BuildSettingOut => cfg["include_setting_out"] == true,
  :WhitecardMaterials => cfg["whitecard_materials"] == true
}
ok = Na__ValeLantern.na_import(cfg["json_path"], choices)
raise "Na__ValeLantern.na_import returned false for #{cfg['json_path']}" unless ok
elapsed_s = (Time.now - t0).round(2)

created = m.entities.select { |e| !before_ids[e.persistent_id] }
root = created.find { |e| e.respond_to?(:get_attribute) && e.get_attribute("VghLantern", "RecordType") == "ValeLanternRoot" } || created.last
raise "Imported lantern root container could not be located." unless root

defn = root.respond_to?(:definition) ? root.definition : nil

# Inspect local assembly envelopes before placing/copying.
local_bb = defn ? defn.bounds : root.bounds
assemblies = []
ridge_capping_merged = false
if defn
  defn.entities.each do |sub|
    next unless sub.is_a?(Sketchup::ComponentInstance) || sub.is_a?(Sketchup::Group)
    sbb = sub.bounds
    sub_ents = sub.respond_to?(:definition) ? sub.definition.entities : sub.entities
    if sub.name == "02__RoofFrame"
      ridge_capping_merged = sub_ents.any? { |c| c.respond_to?(:name) && c.name.to_s.start_with?("RidgeCappingAssembly") }
    end
    assemblies << {
      name: sub.name,
      def_name: sub.respond_to?(:definition) ? sub.definition.name : "",
      min_mm: [sbb.min.x * mm, sbb.min.y * mm, sbb.min.z * mm].map { |v| v.round(2) },
      max_mm: [sbb.max.x * mm, sbb.max.y * mm, sbb.max.z * mm].map { |v| v.round(2) },
      sub_count: sub_ents.length
    }
  end
end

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

# Audit materials, whitecard hygiene, unpainted edges, and leaf manifoldness.
mats = {}
non_glass_mats = 0
glass_front = 0
glass_back = 0
unpainted_hard = 0
non_manifold = []
visited_audit = {}
audit_rec = lambda do |ents, in_glazing, path|
  ents.each do |e|
    if e.is_a?(Sketchup::Edge)
      unpainted_hard += 1 if !e.soft? && !e.hidden? && e.material.nil?
    elsif e.is_a?(Sketchup::Face)
      if in_glazing
        glass_front += 1 if e.material && e.material.name.start_with?("MAT101__")
        glass_back  += 1 if e.back_material && e.back_material.name.start_with?("MAT101__")
      else
        non_glass_mats += 1 if e.material || e.back_material
      end
      mats[e.material.name] = (mats[e.material.name] || 0) + 1 if e.material
    elsif e.is_a?(Sketchup::ComponentInstance) || e.is_a?(Sketchup::Group)
      now_glazing = in_glazing || (e.name.to_s =~ /04__Glazing|GlassPanel/i)
      mats[e.material.name] = (mats[e.material.name] || 0) + 1 if e.material
      non_glass_mats += 1 if !now_glazing && e.material
      sub_ents = e.is_a?(Sketchup::ComponentInstance) ? e.definition.entities : e.entities
      is_leaf = !sub_ents.any? { |c| c.is_a?(Sketchup::ComponentInstance) || c.is_a?(Sketchup::Group) }
      if is_leaf && sub_ents.grep(Sketchup::Face).any? && !e.manifold?
        non_manifold << "#{path}/#{e.name}"
      end
      if e.is_a?(Sketchup::ComponentInstance)
        next if visited_audit[e.definition.object_id]
        visited_audit[e.definition.object_id] = true
      end
      audit_rec.call(sub_ents, now_glazing, "#{path}/#{e.name}")
    end
  end
end
audit_rec.call(defn.entities, false, defn.name) if defn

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
  elapsed_s: elapsed_s,
  definition_name: defn ? defn.name : root.name,
  instance_count: placed_instances.length,
  whitecard_materials: cfg["whitecard_materials"] == true,
  ridge_capping_merged: ridge_capping_merged,
  local_bounds_mm: {
    min: [local_bb.min.x * mm, local_bb.min.y * mm, local_bb.min.z * mm].map { |v| v.round(2) },
    max: [local_bb.max.x * mm, local_bb.max.y * mm, local_bb.max.z * mm].map { |v| v.round(2) }
  },
  assemblies: assemblies,
  materials: mats,
  has_mat101_glass: mats.keys.any? { |k| k.start_with?("MAT101__") },
  non_glass_materials_count: non_glass_mats,
  glass_faces_front_mat101: glass_front,
  glass_faces_back_mat101: glass_back,
  edges_painted: edges_painted,
  unpainted_hard_edges: unpainted_hard,
  non_manifold_leaves_count: non_manifold.length,
  non_manifold_leaves: non_manifold,
  instances: instances_out
}.to_json
'''.replace('__NA_CFG_JSON__', json.dumps(ruby_cfg))

    reply = bridge.na_send(info, 'ruby_eval', {'code': ruby, 'transaction': False}, timeout_s=240.0)
    if not reply.get('ok'):
        raise Na__Core.Na__ToolError(
            'SketchUp import failed: %s' % (reply.get('error') or 'unknown error'),
            'Check that SketchUp 2027 is open, Na__ValeLantern is loaded, and the JSON file is a valid v1.3.1 payload.',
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
        'using Na__ValeLantern.na_reload_lantern (finds lanterns at root OR nested inside groups). '
        'Closes open edit contexts first, rebuilds the shared ComponentDefinition in place so every '
        'placed bay instance keeps its exact position, rotation, name, and tag, optionally enforces '
        'whitecard_materials or hot-reloads the Ruby plugin first, and returns timing, ridge-merge, '
        'material, unpainted edge, and manifold checks.'
    ),
    properties={
        'json_path': {
            'type': 'string',
            'description': 'Full Windows path to the updated *__SketchUpBuild__.json v1.3.1 file.',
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
        'whitecard_materials': {
            'type': 'boolean',
            'description': 'Optional override: true keeps non-glass surfaces unpainted (nil) with MAT101__Glass__ClearDefault on glass front+back faces; omit to preserve the lantern\'s stamped setting.',
        },
        'reload_plugin': {
            'type': 'boolean',
            'description': 'Reload Na__ValeLanternImporter__Loader.rb before reloading the lantern (default: false).',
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
        'has_whitecard_override': 'whitecard_materials' in args,
        'whitecard_materials': args.get('whitecard_materials') is True,
        'reload_plugin': args.get('reload_plugin') is True,
        'paint_edges': args.get('paint_edges', True) is not False,
    })

    ruby = r'''
require "json"
cfg = JSON.parse(__NA_CFG_JSON__)
m = Sketchup.active_model
mm = 25.4
raise "No active SketchUp model." unless m

if cfg["reload_plugin"]
  loader = File.join(Sketchup.find_support_file("Plugins"), "Na__ValeLanternImporter__Loader.rb")
  load loader if File.exist?(loader)
end

raise "Na__ValeLantern plugin is not loaded in this SketchUp session." unless defined?(Na__ValeLantern)

# Close any open edit context before clearing and rebuilding a ComponentDefinition.
while m.active_path && !m.active_path.empty?
  m.close_active
end

# Find all ValeLanternRoot instances anywhere in the model (root or nested inside groups).
candidates = Na__ValeLantern::Na__Importer::Na__LanternReloader.na_find_lantern_roots(m)
raise "No existing ValeLanternRoot component instances found in this model." if candidates.empty?

target = nil
if cfg["target_persistent_id"]
  want_id = cfg["target_persistent_id"].to_i
  target = candidates.find { |e| e.persistent_id == want_id }
  raise "No ValeLanternRoot instance with persistent_id=#{want_id}." unless target
elsif !cfg["target_name"].to_s.empty?
  want_name = cfg["target_name"].to_s
  target = candidates.find { |e| e.name == want_name || (e.respond_to?(:definition) && e.definition && e.definition.name == want_name) }
  raise "No ValeLanternRoot instance or definition named '#{want_name}'." unless target
else
  unique_defs = candidates.map { |e| e.respond_to?(:definition) ? e.definition : nil }.compact.uniq
  if unique_defs.length > 1
    names = unique_defs.map(&:name).join(", ")
    raise "Multiple ValeLanternRoot definitions exist (#{names}); pass target_persistent_id or target_name."
  end
  target = candidates.first
end

t0 = Time.now
choice_overrides = cfg["has_whitecard_override"] ? { :WhitecardMaterials => cfg["whitecard_materials"] == true } : nil
ok = Na__ValeLantern.na_reload_lantern(cfg["json_path"], target, choice_overrides)
raise "Na__ValeLantern.na_reload_lantern returned false for #{cfg['json_path']}" unless ok
elapsed_s = (Time.now - t0).round(2)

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

# Audit materials, whitecard hygiene, ridge merge, unpainted hard edges, and leaf manifoldness.
mats = {}
non_glass_mats = 0
glass_front = 0
glass_back = 0
unpainted_hard = 0
non_manifold = []
ridge_capping_merged = false
visited_audit = {}
audit_rec = lambda do |ents, in_glazing, path|
  ents.each do |e|
    if e.is_a?(Sketchup::Edge)
      unpainted_hard += 1 if !e.soft? && !e.hidden? && e.material.nil?
      mats[e.material.name] = (mats[e.material.name] || 0) + 1 if e.material
    elsif e.is_a?(Sketchup::Face)
      if in_glazing
        glass_front += 1 if e.material && e.material.name.start_with?("MAT101__")
        glass_back  += 1 if e.back_material && e.back_material.name.start_with?("MAT101__")
      else
        non_glass_mats += 1 if e.material || e.back_material
      end
      mats[e.material.name] = (mats[e.material.name] || 0) + 1 if e.material
    elsif e.is_a?(Sketchup::ComponentInstance) || e.is_a?(Sketchup::Group)
      ridge_capping_merged = true if e.name.to_s.start_with?("RidgeCappingAssembly")
      now_glazing = in_glazing || (e.name.to_s =~ /04__Glazing|GlassPanel/i)
      mats[e.material.name] = (mats[e.material.name] || 0) + 1 if e.material
      non_glass_mats += 1 if !now_glazing && e.material
      child_ents = e.is_a?(Sketchup::ComponentInstance) ? e.definition.entities : e.entities
      is_leaf = !child_ents.any? { |c| c.is_a?(Sketchup::ComponentInstance) || c.is_a?(Sketchup::Group) }
      if is_leaf && child_ents.grep(Sketchup::Face).any? && !e.manifold?
        non_manifold << { path: "#{path}/#{e.name.empty? ? e.definition.name : e.name}", def_name: e.definition.name }
      end
      if e.is_a?(Sketchup::ComponentInstance)
        next if visited_audit[e.definition.object_id]
        visited_audit[e.definition.object_id] = true
      end
      audit_rec.call(child_ents, now_glazing, "#{path}/#{e.name.empty? ? e.definition.name : e.name}")
    end
  end
end
audit_rec.call(defn.entities, false, defn.name)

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
  elapsed_s: elapsed_s,
  definition_name: defn.name,
  instance_count: sibling_instances.length,
  ridge_capping_merged: ridge_capping_merged,
  materials: mats,
  has_mat101_glass: mats.keys.any? { |k| k.start_with?("MAT101__") },
  non_glass_materials_count: non_glass_mats,
  glass_faces_front_mat101: glass_front,
  glass_faces_back_mat101: glass_back,
  edges_painted: edges_painted,
  unpainted_hard_edges: unpainted_hard,
  non_manifold_leaves_count: non_manifold.length,
  non_manifold_leaves: non_manifold,
  instances: sibling_instances
}.to_json
'''.replace('__NA_CFG_JSON__', json.dumps(ruby_cfg))

    reply = bridge.na_send(info, 'ruby_eval', {'code': ruby, 'transaction': False}, timeout_s=240.0)
    if not reply.get('ok'):
        raise Na__Core.Na__ToolError(
            'SketchUp reload failed: %s' % (reply.get('error') or 'unknown error'),
            'Check that SketchUp 2027 is open, Na__ValeLantern is loaded, and target exists.',
        )
    data = json.loads(reply['result']['value'])
    data['sketchUpPid'] = info.get('pid')
    data['jsonPath'] = str(json_path)
    return Na__Core.Na__Result__Data(data)


@Na__Core.Na__Tool(
    name='vgh_lantern_sketchup_audit',
    title='Audit Vale Roof Lanterns in SketchUp 2027',
    description=(
        'Read-only audit of every ValeLanternRoot definition and placement (root or nested) in an open '
        'SketchUp 2027 model. Checks VghLantern metadata stamps, whitecard material compliance (non-glass '
        'face/instance materials vs glazing front/back face materials compared against model window glazing), '
        'ridge capping merge status, leaf manifoldness, and unpainted hard visible edges.'
    ),
    properties={
        'pid': {'type': 'integer', 'description': 'Optional SketchUp 2027 PID when multiple windows are open.'},
        'target_name': {'type': 'string', 'description': 'Optional substring filter on lantern definition or instance name.'},
    },
    required=[],
    read_only=True,
)
def Na__Tool__SketchUpAudit(args):
    bridge = Na__Core.Na__SketchUpBridge__Load()
    pid = args.get('pid')
    info = bridge.na_pick(int(pid) if pid is not None else None)

    ruby_cfg = json.dumps({'target_name': str(args.get('target_name') or '')})
    ruby = r'''
require "json"
cfg = JSON.parse(__NA_CFG_JSON__)
m = Sketchup.active_model
mm = 25.4
raise "No active SketchUp model." unless m

# 1. Sample glass material names used on windows in the model (AWN* / Window / Glazing)
window_glass_mats = Hash.new(0)
m.definitions.each do |d|
  next if d.deleted?
  next unless d.name.to_s =~ /AWN\d|Window|Glass/i
  next if d.name.to_s =~ /ValeLantern/i
  d.entities.grep(Sketchup::Face).each do |f|
    if f.material && f.material.name.to_s =~ /Glass|MAT101/i
      window_glass_mats[f.material.name] += 1
    end
  end
end

# 2. Locate all ValeLanternRoot definitions (root or nested)
lantern_defs = []
m.definitions.each do |d|
  next if d.deleted?
  is_root = d.get_attribute("VghLantern", "RecordType").to_s == "ValeLanternRoot"
  if !is_root
    is_root = d.instances.any? { |inst| inst.valid? && inst.get_attribute("VghLantern", "RecordType").to_s == "ValeLanternRoot" }
  end
  next unless is_root
  if !cfg["target_name"].empty?
    next unless d.name.downcase.include?(cfg["target_name"].downcase) ||
                d.instances.any? { |i| i.name.to_s.downcase.include?(cfg["target_name"].downcase) }
  end
  lantern_defs << d
end

reports = lantern_defs.map do |defn|
  stamps = {}
  %w[AppVersion SchemaVersion ProjectCode LanternTitle RoofForm WidthMm DepthMm PitchDegrees WhitecardMaterials].each do |k|
    v = defn.get_attribute("VghLantern", k)
    stamps[k] = v unless v.nil?
  end

  non_glass_face_mats = Hash.new(0)
  non_glass_inst_mats = Hash.new(0)
  glass_front_mats    = Hash.new(0)
  glass_back_mats     = Hash.new(0)
  glass_faces_total   = 0
  glass_both_matched  = 0
  unpainted_hard      = 0
  non_manifold        = []
  ridge_merged        = false
  ridge_asm_manifold  = nil
  unmerged_ridge      = []
  visited             = {}

  walk = lambda do |ents, in_glazing, path|
    ents.each do |e|
      if e.is_a?(Sketchup::Edge)
        unpainted_hard += 1 if !e.soft? && !e.hidden? && e.material.nil?
      elsif e.is_a?(Sketchup::Face)
        if in_glazing
          glass_faces_total += 1
          fm = e.material ? e.material.name : "nil"
          bm = e.back_material ? e.back_material.name : "nil"
          glass_front_mats[fm] += 1
          glass_back_mats[bm] += 1
          glass_both_matched += 1 if e.material && e.back_material && e.material == e.back_material
        else
          non_glass_face_mats[e.material.name] += 1 if e.material
          non_glass_face_mats[e.back_material.name] += 1 if e.back_material
        end
      elsif e.is_a?(Sketchup::ComponentInstance) || e.is_a?(Sketchup::Group)
        now_glazing = in_glazing || (e.name.to_s =~ /04__Glazing|GlassPanel/i)
        if !now_glazing && e.material
          non_glass_inst_mats[e.material.name] += 1
        end
        if e.name.to_s.start_with?("RidgeCappingAssembly")
          ridge_merged = true
          ridge_asm_manifold = e.manifold?
        elsif e.name.to_s =~ /\ARidge(Capping|EndCap)__\d+\z/
          unmerged_ridge << e.name.to_s
        end
        sub = e.is_a?(Sketchup::ComponentInstance) ? e.definition.entities : e.entities
        is_leaf = !sub.any? { |c| c.is_a?(Sketchup::ComponentInstance) || c.is_a?(Sketchup::Group) }
        if is_leaf && sub.grep(Sketchup::Face).any? && !e.manifold?
          non_manifold << "#{path}/#{e.name}"
        end
        if e.is_a?(Sketchup::ComponentInstance)
          next if visited[e.definition.object_id]
          visited[e.definition.object_id] = true
        end
        walk.call(sub, now_glazing, "#{path}/#{e.name}")
      end
    end
  end
  walk.call(defn.entities, false, defn.name)

  primary_window_glass = window_glass_mats.max_by { |_k, v| v }&.first
  matches_window_glass = if primary_window_glass && glass_faces_total > 0
                           glass_front_mats.keys == [primary_window_glass] && glass_back_mats.keys == [primary_window_glass]
                         else
                           nil
                         end

  placements = defn.instances.select(&:valid?).map do |inst|
    bb = inst.bounds
    parent_name = inst.parent.is_a?(Sketchup::Model) ? "MODEL_ROOT" : inst.parent.name
    {
      name: inst.name,
      persistent_id: inst.persistent_id,
      parent: parent_name,
      tag: inst.layer ? inst.layer.name : "",
      bounds_min_mm: [bb.min.x * mm, bb.min.y * mm, bb.min.z * mm].map { |v| v.round(1) },
      bounds_max_mm: [bb.max.x * mm, bb.max.y * mm, bb.max.z * mm].map { |v| v.round(1) }
    }
  end

  {
    definition_name: defn.name,
    instance_count: placements.length,
    stamps: stamps,
    whitecard_clean: non_glass_face_mats.empty? && non_glass_inst_mats.empty?,
    non_glass_face_materials: non_glass_face_mats,
    non_glass_instance_materials: non_glass_inst_mats,
    glass_faces_total: glass_faces_total,
    glass_faces_both_sides_matched: glass_both_matched,
    glass_front_materials: glass_front_mats,
    glass_back_materials: glass_back_mats,
    matches_window_glass: matches_window_glass,
    ridge_capping_merged: ridge_merged,
    ridge_assembly_manifold: ridge_asm_manifold,
    unmerged_ridge_parts: unmerged_ridge,
    unpainted_hard_edges: unpainted_hard,
    non_manifold_leaves_count: non_manifold.length,
    non_manifold_leaves: non_manifold,
    placements: placements
  }
end

{
  ok: true,
  model_title: m.title,
  model_window_glass_materials: window_glass_mats,
  lantern_definition_count: reports.length,
  lanterns: reports
}.to_json
'''.replace('__NA_CFG_JSON__', json.dumps(ruby_cfg))

    reply = bridge.na_send(info, 'ruby_eval', {'code': ruby, 'transaction': False}, timeout_s=120.0)
    if not reply.get('ok'):
        raise Na__Core.Na__ToolError(
            'SketchUp lantern audit failed: %s' % (reply.get('error') or 'unknown error'),
            'Check that SketchUp 2027 is open and responsive.',
        )
    data = json.loads(reply['result']['value'])
    data['sketchUpPid'] = info.get('pid')
    return Na__Core.Na__Result__Data(data)


@Na__Core.Na__Tool(
    name='vgh_lantern_sketchup_finish_reveal',
    title='Finish Lantern Opening Reveals (Join Lines, Ceiling Trim, Internal Cornice)',
    description=(
        'Finish all roof lantern opening reveals in an open Vale MaxModel / Whitecard SketchUp 2027 model '
        'in one atomic undoable step: hides the horizontal join seams where BuildersUpstand meets the flat '
        'roof deck, sweeps shared manifold ComponentDefinitions from Vale\'s official Profile Path Tracer '
        'library (PRF90003 CeilingCornerTrim around the bottom ceiling soffit edge and PRF90001 Classic '
        'Internal Cornice or PRF90002 Wales Cornice around the top inside of the reveal, automatically '
        'matching each lantern\'s opening size and rotation), non-destructively hides the lantern\'s smaller '
        'built-in Wales cornice when PRF90001 is applied, and paints hard visible edges to SSOT dark grey. '
        'Never saves the SketchUp model.'
    ),
    properties={
        'pid': {'type': 'integer', 'description': 'Optional SketchUp 2027 PID when multiple windows are open.'},
        'ceiling_soffit_z_mm': {'type': 'number', 'description': 'World Z elevation (mm) of the flat ceiling soffit (e.g. 2945.0). If omitted, auto-detected from roof_deck_name bounds.min.z.'},
        'roof_deck_name': {'type': 'string', 'description': 'Roof deck group name whose inner-well top join edges should be hidden (default: "SUB__Orangery__RoofDeck").'},
        'target_name': {'type': 'string', 'description': 'Optional lantern definition name filter when multiple lantern types exist.'},
        'hide_reveal_joins': {'type': 'boolean', 'description': 'Hide horizontal reveal join lines at lantern base Z on both roof deck and BuildersUpstand (default: true).'},
        'apply_ceiling_trim': {'type': 'boolean', 'description': 'Apply PRF90003 CeilingCornerTrim around the bottom ceiling edge of each reveal (default: true).'},
        'apply_internal_cornice': {'type': 'boolean', 'description': 'Apply internal opening cornice around the top inside of each reveal (default: true).'},
        'cornice_profile': {'type': 'string', 'enum': ['PRF90001', 'PRF90002'], 'description': 'Profile Library cornice to sweep: PRF90001 (Classic VG103 115x103mm, default) or PRF90002 (Wales 78x61mm).'},
        'edge_material': {'type': 'string', 'description': 'SSOT edge material for hard visible trim edges (default: "MTE103__LineColour__DarkGrey__L40").'},
    },
    required=[],
    read_only=False,
)
def Na__Tool__SketchUpFinishReveal(args):
    bridge = Na__Core.Na__SketchUpBridge__Load()
    pid = args.get('pid')
    info = bridge.na_pick(int(pid) if pid is not None else None)

    ruby_cfg = json.dumps({
        'ceiling_soffit_z_mm': args.get('ceiling_soffit_z_mm'),
        'roof_deck_name': str(args.get('roof_deck_name') or 'SUB__Orangery__RoofDeck'),
        'target_name': str(args.get('target_name') or ''),
        'hide_reveal_joins': args.get('hide_reveal_joins', True) is not False,
        'apply_ceiling_trim': args.get('apply_ceiling_trim', True) is not False,
        'apply_internal_cornice': args.get('apply_internal_cornice', True) is not False,
        'cornice_profile': str(args.get('cornice_profile') or 'PRF90001'),
        'edge_material': str(args.get('edge_material') or 'MTE103__LineColour__DarkGrey__L40'),
    })

    ruby = r'''
require "json"
cfg = JSON.parse(__NA_CFG_JSON__)
m = Sketchup.active_model
mm = 1.0 / 25.4
raise "No active SketchUp model." unless m

while m.active_path && !m.active_path.empty?
  m.close_active
end

plugins_dir = Sketchup.find_support_file("Plugins")
profile_dir = File.join(plugins_dir, "Na__ProfileTools__ProfilePathTracer__Modules__", "04__Data__ProfileLibrary")
p_trim = File.join(profile_dir, "PRF90003__Vale__InteriorTrim__Standard__CeilingCornerTrim__.json")
p_corn_map = {
  "PRF90001" => {
    file: File.join(profile_dir, "PRF90001__Vale__InteriorTrim__Standard__ClassicInternalCornice__VG103__w150mm__.json"),
    def_prefix: "Na__ProfileTrace__PRF90001__Vale__InteriorTrim__Standard__ClassicInternalCornice__VG103__w150mm__",
    rebate_z_mm: 79.38
  },
  "PRF90002" => {
    file: File.join(profile_dir, "PRF90002__Vale__InteriorTrim__Standard__WalesCornice__h78mm__.json"),
    def_prefix: "Na__ProfileTrace__PRF90002__Vale__InteriorTrim__Standard__WalesCornice__h78mm__",
    rebate_z_mm: 51.0
  }
}
corn_spec = p_corn_map[cfg["cornice_profile"]] || p_corn_map["PRF90001"]

load_profile_loop = lambda do |json_path|
  raise "Profile JSON not found: #{json_path}" unless File.exist?(json_path)
  data = JSON.parse(File.read(json_path))
  p2d = data["Na__Asset__Profile2D"]
  vmap = {}
  p2d["Na__Geometry__Vertices"].each { |v| vmap[v["VertexId"]] = [v["PosY_mm"].to_f, v["PosZ_mm"].to_f] }
  p2d["Na__Geometry__Faces"].first["OuterLoopVertices"].map { |vid| vmap[vid] }
end

build_rect_sweep = lambda do |def_name, loop_yz_mm, width_x_mm, length_y_mm, edge_mat|
  existing = m.definitions[def_name]
  if existing
    existing.instances.each(&:erase!)
    existing.entities.clear!
    defn = existing
  else
    defn = m.definitions.add(def_name)
  end
  hx = (width_x_mm * 0.5) * mm
  hy = (length_y_mm * 0.5) * mm
  ents = defn.entities

  pts = [
    Geom::Point3d.new(0.0, -hy, 0.0),
    Geom::Point3d.new( hx, -hy, 0.0),
    Geom::Point3d.new( hx,  hy, 0.0),
    Geom::Point3d.new(-hx,  hy, 0.0),
    Geom::Point3d.new(-hx, -hy, 0.0),
    Geom::Point3d.new(0.0, -hy, 0.0)
  ]
  path_edges = (0...(pts.length - 1)).map { |i| ents.add_line(pts[i], pts[i + 1]) }
  prof_pts = loop_yz_mm.map { |py, pz| Geom::Point3d.new(0.0, -hy - py * mm, pz * mm) }
  face = ents.add_face(prof_pts)
  raise "Failed to build profile face for #{def_name}" unless face
  face.followme(path_edges)
  path_edges.each { |e| e.erase! if e.valid? && e.faces.empty? }

  vol = 0.0
  ents.grep(Sketchup::Face).each do |f|
    f.material = nil
    f.back_material = nil
    mesh = f.mesh
    (1..mesh.count_polygons).each do |pi|
      pp = mesh.polygon_points_at(pi)
      next unless pp.length >= 3
      v0 = Geom::Vector3d.new(pp[0].x, pp[0].y, pp[0].z)
      v1 = Geom::Vector3d.new(pp[1].x, pp[1].y, pp[1].z)
      v2 = Geom::Vector3d.new(pp[2].x, pp[2].y, pp[2].z)
      vol += v0.dot(v1.cross(v2)) / 6.0
    end
  end
  ents.grep(Sketchup::Face).each(&:reverse!) if vol < 0

  rad_thresh = 22.5 * Math::PI / 180.0
  ents.grep(Sketchup::Edge).each do |e|
    if e.faces.length == 2 && e.faces[0].normal.angle_between(e.faces[1].normal) < rad_thresh
      e.soft = true
      e.smooth = true
      e.material = nil
    else
      e.soft = false
      e.smooth = false
      e.material = edge_mat if edge_mat
    end
  end
  defn
end

# Locate all root-level ValeLanternRoot placements (and matching roof containers)
lantern_insts = []
m.entities.each do |e|
  next unless e.is_a?(Sketchup::ComponentInstance)
  rec = e.get_attribute("VghLantern", "RecordType").to_s
  drec = e.definition ? e.definition.get_attribute("VghLantern", "RecordType").to_s : ""
  next unless rec == "ValeLanternRoot" || drec == "ValeLanternRoot"
  if !cfg["target_name"].empty?
    next unless e.name.downcase.include?(cfg["target_name"].downcase) || e.definition.name.downcase.include?(cfg["target_name"].downcase)
  end
  lantern_insts << e
end
raise "No top-level ValeLanternRoot instances found in model." if lantern_insts.empty?

# Locate roof deck groups (top-level roof container & staging copy if present)
deck_name = cfg["roof_deck_name"]
roof_containers = []
find_roofs = lambda do |ents, depth|
  return if depth > 3
  ents.each do |e|
    next unless e.is_a?(Sketchup::Group) || e.is_a?(Sketchup::ComponentInstance)
    sub = e.is_a?(Sketchup::Group) ? e.entities : e.definition.entities
    has_deck = sub.any? { |c| (c.is_a?(Sketchup::Group) || c.is_a?(Sketchup::ComponentInstance)) && c.name == deck_name }
    if has_deck
      roof_containers << e
    else
      find_roofs.call(sub, depth + 1)
    end
  end
end
find_roofs.call(m.entities, 0)

soffit_z_mm = cfg["ceiling_soffit_z_mm"]
if soffit_z_mm.nil? && !roof_containers.empty?
  deck_inst = (roof_containers.first.is_a?(Sketchup::Group) ? roof_containers.first.entities : roof_containers.first.definition.entities).find { |c| c.respond_to?(:name) && c.name == deck_name }
  soffit_z_mm = (deck_inst.bounds.min.z * 25.4).round(2) if deck_inst
end
raise "ceiling_soffit_z_mm could not be auto-detected; pass ceiling_soffit_z_mm explicitly." if soffit_z_mm.nil?
soffit_z_mm = soffit_z_mm.to_f

edge_mat = m.materials[cfg["edge_material"]]

m.start_operation("Finish Vale Lantern Reveals", true)
begin
  upstand_edges_hidden = 0
  deck_edges_hidden = 0
  lantern_cornice_hidden = 0
  trims_placed = 0
  cornices_placed = 0
  trim_defs_built = {}
  corn_defs_built = {}

  loop_trim = cfg["apply_ceiling_trim"] ? load_profile_loop.call(p_trim) : nil
  loop_corn = cfg["apply_internal_cornice"] ? load_profile_loop.call(corn_spec[:file]) : nil

  wells = []
  seen_lantern_defs = {}

  lantern_insts.each_with_index do |linst, idx|
    ldef = linst.definition
    base_grp = ldef.entities.find { |e| (e.is_a?(Sketchup::Group) || e.is_a?(Sketchup::ComponentInstance)) && e.name == "01__BaseAssembly" }
    upstand = base_grp ? base_grp.definition.entities.find { |e| (e.is_a?(Sketchup::Group) || e.is_a?(Sketchup::ComponentInstance)) && e.name == "BuildersUpstand" } : nil
    raise "BuildersUpstand missing inside #{ldef.name}" unless upstand

    ubb = upstand.bounds
    # Infer inner opening from BuildersUpstand's inner vertical faces (local X/Y span minus 2 * wall thickness)
    upstand_h_mm = ((ubb.max.z - ubb.min.z) * 25.4).round(2)
    # Find exact inner opening extent from local Z=0 edges of BuildersUpstand
    xs_inner = []
    ys_inner = []
    ext_hx = (ubb.max.x - ubb.min.x) * 0.5 * 25.4
    ext_hy = (ubb.max.y - ubb.min.y) * 0.5 * 25.4
    upstand.definition.entities.grep(Sketchup::Edge).each do |ed|
      p1 = ed.start.position
      p2 = ed.end.position
      next unless (p1.z * 25.4).abs < 1.0 && (p2.z * 25.4).abs < 1.0
      mx = ((p1.x + p2.x) * 0.5) * 25.4
      my = ((p1.y + p2.y) * 0.5) * 25.4
      if mx.abs < ext_hx - 5.0 && my.abs < ext_hy - 5.0
        xs_inner << (p1.x * 25.4).abs << (p2.x * 25.4).abs
        ys_inner << (p1.y * 25.4).abs << (p2.y * 25.4).abs
      end
    end
    inner_hx_mm = xs_inner.empty? ? (ext_hx - 110.0) : xs_inner.max.round(2)
    inner_hy_mm = ys_inner.empty? ? (ext_hy - 110.0) : ys_inner.max.round(2)
    open_x_mm = (inner_hx_mm * 2.0).round(2)
    open_y_mm = (inner_hy_mm * 2.0).round(2)

    unless seen_lantern_defs[ldef.object_id]
      seen_lantern_defs[ldef.object_id] = true
      if cfg["hide_reveal_joins"]
        upstand.definition.entities.grep(Sketchup::Edge).each do |ed|
          p1 = ed.start.position
          p2 = ed.end.position
          next unless (p1.z * 25.4).abs < 1.0 && (p2.z * 25.4).abs < 1.0
          mx = ((p1.x + p2.x) * 0.5) * 25.4
          my = ((p1.y + p2.y) * 0.5) * 25.4
          if (mx.abs < inner_hx_mm + 5.0 && (my.abs - inner_hy_mm).abs < 5.0) ||
             (my.abs < inner_hy_mm + 5.0 && (mx.abs - inner_hx_mm).abs < 5.0)
            ed.hidden = true
            upstand_edges_hidden += 1
          end
        end
      end
      if cfg["apply_internal_cornice"]
        ij_grp = ldef.entities.find { |e| (e.is_a?(Sketchup::Group) || e.is_a?(Sketchup::ComponentInstance)) && e.name == "05__InteriorJoinery" }
        if ij_grp
          ij_grp.definition.entities.each do |c|
            next unless c.is_a?(Sketchup::Group) || c.is_a?(Sketchup::ComponentInstance)
            if c.name =~ /\ACornice(__|Packer__)/i
              c.hidden = true
              lantern_cornice_hidden += 1
            end
          end
        end
      end
    end

    tr = linst.transformation
    origin_w = Geom::Point3d.new(0, 0, 0).transform(tr)
    # Build world corners of inner opening for deck join-edge detection
    w_corners = [
      Geom::Point3d.new(-inner_hx_mm * mm, -inner_hy_mm * mm, 0).transform(tr),
      Geom::Point3d.new( inner_hx_mm * mm, -inner_hy_mm * mm, 0).transform(tr),
      Geom::Point3d.new( inner_hx_mm * mm,  inner_hy_mm * mm, 0).transform(tr),
      Geom::Point3d.new(-inner_hx_mm * mm,  inner_hy_mm * mm, 0).transform(tr)
    ]
    wxs = w_corners.map { |p| p.x * 25.4 }
    wys = w_corners.map { |p| p.y * 25.4 }

    wells << {
      idx: format("%02d", idx + 1),
      open_x_mm: open_x_mm,
      open_y_mm: open_y_mm,
      base_z_mm: (origin_w.z * 25.4).round(2),
      upstand_h_mm: upstand_h_mm,
      xaxis: tr.xaxis,
      yaxis: tr.yaxis,
      zaxis: tr.zaxis,
      cx: origin_w.x * 25.4,
      cy: origin_w.y * 25.4,
      wx0: wxs.min, wx1: wxs.max,
      wy0: wys.min, wy1: wys.max
    }
  end

  # Hide matching roof-deck inner-well join edges
  if cfg["hide_reveal_joins"]
    seen_deck_defs = {}
    roof_containers.each do |rc|
      sub = rc.is_a?(Sketchup::Group) ? rc.entities : rc.definition.entities
      deck = sub.find { |c| (c.is_a?(Sketchup::Group) || c.is_a?(Sketchup::ComponentInstance)) && c.name == deck_name }
      next unless deck
      next if seen_deck_defs[deck.definition.object_id]
      seen_deck_defs[deck.definition.object_id] = true
      dtr = deck.transformation
      deck.definition.entities.grep(Sketchup::Edge).each do |ed|
        p1 = ed.start.position.transform(dtr)
        p2 = ed.end.position.transform(dtr)
        z1 = p1.z * 25.4
        z2 = p2.z * 25.4
        mx = ((p1.x + p2.x) * 0.5) * 25.4
        my = ((p1.y + p2.y) * 0.5) * 25.4
        on_well = wells.any? do |w|
          next false unless (z1 - w[:base_z_mm]).abs < 1.5 && (z2 - w[:base_z_mm]).abs < 1.5
          ((mx >= w[:wx0] - 2.5 && mx <= w[:wx1] + 2.5) && ((my - w[:wy0]).abs < 2.5 || (my - w[:wy1]).abs < 2.5)) ||
          ((my >= w[:wy0] - 2.5 && my <= w[:wy1] + 2.5) && ((mx - w[:wx0]).abs < 2.5 || (mx - w[:wx1]).abs < 2.5))
        end
        if on_well
          ed.hidden = true
          deck_edges_hidden += 1
        end
      end
    end
  end

  # Build one shared definition per distinct opening size
  wells.each do |w|
    size_key = "#{w[:open_x_mm]}x#{w[:open_y_mm]}"
    if cfg["apply_ceiling_trim"] && !trim_defs_built[size_key]
      dname = "Na__ProfileTrace__PRF90003__Vale__InteriorTrim__Standard__CeilingCornerTrim__"
      dname = "#{dname}#{size_key}" if trim_defs_built.length > 0
      trim_defs_built[size_key] = build_rect_sweep.call(dname, loop_trim, w[:open_x_mm], w[:open_y_mm], edge_mat)
    end
    if cfg["apply_internal_cornice"] && !corn_defs_built[size_key]
      dname = corn_spec[:def_prefix]
      dname = "#{dname}#{size_key}" if corn_defs_built.length > 0
      corn_defs_built[size_key] = build_rect_sweep.call(dname, loop_corn, w[:open_x_mm], w[:open_y_mm], edge_mat)
    end
  end

  # Place trims & cornices inside each roof container (or model root if no roof container matched)
  targets = roof_containers.empty? ? [[m.entities, nil]] : roof_containers.uniq { |rc| rc.definition.object_id }.map { |rc| [rc.definition.entities, rc.layer] }
  targets.each do |tents, tlayer|
    tents.grep(Sketchup::ComponentInstance).select { |ci| ci.name =~ /\ASUB__Orangery__LanternReveal__(CeilingCornerTrim|InternalCornice)__/ }.each(&:erase!)
    wells.each do |w|
      size_key = "#{w[:open_x_mm]}x#{w[:open_y_mm]}"
      if cfg["apply_ceiling_trim"]
        org_t = Geom::Point3d.new(w[:cx] * mm, w[:cy] * mm, soffit_z_mm * mm)
        tr_t = Geom::Transformation.axes(org_t, w[:xaxis], w[:yaxis], w[:zaxis])
        it = tents.add_instance(trim_defs_built[size_key], tr_t)
        it.name = "SUB__Orangery__LanternReveal__CeilingCornerTrim__#{w[:idx]}"
        it.layer = tlayer if tlayer
        trims_placed += 1
      end
      if cfg["apply_internal_cornice"]
        corn_z_mm = w[:base_z_mm] + w[:upstand_h_mm] - corn_spec[:rebate_z_mm]
        org_c = Geom::Point3d.new(w[:cx] * mm, w[:cy] * mm, corn_z_mm * mm)
        tr_c = Geom::Transformation.axes(org_c, w[:xaxis], w[:yaxis], w[:zaxis])
        ic = tents.add_instance(corn_defs_built[size_key], tr_c)
        ic.name = "SUB__Orangery__LanternReveal__InternalCornice__#{w[:idx]}"
        ic.layer = tlayer if tlayer
        cornices_placed += 1
      end
    end
  end

  trim_manifold = trim_defs_built.values.all? { |d| d.instances.first && d.instances.first.manifold? }
  corn_manifold = corn_defs_built.values.all? { |d| d.instances.first && d.instances.first.manifold? }

  m.commit_operation
  {
    ok: true,
    wells_processed: wells.length,
    ceiling_soffit_z_mm: soffit_z_mm,
    deck_edges_hidden: deck_edges_hidden,
    upstand_edges_hidden: upstand_edges_hidden,
    lantern_cornice_hidden: lantern_cornice_hidden,
    trims_placed: trims_placed,
    trim_manifold: trim_manifold,
    cornices_placed: cornices_placed,
    cornice_profile: cfg["cornice_profile"],
    cornice_manifold: corn_manifold
  }.to_json
rescue StandardError => err
  m.abort_operation
  raise err
end
'''.replace('__NA_CFG_JSON__', json.dumps(ruby_cfg))

    reply = bridge.na_send(info, 'ruby_eval', {'code': ruby, 'transaction': False}, timeout_s=120.0)
    if not reply.get('ok'):
        raise Na__Core.Na__ToolError(
            'SketchUp reveal finishing failed: %s' % (reply.get('error') or 'unknown error'),
            'Check that SketchUp 2027 is open, ValeLanternRoot instances exist, and Profile Path Tracer profiles are installed.',
        )
    data = json.loads(reply['result']['value'])
    data['sketchUpPid'] = info.get('pid')
    return Na__Core.Na__Result__Data(data)

# endregion -------------------------------------------------------------------

# =============================================================================
# END OF FILE
# =============================================================================
