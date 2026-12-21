// SPDX-License-Identifier: MIT
//! Criterion benchmarks for every Rust kernel in `schemarick-sim-core`
//! (hardening 0141). Run with:
//!
//! ```text
//! cargo bench --manifest-path crates/sim-core/Cargo.toml --bench solver_bench
//! ```
//!
//! `scripts/check-rust-bench-regression.ts` compares the generated Criterion
//! `change/estimates.json` reports against the cached `main` baseline and fails
//! CI when any kernel regresses by more than 10%.

use std::hint::black_box;
use std::time::Duration;

use criterion::{criterion_group, criterion_main, Criterion};
use schemarick_sim_core::{
    ast, autorouter, batch_core, bom, bvh, c_abi, catalog_bin, clipper, codegen, crc, crdt, drc,
    dxf, erc, excellon, fft, fritzing, geometry, gerber, industrial, ipc, kicad, lz4, math,
    meander, net_shove, netlist, newton, noise, pdf, png, protocol_analyzer, protocols, scheduler,
    schema, scope, search, sketch_lint, sparse, spice, stl, svg_sanitize, thermal, tokenizer,
    typecheck, vm, zip, Edge,
};

fn configure() -> Criterion {
    Criterion::default()
        .sample_size(30)
        .warm_up_time(Duration::from_millis(400))
        .measurement_time(Duration::from_millis(800))
        .without_plots()
}

fn ladder_edges(n: usize) -> (Vec<Edge>, Vec<(usize, f64)>) {
    let mut edges = Vec::with_capacity(n * 2);
    for i in 0..n {
        edges.push(Edge { a: i, b: i + 1, ohms: 1_000.0 });
        edges.push(Edge { a: i + 1, b: n + 1, ohms: 10_000.0 });
    }
    (edges, vec![(0, 10.0), (n + 1, 0.0)])
}

fn drc_items(count: usize) -> Vec<bvh::Aabb2> {
    let mut items = Vec::with_capacity(count);
    for i in 0..count {
        let x = (i % 12) as f64 * 4.0 + 0.1;
        let y = (i / 12) as f64 * 4.0 + 0.1;
        items.push(bvh::Aabb2 {
            id: i as u32,
            min_x: x,
            min_y: y,
            max_x: x + 0.8,
            max_y: y + 0.6,
        });
    }
    items
}

fn erc_pins(count: usize) -> Vec<erc::ErcPin<'static>> {
    let refs = ["U1", "U2", "U3", "U4"];
    let names = ["A", "B", "C", "D"];
    (0..count)
        .map(|i| erc::ErcPin {
            net_id: (i / 2) as u32,
            refdes: refs[i % refs.len()],
            pin_name: names[i % names.len()],
            dir: match i % 4 {
                0 => erc::PinDir::Output,
                1 => erc::PinDir::Input,
                2 => erc::PinDir::Bidir,
                _ => erc::PinDir::Passive,
            },
            voltage_mv: if i % 3 == 0 { 3300 } else { 0 },
            no_connect: i % 11 == 0,
        })
        .collect()
}

fn sketch_source() -> &'static str {
    "const int LED = 9;\nconst int UNUSEDV = 3;\nint add(int a, int b) { return a + b; }\nvoid setup() { Serial.print(\"hi\"); }\nvoid loop() { digitalWrite(LED, HIGH); delay(10); }\n"
}

fn i2c_samples() -> Vec<(bool, bool)> {
    let mut samples = vec![(true, true); 4];
    samples.push((false, true)); // START
    samples.push((false, false));
    for bit in 0..8 {
        let v = (0xA5u8 >> (7 - bit)) & 1 == 1;
        samples.push((v, false));
        samples.push((v, true));
    }
    samples.push((true, false));
    samples.push((true, true)); // STOP
    samples
}

fn uart_samples() -> Vec<bool> {
    let mut samples = vec![true; 4];
    for byte in [0x55u8, 0xA3, 0x00, 0xFF] {
        samples.push(false); // start
        samples.extend(std::iter::repeat_n(false, 7));
        for bit in 0..8 {
            let v = (byte >> bit) & 1 == 1;
            samples.extend(std::iter::repeat_n(v, 8));
        }
        samples.extend(std::iter::repeat_n(true, 8));
    }
    samples
}

