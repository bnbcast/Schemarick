#![no_main]
use libfuzzer_sys::fuzz_target;
use schemarick_sim_core::schema::decode_varint;

fuzz_target!(|data: &[u8]| {
    let decoded = decode_varint(data);
    std::hint::black_box(decoded);
});
