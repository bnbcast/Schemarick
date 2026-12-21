#![no_main]
use libfuzzer_sys::fuzz_target;
use schemarick_sim_core::fritzing::parse_fzp;

fuzz_target!(|data: &[u8]| {
    if let Ok(xml) = std::str::from_utf8(data) {
        let module = parse_fzp(xml);
        std::hint::black_box(module);
    }
});