fn fzp_xml() -> &'static str {
    r#"<module moduleId="Resistor"><title>Resistor</title><connectors><connector id="pin0" name="1"/><connector id="pin1" name="2"/></connectors></module>"#
}

fn solver_benches(c: &mut Criterion) {
    let (edges, fixed) = ladder_edges(120);
    c.bench_function("solver/solve_nodal_ladder_120", |b| {
        b.iter(|| black_box(schemarick_sim_core::solve_nodal(black_box(122), &edges, &fixed)))
    });

    let triplets: Vec<(usize, usize, f64)> = (0..512)
        .flat_map(|r| {
            let mut row = vec![(r, r, 4.0)];
            if r > 0 {
                row.push((r, r - 1, -1.0));
            }
            if r < 511 {
                row.push((r, r + 1, -1.0));
            }
            row
        })
        .collect();
    let a = sparse::CsrMatrix::from_triplets(512, &triplets);
    let rhs = vec![1.0f64; 512];
    c.bench_function("solver/sparse_cg_512", |b| {
        b.iter(|| black_box(sparse::solve_cg(&a, &rhs, 1e-9, 500)))
    });

    let mut x = vec![0.0f64; 512];
    c.bench_function("solver/csr_mat_vec_512", |b| {
        b.iter(|| a.mat_vec(&rhs, &mut x))
    });

    let n = 64usize;
    let mut matrix = vec![0.0f64; n * n];
    for r in 0..n {
        matrix[r * n + r] = 4.0;
        if r > 0 {
            matrix[r * n + r - 1] = -1.0;
        }
        if r + 1 < n {
            matrix[r * n + r + 1] = -1.0;
        }
    }
    let bvec = vec![1.0f64; n];
    c.bench_function("solver/dense_linear_system_64", |b| {
        b.iter(|| black_box(batch_core::solve_linear_system(64, &matrix, &bvec)))
    });

    c.bench_function("solver/transient_rc_10k_steps", |b| {
        b.iter(|| black_box(batch_core::solve_transient_rc(5.0, 1000.0, 1e-6, 0.01, 10_000)))
    });

    c.bench_function("solver/newton_diode_series", |b| {
        b.iter(|| black_box(newton::solve_diode_series(5.0, 1000.0, 1e-12, 0.02585, 50)))
    });

    let ea = [0u32, 1, 2];
    let eb = [1u32, 2, 3];
    let eo = [100.0f64, 100.0, 100.0];
    let fi = [0u32, 3];
    let fv = [10.0f64, 0.0];
    let mut out = [0.0f64; 4];
    let mut valid = [0u8; 4];
    c.bench_function("solver/c_abi_solve_nodal", |b| {
        b.iter(|| {
            // SAFETY: all slices are live, aligned and correctly sized for the call.
            let rc = unsafe {
                c_abi::sch_solve_nodal_f64(
                    4,
                    ea.as_ptr(),
                    eb.as_ptr(),
                    eo.as_ptr(),
                    3,
                    fi.as_ptr(),
                    fv.as_ptr(),
                    2,
                    out.as_mut_ptr(),
                    valid.as_mut_ptr(),
                )
            };
            black_box((rc, out, valid))
        })
    });
}

