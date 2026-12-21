#![no_main]
use libfuzzer_sys::fuzz_target;
use schemarick_sim_core::lz4::decompress_block;

fuzz_target!(|data: &[u8]| {
    // Bound the output so a decompression bomb cannot exhaust memory.
    let max_out = data.len().saturating_mul(4).min(1 << 20);
    let out = decompress_block(data, max_out);
    std::hint::black_box(out);
});
