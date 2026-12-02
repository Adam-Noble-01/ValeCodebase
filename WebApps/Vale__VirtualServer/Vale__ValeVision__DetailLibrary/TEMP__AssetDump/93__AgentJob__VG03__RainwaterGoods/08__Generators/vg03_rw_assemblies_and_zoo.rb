# =============================================================================
# VG03 RAINWATER GOODS - ASSEMBLIES & ASSETS ZOO 1.2.0 MASTER ORCHESTRATOR
# =============================================================================
#
# FILE       : vg03_rw_assemblies_and_zoo.rb
# PURPOSE    : Build all 18 modular Rainwater Goods definitions (52_1001..52_1018),
#              5 complete Rainwater Showcase Assemblies (53_1001..53_1005), and
#              arrange them into 4 clean showcase groups inside
#              Vale__DetailLibrary__AssetsZoo__1.2.0__.skp in one undo step.
# CREATED    : 02-Dec-2026
#
# =============================================================================

require_relative 'vg03_rw_common'
require_relative 'vg03_rw_hoppers_gen'
require_relative 'vg03_rw_brackets_and_pipes_gen'

module Vg03Rainwater
    def self.place_inst(ents, defn, inst_name, x_mm, y_mm, z_mm, rot_z_deg = 0.0)
        xf = Geom::Transformation.translation(pt_mm(x_mm, y_mm, z_mm))
        if rot_z_deg.abs > 1e-4
            xf = xf * Geom::Transformation.rotation(Geom::Point3d.new(0, 0, 0), Geom::Vector3d.new(0, 0, 1), rot_z_deg * Math::PI / 180.0)
        end
        inst = ents.add_instance(defn, xf)
        inst.name = inst_name
        inst
    end

    def self.def_height_mm(defn)
        z_max = nil
        defn.entities.each do |ent|
            next if ent.is_a?(Sketchup::Group) && ent.name == '00__OriginPoint'
            bb = ent.bounds
            next if bb.empty?
            z_max = bb.max.z if z_max.nil? || bb.max.z > z_max
        end
        (z_max || 0.0) * 25.4
    end

    # Helper to build a short custom straight barrel stub inside an assembly when mating offsets
    def self.add_pipe_barrel_stub(ents, name, x_mm, y_mm, z0_mm, z1_mm, r_out, r_in, body_mat, edge_mat)
        prof = [[r_out, z0_mm], [r_out, z1_mm], [r_in, z1_mm], [r_in, z0_mm]]
        add_revolved_solid(ents, name, prof, x_mm, y_mm, 32, body_mat, edge_mat)
    end

    def self.build_all_assemblies(model, mats)
        body_mat = mats[NA_BODY_MAT]
        edge_mat = mats[NA_EDGE_MAT]
        d = lambda { |name| model.definitions[name] || raise("Missing definition #{name}") }

        asms = []

        # ---------------------------------------------------------------------
        # 53_1001 | Vale Deep Hopper + Straight 3" Downpipe + 2x 90mm Brackets + Shoe
        # ---------------------------------------------------------------------
        # Pipe CL sits at Y = -144.0 (hopper deep outlet CL); shoe at Z=0..177 (top socket ends Z=177,
        # pipe barrel starts at Z=177..1111.5 cleanly meeting hopper socket at Z=1111.5? Wait:
        # place 52_1012 StraightSocketed (H=1000) directly on top of shoe Z=177 -> top at 1177,
        # OR seat pipe at Z=112 inside shoe? Wait: to keep 0.0 mm3 collision with shoe socket top at Z=177,
        # seat barrel cleanly from Z=177 to Z=1177 (with hopper at Z=1177 -> bottom socket at Z=1177),
        # and wrap two 52_1005 StandOff90 brackets around the barrel (Y shifted -5 mm so CL = -144.0,
        # backplate flush at Y = -5.0 or place straight pipe at CL = -139.0 matching bracket exactly!).
        # Cleanest architectural match: place hopper at Y=+5 (outlet CL = -139.0) or shift bracket -5?
        # Keep Hopper & Brackets BOTH on wall Y = 0! Look at 52_1005: pipe CL = -139.0, 52_1003 Deep275: CL = -144.0.
        # Shift 52_1005 bracket pipe_cy? Wait: 52_1005 is 139.0 from BRK3_90_PLAN; if we align assembly pipe CL at -144.0,
        # bracket sits at dy = -5.0 (backplate at Y=-5.0 on 5mm masonry render face) -> 100% coaxial, 0.0 mm3 overlap!
        a1 = fresh_definition(model, '53_1001__RainwaterAssembly__ValeHopper__Straight3in')
        ae = a1.entities
        pipe_y = -144.0
        place_inst(ae, d.call('52_1015__Downpipe__Shoe__3in'),                 'PRD-SHOE-01__Shoe3in',           0.0, pipe_y - (-75.0),  0.0)
        add_pipe_barrel_stub(ae, 'SUB__PipeRun__Main3in',                      0.0, pipe_y, 177.0, 1177.0, 38.1, 36.4, body_mat, edge_mat)
        place_inst(ae, d.call('52_1005__Bracket__StandOff90__3in'),            'PRD-BRK-LOW__StandOff90__3in',   0.0, pipe_y - (-139.0), 320.0)
        place_inst(ae, d.call('52_1005__Bracket__StandOff90__3in'),            'PRD-BRK-TOP__StandOff90__3in',   0.0, pipe_y - (-139.0), 840.0)
        place_inst(ae, d.call('52_1003__Hopper__ValeSerpentine__3in__Deep275'),'PRD-HOP-01__ValeHopperDeep275',  0.0, 0.0,               1177.0)
        add_origin_marker(ae)
        asms << a1

        # ---------------------------------------------------------------------
        # 53_1002 | Vale Deep Hopper + Single S-Bend 3" Downpipe + 2x 90mm Brackets + Shoe
        # ---------------------------------------------------------------------
        a2 = fresh_definition(model, '53_1002__RainwaterAssembly__ValeHopper__SingleSBend3in')
        ae = a2.entities
        sb1_def = d.call('52_1013__Downpipe__OffsetSingleSBend__3in')
        sb1_h   = def_height_mm(sb1_def) # ~278 mm
        y_top   = -144.0
        y_bot   = y_top - 80.0 # = -224.0 (exact 80 mm CAD single S-bend throw!)
        z_sb_bot = 520.0
        z_sb_top = z_sb_bot + sb1_h
        z_hop    = z_sb_top + 360.0
        place_inst(ae, d.call('52_1015__Downpipe__Shoe__3in'),                 'PRD-SHOE-01__Shoe3in',           0.0, y_bot - (-75.0),   0.0)
        add_pipe_barrel_stub(ae, 'SUB__PipeRun__Lower3in',                     0.0, y_bot, 177.0, z_sb_bot, 38.1, 36.4, body_mat, edge_mat)
        place_inst(ae, d.call('52_1005__Bracket__StandOff90__3in'),            'PRD-BRK-LOW__StandOff90__3in',   0.0, y_bot - (-139.0),  310.0)
        place_inst(ae, sb1_def,                                                'PRD-BEND-01__SingleSBend3in',    0.0, y_top - (-48.25),  z_sb_bot)
        add_pipe_barrel_stub(ae, 'SUB__PipeRun__Upper3in',                     0.0, y_top, z_sb_top, z_hop, 38.1, 36.4, body_mat, edge_mat)
        place_inst(ae, d.call('52_1005__Bracket__StandOff90__3in'),            'PRD-BRK-TOP__StandOff90__3in',   0.0, y_top - (-139.0),  z_sb_top + 140.0)
        place_inst(ae, d.call('52_1003__Hopper__ValeSerpentine__3in__Deep275'),'PRD-HOP-01__ValeHopperDeep275',  0.0, 0.0,               z_hop)
        add_origin_marker(ae)
        asms << a2

        # ---------------------------------------------------------------------
        # 53_1003 | Vale Deep Hopper + Double S-Bend 3" Downpipe + 2x 146mm Brackets + Shoe
        # ---------------------------------------------------------------------
        a3 = fresh_definition(model, '53_1003__RainwaterAssembly__ValeHopper__DoubleSBend3in')
        ae = a3.entities
        sb2_def = d.call('52_1014__Downpipe__OffsetDoubleSBend__3in')
        sb2_h   = def_height_mm(sb2_def)
        y_top3  = -144.0
        y_bot3  = y_top3 - 130.2 # = -274.2 (exact 130.2 mm CAD double S-bend throw!)
        z_sb2_b = 500.0
        z_sb2_t = z_sb2_b + sb2_h
        z_hop3  = z_sb2_t + 320.0
        place_inst(ae, d.call('52_1015__Downpipe__Shoe__3in'),                 'PRD-SHOE-01__Shoe3in',           0.0, y_bot3 - (-75.0),  0.0)
        add_pipe_barrel_stub(ae, 'SUB__PipeRun__Lower3in',                     0.0, y_bot3, 177.0, z_sb2_b, 38.1, 36.4, body_mat, edge_mat)
        place_inst(ae, d.call('52_1006__Bracket__StandOff146__3in'),           'PRD-BRK-LOW__StandOff146__3in',  0.0, y_bot3 - (-139.0), 300.0)
        place_inst(ae, sb2_def,                                                'PRD-BEND-01__DoubleSBend3in',    0.0, y_top3 - (-48.25), z_sb2_b)
        add_pipe_barrel_stub(ae, 'SUB__PipeRun__Upper3in',                     0.0, y_top3, z_sb2_t, z_hop3, 38.1, 36.4, body_mat, edge_mat)
        place_inst(ae, d.call('52_1006__Bracket__StandOff146__3in'),           'PRD-BRK-TOP__StandOff146__3in',  0.0, y_top3 - (-139.0), z_sb2_t + 120.0)
        place_inst(ae, d.call('52_1003__Hopper__ValeSerpentine__3in__Deep275'),'PRD-HOP-01__ValeHopperDeep275',  0.0, 0.0,               z_hop3)
        add_origin_marker(ae)
        asms << a3

        # ---------------------------------------------------------------------
        # 53_1004 | 45-Deg Corner Hopper + Straight/Offset 3" Downpipe + Corner V-Brackets + Shoe
        # ---------------------------------------------------------------------
        a4 = fresh_definition(model, '53_1004__RainwaterAssembly__CornerHopper__Offset3in')
        ae = a4.entities
        # Corner hopper outlet is at (-88.89, -88.89); align all corner fittings along 45-deg diagonal (-88.89, -88.89)
        cx4 = -88.89
        cy4 = -88.89
        # Rotate shoe & corner V-bracket -45 deg around Z so they face outward along (-1, -1) diagonal!
        # In local coords of CornerV/Shoe, pipe CL is at (0, -75.0). After rot_z(-45 deg):
        # x' = 0*cos(-45) - (-75)*sin(-45) = -75*0.7071 = -53.033
        # y' = 0*sin(-45) + (-75)*cos(-45) = -75*0.7071 = -53.033
        # So translation needed to put pipe CL at (-88.89, -88.89) is (-88.89 + 53.033, -88.89 + 53.033) = (-35.857, -35.857)!
        dx4 = cx4 + 75.0 * Math.cos(Math::PI * 0.25)
        dy4 = cy4 + 75.0 * Math.sin(Math::PI * 0.25)
        place_inst(ae, d.call('52_1015__Downpipe__Shoe__3in'),                 'PRD-SHOE-01__ShoeCorner3in',     dx4, dy4, 0.0, -45.0)
        add_pipe_barrel_stub(ae, 'SUB__PipeRun__Corner3in',                    cx4, cy4, 177.0, 1177.0, 38.1, 36.4, body_mat, edge_mat)
        place_inst(ae, d.call('52_1007__Bracket__CornerV90__3in'),             'PRD-BRK-LOW__CornerV90__3in',    dx4, dy4, 340.0, -45.0)
        place_inst(ae, d.call('52_1007__Bracket__CornerV90__3in'),             'PRD-BRK-TOP__CornerV90__3in',    dx4, dy4, 840.0, -45.0)
        place_inst(ae, d.call('52_1004__Hopper__ValeCorner45__3in'),           'PRD-HOP-01__CornerHopper45',     0.0, 0.0, 1177.0)
        add_origin_marker(ae)
        asms << a4

        # ---------------------------------------------------------------------
        # 53_1005 | 2.5" (67 mm) Domed Top Downpipe + Single S-Bend + 2x 90mm Brackets
        # ---------------------------------------------------------------------
        a5 = fresh_definition(model, '53_1005__RainwaterAssembly__Downpipe__2p5in__SingleSBend')
        ae = a5.entities
        sb25_def = d.call('52_1017__Downpipe__OffsetSingleSBend__2p5in')
        sb25_h   = def_height_mm(sb25_def)
        y25_top  = -125.04
        y25_bot  = y25_top - 62.0 # = -187.04 (exact 62 mm CAD 2.5" S-bend throw!)
        z25_sb_b = 420.0
        z25_sb_t = z25_sb_b + sb25_h
        add_pipe_barrel_stub(ae, 'SUB__PipeRun__Lower2p5in',                   0.0, y25_bot, 0.0, z25_sb_b, 33.5, 31.5, body_mat, edge_mat)
        place_inst(ae, d.call('52_1009__Bracket__StandOff90__2p5in'),          'PRD-BRK-LOW__StandOff90__2p5in', 0.0, y25_bot - (-125.04), 180.0)
        place_inst(ae, sb25_def,                                               'PRD-BEND-01__SingleSBend2p5in',  0.0, y25_top - (-41.5),   z25_sb_b)
        # Upper domed-top straight section (place 52_1016 top section shifted to start at z25_sb_t)
        place_inst(ae, d.call('52_1016__Downpipe__StraightSocketed__2p5in'),   'PRD-PIPE-TOP__Straight2p5in',    0.0, y25_top - (-41.5),   z25_sb_t)
        place_inst(ae, d.call('52_1009__Bracket__StandOff90__2p5in'),          'PRD-BRK-TOP__StandOff90__2p5in', 0.0, y25_top - (-125.04), z25_sb_t + 260.0)
        add_origin_marker(ae)
        asms << a5

        asms
    end

    def self.remove_existing_showcase(model, grp_name)
        model.entities.grep(Sketchup::Group).select { |g| g.name == grp_name }.each(&:erase!)
    end

    def self.run_build_into_zoo(model = Sketchup.active_model)
        raise 'No active SketchUp model.' unless model
        op_started = false
        begin
            model.start_operation('VG03 Build Rainwater Goods Zoo', true)
            op_started = true

            mats = ensure_materials(model)
            hoppers  = build_all_hoppers(model, mats)
            fittings = build_all_brackets_and_fittings(model, mats)
            asms     = build_all_assemblies(model, mats)

            # Remove any prior Rainwater showcase groups cleanly (idempotent re-runs!)
            %w[
                VG03__Showcase__RainwaterHoppers
                VG03__Showcase__RainwaterBrackets
                VG03__Showcase__RainwaterFittings
                VG03__Showcase__RainwaterAssemblies
            ].each { |gn| remove_existing_showcase(model, gn) }

            # 1. Hoppers Row (Y = -2200, X = 1800 .. 3400, Z = 0)
            g_hop = model.entities.add_group
            g_hop.name = 'VG03__Showcase__RainwaterHoppers'
            [
                ['SHOWCASE__52_1001__StandardRect__3in',   '52_1001__Hopper__StandardRectangular__3in',      1800.0, -2200.0, 0.0],
                ['SHOWCASE__52_1002__ValeSerp__Std220',    '52_1002__Hopper__ValeSerpentine__3in__Std220',   2300.0, -2200.0, 0.0],
                ['SHOWCASE__52_1003__ValeSerp__Deep275',   '52_1003__Hopper__ValeSerpentine__3in__Deep275',  2750.0, -2200.0, 0.0],
                ['SHOWCASE__52_1004__ValeCorner45__3in',   '52_1004__Hopper__ValeCorner45__3in',             3350.0, -2200.0, 0.0]
            ].each { |iname, dname, x, y, z| place_inst(g_hop.entities, model.definitions[dname], iname, x, y, z) }

            # 2. Brackets & Collars Row (Y = -3000, X = 1800 .. 3900, Z = 100)
            g_brk = model.entities.add_group
            g_brk.name = 'VG03__Showcase__RainwaterBrackets'
            [
                ['SHOWCASE__52_1005__StandOff90__3in',     '52_1005__Bracket__StandOff90__3in',              1800.0, -3000.0, 100.0],
                ['SHOWCASE__52_1006__StandOff146__3in',    '52_1006__Bracket__StandOff146__3in',             2120.0, -3000.0, 100.0],
                ['SHOWCASE__52_1007__CornerV90__3in',      '52_1007__Bracket__CornerV90__3in',               2460.0, -3000.0, 100.0],
                ['SHOWCASE__52_1008__EaredCollar__3in',    '52_1008__Collar__EaredAstragal__3in',            2780.0, -3000.0, 100.0],
                ['SHOWCASE__52_1009__StandOff90__2p5in',   '52_1009__Bracket__StandOff90__2p5in',            3100.0, -3000.0, 100.0],
                ['SHOWCASE__52_1010__StandOff146__2p5in',  '52_1010__Bracket__StandOff146__2p5in',           3420.0, -3000.0, 100.0],
                ['SHOWCASE__52_1011__Quatrefoil__76mm',    '52_1011__Collar__SquareQuatrefoil__76mm',        3760.0, -3000.0, 100.0]
            ].each { |iname, dname, x, y, z| place_inst(g_brk.entities, model.definitions[dname], iname, x, y, z) }

            # 3. Downpipe Fittings Row (Y = -3800, X = 1800 .. 4000, Z = 0)
            g_fit = model.entities.add_group
            g_fit.name = 'VG03__Showcase__RainwaterFittings'
            [
                ['SHOWCASE__52_1012__Straight__3in',       '52_1012__Downpipe__StraightSocketed__3in',       1800.0, -3800.0, 0.0],
                ['SHOWCASE__52_1013__SingleSBend__3in',    '52_1013__Downpipe__OffsetSingleSBend__3in',      2120.0, -3800.0, 0.0],
                ['SHOWCASE__52_1014__DoubleSBend__3in',    '52_1014__Downpipe__OffsetDoubleSBend__3in',      2440.0, -3800.0, 0.0],
                ['SHOWCASE__52_1015__Shoe__3in',           '52_1015__Downpipe__Shoe__3in',                   2780.0, -3800.0, 0.0],
                ['SHOWCASE__52_1016__Straight__2p5in',     '52_1016__Downpipe__StraightSocketed__2p5in',     3120.0, -3800.0, 0.0],
                ['SHOWCASE__52_1017__SingleSBend__2p5in',  '52_1017__Downpipe__OffsetSingleSBend__2p5in',    3440.0, -3800.0, 0.0],
                ['SHOWCASE__52_1018__DoubleSBend__2p5in',  '52_1018__Downpipe__OffsetDoubleSBend__2p5in',    3760.0, -3800.0, 0.0]
            ].each { |iname, dname, x, y, z| place_inst(g_fit.entities, model.definitions[dname], iname, x, y, z) }

            # 4. Complete Rainwater Assemblies Row (Y = -2200, X = 4400 .. 6400, Z = 0)
            g_asm = model.entities.add_group
            g_asm.name = 'VG03__Showcase__RainwaterAssemblies'
            [
                ['STAGE__53_1001__ValeHopper__Straight3in',       '53_1001__RainwaterAssembly__ValeHopper__Straight3in',      4400.0, -2200.0, 0.0],
                ['STAGE__53_1002__ValeHopper__SingleSBend3in',    '53_1002__RainwaterAssembly__ValeHopper__SingleSBend3in',   4900.0, -2200.0, 0.0],
                ['STAGE__53_1003__ValeHopper__DoubleSBend3in',    '53_1003__RainwaterAssembly__ValeHopper__DoubleSBend3in',   5400.0, -2200.0, 0.0],
                ['STAGE__53_1004__CornerHopper__Offset3in',       '53_1004__RainwaterAssembly__CornerHopper__Offset3in',      6000.0, -2200.0, 0.0],
                ['STAGE__53_1005__Downpipe__2p5in__SingleSBend',  '53_1005__RainwaterAssembly__Downpipe__2p5in__SingleSBend', 6450.0, -2200.0, 0.0]
            ].each { |iname, dname, x, y, z| place_inst(g_asm.entities, model.definitions[dname], iname, x, y, z) }

            model.commit_operation
            op_started = false

            {
                'ok'            => true,
                'hoppers'       => hoppers.map(&:name),
                'fittings'      => fittings.map(&:name),
                'assemblies'    => asms.map(&:name),
                'total_created' => hoppers.length + fittings.length + asms.length
            }
        rescue StandardError => err
            model.abort_operation if op_started
            raise err
        end
    end
end