fn drc_erc_benches(c: &mut Criterion) {
    let items = drc_items(120);
    let drills = [(3u32, 0.2f64)];
    let bends = [(9u32, geometry::Point2::new(10.0, 0.0), geometry::Point2::new(0.0, 0.0), geometry::Point2::new(10.0, 1.0))];
    c.bench_function("drc/run_drc_120_items", |b| {
        b.iter(|| {
            black_box(drc::run_drc(&items, &drills, 50.0, 50.0, &bends, drc::DrcRules::default()))
        })
    });

    c.bench_function("drc/bvh_build_120", |b| {
        b.iter(|| black_box(bvh::Bvh2::build(items.clone())))
    });
    let tree = bvh::Bvh2::build(items.clone());
    c.bench_function("drc/bvh_query_clearance", |b| {
        b.iter(|| black_box(tree.query_clearance(&items[0], 0.5)))
    });

    let pins = erc_pins(200);
    c.bench_function("erc/run_erc_200_pins", |b| {
        b.iter(|| black_box(erc::run_erc(&pins)))
    });

    let rails = [1u32, 2];
    let gnd = [3u32];
    let counts = [2u32, 1, 0, 2, 4, 1];
    c.bench_function("netlist/run_erc_64_nets", |b| {
        b.iter(|| black_box(netlist::run_erc(&rails, &gnd, &counts)))
    });

    let rects: Vec<netlist::Rect> = (0..128)
        .map(|i| netlist::Rect { x: (i % 16) * 10, y: (i / 16) * 10, w: 8, h: 8 })
        .collect();
    c.bench_function("netlist/check_drc_footprints_128", |b| {
        b.iter(|| black_box(netlist::check_drc_footprints(&rects, 3)))
    });

    let p0 = netlist::Point { x: 0, y: 0 };
    let p1 = netlist::Point { x: 400, y: 300 };
    c.bench_function("netlist/route_manhattan", |b| {
        b.iter(|| black_box(netlist::route_manhattan(p0, p1, 2)))
    });

    let findings = netlist::run_erc(&rails, &gnd, &counts);
    c.bench_function("netlist/erc_to_json", |b| {
        b.iter(|| black_box(netlist::erc_to_json(&findings)))
    });

    let (w, h) = (48usize, 32usize);
    let mut blocked = vec![false; w * h];
    for y in 0..h {
        if y != 16 {
            blocked[24 * w + y] = true;
        }
    }
    c.bench_function("autorouter/astar_48x32", |b| {
        b.iter(|| black_box(autorouter::route_astar(w, h, &blocked, (2, 2), (45, 29))))
    });
    c.bench_function("autorouter/astar_budget_48x32", |b| {
        b.iter(|| {
            black_box(autorouter::route_astar_with_budget(
                w, h, &blocked, (2, 2), (45, 29), 8_000,
            ))
        })
    });
}

