//! Deterministic parser fuzz harness (hardening 0935).
//!
//! Feeds pseudo-random text and bytes to every public string/byte parser in the
//! crate. Any panic (index out of bounds, slicing off a char boundary, ...) fails
//! the test with the offending input printed as hex, so a failure is always
//! reproducible. The nightly workflow raises the iteration budget through
//! `SCHEMARICK_FUZZ_ITERS`; the default run stays fast for normal Rust CI.

use schemarick_sim_core::{
    ast, bom, catalog_bin, drc, fritzing, kicad, lz4, search, sketch_lint, spice, svg_sanitize, tokenizer,
};

const DEFAULT_ITERS: usize = 2_000;
const DEFAULT_SEED: u64 = 0x5C4E_4D41_5249_434B; // "SCHEMARICK"-ish, fixed for reproducibility

const NAMES: &[&str] = &["resistor", "capacitor", "esp32-devkit", "arduino-uno", "diode"];

/// Grammar-ish ASCII plus arbitrary bytes (invalid UTF-8, NULs, control chars).
const ALPHABET: &[u8] = b"<>()[]{}&;\"'= +-*/\\\n\r\t0123456789abcdefABCDEF._:,#%@!?|~^$`";

struct Rng(u64);

impl Rng {
    fn new(seed: u64) -> Self {
        Self(if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed })
    }

    fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.0 = x;
        x
    }

    fn below(&mut self, n: usize) -> usize {
        if n == 0 {
            0
        } else {
            (self.next() % n as u64) as usize
        }
    }
}

fn iterations() -> usize {
    std::env::var("SCHEMARICK_FUZZ_ITERS")
        .ok()
        .and_then(|v| v.parse().ok())
        .filter(|n: &usize| *n > 0)
        .unwrap_or(DEFAULT_ITERS)
}

fn initial_seed() -> u64 {
    std::env::var("SCHEMARICK_FUZZ_SEED")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(DEFAULT_SEED)
}

fn random_bytes(rng: &mut Rng) -> Vec<u8> {
    let len = rng.below(384);
    let mut bytes = Vec::with_capacity(len);
    for _ in 0..len {
        // 3/4 grammar-ish ASCII, 1/4 arbitrary bytes.
        bytes.push(if rng.below(4) == 0 {
            rng.below(256) as u8
        } else {
            ALPHABET[rng.below(ALPHABET.len())]
        });
    }
    bytes
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Call every parser with the same input; any panic is the failure we want.
fn exercise(text: &str, bytes: &[u8]) {
    kicad::parse_sexp_tokens(text);
    spice::summarize_spice(text);
    fritzing::parse_fzp(text);
    svg_sanitize::sanitize_svg(text);
    let _ = tokenizer::tokenize(text);
    ast::parse_sketch_functions(text);
    sketch_lint::lint_sketch(text);
    bom::bom_json_to_csv(text);
    let _ = drc::DrcRules::from_shared_corpus(text);
    search::search_indices(text, NAMES, 8);
    search::trigram_search(text, NAMES, 8);
    let _ = catalog_bin::decode_catalog(bytes);
    let _ = lz4::decompress_block(bytes, 1 << 20);
}

#[test]
fn parsers_never_panic_on_random_input() {
    let iters = iterations();
    let mut rng = Rng::new(initial_seed());
    for i in 0..iters {
        let bytes = random_bytes(&mut rng);
        let text = String::from_utf8_lossy(&bytes).into_owned();
        if std::panic::catch_unwind(|| exercise(&text, &bytes)).is_err() {
            panic!("parser panicked at iteration {i} with input (hex): {}", hex(&bytes));
        }
    }
}

#[test]
fn lz4_round_trip_on_random_blocks() {
    let iters = iterations();
    let mut rng = Rng::new(initial_seed() ^ 0xA5A5_A5A5_A5A5_A5A5);
    for _ in 0..iters {
        let len = rng.below(256);
        let data: Vec<u8> = (0..len).map(|_| rng.below(256) as u8).collect();
        let packed = lz4::compress_block(&data);
        match lz4::decompress_block(&packed, data.len() + 16) {
            Ok(out) => assert_eq!(out, data, "lz4 round-trip mismatch (input hex: {})", hex(&data)),
            Err(e) => panic!("lz4 round-trip failed for {} bytes ({e}) (input hex: {})", data.len(), hex(&data)),
        }
    }
}
