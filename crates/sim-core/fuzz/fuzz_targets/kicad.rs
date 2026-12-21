#![no_main]
use libfuzzer_sys::fuzz_target;
use schemarick_sim_core::kicad::parse_sexp_tokens;

fuzz_target!(|data: &[u8]| {
    if let Ok(source) = std::str::from_utf8(data) {
        let tokens = parse_sexp_tokens(source);
        std::hint::black_box(tokens);
    }
});
