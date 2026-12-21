#![no_main]
use libfuzzer_sys::fuzz_target;
use schemarick_sim_core::dxf::build_outline_dxf;

fn f64_at(data: &[u8], offset: usize) -> f64 {
    let mut buf = [0u8; 8];
    for (slot, byte) in buf.iter_mut().zip(data.iter().skip(offset).take(8)) {
        *slot = *byte;
    }
    f64::from_le_bytes(buf)
}

fuzz_target!(|data: &[u8]| {
    let out = build_outline_dxf(f64_at(data, 0), f64_at(data, 8), f64_at(data, 16), f64_at(data, 24));
    std::hint::black_box(out);
});
