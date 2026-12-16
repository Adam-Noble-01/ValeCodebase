# =============================================================================
# VALEVISION 3D MCP - EXPORT FURNISHINGS COMPONENTS OUT OF SKETCHUP AS GLB PAIRS
# =============================================================================
#
# FILE       : Na__ValeVisionMcp__FurnishingsSkpExporter__.rb
# PURPOSE    : Load library components from their .skp files and export each as the GLB
#              Builder's own mesh and linework pair, for Na__Furnishings__BuildUtil__Library__.py
#              convert
# CREATED    : 25-Nov-2026
#
# DESCRIPTION:
# - Adam, 25-Nov-2026: "a script for the SketchUp Asset -> ValeVision Asset". Plan of record:
#   ValeVision__PLAN__FurnishingsSystem__.md at the app root, section 4.
# - RUN INSIDE SKETCHUP, through the Na SketchUp MCP's ruby_eval, by the vv3d_furnishings_import_skp
#   tool, or by hand: load this file, then Na__FurnishingsSkpExporter.run(source_root, files,
#   staging_dir, out_path). Run transaction false: this makes its own operation.
# - ONLY IN AN EMPTY WINDOW. It refuses a model holding anything, or with a group open, so it can
#   never land in someone's work.
# - IT CHANGES NOTHING. Each .skp is loaded as a definition and placed once at the origin, on its
#   set's element tag (17 Fixtures, 18 Furniture, 19 InteriorDecor), inside one operation that is
#   then aborted. The counts before and after are written out, so the caller can prove it.
# - THE GLB BUILDER'S OWN ENGINES write the pair (Na__GlbEngine__ExportEntitiesToGlb and
#   Na__LineworkEngine__ExportLineworkToGlb), with the state PerformExport sets first: the module
#   reset, the excluded tags and the material mode, :indexed_only (whitecard on PureEngine, MAT###
#   on MaxEngine), and the mode it found put back afterwards, as Cloud Sync's GLB bridge does.
#
# FRAMES:
# - The instance sits at the origin with no turn, so each GLB is the definition in its own axes,
#   turned Y up by the builder's Z_UP_TO_Y_UP_MATRIX and in metres. Bounds are written in mm, in
#   SketchUp axes: there is no open-group question, a definition's points are its own.
#
# -----------------------------------------------------------------------------
#
# DEVELOPMENT LOG:
# 16-Dec-2026 - Version 0.0.2 (ValeVision3D v2.99.67)
# - na_geometry_bounds and na_hard_edges skip entities excluded by the GLB Builder
#   (Na__Helpers__EntityExcluded?, such as 00__OriginPoint datum crosses inside
#   standard components), so bounds match the exported GLB pair to 0.0 mm.
#
# 25-Nov-2026 - Version 0.0.1 (ValeVision3D v2.99.1)
# - Initial build.
#
# =============================================================================

require 'json'

