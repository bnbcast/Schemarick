#![no_main]
use libfuzzer_sys::fuzz_target;
use schemarick_sim_core::gerber::build_gerber_layer;

/// Read up to eight bytes starting at `offset` as a little-endian f64 (zeros when short).
fn f64_at(data: &[u8], offset: usize) -> f64 {
    let mut buf = [0u8; 8];
    for (slot, byte) in buf.iter_mut().zip(data.iter().skip(offset).take(8)) {
        *slot = *byte;
    }
    f64::from_le_bytes(buf)
}

fuzz_target!(|data: &[u8]| {
    let pad_count = (data.len() / 32).min(8);
    let pads: Vec<(f64, f64)> = (0..pad_count).map(|i| (f64_at(data, i * 16), f64_at(data, i * 16 + 8))).collect();
    let traces: Vec<(f64, f64, f64, f64)> = (0..pad_count)
        .map(|i| (f64_at(data, i * 32), f64_at(data, i * 32 + 8), f64_at(data, i * 32 + 16), f64_at(data, i * 32 + 24)))
        .collect();
    let mm_per_px = f64_at(data, 0);
    let out = build_gerber_layer("fuzz", &pads, &traces, mm_per_px);
    std::hint::black_box(out);
});