fn parser_benches(c: &mut Criterion) {
    let src = sketch_source();
    c.bench_function("tokenizer/tokenize_sketch", |b| {
        b.iter(|| black_box(tokenizer::tokenize(black_box(src))))
    });

    c.bench_function("ast/parse_sketch_functions", |b| {
        b.iter(|| black_box(ast::parse_sketch_functions(black_box(src))))
    });

    let funcs = ast::parse_sketch_functions(src);
    let add_fn = &funcs[0];
    c.bench_function("typecheck/check_function", |b| {
        b.iter(|| black_box(typecheck::check_function(add_fn)))
    });

    let main_funcs = ast::parse_sketch_functions("int main() { int x = 6 * 7; return x + 1; }");
    let main_fn = &main_funcs[0];
    c.bench_function("codegen/compile_function", |b| {
        b.iter(|| black_box(codegen::compile_function(main_fn)))
    });

    let unit = codegen::compile_function(main_fn).expect("benchmark sketch compiles");
    let prog = [
        vm::Op::Push(6),
        vm::Op::Push(7),
        vm::Op::Mul,
        vm::Op::Store(0),
        vm::Op::Load(0),
        vm::Op::Push(1),
        vm::Op::Add,
        vm::Op::Halt,
    ];
    c.bench_function("vm/run_arithmetic_program", |b| {
        b.iter(|| {
            let mut machine = vm::Vm::new(unit.num_locals, 16, 100);
            black_box(machine.run(&prog))
        })
    });

    c.bench_function("sketch_lint/lint_sketch", |b| {
        b.iter(|| black_box(sketch_lint::lint_sketch(black_box(src))))
    });

    let issues = sketch_lint::lint_sketch(src);
    c.bench_function("sketch_lint/issues_to_json", |b| {
        b.iter(|| black_box(sketch_lint::issues_to_json(&issues)))
    });

    let spice_src = "* divider\nV1 in 0 5\nR1 in mid 1k\nR2 mid 0 1k\nC1 mid 0 1u\nL1 mid out 1m\nX1 in out sub\n.end\n";
    c.bench_function("spice/summarize_spice", |b| {
        b.iter(|| black_box(spice::summarize_spice(black_box(spice_src))))
    });
    c.bench_function("spice/format_spice_cir", |b| {
        b.iter(|| {
            black_box(spice::format_spice_cir(
                "divider",
                &[("R1", "in", "mid", "1k"), ("R2", "mid", "0", "1k")],
            ))
        })
    });

    let parts = [("R1", "1k", "0603"), ("R2", "1k", "0603"), ("C1", "100n", "0603")];
    let nets: [(&str, &[(&str, &str)]); 2] = [
        ("N1", &[("R1", "1"), ("R2", "1")]),
        ("GND", &[("R1", "2"), ("R2", "2"), ("C1", "2")]),
    ];
    c.bench_function("kicad/format_kicad_netlist", |b| {
        b.iter(|| black_box(kicad::format_kicad_netlist(&parts, &nets)))
    });
    let kicad_netlist = kicad::format_kicad_netlist(&parts, &nets);
    c.bench_function("kicad/parse_sexp_tokens", |b| {
        b.iter(|| black_box(kicad::parse_sexp_tokens(&kicad_netlist)))
    });

    let fzp = fzp_xml();
    c.bench_function("fritzing/parse_fzp", |b| {
        b.iter(|| black_box(fritzing::parse_fzp(black_box(fzp))))
    });

    let svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script><rect width=\"10\" height=\"10\"/></svg>";
    c.bench_function("svg_sanitize/sanitize_svg", |b| {
        b.iter(|| black_box(svg_sanitize::sanitize_svg(black_box(svg))))
    });

    let uart = uart_samples();
    c.bench_function("protocol_analyzer/decode_uart_8n1", |b| {
        b.iter(|| black_box(protocol_analyzer::decode_uart_8n1(&uart, 8)))
    });
    c.bench_function("protocol_analyzer/decode_uart_frames", |b| {
        b.iter(|| black_box(protocol_analyzer::decode_uart_8n1_frames(&uart, 8)))
    });
    let i2c = i2c_samples();
    c.bench_function("protocol_analyzer/decode_i2c", |b| {
        b.iter(|| black_box(protocol_analyzer::decode_i2c(&i2c)))
    });

    let owned: Vec<String> = (0..500).map(|i| format!("Resistor SMD {i} 10k 0603")).collect();
    let names: Vec<&str> = owned.iter().map(String::as_str).collect();
    c.bench_function("search/search_indices_500", |b| {
        b.iter(|| black_box(search::search_indices("resistor 10k", &names, 20)))
    });
    c.bench_function("search/trigram_search_500", |b| {
        b.iter(|| black_box(search::trigram_search("resistor 10k", &names, 20)))
    });

    let bom_json = r#"[{"qty":2,"refs":["R1","R2"],"part":"Resistor, 1/4W","value":"220","slug":"resistor","footprint":"THT-2P"}]"#;
    c.bench_function("bom/bom_json_to_csv", |b| {
        b.iter(|| black_box(bom::bom_json_to_csv(black_box(bom_json))))
    });
    let bom_items = [bom::BomItem {
        qty: 2,
        refs: "R1 R2".into(),
        part: "Resistor, 1/4W".into(),
        value: "220".into(),
        slug: "resistor".into(),
        footprint: "THT-2P".into(),
    }];
    c.bench_function("bom/format_bom_csv", |b| {
        b.iter(|| black_box(bom::format_bom_csv(&bom_items)))
    });
    c.bench_function("bom/csv_escape", |b| {
        b.iter(|| black_box(bom::csv_escape("=SUM(A1:A2),\"quoted\"")))
    });

    let schema_parts = [
        schema::CircuitPartSpec { id: "p1", slug: "resistor", x: 10.0, y: 20.0 },
        schema::CircuitPartSpec { id: "p2", slug: "led", x: 30.0, y: 20.0 },
    ];
    let schema_wires = [schema::CircuitWireSpec { inst_a: Some("p1"), inst_b: Some("p2") }];
    c.bench_function("schema/validate_circuit", |b| {
        b.iter(|| black_box(schema::validate_circuit(&schema_parts, &schema_wires)))
    });
    let varint = [0xACu8, 0x02];
    c.bench_function("schema/decode_varint", |b| {
        b.iter(|| black_box(schema::decode_varint(&varint)))
    });

    let bin_parts: Vec<catalog_bin::BinPart> = (0..200)
        .map(|i| catalog_bin::BinPart {
            slug: format!("part-{i}"),
            name: format!("Part {i}"),
            pin_count: (i % 64) as u16,
        })
        .collect();
    let encoded = catalog_bin::encode_catalog(&bin_parts);
    c.bench_function("catalog_bin/encode_catalog_200", |b| {
        b.iter(|| black_box(catalog_bin::encode_catalog(&bin_parts)))
    });
    c.bench_function("catalog_bin/decode_catalog_200", |b| {
        b.iter(|| black_box(catalog_bin::decode_catalog(&encoded)))
    });

    let lz_input: Vec<u8> = (0..8192).map(|i| ((i / 32) % 251) as u8).collect();
    let lz_compressed = lz4::compress_block(&lz_input);
    c.bench_function("lz4/compress_block_8k", |b| {
        b.iter(|| black_box(lz4::compress_block(&lz_input)))
    });
    c.bench_function("lz4/decompress_block_8k", |b| {
        b.iter(|| black_box(lz4::decompress_block(&lz_compressed, 1 << 20)))
    });

    let zip_entries: [(&str, &[u8]); 2] = [("board.gbr", b"%FSLAX44Y44*%\n"), ("notes.txt", b"hello zip")];
    c.bench_function("zip/build_zip", |b| {
        b.iter(|| black_box(zip::build_zip(&zip_entries)))
    });

    let payload = vec![0x5Au8; 4096];
    c.bench_function("crc/crc32_4k", |b| {
        b.iter(|| black_box(crc::crc32(&payload)))
    });
    c.bench_function("c_abi/sch_crc32_4k", |b| {
        b.iter(|| {
            // SAFETY: `payload` is a live, aligned slice for the duration of the call.
            let sum = unsafe { c_abi::sch_crc32(payload.as_ptr(), payload.len()) };
            black_box(sum)
        })
    });
}

