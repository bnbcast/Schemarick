#![no_main]
use libfuzzer_sys::fuzz_target;
use schemarick_sim_core::excellon::build_excellon_drl;

fn f64_at(data: &[u8], offset: usize) -> f64 {
    let mut buf = [0u8; 8];
    for (slot, byte) in buf.iter_mut().zip(data.iter().skip(offset).take(8)) {
        *slot = *byte;
    }
    f64::from_le_bytes(buf)
}

fuzz_target!(|data: &[u8]| {
    let hole_count = (data.len() / 16).min(8);
    let holes: Vec<(f64, f64)> = (0..hole_count).map(|i| (f64_at(data, i * 16), f64_at(data, i * 16 + 8))).collect();
    let out = build_excellon_drl(f64_at(data, 0), "fuzz", &holes, f64_at(data, 8));
    std::hint::black_box(out);
});