module Na__FurnishingsSkpExporter

    NA_TAG_BY_SET = {
        '17' => '27__ProposedBuilding__Fixtures',
        '18' => '28__ProposedBuilding__Furniture',
        '19' => '29__ProposedBuilding__InteriorDecor'
    }.freeze
    NA_MODE = :indexed_only

    # FUNCTION | A Point in Mm, to Two Decimals
    # ------------------------------------------------------------
    def self.na_mm(point)
        [point.x.to_mm.round(2), point.y.to_mm.round(2), point.z.to_mm.round(2)]
    end
    # ------------------------------------------------------------


    # FUNCTION | What the Model Holds, to Prove a Run Left It as It Was
    # ------------------------------------------------------------
    def self.na_counts(model)
        {
            entities: model.entities.length, definitions: model.definitions.length,
            layers: model.layers.length, materials: model.materials.length,
            modified: model.modified?
        }
    end
    # ------------------------------------------------------------


    # FUNCTION | The GLB Builder, Loaded, and Its Version From Its Own DEVLOG
    # ------------------------------------------------------------
    def self.na_builder
        unless defined?(TrueVision3D::GlbBuilderUtility) &&
               TrueVision3D::GlbBuilderUtility.respond_to?(:Na__GlbEngine__ExportEntitiesToGlb) &&
               TrueVision3D::GlbBuilderUtility.respond_to?(:Na__LineworkEngine__ExportLineworkToGlb)
            raise 'The TrueVision GLB Builder is not loaded in this SketchUp'
        end
        builder = TrueVision3D::GlbBuilderUtility
        folder  = File.dirname(builder.method(:Na__GlbEngine__ExportEntitiesToGlb).source_location[0])
        devlog  = File.join(folder, 'Na__TrueVision__GlbBuilder__Doc__DevLog__.md')
        version = File.exist?(devlog) ? (File.read(devlog, encoding: 'UTF-8')[/Version (\d+\.\d+\.\d+)/, 1] || 'unknown') : 'unknown'
        [builder, version]
    end
    # ------------------------------------------------------------


    # FUNCTION | Export One Component as Its Pair
    # ------------------------------------------------------------
    def self.na_export_one(model, builder, source_root, rel, staging_dir)
        path = File.join(source_root, rel)
        code = File.basename(rel)[/\A(\d{2}_\d{4})__/, 1]
        raise "#{rel} does not start with a library code" unless code
        raise "#{path} is not there" unless File.exist?(path)

        definition = model.definitions.load(path)
        tag_name   = NA_TAG_BY_SET[code[0, 2]] || NA_TAG_BY_SET['18']
        tag        = model.layers[tag_name] || model.layers.add(tag_name)
        instance   = model.entities.add_instance(definition, Geom::Transformation.new)
        instance.layer = tag

        builder.Na__ExportCore__ResetState
        builder.Na__ExportCore__IdentifyExcludedLayers(model)
        mesh_path = File.join(staging_dir, "#{code}__MeshModel__.glb")
        line_path = File.join(staging_dir, "#{code}__LineworkModel__.glb")
        mesh_ok   = builder.Na__GlbEngine__ExportEntitiesToGlb([instance], mesh_path) && File.exist?(mesh_path)
        line_ok   = builder.Na__LineworkEngine__ExportLineworkToGlb([instance], line_path) && File.exist?(line_path)
        hard      = na_hard_edges(definition.entities, builder)
        bounds    = na_geometry_bounds(definition, builder)                       # <-- What the pair holds, not definition.bounds, which can be stale (18_9002: 4.4 mm high)
        cached    = definition.bounds

        # NO LINEWORK IS RIGHT WHEN NOTHING IS HARD | The builder writes no file when every edge is
        # soft, smooth or hidden (an upholstered piece), and returns false for that as for a failure:
        # counting the hard edges here tells the two apart
        no_lines  = !line_ok && hard == 0
        error     = if !mesh_ok then 'the GLB Builder wrote no mesh'
                    elsif !line_ok && !no_lines then "the GLB Builder wrote no linework, though #{hard} edges are hard and visible"
                    end
        {
            file: rel, ok: error.nil?, error: error,
            definition_name: definition.name, description: definition.description, tag: tag_name,
            bounds_min_mm: na_mm(bounds.min), bounds_max_mm: na_mm(bounds.max), hard_edges: hard,
            cached_bounds_min_mm: na_mm(cached.min), cached_bounds_max_mm: na_mm(cached.max),
            mesh_glb: mesh_path, linework_glb: (line_ok ? line_path : nil),
            linework_note: (no_lines ? 'no hard visible edges: every edge is soft, smooth or hidden' : nil)
        }
    end
    # ------------------------------------------------------------


    # FUNCTION | The Bounds of What the Pair Draws, Measured From the Geometry
    # ------------------------------------------------------------
    # Every face's vertices, as the mesh takes faces whatever is hidden, and the hard edges'
    # vertices of what is shown, as the linework does. definition.bounds is SketchUp's cached box,
    # which can be bigger than anything in it: 18_9002's said 1101.03 mm high, its geometry 1096.63.
    # Each definition's points are read once and transformed for every instance of it.
    # ---------------------------------------------------------------
    def self.na_excluded?(builder, entity)
        builder && builder.respond_to?(:Na__Helpers__EntityExcluded?) && builder.Na__Helpers__EntityExcluded?(entity)
    end

    def self.na_geometry_bounds(definition, builder = nil)
        box = Geom::BoundingBox.new
        na_add_points(definition.entities, Geom::Transformation.new, box, {}, true, builder)
        box.empty? ? definition.bounds : box
    end

    def self.na_add_points(entities, transformation, box, cache, shown, builder = nil)
        faces, edges = cache[[entities.object_id, shown]] ||= begin
            face_points = entities.grep(Sketchup::Face).reject { |f| na_excluded?(builder, f) }.flat_map(&:vertices).uniq.map(&:position)
            edge_points = shown ? entities.grep(Sketchup::Edge).reject { |e| e.soft? || e.smooth? || e.hidden? || na_excluded?(builder, e) }.flat_map(&:vertices).uniq.map(&:position) : []
            [face_points, edge_points]
        end
        (faces + edges).each { |point| box.add(point.transform(transformation)) }
        entities.each do |entity|
            next unless entity.is_a?(Sketchup::Group) || entity.is_a?(Sketchup::ComponentInstance)
            next if na_excluded?(builder, entity)
            na_add_points(entity.definition.entities, transformation * entity.transformation, box, cache, shown && !entity.hidden?, builder)
        end
    end
    # ------------------------------------------------------------


    # FUNCTION | The Edges the Linework Would Draw: Not Soft, Smooth or Hidden, at Any Depth
    # ------------------------------------------------------------
    def self.na_hard_edges(entities, builder = nil, seen = {})
        count = 0
        entities.each do |entity|
            next if na_excluded?(builder, entity)
            if entity.is_a?(Sketchup::Edge)
                count += 1 unless entity.soft? || entity.smooth? || entity.hidden?
            elsif (entity.is_a?(Sketchup::Group) || entity.is_a?(Sketchup::ComponentInstance)) && !entity.hidden?
                definition = entity.definition
                seen[definition] ||= na_hard_edges(definition.entities, builder, seen)
                count += seen[definition]
            end
        end
        count
    end
    # ------------------------------------------------------------


    # FUNCTION | Export Every File Named, Then Leave the Model as It Was
    # ------------------------------------------------------------
    def self.run(source_root, files, staging_dir, out_path)
        model = Sketchup.active_model
        raise 'No model is open' unless model
        raise 'A group or component is open for editing: close it first' if model.active_path && !model.active_path.empty?
        raise "This window is not empty (#{model.entities.length} entities): open an empty window" unless model.entities.length == 0

        builder, builder_version = na_builder
        Dir.mkdir(staging_dir) unless File.directory?(staging_dir)
        before   = na_counts(model)
        previous = builder.respond_to?(:Na__MaterialEngine__GetExportMode) ? builder.Na__MaterialEngine__GetExportMode : nil
        rows     = []
        started  = Time.now

        model.start_operation('Export furnishings components (aborted)', true)
        begin
            builder.Na__MaterialEngine__SetExportMode(NA_MODE)
            builder.Na__Log__OpenSession(staging_dir) if builder.respond_to?(:Na__Log__OpenSession)
            files.each do |rel|
                begin
                    rows << na_export_one(model, builder, source_root, rel, staging_dir)
                rescue => error
                    rows << { file: rel, ok: false, error: "#{error.class}: #{error.message}" }
                end
            end
        ensure
            builder.Na__Log__CloseSession if builder.respond_to?(:Na__Log__CloseSession)
            builder.Na__MaterialEngine__SetExportMode(previous) if previous
            model.abort_operation
        end

        after = na_counts(model)
        document = {
            Read__GlbBuilderVersion: builder_version, Read__MaterialMode: NA_MODE.to_s,
            Read__ModelBefore: before, Read__ModelAfter: after,
            Read__ModelUnchanged: before.reject { |k, _| k == :modified } == after.reject { |k, _| k == :modified },
            Read__Seconds: (Time.now - started).round(2), Read__Rows: rows
        }
        File.write(out_path, JSON.generate(document))
        { exported: rows.count { |row| row[:ok] }, failed: rows.count { |row| !row[:ok] }, unchanged: document[:Read__ModelUnchanged],
          seconds: document[:Read__Seconds], out: out_path }
    end
    # ------------------------------------------------------------

end

# =============================================================================
# END OF FILE
# =============================================================================