fn export_benches(c: &mut Criterion) {
    let rgba = vec![0x80u8; 64 * 64 * 4];
    c.bench_function("png/encode_rgba_png_64x64", |b| {
        b.iter(|| black_box(png::encode_rgba_png(64, 64, &rgba)))
    });

    let mut doc = pdf::PdfDoc::new_mm(100.0, 80.0);
    for i in 0..40 {
        let x = (i % 8) as f64 * 10.0;
        let y = (i / 8) as f64 * 10.0;
        doc.line_mm(x, y, x + 8.0, y + 6.0, 0.2);
        doc.rect_mm(x, y, 4.0, 3.0, 0.2);
        doc.text_mm(x, y, 8.0, "R1 10k");
    }
    c.bench_function("pdf/finish_40_ops", |b| {
        b.iter(|| black_box(doc.finish()))
    });

    c.bench_function("stl/build_pcb_stl", |b| {
        b.iter(|| black_box(stl::build_pcb_stl(100.0, 80.0, 1.6)))
    });
    c.bench_function("stl/build_pcb_obj", |b| {
        b.iter(|| black_box(stl::build_pcb_obj(100.0, 80.0, 1.6)))
    });
    c.bench_function("stl/build_pcb_gltf", |b| {
        b.iter(|| black_box(stl::build_pcb_gltf(100.0, 80.0, 1.6)))
    });

    let pads = [(10.0, 10.0), (40.0, 10.0), (10.0, 40.0), (40.0, 40.0)];
    let traces = [(10.0, 10.0, 40.0, 10.0), (40.0, 10.0, 40.0, 40.0)];
    c.bench_function("gerber/build_gerber_layer", |b| {
        b.iter(|| black_box(gerber::build_gerber_layer("F_Cu", &pads, &traces, 0.1)))
    });
    c.bench_function("excellon/build_excellon_drl", |b| {
        b.iter(|| black_box(excellon::build_excellon_drl(0.8, "vias", &pads, 0.1)))
    });
    c.bench_function("ipc/format_ipc_record", |b| {
        b.iter(|| black_box(ipc::format_ipc_record("VCC", "U1", "1", 100.0, 200.0, 0.1)))
    });
    c.bench_function("dxf/build_outline_dxf", |b| {
        b.iter(|| black_box(dxf::build_outline_dxf(100.0, 80.0, 3.2, 5.0)))
    });
}

fn geometry_benches(c: &mut Criterion) {
    let p = geometry::Point2::new(3.0, 4.0);
    let a = geometry::Point2::new(0.0, 0.0);
    let b = geometry::Point2::new(10.0, 5.0);
    c.bench_function("geometry/point_to_segment_dist", |b_iter| {
        b_iter.iter(|| black_box(geometry::point_to_segment_dist(p, a, b)))
    });

    let polygon: Vec<geometry::Point2> = (0..64)
        .map(|i| {
            let ang = i as f64 * std::f64::consts::TAU / 64.0;
            geometry::Point2::new(20.0 + 10.0 * ang.cos(), 20.0 + 10.0 * ang.sin())
        })
        .collect();
    c.bench_function("geometry/polygon_signed_area_64", |b_iter| {
        b_iter.iter(|| black_box(geometry::polygon_signed_area(&polygon)))
    });
    c.bench_function("geometry/offset_polygon_64", |b_iter| {
        b_iter.iter(|| black_box(geometry::offset_polygon(&polygon, 0.5, 4.0)))
    });
    c.bench_function("geometry/miter_join", |b_iter| {
        b_iter.iter(|| black_box(geometry::miter_join(a, p, b, 0.5, 4.0)))
    });

    let subject = vec![
        geometry::Point2::new(0.0, 0.0),
        geometry::Point2::new(10.0, 0.0),
        geometry::Point2::new(10.0, 10.0),
        geometry::Point2::new(0.0, 10.0),
    ];
    let clip = vec![
        geometry::Point2::new(5.0, 5.0),
        geometry::Point2::new(15.0, 5.0),
        geometry::Point2::new(15.0, 15.0),
        geometry::Point2::new(5.0, 15.0),
    ];
    c.bench_function("clipper/clip_polygon", |b_iter| {
        b_iter.iter(|| black_box(clipper::clip_polygon(&subject, &clip)))
    });

    c.bench_function("meander/generate_meander", |b_iter| {
        b_iter.iter(|| black_box(meander::generate_meander(0.0, 40.0, 0.0, 25.0, 2.0, 3.0)))
    });
    let meander_pts = meander::generate_meander(0.0, 40.0, 0.0, 25.0, 2.0, 3.0);
    c.bench_function("meander/min_self_clearance", |b_iter| {
        b_iter.iter(|| black_box(meander::meander_min_self_clearance(&meander_pts)))
    });
    let spec = meander::MeanderSpec {
        amplitude_mm: 2.0,
        spacing_mm: 0.6,
        bend_radius_mm: 1.2,
        trace_width_mm: 0.2,
        clearance_mm: 0.2,
    };
    c.bench_function("meander/validate_meander_spec", |b_iter| {
        b_iter.iter(|| black_box(meander::validate_meander_spec(&spec)))
    });

    c.bench_function("thermal/thermal_spokes", |b_iter| {
        b_iter.iter(|| black_box(thermal::thermal_spokes(10.0, 20.0, 1.0, 0.4, 0.3, false)))
    });

    c.bench_function("net_shove/shove_parallel_traces", |b_iter| {
        b_iter.iter(|| {
            let mut traces: Vec<net_shove::ParallelTrace> = (0..32)
                .map(|i| net_shove::ParallelTrace {
                    id: i,
                    pos_mm: i as f64 * 0.25,
                    width_mm: 0.2,
                    locked: false,
                })
                .collect();
            black_box(net_shove::shove_parallel_traces(&mut traces, 0.2, 0.0, 100.0))
        })
    });
}

fn industrial_benches(c: &mut Criterion) {
    c.bench_function("industrial/classify_net_class", |b| {
        b.iter(|| black_box(industrial::classify_net_class("USB_D_P")))
    });
    c.bench_function("industrial/thermal_derating", |b| {
        b.iter(|| black_box(industrial::compute_thermal_derating(25.0, 1.5, 45.0, 125.0)))
    });
    c.bench_function("industrial/microstrip_impedance", |b| {
        b.iter(|| black_box(industrial::compute_microstrip_impedance(0.2, 0.2, 0.035, 4.3, 0.2)))
    });
    c.bench_function("industrial/evaluate_release_gate", |b| {
        b.iter(|| {
            black_box(industrial::evaluate_release_gate(
                0, 0, 0, 0, true, true, true, true,
            ))
        })
    });
    c.bench_function("industrial/bom_risk_score", |b| {
        b.iter(|| black_box(industrial::compute_bom_risk_score(120, 8, 3)))
    });
}

fn systems_benches(c: &mut Criterion) {
    let re = vec![0.0f64; 1024];
    let im = vec![0.0f64; 1024];
    c.bench_function("fft/fft_in_place_1024", |b| {
        b.iter(|| {
            let mut re_buf = re.clone();
            let mut im_buf = im.clone();
            fft::fft_in_place(&mut re_buf, &mut im_buf);
            black_box((re_buf, im_buf))
        })
    });
    c.bench_function("fft/magnitude_spectrum_1024", |b| {
        b.iter(|| black_box(fft::magnitude_spectrum(&re)))
    });

    c.bench_function("noise/noise_4d", |b| {
        b.iter(|| black_box(noise::noise_4d(1.5, 2.5, 3.5, 4.5)))
    });
    c.bench_function("noise/splitmix64", |b| {
        b.iter(|| {
            let mut rng = noise::SplitMix64::new(42);
            let mut acc = 0u64;
            for _ in 0..100 {
                acc ^= rng.next_u64();
            }
            black_box(acc)
        })
    });

    c.bench_function("math/map_range", |b| {
        b.iter(|| black_box(math::map_range(5.0, 0.0, 10.0, -1.0, 1.0)))
    });

    c.bench_function("protocols/eeprom_servo_i2c", |b| {
        b.iter(|| {
            let mut eeprom = protocols::Eeprom::new(256);
            let mut servo = protocols::Servo::new(544, 2400);
            let mut bus = protocols::I2cBus::default();
            for i in 0..32u8 {
                eeprom.write(i as usize, i);
                servo.write((i as i32) * 5);
                bus.write_reg(0x50, i, i ^ 0x55);
            }
            black_box((eeprom.read(7), servo.pulse_us(), bus.read_reg(0x50, 9), protocols::spi_transfer(0xAA, 0x55)))
        })
    });

    c.bench_function("protocols/serial_ring", |b| {
        b.iter(|| {
            let mut ring = protocols::SerialRing::new();
            ring.write_str("hello serial ring");
            let mut sum = 0u8;
            while let Some(byte) = ring.read_byte() {
                sum ^= byte;
            }
            black_box(sum)
        })
    });

    c.bench_function("scheduler/advance_256_events", |b| {
        b.iter(|| {
            let mut sched = scheduler::CycleScheduler::new();
            for i in 0..256u64 {
                sched.schedule_after((i * 7) % 1000 + 1, i as u32);
            }
            black_box(sched.advance_to(10_000))
        })
    });

    c.bench_function("scope/declare_get_assign", |b| {
        b.iter(|| {
            let mut env = scope::ScopeEnv::<i64>::new();
            env.push_scope();
            for i in 0..64 {
                env.declare(format!("v{i}"), i);
            }
            let sum = (0..64).map(|i| env.get(&format!("v{i}")).copied().unwrap_or(0)).sum::<i64>();
            env.pop_scope();
            black_box(sum)
        })
    });

    c.bench_function("crdt/lww_set_merge_snapshot", |b| {
        b.iter(|| {
            let mut map = crdt::LwwMap::new(1);
            let mut remote = crdt::LwwMap::new(2);
            for i in 0..32 {
                map.set(format!("k{i}"), format!("v{i}"));
                remote.set(format!("k{i}"), format!("r{i}"));
            }
            map.merge(&remote);
            let snap = map.encode_snapshot();
            black_box(crdt::LwwMap::decode_snapshot(&snap))
        })
    });

    c.bench_function("batch_core/run_isolated_jobs", |b| {
        let jobs: Vec<fn(usize) -> i64> = vec![
            |i| i as i64 + 1,
            |i| i as i64 * 2,
            |i| i as i64 * 3,
            |i| i as i64 * 4,
            |i| i as i64 * 5,
            |i| i as i64 * 6,
            |i| i as i64 * 7,
            |i| i as i64 * 8,
        ];
        b.iter(|| black_box(batch_core::run_isolated_jobs(&jobs)))
    });
}

criterion_group! {
    name = benches;
    config = configure();
    targets = solver_benches, drc_erc_benches, parser_benches, export_benches,
        geometry_benches, industrial_benches, systems_benches
}
criterion_main!(benches);
